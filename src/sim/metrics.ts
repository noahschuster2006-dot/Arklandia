// Run metrics for the batch tuner (M9, §17, F10): one tracker per run samples the world every few years and
// reports a flat set of numbers that the per-mode balance sheets (data/balance.json) are checked against.
// Pure and read-only, so it runs headless beside the simulation.
import type { SimState } from "./state";
import { CF } from "./state";
import { SPECIES, TECH_INDEX } from "./content";
import { DRAGON_SPECIES } from "./systems/dragons";
import { settlementPop } from "./util";

export type Metrics = Record<string, number>;

const TRACKED_TECHS = ["GUNPOWDER", "PRINTING", "STEAM_ENGINE", "ELECTRICITY"] as const;
const FIRSTS: Record<string, string> = {
  calendar: "first_calendar",
  forgeHatching: "first_forge_hatching",
  homeland: "homeland_found",
  ironLost: "iron_lost",
  weaponized: "first_weaponized_flight",
  flightLed: "first_flight_led",
};

export class RunTracker {
  private techFirst: Record<string, number> = {};
  private techLost: Record<string, number> = {};
  private knewLast: Record<string, boolean> = {};
  /** losses by single realms (a realm that practised the art and no longer does), per tech */
  private realmLost: Record<string, number> = {};
  private realmKnew = new Map<number, Set<string>>();
  private speciesGone: Record<string, number> = {};
  private speciesSeen: Record<string, boolean> = {};
  private riderYears: number[] = [];
  private peakRiders = 0;
  private foundingHousesGone = -1;
  private foundingHousesHalf = -1;

  private lastEntry = -1;
  private burned = 0;

  /** call every year (the heavier work runs every 10 years) */
  sample(state: SimState): void {
    // new Chronicle entries (scanned as they come: old ones are compressed away later)
    const first = state.settlements[0];
    for (let i = state.chronicle.length - 1; i >= 0; i--) {
      const e = state.chronicle[i];
      if (e.id <= this.lastEntry) break;
      if (first && BURNS.has(e.type) && e.settlements?.includes(first.id)) this.burned = 1;
    }
    if (state.chronicle.length) this.lastEntry = state.chronicle[state.chronicle.length - 1].id;
    if (state.year % 10 !== 0) return;
    const alive = state.factions.filter((f) => f.alive);
    for (const t of TRACKED_TECHS) {
      const i = TECH_INDEX[t];
      const knows = alive.some((f) => f.tech.known[i]);
      if (knows && this.techFirst[t] === undefined) this.techFirst[t] = state.year;
      if (!knows && this.knewLast[t]) this.techLost[t] = (this.techLost[t] ?? 0) + 1;
      this.knewLast[t] = knows;
      for (const f of alive) {
        let set = this.realmKnew.get(f.id);
        if (!set) this.realmKnew.set(f.id, (set = new Set()));
        if (f.tech.known[i]) set.add(t);
        else if (set.has(t)) {
          set.delete(t);
          this.realmLost[t] = (this.realmLost[t] ?? 0) + 1;
        }
      }
    }
    const pop = popBySpecies(state);
    for (const sp of Object.keys(SPECIES)) {
      if ((pop[sp] ?? 0) > 0) this.speciesSeen[sp] = true;
      else if (this.speciesSeen[sp] && this.speciesGone[sp] === undefined) this.speciesGone[sp] = state.year;
    }
    let riders = 0;
    for (const id of state.living) if (state.characters[id].flags & CF.RIDER) riders++;
    this.riderYears.push(riders);
    this.peakRiders = Math.max(this.peakRiders, riders);
    const founding = state.houses.filter((h) => h.isFounding);
    const gone = founding.filter((h) => h.extinct >= 0).length;
    if (founding.length && this.foundingHousesHalf < 0 && gone * 2 >= founding.length) this.foundingHousesHalf = state.year;
    if (founding.length && this.foundingHousesGone < 0 && gone === founding.length) this.foundingHousesGone = state.year;
  }

  result(state: SimState, seconds: number): Metrics {
    const m: Metrics = { years: state.year, yearsPerSecond: seconds > 0 ? Math.round(state.year / seconds) : 0 };
    const pop = popBySpecies(state);
    let total = 0;
    for (const sp of Object.keys(SPECIES)) {
      m[`pop.${sp}`] = Math.round(pop[sp] ?? 0);
      total += pop[sp] ?? 0;
      if (this.speciesSeen[sp]) m[`extinct.${sp}`] = this.speciesGone[sp] ?? -1;
    }
    m.pop = Math.round(total);
    m.towns = state.settlements.filter((s) => s.alive).length;
    m.realms = state.factions.filter((f) => f.alive).length;
    const years = (state.ext.firstYears ?? {}) as Record<string, number>;
    for (const [k, key] of Object.entries(FIRSTS)) m[`first.${k}`] = years[key] ?? -1;
    // the loss of iron keeps its year in firsts itself
    m["first.ironLost"] = state.firsts.iron_lost ?? -1;
    for (const t of TRACKED_TECHS) {
      m[`tech.${t}`] = this.techFirst[t] ?? -1;
      m[`lost.${t}`] = this.techLost[t] ?? 0;
      m[`realmLost.${t}`] = this.realmLost[t] ?? 0;
    }
    const ds = state.dragonStats;
    m["dragons.hatched"] = ds.hatched;
    m["dragons.killed"] = ds.killed;
    m["dragons.alive"] = state.livingDragons.length;
    const spAlive = new Set(state.livingDragons.map((id) => state.dragons[id].species));
    for (const e of state.eggs) spAlive.add(e.species);
    m["dragons.species"] = spAlive.size;
    m["dragons.speciesTotal"] = Object.keys(DRAGON_SPECIES).length;
    m.supervolcanoes = ds.supervolcanoes ?? 0;
    m["riders.end"] = this.riderYears[this.riderYears.length - 1] ?? 0;
    m["riders.peak"] = this.peakRiders;
    m["riders.goldenAges"] = goldenAges(this.riderYears);
    m["houses.foundingHalfGone"] = this.foundingHousesHalf;
    m["houses.foundingAllGone"] = this.foundingHousesGone;
    m["founding.burned"] = this.burned;
    m.chronicle = state.chronicle.length;
    return m;
  }
}

export function popBySpecies(state: SimState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of state.settlements) if (s.alive) for (const g of s.pops) out[g.species] = (out[g.species] ?? 0) + g.count;
  return out;
}

/** a "golden age" of riders: a run of at least 50 years with 25+ riders alive (sampled every 10 years); 10–25 is
 *  the ordinary number at the end of a run (§17), so an age is golden above it */
function goldenAges(samples: number[]): number {
  let n = 0, run = 0;
  for (const r of samples) {
    if (r >= 25) run++;
    else {
      if (run >= 5) n++;
      run = 0;
    }
  }
  return n + (run >= 5 ? 1 : 0);
}

// "burned" as in the video: by a Burning Flight or a flight turned on it, not by a lone raider
const BURNS = new Set(["burning_flight", "weaponized_flight"]);

export const totalPop = (state: SimState) => state.settlements.reduce((a, s) => a + (s.alive ? settlementPop(s) : 0), 0);
