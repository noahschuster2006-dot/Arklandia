// Content registry: everything data-driven lives in src/data/*.json (§30 mod support).
// Mods can later merge overrides into these tables before a run starts.
import speciesData from "../data/species.json";
import techData from "../data/techs.json";
import variantData from "../data/variants.json";
import { Resource } from "./types";
import type { SpeciesId } from "./state";

export interface SpeciesDef {
  id: SpeciesId;
  name: string;
  plural: string;
  /** map colour for the "Peoples" realm colouring */
  color: string;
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
  voice: { onsets: string[]; vowels: string[]; codas: string[]; placeSuffixes: string[]; houseStyle: string; houseTails?: string[] };
  /** research multiplier by tech line (§9.4 race research profiles) */
  lineBonus: Record<string, number>;
  /** fracture-rate multiplier (F5 goblin brakes, orc fracture, Orc-Man empires) */
  fractureMul: number;
  /** plague lethality multiplier (F5: goblin density) */
  plagueMul: number;
  /** carrying-capacity multiplier (people per hex), the main race-balance dial (§17, A8) */
  density?: number;
  /** yearly relation penalty between realms of this same species (warren feuds) */
  kinFeud: number;
  /** renamed governments, e.g. Kingdom → Horde */
  govNames: Record<string, string>;
  /** size range of a native tribe at the start [min,max] */
  nativeTribe: [number, number];
  craftMedium?: { needs: string; medium: string };
  oralMedium?: string;
  archetypes: { name: string; doctrine: string; biomes: string[] }[];
  factionForms: string[];
  tribeForms: string[];
  /** hybrids (§9.6): born of calm contact between two parent peoples */
  hybrid?: { parents: [SpeciesId, SpeciesId]; calmYears: number };
  /** one of the 100 possible peoples a world may draw (§39); the classic seven leave it out */
  pool?: boolean;
  /** the archetype it grew from, shown in the setup screen and Codex */
  inspiration?: string;
  /** first gods its tribes worship, and their WORSHIP / SLAY / INDIFFERENT lean toward dragons */
  gods?: string[];
  faithBias?: [number, number, number];
  /** musical modes of its themes, favoured heraldic charges, the arts its tribes start with */
  music?: string[];
  charges?: string[];
  nativeTech?: string[];
  /** the paper and ink of its maps ("As they see it") */
  mapStyle?: { paper: string; ink: string; label: string };
  /** its own Wreck: what kind of homeland fell, why, and what faith and book it carried */
  wreck?: { homelandKind: string; why: string; faith: string; scripture: string };
  /** how it is drawn: height, skin ramp, body features (§39.3) */
  look?: RaceLook;
}
export interface RaceLook {
  height: number;
  skin: string[];
  features: string[];
  ears: number;
  beard: "none" | "male" | "all";
}

export interface VariantEffects {
  r?: number;
  military?: number;
  plagueResist?: number;
  research?: Record<string, number>;
  seawormImmune?: boolean;
  forge?: number;
  beastTamer?: boolean;
  fracture?: number;
  dragonDefense?: number;
  noIndustry?: boolean;
  traits?: Record<string, number>;
}
export interface VariantDef {
  id: string;
  species: SpeciesId;
  name: string;
  /** singular, e.g. "High Elf" */
  one: string;
  condition: string;
  generations: number;
  effects: VariantEffects;
}
export const VARIANTS: Record<string, VariantDef> = Object.fromEntries(
  (variantData.variants as unknown as VariantDef[]).map((v) => [v.id, v]),
);
export const variantsOf = (sp: SpeciesId) => Object.values(VARIANTS).filter((v) => v.species === sp);
export const HYBRIDS = () => Object.values(SPECIES).filter((s) => s.hybrid);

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
/** the classic peoples (always available) and the pool of possible peoples a world draws from (§39) */
export const CLASSIC_PEOPLES = SPECIES_IDS.filter((s) => !SPECIES[s].hybrid && !SPECIES[s].pool);
export const POOL_PEOPLES = SPECIES_IDS.filter((s) => SPECIES[s].pool);
const NO_FEATURES: ReadonlySet<string> = new Set();
const FEATURE_SETS = new Map<string, ReadonlySet<string>>();
/** a people's body features (horns, beak, fur, wings…), empty for the classic peoples */
export function featuresOf(sp: string): ReadonlySet<string> {
  let f = FEATURE_SETS.get(sp);
  if (!f) FEATURE_SETS.set(sp, (f = SPECIES[sp]?.look ? new Set(SPECIES[sp].look!.features) : NO_FEATURES));
  return f;
}
/** the plural name of any people, falling back to the id */
export const peopleName = (sp: string) => SPECIES[sp]?.plural ?? sp;

export const TECHS: TechDef[] = (techData.techs as unknown as TechDef[]).map((t, index) => ({ ...t, index, prereqIdx: [], resMask: 0 }));
export const TECH_INDEX: Record<string, number> = Object.fromEntries(TECHS.map((t) => [t.id, t.index]));
for (const t of TECHS) {
  t.prereqIdx = t.prereqs.map((p) => TECH_INDEX[p]);
  t.resMask = t.res.reduce((m, r) => m | (Resource as unknown as Record<string, number>)[r], 0);
}
export const TECH_COUNT = TECHS.length;
export const tech = (id: string) => TECHS[TECH_INDEX[id]];

/** Species research bonuses by tech line (§9.4 race research profiles), from species.json. */
export const LINE_BONUS: Record<SpeciesId, Record<string, number>> = Object.fromEntries(
  Object.values(SPECIES).map((s) => [s.id, s.lineBonus ?? {}]),
) as Record<SpeciesId, Record<string, number>>;

/** Tunable global constants (§17 balance). Kept in one place for the batch tuner. */
export const TUNING = {
  /** people per land tile at food multiplier 1, before biome and fertility */
  KBASE: 130,
  RESEARCH_SCALE: 0.11,
  MAINT_FAIL_YEARS: 10,
  NOTABLE_CAP: 6000,
  COLONY_PRESSURE: 0.78,
  GIFT_CHANCE: 1 / 500000,
};
