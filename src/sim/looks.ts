// Looks (§35.1): turns the sim's gods, people and dragons into Subjects for the design solver. Cosmetic only:
// seeded from ids with hashSeed, never from the sim's random streams. Designs are cached per world.
import type { SimState, Character, Dragon } from "./state";
import type { Creature } from "./systems/creatures";
import creatureData from "../data/creatures.json";
import type { Deity } from "./systems/pantheons";
import { designFor, describeDesign, PLAN_NAMES, type Design, type Plan } from "./design";
import { hashSeed } from "./rng";
import dragonData from "../data/dragons.json";
const DRAGON_ELEMENT: Record<string, string> = Object.fromEntries(dragonData.species.map((x) => [x.id, x.element]));

const cache = new Map<string, Design>();
let cacheSeed = NaN;
function memo(state: SimState, key: string, make: () => Design): Design {
  if (state.setup.seed !== cacheSeed) {
    cache.clear();
    cacheSeed = state.setup.seed;
  }
  let d = cache.get(key);
  if (!d) {
    d = make();
    if (cache.size > 20000) cache.clear();
    cache.set(key, d);
  }
  return d;
}

/** what body a sacred animal gives a god shown as a beast */
const ANIMAL_PLAN: Record<string, { plan: Plan; tags: string[] }> = {};
for (const a of ["crow", "dove", "eagle", "fire-bird", "gull", "hawk", "hen", "heron", "ibis", "magpie", "owl"]) ANIMAL_PLAN[a] = { plan: "avian", tags: ["avian"] };
for (const a of ["barley-snake", "serpent", "seaworm", "salamander"]) ANIMAL_PLAN[a] = { plan: "serpent", tags: ["serpent"] };
for (const a of ["whale", "ship"]) ANIMAL_PLAN[a] = { plan: "aquatic", tags: ["aquatic", "SEA"] };
for (const a of ["fly", "moth"]) ANIMAL_PLAN[a] = { plan: "insectile", tags: ["insectile"] };
ANIMAL_PLAN.dragon = { plan: "drake", tags: ["DRAGON"] };
const FIERCE_ANIMALS = new Set(["boar", "bull", "wolf", "hound", "jackal", "red ox", "white bull", "dragon", "hawk", "eagle"]);
const GENTLE_ANIMALS = new Set(["dove", "hen", "sow", "goat", "stag", "tortoise", "cat", "heron", "ibis"]);

export function godDesign(state: SimState, g: Deity): Design {
  return memo(state, `g${g.id}`, () => {
    const tags = [...g.domains, "god"];
    if (FIERCE_ANIMALS.has(g.animal)) tags.push("fierce");
    if (GENTLE_ANIMALS.has(g.animal)) tags.push("gentle");
    if (g.tier >= 3) tags.push("noble");
    let plan: Plan | undefined;
    const ap = ANIMAL_PLAN[g.animal] ?? { plan: "quadruped" as Plan, tags: ["quadruped", "beast"] };
    switch (g.form) {
      case "human":
        plan = "biped";
        break;
      case "animal-headed":
        plan = "biped";
        tags.push("beast", ...ap.tags.filter((t) => t !== "quadruped"));
        break;
      case "beast":
        plan = ap.plan;
        tags.push(...ap.tags);
        break;
      case "dragon":
        plan = "drake";
        tags.push("DRAGON");
        break;
      case "elemental":
        plan = hashSeed("gform", g.id) % 3 === 0 ? "colossal" : "amorphous";
        tags.push("eerie");
        break;
      case "abstract":
        plan = hashSeed("gform", g.id) % 2 ? "many_limbed" : "amorphous";
        tags.push("eerie");
        break;
    }
    // a god born of another (a daughter god, a dragon made god) looks like its source
    const src = g.source.split("_");
    let parent: Design | undefined;
    if (src[0] === "dragon" && state.dragons[Number(src[1])]) parent = dragonDesign(state, state.dragons[Number(src[1])]);
    return designFor({ kind: "god", seed: g.id, plan, tags, parent, grandeur: Math.min(1, g.tier / 4) });
  });
}

export function personDesign(state: SimState, c: Character, depth = 0): Design {
  return memo(state, `c${c.id}`, () => {
    const tags: string[] = c.species === "HALF_ELF" ? ["ELF", "HUMAN"] : c.species === "ORC_MAN" ? ["ORC", "HUMAN"] : [c.species];
    if (c.traits[0] > 0.7) tags.push("fierce");
    if (c.traits[7] > 0.7) tags.push("gentle");
    if (c.role === "ruler" || c.titles.length > 1) tags.push("noble");
    // a child takes after a parent (looked up only a few generations deep)
    const pid = c.sex ? c.father : c.mother;
    const p = depth < 3 && pid >= 0 ? state.characters[pid] : undefined;
    return designFor({ kind: "person", seed: c.id, plan: "biped", tags, parent: p ? personDesign(state, p, depth + 1) : undefined });
  });
}

const DRAGON_TAGS: Record<string, string[]> = {
  FIRE: ["FIRE", "fierce"], FROST: ["tundra", "SKY"], LIGHT: ["SUN", "noble"], ASH: ["DEATH", "mountain"], STORM: ["SKY", "WAR"], WIND: ["desert"], EARTH: ["swamp", "serpent"],
};
export function dragonDesign(state: SimState, d: Dragon, depth = 0): Design {
  return memo(state, `d${d.id}`, () => {
    const element = DRAGON_ELEMENT[d.species] ?? "";
    const tags = [...(DRAGON_TAGS[element] ?? []), "DRAGON", "beast"];
    if (d.personality === "Wrathful") tags.push("fierce");
    const m = depth < 3 && d.mother >= 0 ? state.dragons[d.mother] : undefined;
    return designFor({ kind: "dragon", seed: d.id, plan: "drake", tags, parent: m ? dragonDesign(state, m, depth + 1) : undefined, grandeur: d.legendary ? 1 : 0.4 });
  });
}

/** a short line for a card: "Two-legged: a heavy brow; deep-set eyes; …" */
export function lookLine(d: Design, max = 6): string {
  const s = describeDesign(d, max);
  const plan = PLAN_NAMES[d.plan];
  return `${plan[0].toUpperCase()}${plan.slice(1)}${s ? ": " + s : ""}`;
}

const ARCH: Record<string, { plan: string; tags: string[]; danger: number }> = Object.fromEntries(creatureData.archetypes.map((a) => [a.id, a]));
export function creatureDesign(state: SimState, c: Creature, depth = 0): Design {
  return memo(state, `m${c.id}`, () => {
    const a = ARCH[c.arch];
    const parent = depth < 3 && c.parent >= 0 ? (state.ext.creatures as { list: Creature[] } | undefined)?.list[c.parent] : undefined;
    return designFor({
      kind: a && (a.tags.includes("beast") && !a.tags.includes("eerie")) ? "beast" : "creature", seed: c.id, plan: (a?.plan ?? "quadruped") as Plan, tags: a?.tags ?? [],
      parent: parent ? creatureDesign(state, parent, depth + 1) : undefined, grandeur: c.legendary ? 1 : a?.danger ?? 0.5,
    });
  });
}
