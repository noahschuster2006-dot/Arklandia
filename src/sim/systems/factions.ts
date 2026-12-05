// Factions: creation, capitals, basic upkeep (§11.1). War and diplomacy arrive in M4.
import { CATEGORICAL } from "../palette-shared";
import { factionName } from "../culture";
import type { Rng } from "../rng";
import type { Faction, Settlement, SimState } from "../state";
import { emptyTechState } from "./knowledge";
import { factionSettlements, settlementPop } from "../util";

export function newFaction(state: SimState, rng: Rng, capital: Settlement, opts: { name?: string; parent?: number; government?: string } = {}): Faction {
  const culture = state.cultures[capital.culture];
  const id = state.nextId.faction++;
  const f: Faction = {
    id,
    name: opts.name ?? factionName(rng, culture, capital.name),
    culture: culture.id,
    species: culture.species,
    capital: capital.id,
    ruler: -1,
    rulingHouse: -1,
    government: opts.government ?? "Camp",
    founded: state.year,
    alive: true,
    fell: -1,
    color: factionColor(id, rng),
    tech: emptyTechState(),
    relations: {},
    wars: [],
    parent: opts.parent ?? -1,
    pop: settlementPop(capital),
    stability: 1,
    militaryStrength: 0,
    dynasties: [],
    isHomeland: false,
    faith: -1,
    dragonScale: 0,
    dragonBone: 0,
  };
  state.factions.push(f);
  capital.faction = id;
  return f;
}

function factionColor(id: number, rng: Rng): number {
  if (id < CATEGORICAL.length) return parseInt(CATEGORICAL[id].slice(1), 16);
  // golden-angle hues for the rest
  const h = (id * 137.508 + rng.next() * 20) % 360;
  return hslToHex(h, 0.55, 0.55);
}

function hslToHex(h: number, s: number, l: number): number {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}

const GOV_STEPS: [number, string][] = [
  [0, "Camp"],
  [800, "Chiefdom"],
  [8000, "Kingdom"],
  [400000, "Empire"],
];

export function factionUpkeep(state: SimState): void {
  for (const f of state.factions) {
    if (!f.alive) continue;
    const list = factionSettlements(state, f);
    if (!list.length) {
      f.alive = false;
      f.fell = state.year;
      continue;
    }
    const cap = state.settlements[f.capital];
    if (!cap?.alive || cap.faction !== f.id) {
      f.capital = list.reduce((a, b) => (settlementPop(b) > settlementPop(a) ? b : a)).id;
    }
    let gov = f.government;
    for (const [n, g] of GOV_STEPS) if (f.pop >= n) gov = g;
    if (f.species === "ORC" && gov === "Kingdom") gov = "Horde";
    if (f.species === "DWARF" && gov === "Kingdom") gov = "Hold-Council";
    f.government = gov;
  }
}
