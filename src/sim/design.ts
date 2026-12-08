// The living design system (§35.1): one way to give every living thing its look. A subject (a person, a beast,
// a mythical creature, a god, a dragon) is matched to a body plan, then one part is chosen for each slot from
// the anatomy catalog (data/anatomy.json): a family that fits its kind, domains, land, people and mood, and a
// variant on four axes (size, detail, material, mark). Children inherit most of their parents' parts. Designs
// are cosmetic and seeded by the subject's id, so they never touch the sim's random streams.
import { shift } from "./variety";
import data from "../data/anatomy.json";
import { Rng, hashSeed } from "./rng";

export type Plan = keyof typeof data.plans;
export type Slot = keyof typeof data.slots;
interface Family {
  id: string;
  name: string;
  shape: string;
  tags: string[];
  plans?: string[];
}
const SLOTS = data.slots as unknown as Record<Slot, Family[]>;
const PLANS = data.plans as Record<Plan, { needs: Slot[]; may: Slot[] }>;
const AXES = data.axes as { size: string[]; detail: string[]; material: string[]; mark: string[] };
export const SLOT_ORDER: Slot[] = ["head", "eyes", "horns", "mouth", "hair", "torso", "arms", "legs", "wings", "tail", "hide", "markings", "aura", "adornment", "special"];
/** how many designs each slot holds (families × the four axes) */
export const DESIGNS_PER_SLOT: Record<Slot, number> = Object.fromEntries(
  SLOT_ORDER.map((s) => [s, SLOTS[s].length * AXES.size.length * AXES.detail.length * AXES.material.length * AXES.mark.length]),
) as Record<Slot, number>;

export type SubjectKind = "person" | "beast" | "creature" | "god" | "dragon";
export interface Subject {
  kind: SubjectKind;
  /** stable seed (the id, hashed with its kind) */
  seed: number;
  plan?: Plan;
  /** tags to match: species (HUMAN, ELF…), god domains (FIRE, SEA…), biomes (forest, sea…), moods (fierce, eerie…) */
  tags: string[];
  /** a parent's design: most parts are inherited */
  parent?: Design;
  /** 0..1 how grand: tier for gods, legend for creatures */
  grandeur?: number;
}
export interface Part {
  slot: Slot;
  family: string;
  name: string;
  shape: string;
  size: number;
  detail: number;
  material: number;
  mark: number;
  /** its number in the slot's catalog (0 .. DESIGNS_PER_SLOT-1) */
  index: number;
}
export interface Design {
  kind: SubjectKind;
  plan: Plan;
  parts: Partial<Record<Slot, Part>>;
  /** colours (hex) for drawing */
  palette: { base: string; accent: string; glow: string };
}

const MATERIAL_BY_TAG: Record<string, number[]> = {
  FIRE: [8, 5], SEA: [7], HARVEST: [6], SUN: [4], DEATH: [2, 5], SKY: [9, 2], FORGE: [1, 3], WAR: [8, 3], MAGIC: [9, 4],
  TRADE: [4], DRAGON: [8, 3], forest: [6], swamp: [6, 3], desert: [1, 4], tundra: [2, 9], underground: [3, 2], mountain: [3, 9],
};
/** tags that name a kind of body: a family with one fits only a subject that has it */
const FORM_TAGS = new Set(["person", "god", "beast", "insectile", "serpent", "avian", "aquatic", "colossal", "quadruped"]);
const NATURAL = [0, 2, 3, 5];
const COLORED_SLOTS = new Set(["hide", "hair", "horns", "eyes", "aura", "wings", "markings"]);
const COLORS = ["#a88a6a", "#b98a4a", "#d8d0c0", "#3a3330", "#d8b048", "#8a8580", "#5f8a4a", "#3f7f9f", "#9a2f2a", "#b8c0c8", "#6a4a30", "#c09040", "#5a6470", "#9a4a2a", "#3a5030", "#ece4d4", "#2a2a2c", "#4a8a6a", "#d89a3a", "#7a5a9a", "#6a7480", "#d8c8a0", "#141416", "#e8e4dc", "#2a8a5a", "#2a4a9a", "#a0203a", "#e8dcc0", "#5a7a9a", "#d8a08a"];
const GLOWS: Record<string, string> = { FIRE: "#ff8a3a", SEA: "#6fd3ff", SUN: "#ffe27a", DEATH: "#b8ffcf", MAGIC: "#c58cff", SKY: "#cfe6ff", HARVEST: "#b6ff8a", WAR: "#ff5a4a" };

// mortals look like mortals: a part fits a person only if it is made for people or their own kind, and never
// one of a god, a ghost or a beast; ears stand where horns would
const NOT_MORTAL = new Set(["eerie", "DEATH", "god", "beast", "insectile", "serpent", "avian", "aquatic", "colossal", "SEA", "FIRE", "MAGIC", "DRAGON", "SKY", "underground", "SUN", "HARVEST", "forest", "TRADE"]);
const MORTAL = new Set(["person", "gentle", "noble", "fierce", "WAR"]);
const SPECIES_TAGS = new Set(["HUMAN", "ELF", "DWARF", "ORC", "GOBLIN"]);
const PERSON_MARKS = [1, 1, 4];
function fitsPerson(slot: Slot, f: Family, tags: Set<string>): boolean {
  if (f.id === "none") return slot !== "horns";
  const own = f.tags.some((t) => SPECIES_TAGS.has(t) && tags.has(t));
  if (slot === "horns") return own || (f.id === "round_ears" && ![...SPECIES_TAGS].some((t) => tags.has(t) && t !== "HUMAN" && t !== "DWARF"));
  if (f.tags.some((t) => SPECIES_TAGS.has(t)) && !own) return false;
  if (own) return true;
  return f.tags.some((t) => MORTAL.has(t)) && !f.tags.some((t) => NOT_MORTAL.has(t));
}
// a dragon is a dragon: no lips, smiles, ears, beaks, fins or feelers
const NOT_DRAGON = new Set(["person", "gentle", "TRADE", "avian", "aquatic", "insectile", "noble", "HUMAN", "ELF", "DWARF", "ORC", "GOBLIN", "plains", "SEA", "HARVEST", "ANCESTOR", "god"]);
const DRAGONISH = new Set(["DRAGON", "serpent", "fierce", "FIRE"]);
function fitsDragon(slot: Slot, f: Family): boolean {
  if (f.id === "none") return true;
  if (f.tags.some((t) => NOT_DRAGON.has(t))) return false;
  if (slot === "head" || slot === "mouth" || slot === "eyes" || slot === "hide" || slot === "legs" || slot === "arms") return f.tags.some((t) => DRAGONISH.has(t)) || (slot === "legs" && f.id === "four");
  return true;
}

const shiftHex = (h: string, dh: number, ds: number, dl: number) => "#" + shift(parseInt(h.slice(1), 16), dh, ds, dl).toString(16).padStart(6, "0");

/** The coherence solver: assemble a design that fits the subject. */
export function designFor(s: Subject): Design {
  const rng = new Rng(hashSeed("design", s.kind, s.seed));
  const tags = new Set([...s.tags, s.kind]);
  const plan = s.plan ?? choosePlan(rng, s, tags);
  tags.add(plan);
  // gods may look like the people who made them
  if (s.kind === "god" && (plan === "biped" || plan === "many_limbed" || plan === "colossal")) tags.add("person");
  if (plan === "drake") tags.add("DRAGON");
  if (plan === "insectile") tags.add("insectile");
  const spec = PLANS[plan];
  const parts: Partial<Record<Slot, Part>> = {};
  const grand = s.grandeur ?? (s.kind === "god" ? 0.6 : s.kind === "creature" ? 0.4 : 0);
  // optional slots: people rarely have wings or auras; gods and creatures often do
  const mayChance = s.kind === "person" ? 0.0 : s.kind === "beast" ? 0.2 : 0.35 + grand * 0.4;
  for (const slot of SLOT_ORDER) {
    const needed = spec.needs.includes(slot);
    const may = spec.may.includes(slot);
    if (!needed && !(may && rng.chance(mayChance))) continue;
    const inherited = s.parent?.parts[slot];
    if (inherited && rng.chance(0.6)) {
      parts[slot] = { ...inherited };
      continue;
    }
    parts[slot] = pickPart(rng, slot, plan, tags, needed, s.kind, grand);
  }
  // coherence: a body without legs has no talons; a body of flame has a glow
  if (parts.legs?.family === "none" && parts.tail?.family === "none") parts.tail = pickPart(rng, "tail", plan, new Set([...tags, "serpent"]), true, s.kind, grand);
  if (s.kind === "person") {
    for (const sl of ["wings", "tail", "aura", "special"] as Slot[]) delete parts[sl];
  }
  const mat = parts.hide?.material ?? 0;
  const glowTag = [...tags].find((t) => GLOWS[t]);
  // each design's own tint round its material (§38.2): hue, depth and sheen drawn last, so the parts above are unchanged
  const tint = new Rng(hashSeed("design-tint", s.kind, s.seed));
  const base = shiftHex(COLORS[mat] ?? COLORS[0], (tint.next() - 0.5) * 50, (tint.next() - 0.5) * 0.25, (tint.next() - 0.5) * 0.2);
  const accent = shiftHex(COLORS[(mat + 4 + tint.int(0, 25)) % COLORS.length], (tint.next() - 0.5) * 60, 0, (tint.next() - 0.5) * 0.2);
  return {
    kind: s.kind, plan, parts,
    palette: { base, accent, glow: glowTag ? shiftHex(GLOWS[glowTag], (tint.next() - 0.5) * 30, 0, 0) : "#ffe9b0" },
  };
}

function choosePlan(rng: Rng, s: Subject, tags: Set<string>): Plan {
  if (s.kind === "person") return "biped";
  if (s.kind === "dragon") return "drake";
  const w: [Plan, number][] = [
    ["biped", s.kind === "god" ? 6 : 1.5], ["quadruped", s.kind === "beast" ? 6 : 2], ["serpent", tags.has("serpent") || tags.has("SEA") ? 3 : 1],
    ["avian", tags.has("SKY") || tags.has("avian") ? 4 : 0.8], ["drake", tags.has("DRAGON") || tags.has("FIRE") ? 3 : 0.5], ["aquatic", tags.has("SEA") || tags.has("sea") ? 5 : 0.2],
    ["insectile", tags.has("underground") || tags.has("insectile") ? 3 : 0.4], ["many_limbed", s.kind === "god" ? 1.5 : 0.4], ["amorphous", tags.has("eerie") || tags.has("DEATH") ? 1.2 : 0.2],
    ["colossal", (s.grandeur ?? 0) > 0.7 ? 2 : 0.3],
  ];
  return rng.weighted(w.map((x) => x[0]), w.map((x) => x[1]));
}

function pickPart(rng: Rng, slot: Slot, plan: Plan, tags: Set<string>, needed: boolean, kind: SubjectKind, grand: number): Part {
  const fams = SLOTS[slot];
  const w = fams.map((f) => {
    if (f.id === "none") {
      // a needed slot is rarely empty; plans that forbid a part make "none" certain
      if (f.plans?.includes(plan)) return 50;
      return needed ? (slot === "horns" || slot === "hair" || slot === "markings" || slot === "adornment" ? 3 : 0.05) : 0.3;
    }
    if (f.plans && !f.plans.includes(plan)) return 0;
    if (kind === "person" && !fitsPerson(slot, f, tags)) return 0;
    if (kind === "dragon" && !fitsDragon(slot, f)) return 0;
    // a family made for another kind of body (wings for birds, fins for fish) fits only when the subject is one
    if (f.tags.some((t) => FORM_TAGS.has(t) && !tags.has(t) && !(t === plan))) return 0.004;
    let v = 0.08;
    for (const t of f.tags) if (tags.has(t)) v += 3;
    if (kind === "person" && f.tags.includes("god")) v *= 0.05;
    if (kind === "person" && (f.tags.includes("eerie") || f.tags.includes("insectile"))) v *= 0.1;
    if (kind === "beast" && f.tags.includes("god")) v *= 0.1;
    return v;
  });
  const fam = w.some((x) => x > 0) ? rng.weighted(fams, w) : fams[0];
  const famIndex = fams.indexOf(fam);
  const big = kind === "god" || kind === "dragon" ? 1 + Math.round(grand * 2) : 0;
  const size = kind === "person" ? 2 : Math.max(0, Math.min(AXES.size.length - 1, 2 + big + rng.int(-1, 1)));
  const detail = rng.int(0, AXES.detail.length - 1);
  const pref = [...tags].flatMap((t) => MATERIAL_BY_TAG[t] ?? []);
  const material = kind === "person" ? rng.pick(NATURAL) : pref.length && rng.chance(0.7) ? rng.pick(pref) : rng.int(0, AXES.material.length - 1);
  const mark = rng.chance(kind === "person" ? 0.88 : 0.5) ? 0 : kind === "person" ? rng.pick(PERSON_MARKS) : rng.int(1, AXES.mark.length - 1);
  const index = (((famIndex * AXES.size.length + size) * AXES.detail.length + detail) * AXES.material.length + material) * AXES.mark.length + mark;
  return { slot, family: fam.id, name: fam.name, shape: fam.shape, size, detail, material, mark, index };
}

/** A design in words: "a long-snouted head (great, ridged, gilded), slit-pupilled eyes, …". */
export function describeDesign(d: Design, max = 7): string {
  const words: string[] = [];
  for (const slot of SLOT_ORDER) {
    const p = d.parts[slot];
    if (!p || p.family === "none") continue;
    const adj = [AXES.size[p.size] === "plain" || d.kind === "person" ? "" : AXES.size[p.size], COLORED_SLOTS.has(slot) ? AXES.material[p.material] : ""].filter(Boolean).join(" ");
    const name = adj ? p.name.replace(/^an? /, "") : p.name;
    words.push(`${adj ? adj + " " : ""}${name}${p.mark ? `, ${AXES.mark[p.mark]}` : ""}`);
    if (words.length >= max) break;
  }
  return words.join("; ");
}
export const PLAN_NAMES: Record<Plan, string> = {
  biped: "two-legged", quadruped: "four-legged", serpent: "serpent", avian: "winged, bird-like", drake: "drake", aquatic: "creature of the water",
  insectile: "many-legged, insect-like", many_limbed: "many-limbed", amorphous: "shapeless", colossal: "colossal",
};
