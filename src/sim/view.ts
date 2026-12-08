import { playerView, type PlayerView } from "./faction";
import { personDesign, dragonDesign, creatureDesign, lookLine } from "./looks";
import { bestiaryOf, type Bestiary } from "./bestiary";
import { archOf, creaturesOf } from "./systems/creatures";
import { heavensOf } from "./systems/pantheons";
import type { Design } from "./design";
import { armsOf } from "./systems/arms";
// Plain-data views of the sim state for the UI (sent from the worker). Pure; no DOM.
import { deityInfo, faithGods, type DeityInfo } from "./heavensView";
export type { DeityInfo } from "./heavensView";
import type { MomentView, SagaBrief } from "./sagas";
import { afterlifeView, type AfterlifeView } from "./systems/afterlife";
import { godOf, godReputation, forgotten, maxChampions, QUESTS } from "./god";
import { ELEMENT_BY_ID, learnedOf, magesOf } from "./systems/magic";
import { MOUNT_BY_ID, mountsOf } from "./systems/mounts";
import { climateOf } from "./systems/climate";
import { SPECIES, TECH_INDEX, TECHS, VARIANTS } from "./content";
import { STANCE_WORDS } from "./systems/faith";
import type { Character, ChronicleEntry, Faction, House, Settlement, SimState, StatsSample } from "./state";
import { CF, T, TRAIT_NAMES } from "./state";
import { MEDIUM_NAMES, READABLE, recordTitle } from "./systems/knowledge";
import { maxEra, settlementPop } from "./util";
import { AGE, DRAGON_SPECIES, dragonLabel, stageOf } from "./systems/dragons";
import type { Dragon } from "./state";
import type { WagerState } from "./wager";
import { ruinsOf } from "./systems/ruins";
import { wars } from "./systems/politics";
import { projectsOf, WORK_BY_ID } from "./systems/works";

export interface TownView {
  id: number;
  name: string;
  tile: number;
  pop: number;
  faction: number;
  capital: boolean;
  walls: number;
  species: string;
  culture: number;
  era: number;
  plague: boolean;
  coastal: boolean;
  burned: number;
  /** Great Works standing here (§25) */
  works: number;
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
  faith: number;
  faithColor: number;
  speciesColor: number;
  /** fighting a war now (for the music's war layer, §31) */
  atWar: boolean;
}

export interface LiveView {
  /** wars being fought: attacker, defender, the tile of the front (the last town taken, or the defender's capital) */
  wars: { a: number; b: number; front: number; name: string }[];
  creatures: { id: number; tile: number; name: string; plan: string; danger: number; legendary: boolean; arch: string }[];
  dragons: { id: number; tile: number; name: string; species: string; rider: number; legendary: boolean; age: number }[];
  /** rulers, champions and heroes, standing at their town */
  notables: { id: number; tile: number; name: string; species: string; role: string; faction: number; culture: number; traits: number[]; married: boolean; sex: number }[];
  /** per realm: its people, the beast it rides (if any), its age of knowledge and main culture (§38: what its folk look like) */
  realms: Record<number, { species: string; mount: string; era: number; culture: number; faith: number }>;
  world: number;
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
  volcanoes: { state: string; heat: number; n: number; nextFlight: number; period: number }[];
  /** Burning Flights since the previous frame */
  flights: { chain: number; year: number; n: number }[];
  dragons: { alive: number; hatched: number; killed: number; eggs: number; riders: number };
  darkYears: number;
  faiths: { id: number; name: string; color: number; realms: number; followers: number }[];
  wager: WagerState | null;
  mode: string;
  /** cultures founded since the previous frame (for architecture kits, §33.2) */
  cultures: { id: number; species: string; parent: number; name: string; archetype: string }[];
  /** climate (§23): anomaly, the named age if any, and a version bumped when tiles change */
  climate: { anom: number; age: string; ver: number; sea: number };
  /** the player-god (§2.4): Favor, belief, champions */
  god: GodView;
  /** sent only when the climate changed tiles: the new land and biome arrays */
  tiles?: { land: Uint8Array; biome: Uint8Array };
  /** ruins not built over (§24) */
  ruins: { tile: number; settlement: number; name: string; year: number; found: boolean }[];
  /** Faction Mode (§2.6): the realm the player leads */
  player?: PlayerView | null;
  /** achievements newly earned in this world (§30) */
  achievements?: string[];
  /** the live layer (§37): what walks, marches, prowls and flies on the map right now */
  live: LiveView;
  /** Saga Mode (§34), filled in by the worker: waiting Moments, Moments resolved since the last frame, the sagas */
  moments?: MomentView[];
  resolved?: MomentView[];
  sagas?: SagaBrief[];
}

export interface GodView {
  favor: number;
  income: number;
  sandbox: boolean;
  forgotten: boolean;
  /** Faction Mode (§2.6): "ruler" may cast nothing, "chosen" only Whispers */
  ruler?: "ruler" | "chosen";
  believers: number;
  cult: string;
  maxChampions: number;
  champions: { id: number; name: string; tile: number; quest: string }[];
  /** how each believing faith sees the god */
  faiths: { name: string; belief: number; view: string }[];
}

export function godView(state: SimState): GodView {
  const g = godOf(state);
  let believers = 0;
  const faiths: GodView["faiths"] = [];
  for (const [fid, b] of Object.entries(g.belief)) {
    const fa = state.faiths[Number(fid)];
    if (!fa?.alive || b < 0.02) continue;
    believers += fa.followers * b;
    faiths.push({ name: fa.name, belief: b, view: godReputation(state, fa.id) });
  }
  faiths.sort((a, b) => b.belief - a.belief);
  return {
    favor: Math.floor(g.favor), income: g.income, sandbox: state.setup.sandbox, forgotten: forgotten(state, g), ruler: state.setup.player ? (state.setup.player.chosen ? "chosen" : "ruler") : undefined, believers: Math.round(believers),
    cult: g.cult >= 0 ? state.faiths[g.cult]?.name ?? "" : "", maxChampions: maxChampions(g),
    champions: g.champions.map((id) => {
      const c = state.characters[id];
      return { id, name: c.name, tile: state.settlements[c.settlement]?.tile ?? -1, quest: QUESTS.find((q) => q.id === g.quests[id]?.quest)?.name ?? "" };
    }),
    faiths: faiths.slice(0, 8),
  };
}

export function buildFrame(state: SimState, sinceChronicleId: number, sinceYear = -1, sinceCulture = 0): Frame {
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
      culture: s.culture, era: f ? maxEra(f) : 1, plague: s.plague > 0, coastal: isCoastal(state, s.tile), burned: s.burned,
      works: s.buildings.filter((b) => b.startsWith("gw_")).length,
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
    volcanoes: state.world.volcanoes.map((v) => {
      const fl = state.world.chains[v.chainId]?.flight;
      return { state: v.state, heat: v.heat, n: v.residents.length, nextFlight: fl?.nextYear ?? 0, period: fl?.period ?? 0 };
    }),
    flights: ((state.ext.recentFlights as Frame["flights"]) ?? []).filter((f) => f.year > sinceYear),
    dragons: { alive: state.livingDragons.length, hatched: state.dragonStats.hatched, killed: state.dragonStats.killed, eggs: state.eggs.length, riders: (state.ext.ridersAlive as number) ?? 0 },
    darkYears: (state.ext.darkYears as number) ?? 0,
    god: godView(state),
    climate: (() => {
      const c = climateOf(state);
      return { anom: c.anom, age: c.age, ver: c.ver, sea: c.sea };
    })(),
    wager: (state.ext.wager as WagerState | undefined) ?? null,
    mode: state.setup.startMode,
    ruins: ruinsOf(state).filter((r) => state.tileSettlement[r.tile] < 0).map((r) => ({ tile: r.tile, settlement: r.settlement, name: r.name ?? "", year: r.year, found: r.found })),
    player: state.setup.player ? playerView(state) : undefined,
    cultures: state.cultures.slice(sinceCulture).map((c) => ({ id: c.id, species: c.species, parent: c.parent, name: c.name, archetype: c.archetype })),
    faiths: state.faiths.filter((x) => x.alive && x.realms > 0).map((x) => ({ id: x.id, name: x.name, color: x.color, realms: x.realms, followers: x.followers })),
    live: liveView(state),
  };
}

export function liveView(state: SimState): LiveView {
  const capTile = (fid: number) => state.settlements[state.factions[fid]?.capital ?? -1]?.tile ?? -1;
  const wl = wars(state).filter((w) => w.end < 0).slice(-40).map((w) => {
    const last = w.taken.length ? state.settlements[w.taken[w.taken.length - 1]] : undefined;
    return { a: w.a, b: w.b, front: last?.alive ? last.tile : capTile(w.b), name: w.name };
  }).filter((w) => w.front >= 0);
  const creatures = creaturesOf(state).list.filter((c) => c.died < 0).slice(-80).map((c) => {
    const a = archOf(state, c.arch);
    return { id: c.id, tile: c.tile, name: c.name, plan: a?.plan ?? "quadruped", danger: a?.danger ?? 0.5, legendary: c.legendary, arch: c.arch };
  });
  const dragons = state.livingDragons.slice(0, 160).map((id) => {
    const d = state.dragons[id];
    return { id, tile: d.tile, name: d.name, species: d.species, rider: d.rider, legendary: d.legendary, age: state.year - d.born };
  });
  const notables: LiveView["notables"] = [];
  for (const f of state.factions) {
    if (!f.alive) continue;
    const r = state.characters[f.ruler];
    const t = state.settlements[r?.settlement ?? f.capital];
    if (r && t?.alive) notables.push({ id: r.id, tile: t.tile, name: r.name, species: r.species, role: "ruler", faction: f.id, culture: r.culture, traits: r.traits, married: r.spouse >= 0, sex: r.sex });
    if (notables.length > 120) break;
  }
  for (const id of state.living) {
    if (notables.length > 220) break;
    const c = state.characters[id];
    if (!c || !(c.flags & (CF.CHAMPION | CF.RIDER)) && c.role !== "general") continue;
    const t = state.settlements[c.settlement];
    if (t?.alive) notables.push({ id, tile: t.tile, name: c.name, species: c.species, role: c.flags & CF.RIDER ? "rider" : c.flags & CF.CHAMPION ? "champion" : c.role, faction: c.faction, culture: c.culture, traits: c.traits, married: c.spouse >= 0, sex: c.sex });
  }
  const realms: LiveView["realms"] = {};
  const mounts = mountsOf(state);
  for (const f of state.factions) {
    if (!f.alive) continue;
    const cap = state.settlements[f.capital];
    const r = state.characters[f.ruler];
    realms[f.id] = { species: f.species, mount: mounts[f.id]?.mount ?? "", era: maxEra(f), culture: r?.culture ?? cap?.culture ?? -1, faith: f.faith };
  }
  return { wars: wl, creatures, dragons, notables, realms, world: state.setup.seed >>> 0 };
}

const coastCache = new WeakMap<object, Uint8Array>();
function isCoastal(state: SimState, tile: number): boolean {
  let c = coastCache.get(state.world);
  if (!c) {
    const { grid, tiles } = state.world;
    c = new Uint8Array(grid.count);
    for (let i = 0; i < grid.count; i++) {
      if (!tiles.land[i]) continue;
      for (let k = 0; k < 6; k++) {
        const n = grid.neighbors[i * 6 + k];
        if (n >= 0 && !tiles.land[n]) c[i] = 1;
      }
    }
    coastCache.set(state.world, c);
  }
  return c[tile] === 1;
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
    faith: f.faith,
    faithColor: state.faiths[f.faith]?.color ?? 0x777777,
    speciesColor: parseInt((SPECIES[f.species].color ?? "#888888").slice(1), 16),
    atWar: f.wars.some((w) => ((state.ext.wars as { end: number }[] | undefined)?.[w]?.end ?? 0) < 0),
  };
}

// ---- inspector payloads -------------------------------------------------------------

export interface Ref {
  kind: "character" | "house" | "settlement" | "faction" | "volcano" | "dragon" | "faith" | "culture" | "god" | "creature";
  id: number;
  label: string;
}

export interface CharRow extends Ref {
  sub: string;
  flags: number;
  portrait: PortraitSeed;
}

/** Everything the renderer needs to draw a unique portrait (§33.3). */
export interface PortraitSeed {
  id: number;
  species: string;
  variant: string;
  sex: number;
  age: number;
  lifespan: number;
  maturity: number;
  culture: number;
  house: number;
  father: number;
  mother: number;
  role: string;
  rider: boolean;
  gifted: boolean;
  scarred: boolean;
  era: number;
  died: number;
  mood: "happy" | "sad" | "angry" | "calm";
  /** the world's seed: the same id in another world wears another face (§36.4) */
  world: number;
  /** the realm whose colours and arms they wear, and its colour */
  faction: number;
  realmColor: number;
  champion: boolean;
  /** what they carry (§36.3), drawn at their shoulder */
  arm: { cls: string; kind: string; material: string; motif: string; seed: number; signature: boolean; element?: string; era: number };
}

export function portraitSeed(state: SimState, c: Character): PortraitSeed {
  const sp = SPECIES[c.species];
  const age = (c.died >= 0 ? c.died : state.year) - c.born;
  const f = state.factions[c.faction];
  const tr = c.traits;
  // mood from character: cruelty and ambition scowl, kindness smiles, recent loss grieves
  const lostChild = c.children.some((k) => {
    const ch = state.characters[k];
    return ch && ch.died >= 0 && state.year - ch.died < 5;
  });
  const mood = lostChild ? "sad" : tr[T.AMBITION] > 0.7 && tr[T.EMPATHY] < 0.35 ? "angry" : tr[T.EMPATHY] > 0.65 ? "happy" : "calm";
  return {
    id: c.id, species: c.species, variant: c.variant, sex: c.sex, age, lifespan: (sp.lifespan[0] + sp.lifespan[1]) / 2, maturity: sp.maturity,
    culture: c.culture, house: c.house, father: c.father, mother: c.mother, role: c.role, rider: !!(c.flags & CF.RIDER),
    gifted: !!(c.flags & CF.GIFTED) || !!c.element, scarred: c.role === "general" || (c.deeds.length > 4 && tr[T.COURAGE] > 0.7),
    era: f ? maxEra(f) : 1, died: c.died, mood,
    world: state.setup.seed >>> 0, faction: f ? f.id : -1, realmColor: f ? f.color : 0x8a7a62, champion: !!(c.flags & CF.CHAMPION),
    arm: (({ cls, kind, material, motif, seed, signature, element, era }) => ({ cls, kind, material, motif, seed, signature, element, era }))(armsOf(state, c)),
  };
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
  groups: { species: string; variant: string; count: number; culture: Ref | null; color: string }[];
  tension: number;
  culture: Ref | null;
  founder: Ref | null;
  notables: CharRow[];
  records: { title: string; medium: string; integrity: number; readable: boolean; age: number }[];
  dragons: DragonRow[];
  eggs: number;
  events: ChronicleEntry[];
  /** Great Works here, standing, building or abandoned (§25) */
  works: { name: string; status: string; progress: number; started: number; ended: number; founder: Ref | null }[];
  /** magic kept here: Codices and learned mages by element (§21.4) */
  magic: { codices: { name: string; color: string }[]; learned: { name: string; color: string; n: number }[] };
  /** for a fallen town: its ruin (§24) */
  ruin: { buried: number; found: boolean; dugYear: number; dugBy: Ref | null; knew: string[] } | null;
}

export interface CharacterInfo {
  kind: "character";
  id: number;
  name: string;
  house: Ref | null;
  species: string;
  culture: Ref | null;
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
  magic: { element: string; color: string; rank: number; learned: boolean; fate: string; codex: boolean } | null;
  traits: { name: string; value: number }[];
  settlement: Ref | null;
  faction: Ref | null;
  father: Ref | null;
  mother: Ref | null;
  spouse: Ref | null;
  spouseCommoner: boolean;
  dragon: Ref | null;
  children: CharRow[];
  deeds: ChronicleEntry[];
  portrait: PortraitSeed;
  /** how they look (§35.1) and what they carry (§35.2) */
  look: string;
  arm: string;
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
  speciesId: string;
  bloodline: boolean;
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
  speciesId: string;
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
  wars: { name: string; enemy: Ref; since: number; kind: string; deaths: number }[];
  pastWars: number;
  neighbours: (Ref & { rel: number })[];
  parent: Ref | null;
  scale: number;
  bone: number;
  faith: Ref | null;
  culture: Ref | null;
  peoples: { species: string; count: number; color: string }[];
  /** the beast its riders use (§29) */
  mount: { name: string; rider: string; doctrine: string; since: number; color: string } | null;
}

export interface FaithInfo {
  kind: "faith";
  bestiary: Bestiary | null;
  id: number;
  name: string;
  alive: boolean;
  founded: number;
  died: number;
  culture: Ref | null;
  parent: Ref | null;
  cause: string;
  scripture: string;
  dragonStance: string;
  flightStance: string;
  /** its stance on magic (§21.5) */
  magicStance: string;
  holySite: Ref | null;
  founder: Ref | null;
  followers: number;
  peakFollowers: number;
  color: number;
  realms: Ref[];
  /** its gods, in the False Idols and Mixed modes (§32) */
  gods: { pantheon: string; style: string; gods: Ref[] } | null;
  /** where its dead go (§35.5) */
  afterlife: (AfterlifeView & { famousRefs: Ref[] }) | null;
  daughters: Ref[];
  events: ChronicleEntry[];
}

export interface CultureInfo {
  kind: "culture";
  bestiary: Bestiary | null;
  id: number;
  name: string;
  species: string;
  founded: number;
  parent: Ref | null;
  archetype: string;
  doctrine: string;
  faith: Ref | null;
  pop: number;
  towns: number;
  realms: Ref[];
  daughters: Ref[];
  placeEndings: string[];
}

export interface DragonRow extends Ref {
  sub: string;
  color: string;
}

export interface VolcanoInfo {
  kind: "volcano";
  id: number;
  name: string;
  tile: number;
  state: string;
  heat: number;
  sizeTier: number;
  climate: string;
  species: string;
  color: string;
  ridge: Ref[];
  period: number;
  nextFlight: number;
  residents: DragonRow[];
  eggs: { laid: number; hatchAt: number }[];
  calendars: (Ref & { age: number; correct: boolean })[];
  events: ChronicleEntry[];
}

export interface DragonInfo {
  kind: "dragon";
  id: number;
  name: string;
  species: string;
  color: string;
  element: string;
  sex: string;
  born: number;
  died: number;
  age: number;
  stage: string;
  deathCause: string;
  killedBy: Ref | null;
  lair: Ref | null;
  wandering: boolean;
  mother: Ref | null;
  kills: number;
  raids: number;
  wounds: number;
  legendary: boolean;
  personality: string;
  rider: Ref | null;
  home: Ref | null;
  grudges: Ref[];
  events: ChronicleEntry[];
  design: Design;
  look: string;
}

export interface CreatureInfo {
  kind: "creature";
  id: number;
  name: string;
  arch: string;
  desc: string;
  behaviour: string;
  origin: string;
  god: Ref | null;
  born: number;
  died: number;
  deathCause: string;
  slayer: Ref | null;
  kills: number;
  raids: number;
  legendary: boolean;
  unique: boolean;
  home: Ref | null;
  parent: Ref | null;
  design: Design;
  look: string;
  events: ChronicleEntry[];
}

export type InspectInfo = SettlementInfo | CharacterInfo | HouseInfo | FactionInfo | VolcanoInfo | DragonInfo | FaithInfo | CultureInfo | DeityInfo | CreatureInfo;

const faithRef = (state: SimState, id: number): Ref | null => {
  const f = state.faiths[id];
  return f ? { kind: "faith", id, label: f.name.replace(/^the /, "").replace(/^./, (c) => c.toUpperCase()) } : null;
};
const cultureRef = (state: SimState, id: number): Ref | null => {
  const c = state.cultures[id];
  return c ? { kind: "culture", id, label: c.name } : null;
};
const speciesLabel = (sp: string, variant: string) => (variant && VARIANTS[variant] ? VARIANTS[variant].one : SPECIES[sp as keyof typeof SPECIES]?.name ?? sp);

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

export function charRow(state: SimState, c: Character): CharRow {
  const age = (c.died >= 0 ? c.died : state.year) - c.born;
  const sub = c.died >= 0
    ? `d. Y${c.died}, ${c.deathCause}`
    : `${age} · ${c.role || (age < SPECIES[c.species].maturity ? "child" : "—")}`;
  return { kind: "character", id: c.id, label: fullName(state, c), sub, flags: c.flags, portrait: portraitSeed(state, c) };
}

function eventsAbout(state: SimState, key: "settlements" | "chars" | "houses" | "factions", id: number, limit = 12): ChronicleEntry[] {
  const out: ChronicleEntry[] = [];
  for (let i = state.chronicle.length - 1; i >= 0 && out.length < limit; i--) {
    const e = state.chronicle[i];
    if (e[key]?.includes(id)) out.push(e);
  }
  return out;
}

/** Everything the city view needs to draw a settlement as it is now (§33.1–33.2). */
export interface CityInfo {
  id: number;
  name: string;
  year: number;
  alive: boolean;
  tile: number;
  pop: number;
  culture: number;
  species: string;
  capital: boolean;
  era: number;
  walls: number;
  burned: number;
  plague: boolean;
  holy: boolean;
  coastal: boolean;
  biome: number;
  hilly: number;
  forested: number;
  darkYears: number;
  faction: number;
  factionName: string;
  factionColor: number;
  factionSpecies: string;
  faithColor: number;
  known: string[];
  lost: string[];
  library: number;
  groups: { species: string; variant: string; count: number; color: string }[];
  notables: CharRow[];
  dragons: (DragonRow & { rider: string })[];
  events: ChronicleEntry[];
  /** Great Works, standing or being built (§25) */
  works: { id: string; name: string; progress: number; done: boolean }[];
  /** magic practised here: element colours, and which notables are mages (§21) */
  magic: { elements: { name: string; color: string }[]; mages: Record<number, string> };
}

export function cityInfo(state: SimState, id: number): CityInfo | null {
  const s = state.settlements[id];
  if (!s) return null;
  const f = state.factions[s.faction];
  const { grid, tiles } = state.world;
  let hilly = 0, forested = 0;
  for (const t of grid.within(s.tile, 2)) {
    const b = tiles.biome[t];
    if (b === 5 || b === 6) hilly++;
    if (b === 3 || b === 4) forested++;
  }
  const groups = s.pops.filter((g) => g.count >= 1).map((g) => ({ species: g.species, variant: g.variant, count: Math.round(g.count), color: SPECIES[g.species].color }));
  const notables = state.living.map((x) => state.characters[x]).filter((c) => c.settlement === id)
    .sort((a, b) => (b.role === "ruler" ? 1 : 0) - (a.role === "ruler" ? 1 : 0) || b.deeds.length - a.deeds.length).slice(0, 12).map((c) => charRow(state, c));
  const known = f ? TECHS.filter((t) => f.tech.known[t.index]).map((t) => t.id) : [];
  const lost = f ? TECHS.filter((t) => !f.tech.known[t.index] && f.tech.everKnown[t.index]).map((t) => t.id) : [];
  return {
    id, name: s.name, year: state.year, alive: s.alive, tile: s.tile, pop: Math.round(settlementPop(s)), culture: s.culture,
    species: dominantSpecies(s), capital: !!f && f.capital === id, era: f ? maxEra(f) : 1, walls: s.walls, burned: s.burned,
    plague: s.plague > 0, holy: s.holySite >= 0, coastal: isCoastal(state, s.tile), biome: tiles.biome[s.tile], hilly, forested,
    darkYears: (state.ext.darkYears as number) ?? 0, faction: s.faction, factionName: f?.name ?? "", factionColor: f?.color ?? 0x888888,
    factionSpecies: f?.species ?? s.pops[0]?.species ?? "HUMAN", faithColor: (f && state.faiths[f.faith]?.color) ?? 0xf1c75b,
    known, lost, library: s.records.length, groups, notables,
    dragons: state.livingDragons.map((x) => state.dragons[x]).filter((d) => d.tamedAt === id)
      .map((d) => ({ ...dragonRow(state, d), rider: state.characters[d.rider]?.name ?? "" })),
    events: eventsAbout(state, "settlements", id, 8),
    works: projectsOf(state).filter((p) => p.settlement === id && (p.status === "done" || p.status === "building" || p.status === "abandoned"))
      .map((p) => ({ id: p.work, name: WORK_BY_ID[p.work]?.name ?? p.work, progress: Math.min(1, p.progress), done: p.status === "done" })),
    magic: (() => {
      const els = new Set<string>();
      const mages: Record<number, string> = {};
      for (const cid of state.living) {
        const c = state.characters[cid];
        if (c.settlement !== id || !ELEMENT_BY_ID[c.element] || magesOf(state)[cid]?.fate === "hidden") continue;
        mages[cid] = ELEMENT_BY_ID[c.element].color;
        els.add(c.element);
      }
      for (const [el, n] of Object.entries(learnedOf(state)[id] ?? {})) if ((n ?? 0) >= 1) els.add(el);
      for (const r of s.records) if (r.kind === "CODEX" && ELEMENT_BY_ID[r.subject] && r.integrity >= READABLE) els.add(r.subject);
      return { elements: [...els].map((e) => ({ name: ELEMENT_BY_ID[e].name, color: ELEMENT_BY_ID[e].color })), mages };
    })(),
  };
}

export function inspect(state: SimState, kind: Ref["kind"], id: number): InspectInfo | null {
  switch (kind) {
    case "volcano":
      return volcanoInfo(state, id);
    case "dragon":
      return dragonInfo(state, id);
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
        groups: [...s.pops].sort((a, b) => b.count - a.count).map((g) => ({
          species: SPECIES[g.species].plural, variant: g.variant ? VARIANTS[g.variant]?.name ?? g.variant : "", count: Math.round(g.count),
          culture: cultureRef(state, g.culture), color: SPECIES[g.species].color,
        })),
        tension: s.tension,
        culture: cultureRef(state, s.culture),
        founder: charRef(state, s.founderChar),
        notables,
        records: s.records.map((r) => ({
          title: recordTitle(state, r), medium: MEDIUM_NAMES[r.medium], integrity: r.integrity,
          readable: r.integrity >= READABLE, age: state.year - r.copied,
        })),
        dragons: state.livingDragons.map((x) => state.dragons[x]).filter((d) => d.tamedAt === id).map((d) => dragonRow(state, d)),
        eggs: state.eggs.filter((e) => e.heldBy === id).length,
        events: eventsAbout(state, "settlements", id),
        works: projectsOf(state).filter((p) => p.settlement === id).map((p) => ({
          name: WORK_BY_ID[p.work]?.name ?? p.work, status: p.status, progress: Math.min(1, p.progress), started: p.started, ended: p.ended, founder: charRef(state, p.founder),
        })),
        magic: {
          codices: s.records.filter((r) => r.kind === "CODEX" && ELEMENT_BY_ID[r.subject] && r.integrity >= READABLE).map((r) => ({ name: ELEMENT_BY_ID[r.subject].name, color: ELEMENT_BY_ID[r.subject].color })),
          learned: Object.entries(learnedOf(state)[id] ?? {}).filter(([, n]) => (n ?? 0) >= 1).map(([el, n]) => ({ name: ELEMENT_BY_ID[el].name, color: ELEMENT_BY_ID[el].color, n: Math.round(n ?? 0) })),
        },
        ruin: (() => {
          const r = ruinsOf(state).find((x) => x.settlement === id);
          return r ? { buried: r.buried, found: r.found, dugYear: r.dugYear ?? -1, dugBy: r.dugBy !== undefined ? townRef(state, r.dugBy) : null, knew: (r.knew ?? []).map((t) => TECHS[TECH_INDEX[t]]?.name ?? t) } : null;
        })(),
      };
    }
    case "character": {
      const c = state.characters[id];
      if (!c) return null;
      return {
        kind: "character", id, name: c.name, look: lookLine(personDesign(state, c)), arm: armsOf(state, c).name, house: houseRef(state, c.house), species: speciesLabel(c.species, c.variant),
        culture: cultureRef(state, c.culture),
        sex: c.sex === 0 ? "Female" : "Male", born: c.born, died: c.died,
        age: (c.died >= 0 ? c.died : state.year) - c.born, deathCause: c.deathCause, role: c.role,
        titles: c.titles, flags: c.flags, flagNames: FLAG_NAMES.filter(([v]) => c.flags & v).map(([, n]) => n),
        element: c.element,
        magic: (() => {
          const m = magesOf(state)[c.id];
          const E = ELEMENT_BY_ID[c.element];
          if (!E) return null;
          return { element: E.name, color: E.color, rank: c.magicRank, learned: !!m?.learned, fate: m?.fate ?? "", codex: !!m?.codex };
        })(),
        traits: c.traits.map((v, i) => ({ name: TRAIT_NAMES[i], value: v })),
        settlement: townRef(state, c.settlement), faction: factionRef(state, c.faction),
        father: charRef(state, c.father), mother: charRef(state, c.mother),
        spouse: c.spouse >= 0 ? charRef(state, c.spouse) : null, spouseCommoner: c.spouse === -2,
        dragon: c.dragon >= 0 && state.dragons[c.dragon] ? { kind: "dragon", id: c.dragon, label: state.dragons[c.dragon].name || "a dragon" } : null,
        children: c.children.map((k) => charRow(state, state.characters[k])),
        deeds: eventsAbout(state, "chars", id, 20),
        portrait: portraitSeed(state, c),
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
        species: SPECIES[h.species].name, speciesId: h.species, bloodline: !!h.isBloodline, founder: charRef(state, h.founder), seat: townRef(state, h.seat),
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
        kind: "faction", id, name: f.name, alive: f.alive, founded: f.founded, fell: f.fell, government: f.government, speciesId: f.species,
        species: SPECIES[f.species].name, color: f.color, pop: Math.round(f.pop),
        ruler: charRef(state, f.ruler), rulingHouse: houseRef(state, f.rulingHouse), capital: townRef(state, f.capital),
        towns: towns.slice(0, 50),
        known: TECHS.filter((t) => ts.known[t.index]).map((t) => ({ id: t.id, name: t.name, era: t.era, failing: ts.failYears[t.index] > 0 })),
        lost: TECHS.filter((t) => !ts.known[t.index] && ts.everKnown[t.index]).map((t) => ({ id: t.id, name: t.name, era: t.era })),
        researching: ts.target >= 0 ? { name: TECHS[ts.target].name, progress: Math.min(1, ts.progress[ts.target] / TECHS[ts.target].cost) } : null,
        dynasties: f.dynasties.map((d) => ({ house: houseRef(state, d.house)!, from: d.from })).filter((d) => d.house),
        wars: ((state.ext.wars as { a: number; b: number; end: number; start: number; name: string; kind: string; deaths: number }[]) ?? [])
          .filter((w) => w.end < 0 && (w.a === id || w.b === id))
          .map((w) => ({ name: w.name, enemy: factionRef(state, w.a === id ? w.b : w.a)!, since: w.start, kind: w.kind, deaths: w.deaths })),
        pastWars: ((state.ext.wars as { a: number; b: number; end: number }[]) ?? []).filter((w) => w.end >= 0 && (w.a === id || w.b === id)).length,
        neighbours: ((state.ext.contacts as Record<number, number[]>)?.[id] ?? [])
          .filter((o) => state.factions[o]?.alive)
          .map((o) => ({ ...factionRef(state, o)!, rel: f.relations[o] ?? 0 }))
          .sort((a, b) => a.rel - b.rel),
        parent: f.parent >= 0 ? factionRef(state, f.parent) : null,
        scale: f.dragonScale,
        bone: f.dragonBone,
        faith: faithRef(state, f.faith),
        culture: cultureRef(state, f.culture),
        peoples: peoplesOf(state, id),
        mount: (() => {
          const rm = mountsOf(state)[id];
          const m = rm && MOUNT_BY_ID[rm.mount];
          return m ? { name: m.name, rider: m.rider, doctrine: rm.doctrine, since: rm.since, color: m.color } : null;
        })(),
      };
    }
    case "faith":
      return faithInfo(state, id);
    case "culture":
      return cultureInfo(state, id);
    case "god":
      return deityInfo(state, id);
    case "creature":
      return creatureInfo(state, id);
  }
  return null;
}

function peoplesOf(state: SimState, faction: number): { species: string; count: number; color: string }[] {
  const m = new Map<string, number>();
  for (const s of state.settlements) {
    if (!s.alive || s.faction !== faction) continue;
    for (const g of s.pops) {
      const k = g.variant ? `${g.species}|${g.variant}` : g.species;
      m.set(k, (m.get(k) ?? 0) + g.count);
    }
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => {
    const [sp, v] = k.split("|") as [keyof typeof SPECIES, string | undefined];
    return { species: v ? VARIANTS[v]?.name ?? v : SPECIES[sp].plural, count: Math.round(n), color: SPECIES[sp].color };
  });
}

function faithInfo(state: SimState, id: number): FaithInfo | null {
  const fa = state.faiths[id];
  if (!fa) return null;
  const realms = state.factions.filter((f) => f.alive && f.faith === id).sort((a, b) => b.pop - a.pop).slice(0, 30).map((f) => factionRef(state, f.id)!);
  const daughters = state.faiths.filter((x) => x.parent === id).map((x) => faithRef(state, x.id)!);
  const events: ChronicleEntry[] = [];
  const types = new Set(["schism", "doctrine", "conversion", "holy_war", "holy_city", "faith_died", "divergence"]);
  for (let i = state.chronicle.length - 1; i >= 0 && events.length < 14; i--) {
    const e = state.chronicle[i];
    if (types.has(e.type) && e.text.includes(fa.name)) events.push(e);
  }
  const scriptures = (state.ext.scriptureNames as Record<string, string>) ?? {};
  return {
    bestiary: bestiaryOf(state, "faith", id),
    kind: "faith", id, name: fa.name, alive: fa.alive, founded: fa.founded, died: fa.died,
    culture: cultureRef(state, fa.culture), parent: fa.parent >= 0 ? faithRef(state, fa.parent) : null, cause: fa.cause,
    scripture: fa.scripture ? scriptures[fa.scripture] ?? "" : "",
    dragonStance: STANCE_WORDS[fa.dragonStance], flightStance: fa.flightStance ? STANCE_WORDS[fa.flightStance] : "",
    magicStance: (() => {
      const st = (state.ext.magicStance as Record<number, string> | undefined)?.[id];
      return st === "REVERE" ? "the gifted are chosen by the gods, to be honoured as priests and saints"
        : st === "REGULATE" ? "the gifted belong to the crown: licensed, branded and called to serve"
        : st === "BURN" ? "the gift is a curse: gifted children are drowned and witches burned" : "";
    })(),
    holySite: townRef(state, fa.holySite), founder: charRef(state, fa.founder),
    followers: fa.followers, peakFollowers: fa.peakFollowers, color: fa.color, realms, daughters, events, gods: faithGods(state, fa.id),
    afterlife: (() => {
      const a = afterlifeView(state, fa.id);
      return a ? { ...a, famousRefs: a.famous.map((c) => charRef(state, c)).filter((r): r is Ref => !!r) } : null;
    })(),
  };
}

function cultureInfo(state: SimState, id: number): CultureInfo | null {
  const c = state.cultures[id];
  if (!c) return null;
  let pop = 0, towns = 0;
  for (const s of state.settlements) {
    if (!s.alive) continue;
    if (s.culture === id) towns++;
    for (const g of s.pops) if (g.culture === id) pop += g.count;
  }
  return {
    bestiary: bestiaryOf(state, "culture", id),
    kind: "culture", id, name: c.name, species: SPECIES[c.species].plural, founded: c.founded,
    parent: c.parent >= 0 ? cultureRef(state, c.parent) : null, archetype: c.archetype, doctrine: c.doctrine,
    faith: faithRef(state, c.faith), pop: Math.round(pop), towns,
    realms: state.factions.filter((f) => f.alive && f.culture === id).slice(0, 30).map((f) => factionRef(state, f.id)!),
    daughters: state.cultures.filter((x) => x.parent === id).map((x) => cultureRef(state, x.id)!),
    placeEndings: c.voice.placeSuffixes.slice(0, 6),
  };
}

export function dragonRow(state: SimState, d: Dragon): DragonRow {
  const sp = DRAGON_SPECIES[d.species];
  const a = (d.died >= 0 ? d.died : state.year) - d.born;
  const label = d.name ? (d.epithet ? `${d.name} ${d.epithet}` : d.name) : `${stageOf(d, state.year)} ${sp.name}`;
  const sub = d.died >= 0 ? `d. Y${d.died}` : `${a} · ${d.sex === 0 ? "♀" : "♂"} · ${stageOf(d, state.year)}`;
  return { kind: "dragon", id: d.id, label, sub, color: sp.color };
}

function volcanoInfo(state: SimState, id: number): VolcanoInfo | null {
  const v = state.world.volcanoes[id];
  if (!v) return null;
  const chain = state.world.chains[v.chainId];
  const spId = Object.values(DRAGON_SPECIES).find((x) => x.climate === v.climate);
  const calendars: VolcanoInfo["calendars"] = [];
  for (const s of state.settlements) {
    if (!s.alive) continue;
    const r = s.records.find((x) => x.kind === "CALENDAR" && x.subject === String(v.chainId) && x.integrity >= READABLE);
    if (!r || r.period === undefined || r.phase === undefined) continue;
    const off = (((chain.flight.nextYear - r.phase) % r.period) + r.period) % r.period;
    calendars.push({ kind: "settlement", id: s.id, label: s.name, age: state.year - r.created, correct: off <= 1 || off >= r.period - 1 });
  }
  const residents = v.residents.map((x) => state.dragons[x]).filter((d) => d.died < 0)
    .sort((a, b) => a.born - b.born).map((d) => dragonRow(state, d));
  const events: ChronicleEntry[] = [];
  for (let i = state.chronicle.length - 1; i >= 0 && events.length < 12; i--) {
    const e = state.chronicle[i];
    if (e.volcanoes?.includes(id)) events.push(e);
  }
  return {
    kind: "volcano", id, name: v.name, tile: v.tile, state: v.state, heat: v.heat, sizeTier: v.sizeTier, climate: v.climate,
    species: spId?.name ?? "—", color: spId?.color ?? "#888",
    ridge: chain.volcanoes.filter((x) => x !== id).map((x) => ({ kind: "volcano" as const, id: x, label: state.world.volcanoes[x].name })),
    period: chain.flight.period, nextFlight: chain.flight.nextYear, residents,
    eggs: state.eggs.filter((e) => e.volcano === id).map((e) => ({ laid: e.laid, hatchAt: e.hatchAt })),
    calendars: calendars.slice(0, 30), events,
  };
}

function dragonInfo(state: SimState, id: number): DragonInfo | null {
  const d = state.dragons[id];
  if (!d) return null;
  const sp = DRAGON_SPECIES[d.species];
  const a = (d.died >= 0 ? d.died : state.year) - d.born;
  const lairV = d.lair >= 0 ? state.world.volcanoes[d.lair] : null;
  const events: ChronicleEntry[] = [];
  for (let i = state.chronicle.length - 1; i >= 0 && events.length < 20; i--) {
    const e = state.chronicle[i];
    if (e.dragons?.includes(id)) events.push(e);
  }
  const mother = state.dragons[d.mother];
  return {
    design: dragonDesign(state, d), look: lookLine(dragonDesign(state, d)),
    kind: "dragon", id, name: d.name ? dragonLabel(state, d) : `An unnamed ${sp.name.toLowerCase()}`, species: sp.name, color: sp.color,
    element: sp.element, sex: d.sex === 0 ? "Female" : "Male", born: d.born, died: d.died, age: a,
    stage: d.died >= 0 ? "Dead" : stageOf(d, state.year), deathCause: d.deathCause,
    killedBy: d.killedBy >= 0 ? factionRef(state, d.killedBy) : null,
    lair: lairV ? { kind: "volcano", id: lairV.id, label: lairV.name } : null, wandering: d.lair < 0 && d.died < 0,
    mother: mother ? dragonRow(state, mother) : null, kills: d.kills, raids: d.raids, wounds: d.wounds,
    legendary: d.legendary, personality: d.personality,
    rider: d.rider >= 0 ? charRef(state, d.rider) : null,
    home: d.tamedAt >= 0 ? townRef(state, d.tamedAt) : null,
    grudges: Object.entries(d.grudge).filter(([, y]) => y > state.year).map(([sid]) => townRef(state, Number(sid))!).filter(Boolean),
    events,
  };
}
export { AGE };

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

const BEHAVIOUR: Record<string, string> = { raider: "preys on the living", guardian: "guards its place", boon: "blesses those near it", trickster: "leads people astray" };
function creatureInfo(state: SimState, id: number): CreatureInfo | null {
  const c = creaturesOf(state).list[id];
  if (!c) return null;
  const a = archOf(state, c.arch);
  const H = heavensOf(state);
  const g = c.god >= 0 ? H.gods[c.god] : undefined;
  const ev = new Set(c.deeds);
  const p = c.parent >= 0 ? creaturesOf(state).list[c.parent] : undefined;
  return {
    kind: "creature", id, name: c.name.replace(/^the /, "The "), arch: a?.name ?? c.arch, desc: a?.desc ?? "", behaviour: BEHAVIOUR[a?.kind ?? ""] ?? "",
    origin: c.origin === "god" ? (g ? `set in the world by ${g.name}` : "set in the world by God") : "born of the land",
    god: g ? { kind: "god", id: g.id, label: `${g.name}, ${g.epithet}` } : null,
    born: c.born, died: c.died, deathCause: c.deathCause,
    slayer: c.slayer >= 0 && state.characters[c.slayer] ? { kind: "character", id: c.slayer, label: state.characters[c.slayer].name } : null,
    kills: c.kills, raids: c.raids, legendary: c.legendary, unique: !!a?.unique,
    home: state.settlements[c.home] ? { kind: "settlement", id: c.home, label: state.settlements[c.home].name } : null,
    parent: p ? { kind: "creature", id: p.id, label: p.name } : null,
    design: creatureDesign(state, c), look: lookLine(creatureDesign(state, c)),
    events: state.chronicle.filter((e) => ev.has(e.id)).slice(-20).reverse(),
  };
}
