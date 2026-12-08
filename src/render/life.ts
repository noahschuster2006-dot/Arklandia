// Life on the map (§41.2–41.3): the beings behind the live layer's sprites, their needs and memories, and the
// places, weather and seasons they meet in. The decisions themselves come from the encounter engine
// (src/sim/encounters.ts). Everything here is cosmetic and seeded from the unit's key, so a villager keeps the same
// name, temper and grudges whenever the camera returns.
import { SPECIES } from "../sim/content";
import type { Being, BeingKind } from "../sim/encounters";
import { mix32 } from "../sim/variety";

const hashStr = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
/** a small deterministic stream from a key */
export function keyRng(key: string, salt = 0): () => number {
  let x = mix32(hashStr(key), salt) || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/** a name in the people's own sound (their voice table in species.json) */
export function folkName(species: string, key: string, sex: number): string {
  const v = SPECIES[species]?.voice ?? SPECIES.HUMAN.voice;
  const r = keyRng(key, 77);
  const p = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  const n = 1 + Math.floor(r() * 2.2);
  let s = "";
  for (let i = 0; i < n; i++) s += p(v.onsets) + p(v.vowels) + (i === n - 1 || r() < 0.3 ? p(v.codas) : "");
  if (sex === 0 && r() < 0.5 && /[^aeiouy]$/.test(s)) s += p(["a", "e", "i", "wyn", "eth"]);
  if (s.length < 3) s += p(v.vowels) + p(v.codas);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const ROLE_WORDS: Record<string, string[]> = {
  villager: ["farmer", "weaver", "potter", "goatherd", "baker", "cooper", "fishwife", "carter", "midwife", "brewer", "tanner", "chandler"],
  worker: ["woodcutter", "miner", "mason", "smith", "ploughman", "thatcher", "quarrier", "charcoal-burner"],
  soldier: ["spearman", "archer", "sentry", "shieldbearer", "scout", "sergeant"],
  trader: ["pedlar", "merchant", "tinker", "salt-trader"],
  priest: ["priest", "acolyte", "hermit", "shrine-keeper"],
  hunter: ["hunter", "trapper", "fowler"],
  child: ["child", "urchin", "lad", "lass"],
  elder: ["elder", "grandmother", "old soldier", "greybeard"],
};

export interface Needs { hunger: number; fatigue: number; fear: number; social: number; greed: number; grief: number; mood: number; health: number; hurt: number }
export interface Mind { being: Being; needs: Needs; mem: Map<string, { rel: number; met: number; last: number }> }

/** the minds of everyone seen this session, kept when they walk out of view */
const MINDS = new Map<string, Mind>();
export function forget(): void {
  MINDS.clear();
}

/** Make (or recall) the mind behind a unit. */
export function mindOf(key: string, make: () => Omit<Being, "hunger" | "fatigue" | "fear" | "social" | "greed" | "grief" | "mood" | "health" | "hurt">): Mind {
  let m = MINDS.get(key);
  if (m) return m;
  const r = keyRng(key, 5);
  const base = make();
  const needs: Needs = { hunger: r() * 0.6, fatigue: r() * 0.4, fear: r() * 0.2, social: r() * 0.7, greed: r() * 0.6, grief: r() < 0.05 ? 0.6 : 0, mood: r() * 0.8 - 0.3, health: 1, hurt: 0 };
  m = { being: { ...base, ...needs }, needs, mem: new Map() };
  MINDS.set(key, m);
  if (MINDS.size > 6000) {
    // forget the longest-unseen strangers
    const it = MINDS.keys();
    for (let i = 0; i < 1000; i++) MINDS.delete(it.next().value as string);
  }
  return m;
}
/** copy the needs into the being before a meeting */
export function refresh(m: Mind): Being {
  Object.assign(m.being, m.needs);
  return m.being;
}

const traitsFrom = (key: string): number[] => {
  const r = keyRng(key, 9);
  return Array.from({ length: 8 }, () => Math.max(0, Math.min(1, 0.5 + (r() + r() + r() - 1.5) * 0.45)));
};

/** a townsperson: role by slot, a name, a trade */
export function personBeing(key: string, species: string, kind: "villager" | "worker" | "soldier", faction: number, faith: number, slot: number): Omit<Being, "hunger" | "fatigue" | "fear" | "social" | "greed" | "grief" | "mood" | "health" | "hurt"> {
  const r = keyRng(key, 3);
  const sex = (r() < 0.5 ? 0 : 1) as 0 | 1;
  const stage = r() < 0.14 ? "young" : r() < 0.14 ? "elder" : "adult";
  let role: string = kind;
  if (kind === "villager") role = stage === "young" ? "child" : slot % 7 === 3 ? "trader" : slot % 11 === 5 ? "priest" : "villager";
  if (kind === "worker") role = slot % 5 === 2 ? "hunter" : "worker";
  const words = ROLE_WORDS[stage === "young" ? "child" : stage === "elder" && kind === "villager" ? "elder" : role] ?? ROLE_WORDS.villager;
  const name = folkName(species, key, sex);
  const sp = SPECIES[species];
  const word = words[Math.floor(r() * words.length)];
  const label = `${name} the ${r() < 0.4 && sp ? sp.name + " " : ""}${word}`;
  const traits = traitsFrom(key);
  if (role === "soldier") traits[0] = Math.max(traits[0], 0.55);
  if (role === "priest") traits[6] = Math.max(traits[6], 0.75);
  return { key, name, label, kind: "person", species, faction, faith, role, sex, stage, traits, power: role === "soldier" ? 1.6 : stage === "young" ? 0.4 : 1, predator: false, danger: role === "soldier" ? 0.25 : 0.05 };
}

export function notableBeing(key: string, n: { name: string; species: string; role: string; faction: number; traits: number[]; married: boolean; sex: number }, faith: number): Omit<Being, "hunger" | "fatigue" | "fear" | "social" | "greed" | "grief" | "mood" | "health" | "hurt"> {
  const title = n.role === "ruler" ? "the ruler" : n.role === "general" ? "the general" : n.role === "rider" ? "the dragonrider" : "the champion";
  return {
    key, name: n.name, label: `${n.name} ${title}`, kind: "person", species: n.species, faction: n.faction, faith, role: n.role === "champion" || n.role === "rider" ? "hero" : n.role === "general" ? "soldier" : "ruler",
    sex: (n.sex ? 1 : 0) as 0 | 1, stage: "adult", traits: n.traits?.length ? n.traits : traitsFrom(key), power: n.role === "ruler" ? 1.2 : 2.5, predator: false, danger: 0.3, spouse: n.married,
  };
}

const PREDATOR_WORDS = /wolf|wyrm|basilisk|manticor|troll|ogre|griffin|roc|kraken|wight|chimera|hydra|lion|bear|spider|serpent|ghoul|harpy|wyvern|cockatrice|shark|giant/i;
export function creatureBeing(key: string, c: { name: string; arch: string; danger: number; legendary: boolean; plan: string }): Omit<Being, "hunger" | "fatigue" | "fear" | "social" | "greed" | "grief" | "mood" | "health" | "hurt"> {
  const traits = traitsFrom(key);
  traits[0] = Math.max(traits[0], 0.4 + c.danger * 0.5);
  const kindWord = c.arch.toLowerCase().replace(/_/g, " ");
  const label = c.name && !c.name.toLowerCase().includes(kindWord) ? `${c.name} the ${kindWord}` : c.name || `a ${kindWord}`;
  return {
    key, name: c.name, label, kind: "creature" as BeingKind, species: c.arch, faction: -1, faith: -1, role: "creature", sex: (keyRng(key)() < 0.5 ? 0 : 1) as 0 | 1, stage: "adult", traits,
    power: 3 + c.danger * 12 * (c.plan === "colossal" ? 2 : 1), predator: c.danger > 0.45 || PREDATOR_WORDS.test(c.arch), danger: c.danger, legendary: c.legendary, atHome: true,
  };
}

export function dragonBeing(key: string, d: { name: string; species: string; age: number; legendary: boolean; rider: number }): Omit<Being, "hunger" | "fatigue" | "fear" | "social" | "greed" | "grief" | "mood" | "health" | "hurt"> {
  const traits = traitsFrom(key);
  traits[0] = Math.max(traits[0], 0.7);
  return {
    key, name: d.name, label: d.name ? `${d.name} the ${d.species.toLowerCase().replace(/_/g, " ")}` : "a dragon", kind: "dragon", species: d.species, faction: -1, faith: -1, role: d.rider >= 0 ? "ridden" : "dragon",
    sex: (keyRng(key)() < 0.5 ? 0 : 1) as 0 | 1, stage: d.age < 30 ? "young" : d.age > 300 ? "elder" : "adult", traits, power: 15 + Math.min(40, d.age / 10), predator: true, danger: 0.9, legendary: d.legendary, tamed: d.rider >= 0, atHome: true,
  };
}

const MOUNT_WORDS: Record<string, string> = { HORSE: "horse", WOLF: "war wolf", ELK: "great elk", LIZARD: "cave lizard", RAM: "mountain ram", MAMMOTH: "mammoth" };
export function beastBeing(key: string, mount: string, faction: number): Omit<Being, "hunger" | "fatigue" | "fear" | "social" | "greed" | "grief" | "mood" | "health" | "hurt"> {
  const traits = traitsFrom(key);
  const word = MOUNT_WORDS[mount] ?? mount.toLowerCase().replace(/_/g, " ");
  const r = keyRng(key, 4);
  const name = ["Ash", "Brindle", "Clover", "Dusk", "Ember", "Fen", "Gale", "Hazel", "Iron", "Juniper", "Kestrel", "Loam", "Moss", "Nettle", "Oak", "Pip", "Quill", "Rook", "Sorrel", "Thistle"][Math.floor(r() * 20)];
  return { key, name, label: `${name} the ${word}`, kind: "beast", species: mount, faction, faith: -1, role: "mount", sex: (r() < 0.5 ? 0 : 1) as 0 | 1, stage: "adult", traits, power: mount === "MAMMOTH" ? 8 : mount === "WOLF" ? 2.5 : 2, predator: mount === "WOLF", danger: mount === "WOLF" ? 0.3 : 0.1, tamed: true };
}

/** biome index → the place words the encounters use (Biome enum order) */
const PLACE = ["coast", "coast", "fields", "forest", "forest", "mountain", "mountain", "mountain", "tundra", "desert", "swamp"];
export function placeOf(biome: number, river: boolean, nearTown: boolean, battle: boolean): string {
  if (battle) return "battlefield";
  if (nearTown) return "town";
  if (river) return "river";
  return PLACE[biome] ?? "wild";
}
/** season from the day of the year: 0 winter, 1 spring, 2 summer, 3 autumn */
export function seasonOf(day: number): number {
  const m = Math.floor(day / 30.42);
  return m < 2 || m === 11 ? 0 : m < 5 ? 1 : m < 8 ? 2 : 3;
}
/** the weather over a tile this week: biome and season set the odds, the tile and week the draw */
export function weatherOf(tile: number, biome: number, day: number, year: number): string {
  const season = seasonOf(day);
  const r = keyRng(`w${(tile >> 4)}:${year}:${Math.floor(day / 4)}`)();
  const cold = biome === 8 || biome === 6;
  const hot = biome === 9 || biome === 7;
  if (season === 0 && (cold || r < 0.25)) return r < 0.55 || cold ? "snow" : "fog";
  if (hot && season === 2 && r < 0.6) return "heat";
  if (r < 0.08) return "storm";
  if (r < (biome === 10 || biome === 1 ? 0.35 : 0.22)) return "rain";
  if (r < 0.3 && (biome === 10 || biome === 0 || biome === 1)) return "fog";
  if (season === 2 && r > 0.85) return "heat";
  return "clear";
}
