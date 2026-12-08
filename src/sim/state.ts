// Simulation state (GAME_DESIGN.md §16). Plain data only (no classes), so it can be cloned for
// snapshots/rewind and posted between the worker and the UI.
import type { World } from "./types";

/** a people's id: the seven classic peoples, or any race of species.json (§9.5, §39) */
export type SpeciesId = string;

/** Trait indices (§8.2). */
export const T = {
  COURAGE: 0,
  CUNNING: 1,
  ANIMAL: 2,
  CURIOSITY: 3,
  AMBITION: 4,
  LEADERSHIP: 5,
  PIETY: 6,
  EMPATHY: 7,
} as const;
export const TRAIT_NAMES = ["Courage", "Cunning", "Animal affinity", "Curiosity", "Ambition", "Leadership", "Piety", "Empathy"];
export type Traits = number[]; // length 8, each 0..1

export type Medium = "ORAL" | "TALLY" | "CLAY" | "RUNE" | "SCROLL" | "PRINT" | "ELVEN";
export type RecordKind = "TECH" | "CALENDAR" | "SCRIPTURE" | "HISTORY" | "CODEX";

export interface KRecord {
  kind: RecordKind;
  /** tech id, chain id (calendar), faith id, element (codex)… */
  subject: string;
  medium: Medium;
  /** 0..1; unreadable below 0.25 */
  integrity: number;
  created: number;
  copied: number;
  /** For calendars: the believed period/phase (may be garbled). */
  period?: number;
  phase?: number;
}

export interface PopGroup {
  species: SpeciesId;
  variant: string;
  culture: number;
  count: number;
  traits: Traits;
  /** 0 surface, 1..3 underground layers */
  layer: number;
  /** generations spent in variant-qualifying conditions (§6.4) */
  exposure: Record<string, number>;
}

export interface Settlement {
  id: number;
  name: string;
  nameHistory: { name: string; year: number }[];
  tile: number;
  founded: number;
  faction: number;
  culture: number;
  pops: PopGroup[];
  /** stored food, in years of consumption */
  food: number;
  wealth: number;
  /** fortification level 0..5 */
  walls: number;
  buildings: string[];
  records: KRecord[];
  catchment: number[];
  K: number;
  alive: boolean;
  fell: number;
  fellCause: string;
  peakPop: number;
  /** times buildings were burned by dragons (§20 F8) */
  burned: number;
  dragonDeaths: number;
  founderChar: number;
  /** years since a Burning Flight was recorded, per chain id → list of observed years */
  flightObservations: Record<number, number[]>;
  /** chain ids whose calendar this settlement knows */
  calendars: number[];
  tension: number;
  plague: number;
  holySite: number;
}

export interface TechState {
  /** 1 = practised */
  known: number[];
  /** years the maintenance requirement has failed */
  failYears: number[];
  /** years of salvaged tools left (keeps a tech alive without maintenance) */
  toolStock: number[];
  /** research progress per tech */
  progress: number[];
  /** -1 or a tech index */
  target: number;
  /** ever practised (for "lost" vs "never known") */
  everKnown: number[];
}

export interface Faction {
  id: number;
  name: string;
  culture: number;
  species: SpeciesId;
  capital: number;
  ruler: number;
  rulingHouse: number;
  government: string;
  founded: number;
  alive: boolean;
  fell: number;
  color: number;
  tech: TechState;
  relations: Record<number, number>;
  wars: number[];
  /** parent faction for breakaways */
  parent: number;
  pop: number;
  stability: number;
  militaryStrength: number;
  dynasties: { house: number; from: number }[];
  isHomeland: boolean;
  faith: number;
  dragonScale: number;
  dragonBone: number;
}

export interface Culture {
  id: number;
  name: string;
  species: SpeciesId;
  parent: number;
  founded: number;
  /** phoneme sets (mutated by name drift) */
  voice: { onsets: string[]; vowels: string[]; codas: string[]; placeSuffixes: string[]; houseStyle: string; houseTails?: string[] };
  soundChanges: number;
  archetype: string;
  doctrine: string;
  /** years without contact with the parent culture network */
  isolation: number;
  pantheon: number;
  /** birth-rate multiplier set by a start mode (Elder Age elves) */
  rMul?: number;
  /** the faith this culture carries by default (-1 none yet) */
  faith: number;
  /** sound changes it has undergone, in order (§26) */
  rules?: string[];
}

// ---- Faith (§12.1) --------------------------------------------------------------------------
export type DragonStance = "WORSHIP" | "SLAY" | "INDIFFERENT";
/** "" = the question has not yet arisen */
export type FlightStance = "" | "SACRILEGE" | "DUTY" | "DIVINE_RIGHT";

export interface Faith {
  id: number;
  name: string;
  founded: number;
  /** culture it was born in */
  culture: number;
  /** faith it split from (-1 none) */
  parent: number;
  /** what split it ("" for a founding faith) */
  cause: string;
  /** record subject of its scripture ("" for unwritten faiths) */
  scripture: string;
  dragonStance: DragonStance;
  flightStance: FlightStance;
  /** settlement id of its holy city */
  holySite: number;
  founder: number;
  alive: boolean;
  died: number;
  /** number of realms following it (refreshed by the faith system) */
  realms: number;
  /** people following it (refreshed) */
  followers: number;
  peakFollowers: number;
  color: number;
}

export interface Character {
  id: number;
  name: string;
  house: number;
  species: SpeciesId;
  variant: string;
  culture: number;
  sex: 0 | 1; // 0 female, 1 male
  born: number;
  died: number; // -1 alive
  deathCause: string;
  father: number;
  mother: number;
  spouse: number;
  children: number[];
  traits: Traits;
  role: string;
  settlement: number;
  faction: number;
  titles: string[];
  deeds: number[];
  /** bit flags, see CF */
  flags: number;
  element: string;
  magicRank: number;
  dragon: number;
  questKind: string;
  questTarget: number;
  /** god id for demigods / divine favour */
  patronGod: number;
}

export const CF = {
  CHAMPION: 1,
  PROPHET: 2,
  SAINT: 4,
  GIFTED: 8,
  LEARNED_MAGE: 16,
  RIDER: 32,
  CURSED: 64,
  BLESSED: 128,
  FOUNDER: 256,
  DEMIGOD: 512,
  WATCHED: 1024,
  HIDDEN_GIFT: 2048,
  AVATAR: 4096,
} as const;

export interface House {
  id: number;
  name: string;
  founder: number;
  founded: number;
  isFounding: boolean;
  seat: number;
  members: number[];
  living: number;
  extinct: number; // -1 if alive
  isBloodline: boolean;
  culture: number;
  species: SpeciesId;
  deeds: number[];
  blessed: number;
  cursed: number;
  /** house this one branched from (cadet branch), -1 if none */
  parentHouse?: number;
  /** earlier names, before name drift (§26) */
  oldNames?: string[];
}

export interface ChronicleEntry {
  id: number;
  year: number;
  type: string;
  /** 1..5 (§20 F6) */
  imp: number;
  text: string;
  tile: number;
  chars?: number[];
  settlements?: number[];
  houses?: number[];
  factions?: number[];
  dragons?: number[];
  volcanoes?: number[];
  gods?: number[];
  deaths?: number;
  /** story thread key for the Legends page */
  thread?: string;
  /** an act of the player-god: "seen" (credited to a god) or "hidden" (a Whisper) */
  divine?: "seen" | "hidden";
}

export interface StatsSample {
  year: number;
  popBySpecies: Record<string, number>;
  settlements: number;
  factions: number;
  dragons: number;
  riders: number;
  mages: number;
  maxEra: number;
  houses: number;
  gods: number;
}

export interface SimSetup {
  seed: number;
  startMode: string;
  founders: SpeciesId | "MIXED";
  natives: boolean;
  /** which peoples appear as natives (default: every non-founding race) */
  nativeRaces?: SpeciesId[];
  /** how many of the 100 possible peoples this world draws on top of the classic ones, when nativeRaces is not set (§39; default 4) */
  extraPeoples?: number;
  divinity: "TRUE_GOD" | "FALSE_IDOLS" | "MIXED";
  sandbox: boolean;
  runLength: number;
  eraSix: boolean;
  dragonAbundance: number;
  seawormDensity: number;
  volcanoDensity: number;
  /** map size (§3.1): Small 64x60, Standard 80x75, Large 100x94 */
  worldSize: "SMALL" | "STANDARD" | "LARGE";
  chronicleIntensity: "UNFLINCHING" | "RESTRAINED";
  /** mythical creatures (§35.3) */
  mythic?: "OFF" | "RARE" | "COMMON";
  /** Faction Mode (§2.6): lead the greatest realm of this people; chosen = Whispers still allowed */
  player?: { species: SpeciesId; chosen?: boolean };
  /** research speed multiplier (F10): 0.5 slow ages, 1 normal, 2 fast */
  eraPace?: number;
  wager: { kind: string; value: string | number; confidence: number }[];
  /** the god's acts to replay, by year (§2.1: same seed + same acts = same history) */
  acts?: { year: number; power: string; target: number; param?: string }[];
}

export const DEFAULT_SETUP: SimSetup = {
  seed: 1,
  startMode: "WRECK",
  founders: "HUMAN",
  natives: true,
  divinity: "TRUE_GOD",
  sandbox: false,
  runLength: 10000,
  eraSix: false,
  dragonAbundance: 1,
  seawormDensity: 1,
  volcanoDensity: 1,
  worldSize: "STANDARD",
  chronicleIntensity: "UNFLINCHING",
  wager: [],
};

export interface SimState {
  setup: SimSetup;
  world: World;
  year: number;
  nextId: { settlement: number; faction: number; culture: number; character: number; house: number; chronicle: number; egg: number };
  settlements: Settlement[];
  factions: Faction[];
  cultures: Culture[];
  characters: Character[];
  /** ids of living characters */
  living: number[];
  houses: House[];
  chronicle: ChronicleEntry[];
  stats: StatsSample[];
  /** "first of" milestones → chronicle id (§15.2) */
  firsts: Record<string, number>;
  /** tile → settlement id (or -1) owning the catchment */
  tileOwner: Int32Array;
  /** tile → settlement id located on it */
  tileSettlement: Int32Array;
  counters: Record<string, number>;
  homeland: HomelandState | null;
  dragons: Dragon[];
  /** ids of living dragons */
  livingDragons: number[];
  eggs: Egg[];
  dragonStats: DragonStats;
  faiths: Faith[];
  /** generic per-system extension slots, filled by later milestones */
  ext: Record<string, unknown>;
}

// ---- Dragons (§6) ----------------------------------------------------------------------
export type DragonSpeciesId = "MAGMA_WYRM" | "FROST_DRAKE" | "SUN_DRAGON" | "ASH_SERPENT" | "STORM_DRAKE" | "DUNE_DRAGON" | "BOG_HYDRA";

export interface Dragon {
  id: number;
  name: string;
  epithet: string;
  species: DragonSpeciesId;
  sex: 0 | 1;
  born: number;
  died: number;
  deathCause: string;
  /** faction that killed it, -1 if none */
  killedBy: number;
  mother: number;
  /** volcano id; -1 = wandering or non-volcanic lair */
  lair: number;
  /** tile of the current lair (or where it wanders) */
  tile: number;
  hunger: number;
  nextRaid: number;
  kills: number;
  raids: number;
  wounds: number;
  /** settlement id → year until which it avoids that place (danger memory) */
  avoid: Record<number, number>;
  /** settlement id → year until which it seeks vengeance there */
  grudge: Record<number, number>;
  legendary: boolean;
  personality: string;
  /** bonded rider (character id), -1 if none (M5) */
  rider: number;
  /** settlement holding it in captivity / forge-hatched there (M5), -1 wild */
  tamedAt: number;
}

export interface Egg {
  id: number;
  species: DragonSpeciesId;
  mother: number;
  /** volcano it lies in; -1 if stolen */
  volcano: number;
  /** settlement holding a stolen egg */
  heldBy: number;
  laid: number;
  hatchAt: number;
}

export interface DragonStats {
  hatched: number;
  killed: number;
  killedBySpecies: Record<string, number>;
  hatchedBySpecies: Record<string, number>;
  flights: number;
  flightDeaths: number;
  raidDeaths: number;
  eruptions: number;
  supervolcanoes: number;
}

export interface HomelandState {
  name: string;
  continent: number;
  tile: number;
  species: SpeciesId;
  pop: number;
  collapsed: number;
  collapseCause: string;
  discovered: number;
  techs: string[];
  survivors: number;
}
