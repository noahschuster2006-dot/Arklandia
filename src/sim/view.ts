// Plain-data views of the sim state for the UI (sent from the worker). Pure; no DOM.
import { SPECIES, TECHS } from "./content";
import type { Character, ChronicleEntry, Faction, House, Settlement, SimState, StatsSample } from "./state";
import { CF, TRAIT_NAMES } from "./state";
import { MEDIUM_NAMES, READABLE, recordTitle } from "./systems/knowledge";
import { maxEra, settlementPop } from "./util";

export interface TownView {
  id: number;
  name: string;
  tile: number;
  pop: number;
  faction: number;
  capital: boolean;
  walls: number;
  species: string;
}

export interface FactionView {
  id: number;
  name: string;
  color: number;
  capital: number;
  pop: number;
  government: string;
  species: string;
  ruler: string;
  towns: number;
  era: number;
}

export interface Frame {
  year: number;
  towns: TownView[];
  factions: FactionView[];
  /** sent only when ownership changed */
  owner?: Int32Array;
  chronicle: ChronicleEntry[];
  stats: StatsSample | null;
  totals: { pop: number; notables: number; houses: number; towns: number };
}

export function buildFrame(state: SimState, sinceChronicleId: number): Frame {
  const towns: TownView[] = [];
  let pop = 0;
  for (const s of state.settlements) {
    if (!s.alive) continue;
    const p = settlementPop(s);
    pop += p;
    const f = state.factions[s.faction];
    towns.push({
      id: s.id, name: s.name, tile: s.tile, pop: Math.round(p), faction: s.faction,
      capital: !!f && f.capital === s.id, walls: s.walls, species: dominantSpecies(s),
    });
  }
  const factions: FactionView[] = state.factions.filter((f) => f.alive).map((f) => factionView(state, f, towns));
  const chronicle: ChronicleEntry[] = [];
  for (let i = state.chronicle.length - 1; i >= 0; i--) {
    const e = state.chronicle[i];
    if (e.id <= sinceChronicleId) break;
    chronicle.push(e);
  }
  chronicle.reverse();
  return {
    year: state.year,
    towns,
    factions,
    chronicle,
    stats: state.stats[state.stats.length - 1] ?? null,
    totals: {
      pop: Math.round(pop),
      notables: state.living.length,
      houses: state.houses.filter((h) => h.extinct < 0).length,
      towns: towns.length,
    },
  };
}

function dominantSpecies(s: Settlement): string {
  let best = s.pops[0];
  for (const g of s.pops) if (g.count > best.count) best = g;
  return best?.species ?? "HUMAN";
}

function factionView(state: SimState, f: Faction, towns: TownView[]): FactionView {
  const ruler = state.characters[f.ruler];
  return {
    id: f.id, name: f.name, color: f.color, capital: f.capital, pop: Math.round(f.pop), government: f.government,
    species: f.species, ruler: ruler ? ruler.name : "—", towns: towns.filter((t) => t.faction === f.id).length,
    era: maxEra(f),
  };
}

// ---- inspector payloads -------------------------------------------------------------

export interface Ref {
  kind: "character" | "house" | "settlement" | "faction";
  id: number;
  label: string;
}

export interface CharRow extends Ref {
  sub: string;
  flags: number;
}

export interface SettlementInfo {
  kind: "settlement";
  id: number;
  name: string;
  tile: number;
  alive: boolean;
  founded: number;
  fell: number;
  fellCause: string;
  oldNames: string[];
  faction: Ref | null;
  capital: boolean;
  pop: number;
  peakPop: number;
  K: number;
  food: number;
  walls: number;
  burned: number;
  groups: { species: string; variant: string; count: number }[];
  founder: Ref | null;
  notables: CharRow[];
  records: { title: string; medium: string; integrity: number; readable: boolean; age: number }[];
  events: ChronicleEntry[];
}

export interface CharacterInfo {
  kind: "character";
  id: number;
  name: string;
  house: Ref | null;
  species: string;
  sex: string;
  born: number;
  died: number;
  age: number;
  deathCause: string;
  role: string;
  titles: string[];
  flags: number;
  flagNames: string[];
  element: string;
  traits: { name: string; value: number }[];
  settlement: Ref | null;
  faction: Ref | null;
  father: Ref | null;
  mother: Ref | null;
  spouse: Ref | null;
  spouseCommoner: boolean;
  children: CharRow[];
  deeds: ChronicleEntry[];
}

export interface HouseInfo {
  kind: "house";
  id: number;
  name: string;
  founded: number;
  extinct: number;
  isFounding: boolean;
  parent: Ref | null;
  species: string;
  founder: Ref | null;
  seat: Ref | null;
  living: CharRow[];
  dead: number;
  branches: Ref[];
  events: ChronicleEntry[];
}

export interface FactionInfo {
  kind: "faction";
  id: number;
  name: string;
  alive: boolean;
  founded: number;
  fell: number;
  government: string;
  species: string;
  color: number;
  pop: number;
  ruler: Ref | null;
  rulingHouse: Ref | null;
  capital: Ref | null;
  towns: (Ref & { pop: number })[];
  known: { id: string; name: string; era: number; failing: boolean }[];
  lost: { id: string; name: string; era: number }[];
  researching: { name: string; progress: number } | null;
  dynasties: { house: Ref; from: number }[];
}

export type InspectInfo = SettlementInfo | CharacterInfo | HouseInfo | FactionInfo;

const charRef = (state: SimState, id: number): Ref | null => {
  const c = state.characters[id];
  return c ? { kind: "character", id, label: fullName(state, c) } : null;
};
const houseRef = (state: SimState, id: number): Ref | null => {
  const h = state.houses[id];
  return h ? { kind: "house", id, label: `House ${h.name}` } : null;
};
const townRef = (state: SimState, id: number): Ref | null => {
  const s = state.settlements[id];
  return s ? { kind: "settlement", id, label: s.name } : null;
};
const factionRef = (state: SimState, id: number): Ref | null => {
  const f = state.factions[id];
  return f ? { kind: "faction", id, label: f.name } : null;
};

export function fullName(state: SimState, c: Character): string {
  const h = state.houses[c.house];
  return h ? `${c.name} ${h.name}` : c.name;
}

const FLAG_NAMES: [number, string][] = Object.entries(CF).map(([k, v]) => [v, k.charAt(0) + k.slice(1).toLowerCase().replace("_", " ")]);

function charRow(state: SimState, c: Character): CharRow {
  const age = (c.died >= 0 ? c.died : state.year) - c.born;
  const sub = c.died >= 0
    ? `d. Y${c.died}, ${c.deathCause}`
    : `${age} · ${c.role || (age < SPECIES[c.species].maturity ? "child" : "—")}`;
  return { kind: "character", id: c.id, label: fullName(state, c), sub, flags: c.flags };
}

function eventsAbout(state: SimState, key: "settlements" | "chars" | "houses" | "factions", id: number, limit = 12): ChronicleEntry[] {
  const out: ChronicleEntry[] = [];
  for (let i = state.chronicle.length - 1; i >= 0 && out.length < limit; i--) {
    const e = state.chronicle[i];
    if (e[key]?.includes(id)) out.push(e);
  }
  return out;
}

export function inspect(state: SimState, kind: Ref["kind"], id: number): InspectInfo | null {
  switch (kind) {
    case "settlement": {
      const s = state.settlements[id];
      if (!s) return null;
      const f = state.factions[s.faction];
      const notables = state.living
        .map((cid) => state.characters[cid])
        .filter((c) => c.settlement === s.id)
        .sort((a, b) => roleRank(a) - roleRank(b) || a.born - b.born)
        .slice(0, 40)
        .map((c) => charRow(state, c));
      return {
        kind: "settlement", id, name: s.name, tile: s.tile, alive: s.alive, founded: s.founded, fell: s.fell,
        fellCause: s.fellCause, oldNames: s.nameHistory.map((n) => n.name).filter((n) => n !== s.name),
        faction: factionRef(state, s.faction), capital: !!f && f.capital === s.id,
        pop: Math.round(settlementPop(s)), peakPop: Math.round(s.peakPop), K: Math.round(s.K), food: s.food,
        walls: s.walls, burned: s.burned,
        groups: s.pops.map((g) => ({ species: g.species, variant: g.variant, count: Math.round(g.count) })),
        founder: charRef(state, s.founderChar),
        notables,
        records: s.records.map((r) => ({
          title: recordTitle(state, r), medium: MEDIUM_NAMES[r.medium], integrity: r.integrity,
          readable: r.integrity >= READABLE, age: state.year - r.copied,
        })),
        events: eventsAbout(state, "settlements", id),
      };
    }
    case "character": {
      const c = state.characters[id];
      if (!c) return null;
      return {
        kind: "character", id, name: c.name, house: houseRef(state, c.house), species: SPECIES[c.species].name,
        sex: c.sex === 0 ? "Female" : "Male", born: c.born, died: c.died,
        age: (c.died >= 0 ? c.died : state.year) - c.born, deathCause: c.deathCause, role: c.role,
        titles: c.titles, flags: c.flags, flagNames: FLAG_NAMES.filter(([v]) => c.flags & v).map(([, n]) => n),
        element: c.element,
        traits: c.traits.map((v, i) => ({ name: TRAIT_NAMES[i], value: v })),
        settlement: townRef(state, c.settlement), faction: factionRef(state, c.faction),
        father: charRef(state, c.father), mother: charRef(state, c.mother),
        spouse: c.spouse >= 0 ? charRef(state, c.spouse) : null, spouseCommoner: c.spouse === -2,
        children: c.children.map((k) => charRow(state, state.characters[k])),
        deeds: eventsAbout(state, "chars", id, 20),
      };
    }
    case "house": {
      const h: House | undefined = state.houses[id];
      if (!h) return null;
      const living = state.living.map((cid) => state.characters[cid]).filter((c) => c.house === id)
        .sort((a, b) => a.born - b.born).slice(0, 60).map((c) => charRow(state, c));
      const branches = state.houses.filter((x) => x.parentHouse === id).slice(0, 30).map((x) => houseRef(state, x.id)!);
      return {
        kind: "house", id, name: h.name, founded: h.founded, extinct: h.extinct, isFounding: h.isFounding,
        parent: h.parentHouse !== undefined && h.parentHouse >= 0 ? houseRef(state, h.parentHouse) : null,
        species: SPECIES[h.species].name, founder: charRef(state, h.founder), seat: townRef(state, h.seat),
        living, dead: h.members.length - h.living, branches, events: eventsAbout(state, "houses", id),
      };
    }
    case "faction": {
      const f = state.factions[id];
      if (!f) return null;
      const towns = state.settlements.filter((s) => s.alive && s.faction === id)
        .map((s) => ({ kind: "settlement" as const, id: s.id, label: s.name, pop: Math.round(settlementPop(s)) }))
        .sort((a, b) => b.pop - a.pop);
      const ts = f.tech;
      return {
        kind: "faction", id, name: f.name, alive: f.alive, founded: f.founded, fell: f.fell, government: f.government,
        species: SPECIES[f.species].name, color: f.color, pop: Math.round(f.pop),
        ruler: charRef(state, f.ruler), rulingHouse: houseRef(state, f.rulingHouse), capital: townRef(state, f.capital),
        towns: towns.slice(0, 50),
        known: TECHS.filter((t) => ts.known[t.index]).map((t) => ({ id: t.id, name: t.name, era: t.era, failing: ts.failYears[t.index] > 0 })),
        lost: TECHS.filter((t) => !ts.known[t.index] && ts.everKnown[t.index]).map((t) => ({ id: t.id, name: t.name, era: t.era })),
        researching: ts.target >= 0 ? { name: TECHS[ts.target].name, progress: Math.min(1, ts.progress[ts.target] / TECHS[ts.target].cost) } : null,
        dynasties: f.dynasties.map((d) => ({ house: houseRef(state, d.house)!, from: d.from })).filter((d) => d.house),
      };
    }
  }
  return null;
}

const ROLE_ORDER = ["ruler", "rider", "general", "priest", "scribe", "smith", "steward", "merchant", "explorer", "hunter"];
function roleRank(c: Character): number {
  const i = ROLE_ORDER.indexOf(c.role);
  return i < 0 ? 99 : i;
}

/** Tile → faction id (the sim stores tile → settlement). */
export function factionOwnership(state: SimState, out?: Int32Array): Int32Array {
  const o = state.tileOwner;
  const r = out ?? new Int32Array(o.length);
  for (let i = 0; i < o.length; i++) r[i] = o[i] >= 0 ? state.settlements[o[i]].faction : -1;
  return r;
}
