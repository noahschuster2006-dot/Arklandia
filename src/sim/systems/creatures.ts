// Mythical creatures (§35.3): born of the land (a griffin of the high passes, a wight from an old mound) or set
// in the world by a god (a golem guarding a holy city, a phoenix as a sign). They have lairs, live and die, raid,
// guard, bless or lead people astray, breed or are unique, become legends, and are hunted by heroes in duels to
// the death (§35.8). The setup option Mythic creatures (Off · Rare · Common) sets how many.
import data from "../../data/creatures.json";
import { emit } from "../chronicle";
import type { Rng } from "../rng";
import { Rng as R, hashSeed } from "../rng";
import type { Settlement, SimState } from "../state";
import { T } from "../state";
import { Biome } from "../types";
import { settlementPop } from "../util";
import { placeName } from "../culture";
import { killPeople, settlementsNear } from "./dragons";
import { killCharacter } from "./characters";
import { openDuel } from "./duels";
import { DOMAIN_BY_ID, alive as godAlive, godsActive, heavensOf } from "./pantheons";
import { SPECIES } from "../content";

export interface Archetype {
  id: string;
  name: string;
  plan: string;
  tags: string[];
  biomes: string[];
  origin: "land" | "divine" | "both";
  kind: "raider" | "guardian" | "boon" | "trickster";
  danger: number;
  unique: boolean;
  life: number;
  domains: string[];
  desc: string;
}
export const ARCHETYPES = data.archetypes as Archetype[];
export const ARCH_BY_ID: Record<string, Archetype> = Object.fromEntries(ARCHETYPES.map((a) => [a.id, a]));

// ---- creatures invented for each world (§36.2): no two worlds share their bestiary ----
const INV = data.invent as unknown as {
  bases: [string, string, string[]][]; biomeAdj: Record<string, string[]>; traits: [string, number, string[]][]; kinds: string[];
  descs: string[]; time: string[]; stuff: string[]; habit: string[]; regional: string[];
};
const SYL = ["gor", "ma", "thul", "ve", "rak", "shi", "ol", "bru", "ky", "zan", "mor", "ith", "ugh", "lae", "dra", "nok", "fen", "sa", "vor", "eth", "khu", "ri", "baal", "ny"];
const worldKindCache = new Map<number, Archetype[]>();
/** 44 creature kinds made for this world alone, 4 per kind of land, from its seed */
export function worldKinds(state: SimState): Archetype[] {
  const seed = state.setup.seed;
  let list = worldKindCache.get(seed);
  if (list) return list;
  const r = new R(hashSeed("world-creatures", seed));
  list = [];
  for (const biome of Object.keys(INV.biomeAdj)) {
    for (let i = 0; i < 4; i++) {
      const [base, plan, btags] = r.pick(INV.bases);
      const [trait, tDanger, ttags] = r.pick(INV.traits);
      const adj = r.pick(INV.biomeAdj[biome]);
      const kind = r.pick(INV.kinds) as Archetype["kind"];
      const coined = r.pick(SYL) + r.pick(SYL) + (r.chance(0.4) ? r.pick(SYL) : "");
      const name = r.chance(0.45) ? `${adj} ${base}` : r.chance(0.6) ? `${trait} ${adj}-${base}` : `${coined}`;
      const unique = r.chance(0.18);
      const danger = Math.min(0.95, Math.max(0, (kind === "raider" ? 0.35 : kind === "guardian" ? 0.3 : kind === "trickster" ? 0.2 : 0) + tDanger + r.range(0, 0.25) + (unique ? 0.15 : 0)));
      const fill = (t: string) => t.replace(/\{(\w+)\}/g, (_, k) => k === "trait" ? trait : k === "base" ? base : k === "biome" ? biome.toLowerCase().replace(/_/g, " ") : k === "p" ? "the old folk" :
        k === "part" ? r.pick(["horn", "heart", "eye", "scale", "tooth", "hide"]) : k === "o" ? r.pick(data.lore.o as string[]) : r.pick((INV as unknown as Record<string, string[]>)[k] ?? [k]));
      const desc = `${coined === name ? `a ${trait} ${base}: ` : ""}${fill(r.pick(INV.descs))}`;
      list.push({
        id: `w_${biome}_${i}`, name, plan, tags: [...new Set([...btags, ...ttags, biome.toLowerCase()])], biomes: [biome], origin: r.chance(0.2) ? "both" : "land", kind, danger,
        unique, life: Math.round(r.range(60, unique ? 1500 : 400)), domains: ttags.filter((t) => t === t.toUpperCase()), desc,
      });
    }
  }
  worldKindCache.set(seed, list);
  return list;
}
export const allArchetypes = (state: SimState): Archetype[] => ARCHETYPES.concat(worldKinds(state));
export const archOf = (state: SimState, id: string): Archetype | undefined => ARCH_BY_ID[id] ?? worldKinds(state).find((a) => a.id === id);
const BIOME_ID = (b: string) => Biome[b as keyof typeof Biome];

export interface Creature {
  id: number;
  arch: string;
  name: string;
  tile: number;
  born: number;
  died: number;
  deathCause: string;
  /** "land" | "god" */
  origin: string;
  /** the god that set it in the world (-1 none) */
  god: number;
  kills: number;
  raids: number;
  legendary: boolean;
  /** the settlement whose people named it */
  home: number;
  parent: number;
  /** who slew it (character id, -1) */
  slayer: number;
  /** chronicle entries about it */
  deeds: number[];
}
interface CreaturesExt {
  list: Creature[];
}
export const creaturesOf = (state: SimState): CreaturesExt => ((state.ext.creatures as CreaturesExt) ??= { list: [] });
export const livingCreatures = (state: SimState) => creaturesOf(state).list.filter((c) => c.died < 0);
const LEVELS: Record<string, number> = { OFF: 0, RARE: 1, COMMON: 2.5 };
const level = (state: SimState) => LEVELS[state.setup.mythic ?? "RARE"] ?? 1;

function note(state: SimState, c: Creature, e: Parameters<typeof emit>[1]) {
  const entry = emit(state, { ...e, thread: `creature_${c.id}` });
  c.deeds.push(entry.id);
  return entry;
}

export function creatureStep(state: SimState, rng: Rng): void {
  const lv = level(state);
  if (!lv) return;
  const living = livingCreatures(state);
  const cap = Math.round(6 + 8 * lv);
  if (living.length < cap && state.year > 30 && rng.chance(0.035 * lv)) spawnLand(state, rng);
  if (living.length < cap && godsActive(state) && rng.chance(0.012 * lv)) spawnDivine(state, rng);
  for (const c of living) {
    const a = archOf(state, c.arch);
    if (!a) continue;
    if (state.year - c.born > a.life * (c.legendary ? 1.5 : 1)) {
      die(state, c, a.unique ? "passed out of the world into legend" : "died of great age");
      continue;
    }
    if (a.kind === "raider" && rng.chance(0.04 + 0.08 * a.danger)) raid(state, rng, c, a);
    else if (a.kind === "trickster" && rng.chance(0.05)) trick(state, rng, c);
    else if (a.kind === "boon") boon(state, rng, c, a);
    else if (a.kind === "guardian" && rng.chance(0.015)) guard(state, rng, c, a);
    if (!a.unique && rng.chance(0.012) && livingCreatures(state).length < cap) breed(state, rng, c, a);
    if (a.kind !== "guardian" && rng.chance(0.08)) wander(state, rng, c, a);
  }
}

const near = (state: SimState, c: Creature, r = 3) => settlementsNear(state, c.tile, r);

function nameFor(state: SimState, rng: Rng, a: Archetype, s: Settlement | undefined, unique: boolean): string {
  const cul = s ? state.cultures[s.culture] : undefined;
  if (unique && cul) {
    const n = placeName(new R(hashSeed("creature-name", state.nextId.chronicle, rng.int(0, 1e6))), cul).split(/[ -]/)[0];
    return `${n} the ${a.name.replace(/(^|[ -])(\w)/g, (_, p, ch) => p + ch.toUpperCase())}`;
  }
  return `the ${rng.pick(EPITHETS)} ${a.name} of ${s?.name ?? "the wilds"}`;
}

function newCreature(state: SimState, rng: Rng, a: Archetype, tile: number, origin: string, god: number, parent = -1): Creature {
  const s = settlementsNear(state, tile, 4)[0];
  const ext = creaturesOf(state);
  const c: Creature = {
    id: ext.list.length, arch: a.id, name: nameFor(state, rng, a, s, a.unique), tile, born: state.year, died: -1, deathCause: "",
    origin, god, kills: 0, raids: 0, legendary: false, home: s?.id ?? -1, parent, slayer: -1, deeds: [],
  };
  ext.list.push(c);
  return c;
}

function spawnLand(state: SimState, rng: Rng): void {
  const towns = state.settlements.filter((s) => s.alive);
  if (!towns.length) return;
  for (let tries = 0; tries < 12; tries++) {
    const s = rng.pick(towns);
    const around = [...state.world.grid.within(s.tile, 3)].filter((t) => state.tileSettlement[t] < 0);
    if (!around.length) continue;
    const t = rng.pick(around);
    const b = state.world.tiles.biome[t];
    const fits = allArchetypes(state).filter((a) => a.origin !== "divine" && a.biomes.some((x) => BIOME_ID(x) === b) && !(a.unique && livingCreatures(state).some((c) => c.arch === a.id)));
    if (!fits.length) continue;
    const a = rng.weighted(fits, fits.map((x) => (x.unique ? 0.4 : 1) * (1.2 - x.danger * 0.6)));
    const c = newCreature(state, rng, a, t, "land", -1);
    note(state, c, { type: "creature_born", imp: a.unique ? 3 : 2, tile: t, settlements: [s.id],
      text: `${cap1(c.name)} was first seen near ${s.name}: ${a.desc}.` });
    return;
  }
}

function spawnDivine(state: SimState, rng: Rng): void {
  const H = heavensOf(state);
  const gods = H.gods.filter((g) => godAlive(g) && g.tier >= 2 && state.settlements[g.holySite]?.alive);
  if (!gods.length) return;
  const g = rng.pick(gods);
  const fits = allArchetypes(state).filter((a) => a.origin !== "land" && a.domains.some((d) => g.domains.includes(d)) && !(a.unique && livingCreatures(state).some((c) => c.arch === a.id)));
  if (!fits.length) return;
  const a = rng.pick(fits);
  const s = state.settlements[g.holySite];
  const c = newCreature(state, rng, a, s.tile, "god", g.id);
  const dom = DOMAIN_BY_ID[g.domains[0]]?.name.toLowerCase() ?? "the heavens";
  note(state, c, { type: "creature_divine", imp: 3, tile: s.tile, settlements: [s.id], gods: [g.id],
    text: `${g.name}, god of ${dom}, set ${c.name} at ${s.name}${a.kind === "guardian" ? " to guard the holy city" : a.kind === "boon" ? " as a gift to the faithful" : ""}: ${a.desc}.` });
}

/** the player's Creation power (§35.3): set a creature in the world */
export function summonCreature(state: SimState, rng: Rng, tile: number, archId?: string): Creature | null {
  const b = state.world.tiles.biome[tile];
  const fits = allArchetypes(state).filter((a) => (archId ? a.id === archId : a.biomes.some((x) => BIOME_ID(x) === b)));
  if (!fits.length) return null;
  const a = rng.pick(fits);
  const c = newCreature(state, rng, a, tile, "god", -1);
  note(state, c, { type: "creature_divine", imp: 3, tile, settlements: c.home >= 0 ? [c.home] : [], divine: "seen",
    text: `By the will of God, ${c.name} came into the world: ${a.desc}.` });
  return c;
}

function raid(state: SimState, rng: Rng, c: Creature, a: Archetype): void {
  const towns = near(state, c);
  if (!towns.length) return;
  const s = rng.pick(towns);
  const pop = settlementPop(s);
  const dead = killPeople(s, Math.min(pop * 0.08, Math.round((4 + rng.int(0, 30)) * a.danger * (c.legendary ? 1.6 : 1))));
  if (dead <= 0) return;
  c.kills += dead;
  c.raids++;
  const verb = rng.pick(["fell on", "came down on", "took", "stalked", "ravaged"]);
  note(state, c, { type: "creature_raid", imp: dead > 25 ? 3 : 2, tile: s.tile, settlements: [s.id], deaths: dead,
    text: `${cap1(c.name)} ${verb} ${s.name}; ${dead} ${dead === 1 ? "was" : "were"} killed.` });
  if (!c.legendary && c.kills >= 120) {
    c.legendary = true;
    note(state, c, { type: "creature_legend", imp: 3, tile: s.tile, settlements: [s.id],
      text: `${cap1(c.name)} had killed ${c.kills}; its name was a curse from ${s.name} to the sea.` });
  }
  // a hero answers (§35.8)
  if (c.kills >= 25 && rng.chance(0.3)) {
    const hero = heroOf(state, s);
    if (hero >= 0) openDuel(state, { kind: "character", id: hero }, { kind: "creature", id: c.id }, "monster", {
      place: s.name, tile: s.tile, stakes: `If ${state.characters[hero].name} falls, ${c.name} will feed on ${s.name} for years.`, faction: s.faction,
    });
  }
}

/** the bravest adult notable of a town, or -1 */
export function heroOf(state: SimState, s: Settlement): number {
  let best = -1, bc = 0.72;
  for (const id of state.living) {
    const ch = state.characters[id];
    if (!ch || ch.settlement !== s.id) continue;
    const age = state.year - ch.born, mat = SPECIES[ch.species].maturity;
    if (age < mat || age > mat * 3.5) continue;
    if (ch.traits[T.COURAGE] > bc) {
      bc = ch.traits[T.COURAGE];
      best = id;
    }
  }
  return best;
}

function trick(state: SimState, rng: Rng, c: Creature): void {
  const towns = near(state, c);
  if (!towns.length) return;
  const s = rng.pick(towns);
  // a notable led astray
  const lost = state.living.map((id) => state.characters[id]).filter((ch) => ch && ch.settlement === s.id && ch.role !== "ruler");
  if (lost.length && rng.chance(0.4)) {
    const ch = rng.pick(lost);
    killCharacter(state, ch, `led away by ${c.name}`);
    note(state, c, { type: "creature_trick", imp: 2, tile: s.tile, settlements: [s.id], chars: [ch.id],
      text: `${ch.name} of ${s.name} followed ${c.name} and was never seen again.` });
    return;
  }
  const what = rng.pick(["soured the milk of", "stole the children's shoes in", "drowned three fishermen of", "sang the whole night outside", "traded a cursed gift in", "led a caravan astray near"]);
  const dead = what.startsWith("drowned") ? killPeople(s, 3) : 0;
  c.kills += dead;
  note(state, c, { type: "creature_trick", imp: 1, tile: s.tile, settlements: [s.id], deaths: dead || undefined, text: `${cap1(c.name)} ${what} ${s.name}.` });
}

function boon(state: SimState, rng: Rng, c: Creature, a: Archetype): void {
  const towns = near(state, c, 2);
  for (const s of towns) for (const g of s.pops) g.count *= 1.002;
  if (towns.length && rng.chance(0.02)) {
    const s = rng.pick(towns);
    const what = a.tags.includes("HARVEST") || a.tags.includes("forest") ? "the harvest was rich" : a.tags.includes("SEA") ? "the nets came up full" : "the sick were healed";
    note(state, c, { type: "creature_boon", imp: 1, tile: s.tile, settlements: [s.id], text: `${cap1(c.name)} was seen near ${s.name}, and ${what}.` });
  }
}

function guard(state: SimState, rng: Rng, c: Creature, a: Archetype): void {
  const s = state.settlements[c.home];
  if (!s?.alive) return;
  void a;
  const what = rng.pick(["turned back raiders from", "stood over the gates of", "was offered the first fruits at", "woke and walked the walls of"]);
  note(state, c, { type: "creature_guard", imp: 1, tile: s.tile, settlements: [s.id], text: `${cap1(c.name)} ${what} ${s.name}.` });
}

const nbrs = (state: SimState, t: number) => {
  const out: number[] = [];
  for (let k = 0; k < 6; k++) {
    const n = state.world.grid.neighbors[t * 6 + k];
    if (n >= 0) out.push(n);
  }
  return out;
};

function breed(state: SimState, rng: Rng, c: Creature, a: Archetype): void {
  const ns = nbrs(state, c.tile).filter((t) => state.world.tiles.land[t] || a.biomes.includes("OCEAN"));
  if (!ns.length) return;
  const k = newCreature(state, rng, a, rng.pick(ns), c.origin, c.god, c.id);
  if (k.home < 0 && state.settlements[c.home]) {
    k.home = c.home;
    k.name = `the ${rng.pick(EPITHETS)} ${a.name} of ${state.settlements[c.home].name}`;
  }
  note(state, k, { type: "creature_born", imp: 1, tile: k.tile, text: `${cap1(c.name)} had young: ${k.name}.` });
}

function wander(state: SimState, rng: Rng, c: Creature, a: Archetype): void {
  const ns = nbrs(state, c.tile).filter((t) => a.biomes.some((x) => BIOME_ID(x) === state.world.tiles.biome[t]) && state.tileSettlement[t] < 0);
  if (ns.length) c.tile = rng.pick(ns);
}

function die(state: SimState, c: Creature, cause: string): void {
  c.died = state.year;
  c.deathCause = cause;
  note(state, c, { type: "creature_death", imp: c.legendary ? 3 : 2, tile: c.tile, settlements: c.home >= 0 ? [c.home] : [], text: `${cap1(c.name)} ${cause}.` });
}

/** killed by a hero in a duel (§35.8) */
export function killCreature(state: SimState, c: Creature, cause: string, slayer = -1): void {
  if (c.died >= 0) return;
  c.died = state.year;
  c.deathCause = cause;
  c.slayer = slayer;
}

/** how dangerous a creature is in single combat */
export function creatureSkill(state: SimState, c: Creature): number {
  const a = archOf(state, c.arch);
  return (0.35 + (a?.danger ?? 0.5) * 0.9) * (c.legendary ? 1.3 : 1);
}
export const creatureRenown = (c: Creature) => (c.legendary ? 20 : 0) + c.kills / 30 + (ARCH_BY_ID[c.arch]?.unique || /^w_/.test(c.arch) ? 6 : 0);

const EPITHETS = INV.regional;
const cap1 = (s: string) => s[0].toUpperCase() + s.slice(1);
