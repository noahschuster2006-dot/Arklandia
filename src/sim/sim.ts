// The simulation: owns state and RNG streams and runs the systems in the tick order of §13.
import { initPlayer, playerStep } from "./faction";
import { pantheonStep } from "./systems/pantheons";
import { godStep, replayActs } from "./god";
import { resolveMoments } from "./moments";
import { godWarStep } from "./systems/godWars";
import { afterlifeStep } from "./systems/afterlife";
import { creatureStep } from "./systems/creatures";
import "./systems/duels";
import { magicStep } from "./systems/magic";
import { eldersStep } from "./systems/elders";
import { mountsStep } from "./systems/mounts";
import { worksStep, worksUpkeep } from "./systems/works";
import { ruinsStep } from "./systems/ruins";
import { nameDriftStep } from "./systems/nameDrift";
import { compressChronicle } from "./chronicle";
import { Rng, hashSeed } from "./rng";
import { DEFAULT_SETUP, type SimSetup, type SimState, type StatsSample } from "./state";
import { characterActions } from "./systems/actions";
import { lifeCycle, successions } from "./systems/characters";
import { factionUpkeep } from "./systems/factions";
import { decayRecords, spreadRecords, techStep, updateFactionPop } from "./systems/knowledge";
import { burningFlights, calendarStep, dragonLife, dragonRaids, initDragons, volcanoStep } from "./systems/dragons";
import { politicsStep } from "./systems/politics";
import { ridersStep } from "./systems/riders";
import { diseaseStep } from "./systems/disease";
import { peoplesStep } from "./systems/peoples";
import { faithStep } from "./systems/faith";
import { colonise, growSettlements, recomputeCatchments, rollHarvests } from "./systems/settlements";
import { startWreck, homelandStep } from "./start/wreck";
import { evaluateWager, extinctions } from "./wager";
import { MODES, MODE_INDEX, afterInit, spawnPeoples } from "./start/modes";
import { generateWorld } from "./worldgen";
import { climateStep } from "./systems/climate";
import { maxEra, settlementPop } from "./util";

export interface SystemDef {
  id: string;
  /** position in the yearly tick (§13); lower runs first */
  order: number;
  run: (sim: Simulation) => void;
  /** run every N years (default 1) */
  every?: number;
}

export const SYSTEMS: SystemDef[] = [];
export function registerSystem(s: SystemDef): void {
  const i = SYSTEMS.findIndex((x) => x.id === s.id);
  if (i >= 0) SYSTEMS[i] = s;
  else SYSTEMS.push(s);
  SYSTEMS.sort((a, b) => a.order - b.order);
}

export type StartFn = (sim: Simulation) => void;
const STARTS: Record<string, StartFn> = {
  WRECK: (sim) => startWreck(sim.state, sim.rng("start")),
};
export function registerStart(id: string, fn: StartFn): void {
  STARTS[id] = fn;
}
for (const m of MODES) if (!m.wreck) registerStart(m.id, (sim) => spawnPeoples(sim.state, sim.rng("start"), m));

const SIZES = { SMALL: [64, 60, 5], STANDARD: [80, 75, 6], LARGE: [100, 94, 8] } as const;
/** World-generation parameters for a setup (shared by the sim and the renderer so both build the same map). */
export function worldParamsFor(setup: Pick<SimSetup, "seed" | "volcanoDensity"> & { worldSize?: SimSetup["worldSize"] }) {
  const [width, height, continents] = SIZES[setup.worldSize ?? "STANDARD"] ?? SIZES.STANDARD;
  return { seed: setup.seed, volcanoDensity: setup.volcanoDensity, width, height, continents };
}

/** Fill a partial setup: the mode's own defaults (seaworms, dragons) under the caller's explicit choices. */
export function fullSetup(setup: Partial<SimSetup>): SimSetup {
  const mode = MODE_INDEX[setup.startMode ?? DEFAULT_SETUP.startMode];
  return { ...DEFAULT_SETUP, ...(mode?.defaults ?? {}), ...(mode && !mode.wreck ? { natives: false } : {}), ...setup };
}

export class Simulation {
  state: SimState;
  private rngs = new Map<string, Rng>();
  private baseSeed: number;

  constructor(setup: Partial<SimSetup> = {}) {
    const full = fullSetup(setup);
    this.baseSeed = hashSeed("arklandia-sim", full.seed);
    const world = generateWorld(worldParamsFor(full));
    const N = world.grid.count;
    this.state = {
      setup: full,
      world,
      year: 0,
      nextId: { settlement: 0, faction: 0, culture: 0, character: 0, house: 0, chronicle: 0, egg: 0 },
      settlements: [],
      factions: [],
      cultures: [],
      characters: [],
      living: [],
      houses: [],
      chronicle: [],
      stats: [],
      firsts: {},
      tileOwner: new Int32Array(N).fill(-1),
      tileSettlement: new Int32Array(N).fill(-1),
      counters: {},
      homeland: null,
      dragons: [],
      livingDragons: [],
      eggs: [],
      dragonStats: { hatched: 0, killed: 0, killedBySpecies: {}, hatchedBySpecies: {}, flights: 0, flightDeaths: 0, raidDeaths: 0, eruptions: 0, supervolcanoes: 0 },
      faiths: [],
      ext: {},
    };
    this.state.year = 1;
    const start = STARTS[full.startMode] ?? STARTS.WRECK;
    start(this);
    for (const s of SYSTEMS) if (s.id.startsWith("init:")) s.run(this);
    const mode = MODE_INDEX[full.startMode];
    if (mode) afterInit(this, mode);
    recomputeCatchments(this.state);
    updateFactionPop(this.state);
    initPlayer(this.state);
    this.sample();
  }

  /** Named, independent random stream (keeps systems from perturbing each other's rolls). */
  rng(name: string): Rng {
    let r = this.rngs.get(name);
    if (!r) {
      r = new Rng(hashSeed(this.baseSeed, name));
      this.rngs.set(name, r);
    }
    return r;
  }

  get year(): number {
    return this.state.year;
  }

  step(): void {
    const s = this.state;
    // the god's recorded acts happen between the years, exactly where they were cast
    replayActs(s, this.rng("god"));
    // Decisive Moments opened last year resolve now, with every nudge laid on them (§34.3)
    resolveMoments(s);
    s.year++;
    for (const sys of SYSTEMS) {
      if (sys.id.startsWith("init:")) continue;
      if (sys.every && s.year % sys.every !== 0) continue;
      sys.run(this);
    }
  }

  /** A deep copy of the world and every random stream: for Undo, and for the Oracle's Glimpse. */
  snapshot(): { state: SimState; rngs: [string, [number, number, number, number]][] } {
    // the hex grid is a class and never changes: share it; everything else is copied deeply
    const { world, ...rest } = this.state;
    const { grid, ...wrest } = world;
    const state = { ...structuredClone(rest), world: { ...structuredClone(wrest), grid } } as SimState;
    return { state, rngs: [...this.rngs].map(([k, r]) => [k, r.getState()]) };
  }
  /** every random stream's state, for save files */
  rngStates(): [string, [number, number, number, number]][] {
    return [...this.rngs].map(([k, r]) => [k, r.getState()]);
  }
  restore(snap: { state: SimState; rngs: [string, [number, number, number, number]][] }): void {
    this.state = snap.state;
    this.rngs.clear();
    for (const [k, st] of snap.rngs) {
      const r = new Rng(0);
      r.setState(st);
      this.rngs.set(k, r);
    }
  }
  /** A separate copy that can be run ahead without touching this one. */
  fork(): Simulation {
    const sim = Object.create(Simulation.prototype) as Simulation;
    sim.rngs = new Map();
    sim.baseSeed = this.baseSeed;
    sim.restore(this.snapshot());
    // the copy must not replay the god's acts a second time
    sim.state.setup = { ...sim.state.setup, acts: [] };
    return sim;
  }

  sample(): void {
    const s = this.state;
    const pop: Record<string, number> = {};
    for (const st of s.settlements) {
      if (!st.alive) continue;
      for (const g of st.pops) pop[g.species] = (pop[g.species] ?? 0) + g.count;
    }
    const dragons = (s.ext.dragonsAlive as number) ?? 0;
    const sample: StatsSample = {
      year: s.year,
      popBySpecies: pop,
      settlements: s.settlements.filter((x) => x.alive).length,
      factions: s.factions.filter((f) => f.alive).length,
      dragons,
      riders: (s.ext.ridersAlive as number) ?? 0,
      mages: (s.ext.magesAlive as number) ?? 0,
      maxEra: Math.max(1, ...s.factions.filter((f) => f.alive).map(maxEra)),
      houses: s.houses.filter((h) => h.extinct < 0).length,
      gods: (s.ext.godsAlive as number) ?? 0,
    };
    s.stats.push(sample);
  }
}

// ---- core systems (M2) ------------------------------------------------------------------
registerSystem({ id: "init:dragons", order: 0, run: (sim) => initDragons(sim.state, sim.rng("dragons-init")) });
// Faction Mode (§2.6): the player's realm, and its successor if it falls
registerSystem({ id: "player", order: 99, run: (sim) => playerStep(sim.state) });
registerSystem({ id: "volcanoes", order: 5, run: (sim) => volcanoStep(sim.state, sim.rng("volcanoes")) });
registerSystem({ id: "dragonlife", order: 20, run: (sim) => dragonLife(sim.state, sim.rng("dragons")) });
registerSystem({ id: "flights", order: 30, run: (sim) => burningFlights(sim.state, sim.rng("flights")) });
registerSystem({ id: "raids", order: 31, run: (sim) => dragonRaids(sim.state, sim.rng("raids")) });
registerSystem({ id: "calendar", order: 64, run: (sim) => calendarStep(sim.state, sim.rng("calendar")) });
registerSystem({ id: "harvest", order: 10, run: (sim) => rollHarvests(sim.state, sim.rng("harvest")) });
registerSystem({ id: "growth", order: 40, run: (sim) => growSettlements(sim.state, sim.rng("growth")) });
registerSystem({ id: "lifecycle", order: 41, run: (sim) => lifeCycle(sim.state, sim.rng("life")) });
registerSystem({ id: "actions", order: 50, run: (sim) => characterActions(sim.state, sim.rng("actions")) });
// records fade slowly: decaying them every 4 years (4 years' worth at once) saves time on a long run
registerSystem({ id: "records", order: 60, every: 4, run: (sim) => decayRecords(sim.state, 4) });
registerSystem({ id: "factionpop", order: 61, run: (sim) => updateFactionPop(sim.state) });
registerSystem({ id: "tech", order: 62, run: (sim) => techStep(sim.state, sim.rng("tech")) });
registerSystem({ id: "spreadrecords", order: 63, run: (sim) => spreadRecords(sim.state, sim.rng("records")) });
registerSystem({
  id: "colonise",
  order: 80,
  run: (sim) =>
    colonise(sim.state, sim.rng("colonise"), (ns, from) => {
      // A notable from the mother town leads the colony.
      const st = sim.state;
      const cands = st.living.map((id) => st.characters[id]).filter((c) => c.settlement === from.id && st.year - c.born > 16 && c.role !== "ruler");
      if (cands.length) {
        const leader = cands[Math.floor(sim.rng("colonise").next() * cands.length)];
        leader.settlement = ns.id;
        ns.founderChar = leader.id;
      }
    }),
});
registerSystem({ id: "riders", order: 55, run: (sim) => ridersStep(sim.state, sim.rng("riders")) });
registerSystem({ id: "politics", order: 100, run: (sim) => politicsStep(sim.state, sim.rng("politics")) });
registerSystem({ id: "peoples", order: 85, run: (sim) => peoplesStep(sim.state, sim.rng("peoples")) });
registerSystem({ id: "faith", order: 105, run: (sim) => faithStep(sim.state, sim.rng("faith")) });
registerSystem({ id: "disease", order: 120, run: (sim) => diseaseStep(sim.state, sim.rng("disease")) });
registerSystem({ id: "factions", order: 110, run: (sim) => factionUpkeep(sim.state) });
registerSystem({ id: "succession", order: 111, run: (sim) => successions(sim.state, sim.rng("succession")) });
registerSystem({ id: "homeland", order: 130, run: (sim) => homelandStep(sim.state) });
registerSystem({ id: "works", order: 115, run: (sim) => {
  worksStep(sim.state, sim.rng("works"));
  worksUpkeep(sim.state);
} });
registerSystem({ id: "afterlife", order: 121, every: 5, run: (sim) => afterlifeStep(sim.state, sim.rng("afterlife")) });
registerSystem({ id: "creatures", order: 122, run: (sim) => creatureStep(sim.state, sim.rng("creatures")) });
registerSystem({ id: "godwars", order: 119, run: (sim) => godWarStep(sim.state, sim.rng("godwars")) });
registerSystem({ id: "pantheons", order: 118, run: (sim) => pantheonStep(sim.state, sim.rng("pantheons")) });
registerSystem({ id: "god", order: 1, run: (sim) => godStep(sim.state, sim.rng("god-year")) });
registerSystem({ id: "magic", order: 112, run: (sim) => magicStep(sim.state, sim.rng("magic")) });
registerSystem({ id: "elders", order: 32, every: 5, run: (sim) => eldersStep(sim.state, sim.rng("elders")) });
registerSystem({ id: "mounts", order: 116, every: 10, run: (sim) => mountsStep(sim.state, sim.rng("mounts")) });
registerSystem({ id: "climate", order: 3, run: (sim) => climateStep(sim.state, sim.rng("climate")) });
registerSystem({ id: "ruins", order: 141, every: 5, run: (sim) => ruinsStep(sim.state, sim.rng("ruins")) });
registerSystem({ id: "namedrift", order: 140, every: 5, run: (sim) => nameDriftStep(sim.state, sim.rng("namedrift")) });
registerSystem({ id: "extinctions", order: 199, every: 5, run: (sim) => extinctions(sim.state) });
registerSystem({ id: "wager", order: 202, every: 10, run: (sim) => void evaluateWager(sim.state, sim.year >= sim.state.setup.runLength) });
registerSystem({ id: "stats", order: 200, every: 10, run: (sim) => sim.sample() });
registerSystem({ id: "compress", order: 201, every: 100, run: (sim) => compressChronicle(sim.state) });

export { settlementPop };
