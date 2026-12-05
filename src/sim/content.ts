// Content registry: everything data-driven lives in src/data/*.json (§30 mod support).
// Mods can later merge overrides into these tables before a run starts.
import speciesData from "../data/species.json";
import techData from "../data/techs.json";
import { Resource } from "./types";
import type { SpeciesId } from "./state";

export interface SpeciesDef {
  id: SpeciesId;
  name: string;
  plural: string;
  r: number;
  lifespan: [number, number];
  maturity: number;
  fertileUntil: number;
  generation: number;
  plagueResist: number;
  diffusion: number;
  research: number;
  traits: number[];
  traitSpread: number;
  biomeAffinity: number[];
  underground: number;
  voice: { onsets: string[]; vowels: string[]; codas: string[]; placeSuffixes: string[]; houseStyle: string };
}

export interface TechDef {
  id: string;
  name: string;
  era: number;
  prereqs: string[];
  cost: number;
  maint: number;
  res: string[];
  line: string;
  food?: number;
  military?: number;
  defense?: number;
  research?: number;
  archive?: number;
  dragonDefense?: number;
  seaworm?: number;
  optional?: boolean;
  /** derived */
  index: number;
  prereqIdx: number[];
  resMask: number;
}

export const SPECIES: Record<SpeciesId, SpeciesDef> = Object.fromEntries(
  (speciesData.species as unknown as SpeciesDef[]).map((s) => [s.id, s]),
) as Record<SpeciesId, SpeciesDef>;
export const SPECIES_IDS = Object.keys(SPECIES) as SpeciesId[];

export const TECHS: TechDef[] = (techData.techs as unknown as TechDef[]).map((t, index) => ({ ...t, index, prereqIdx: [], resMask: 0 }));
export const TECH_INDEX: Record<string, number> = Object.fromEntries(TECHS.map((t) => [t.id, t.index]));
for (const t of TECHS) {
  t.prereqIdx = t.prereqs.map((p) => TECH_INDEX[p]);
  t.resMask = t.res.reduce((m, r) => m | (Resource as unknown as Record<string, number>)[r], 0);
}
export const TECH_COUNT = TECHS.length;
export const tech = (id: string) => TECHS[TECH_INDEX[id]];

/** Species research bonuses by tech line (§9.4 race research profiles). */
export const LINE_BONUS: Record<SpeciesId, Record<string, number>> = {
  HUMAN: {},
  ELF: { lore: 2.0, sea: 1.3, steam: 0.5, powder: 0.7 },
  DWARF: { metal: 2.0, powder: 2.0, steam: 2.0, build: 1.5, lore: 0.8 },
  ORC: { war: 1.5, lore: 0.5, metal: 1.1 },
  GOBLIN: { powder: 1.5, war: 1.3, build: 1.2, lore: 0.7 },
};

/** Tunable global constants (§17 balance). Kept in one place for the batch tuner. */
export const TUNING = {
  /** people per land tile at food multiplier 1, before biome and fertility */
  KBASE: 260,
  RESEARCH_SCALE: 0.16,
  MAINT_FAIL_YEARS: 10,
  NOTABLE_CAP: 6000,
  COLONY_PRESSURE: 0.78,
  GIFT_CHANCE: 1 / 500000,
};
