// Great Works (§25): long projects rulers begin from ambition, piety, curiosity or fear. They eat labour
// for decades or centuries, may be finished by later dynasties or abandoned, and once standing they change
// the world (`effect` hooks elsewhere in the sim). They fall into ruin with their city.
import { realmMagic } from "./magic";
import worksData from "../../data/works.json";
import { emit } from "../chronicle";
import { TECH_INDEX } from "../content";
import type { Rng } from "../rng";
import type { Faction, Settlement, SimState } from "../state";
import { T } from "../state";
import { settlementPop } from "../util";

export interface WorkDef { id: string; name: string; cost: number; needs: string[]; when: string[]; motive: keyof typeof T; effect: string }
export const WORKS: WorkDef[] = worksData.works as WorkDef[];
export const WORK_BY_ID: Record<string, WorkDef> = Object.fromEntries(WORKS.map((w) => [w.id, w]));

export interface Project {
  id: number;
  work: string;
  settlement: number;
  faction: number;
  /** who began it */
  founder: number;
  started: number;
  progress: number;
  /** "building" | "done" | "abandoned" | "ruined" */
  status: string;
  ended: number;
}

export const projectsOf = (state: SimState): Project[] => ((state.ext.works as Project[]) ??= []);
export const hasWork = (s: Settlement | undefined, id: string): boolean => !!s?.buildings.includes(id);

function eligible(state: SimState, f: Faction, s: Settlement, w: WorkDef): boolean {
  if (s.buildings.includes(w.id)) return false;
  if (!w.needs.every((t) => f.tech.known[TECH_INDEX[t]])) return false;
  const { grid, tiles } = state.world;
  for (const c of w.when) {
    if (c === "coastal" && !grid.neighbors.subarray(s.tile * 6, s.tile * 6 + 6).some((n) => n >= 0 && !tiles.land[n])) return false;
    if (c === "dwarf" && f.species !== "DWARF") return false;
    if (c === "raided" && s.burned < 2 && s.dragonDeaths < 50) return false;
    if (c === "calendars" && !s.calendars.length) return false;
    if (c === "bones" && f.dragonBone < 15) return false;
    if (c === "codex" && !s.records.some((r) => r.kind === "CODEX" && r.subject !== "FORGE_HATCHING")) return false;
  }
  return true;
}

/** Every year: projects advance; every 5 years a ruler may begin one. */
export function worksStep(state: SimState, rng: Rng): void {
  const projects = projectsOf(state);
  for (const p of projects) {
    if (p.status !== "building") continue;
    const s = state.settlements[p.settlement];
    const w = WORK_BY_ID[p.work];
    if (!s?.alive) {
      p.status = "ruined";
      p.ended = state.year;
      continue;
    }
    // a town that changes hands carries the half-built work to its new masters, who may not care
    if (s.faction !== p.faction) {
      p.faction = s.faction;
      if (rng.chance(0.5)) {
        abandon(state, p, s, `${state.factions[s.faction]?.name ?? "Its new masters"} had no use for it`);
        continue;
      }
    }
    const f = state.factions[s.faction];
    if (!f) continue;
    // labour comes from the whole realm; plague, war and dark years slow it
    const slow = (f.wars.length ? 0.6 : 1) * (s.plague > 0.2 ? 0.5 : 1) * (((state.ext.darkYears as number) ?? 0) > 0 ? 0.4 : 1);
    // Earth mages raise walls and works twice as fast (§21.2)
    const earth = 1 + Math.min(1, realmMagic(state, f, "EARTH") * 0.1);
    p.progress += (4 * Math.sqrt(f.pop) * slow * earth) / w.cost;
    if (p.progress >= 1) {
      p.status = "done";
      p.ended = state.year;
      s.buildings.push(w.id);
      onComplete(state, f, s, w);
      const by = state.characters[f.ruler];
      emit(state, {
        type: "great_work", imp: 4, tile: s.tile, settlements: [s.id], factions: [f.id], chars: by ? [by.id] : [],
        text: `${cap(w.name)} of ${s.name} was finished in the reign of ${by?.name ?? "no one remembered"}, ${state.year - p.started} years after ${state.characters[p.founder]?.name ?? "its founder"} began it.`,
      });
    } else if (state.year - p.started > 250 && rng.chance(0.02)) {
      abandon(state, p, s, "the realm had forgotten why it was begun");
    }
  }
  if (state.year % 5) return;
  for (const f of state.factions) {
    if (!f.alive || f.pop < 4000) continue;
    if (projects.some((p) => p.status === "building" && p.faction === f.id)) continue;
    const ruler = state.characters[f.ruler];
    if (!ruler || ruler.died >= 0) continue;
    if (!rng.chance(0.012 * Math.max(0.05, ...WORKS.map((w) => ruler.traits[T[w.motive]] ?? 0.5)) * (0.5 + ruler.traits[T.AMBITION]))) continue;
    startWork(state, rng, f, false);
  }
}

/** A ruler begins a Great Work at one of the realm's biggest towns. Returns its name, or null if none fits. */
export function startWork(state: SimState, rng: Rng, f: Faction, force: boolean): string | null {
  const projects = projectsOf(state);
  const ruler = state.characters[f.ruler];
  if (!ruler || ruler.died >= 0) return null;
  const cap0 = state.settlements[f.capital];
  if (!cap0?.alive) return null;
  // the biggest towns host the great works
  const towns = state.settlements.filter((s) => s.alive && s.faction === f.id).sort((a, b) => settlementPop(b) - settlementPop(a)).slice(0, 3);
  const options: [WorkDef, Settlement, number][] = [];
  for (const w of WORKS) for (const s of towns) if (eligible(state, f, s, w)) options.push([w, s, ruler.traits[T[w.motive]] ?? 0.5]);
  if (!options.length) return null;
  void force;
  const [w, s] = rng.weighted(options, options.map((o) => o[2] ** 2 + 0.05));
  projects.push({ id: projects.length, work: w.id, settlement: s.id, faction: f.id, founder: ruler.id, started: state.year, progress: 0, status: "building", ended: -1 });
  const why = { CURIOSITY: "to hold all that was known", PIETY: "for the glory of the gods", COURAGE: "against the dragons", AMBITION: "so that the realm would be remembered" }[w.motive as string] ?? "";
  emit(state, {
    type: "great_work_begun", imp: 3, tile: s.tile, settlements: [s.id], factions: [f.id], chars: [ruler.id],
    text: `${ruler.name} of ${f.name} began ${w.name} at ${s.name}, ${why}.`,
  });
  return w.name;
}

function abandon(state: SimState, p: Project, s: Settlement, why: string): void {
  p.status = "abandoned";
  p.ended = state.year;
  emit(state, {
    type: "great_work_abandoned", imp: 3, tile: s.tile, settlements: [s.id], factions: [s.faction],
    text: `Work on ${WORK_BY_ID[p.work].name} of ${s.name} stopped after ${state.year - p.started} years, ${Math.round(p.progress * 100)}% built: ${why}.`,
  });
}

function onComplete(_state: SimState, f: Faction, s: Settlement, w: WorkDef): void {
  if (w.effect === "bones") f.dragonBone += 25;
  if (w.effect === "prestige") f.stability = Math.min(1, f.stability + 0.2);
  if (w.effect === "trade") s.wealth += 5;
}

/** Ongoing effects that run each year (the rest are hooks where the thing happens). */
export function worksUpkeep(state: SimState): void {
  for (const s of state.settlements) {
    if (!s.alive || !s.buildings.length) continue;
    if (s.buildings.includes("gw_great_canal")) s.wealth += 0.05;
    if (s.buildings.includes("gw_colossus")) {
      const f = state.factions[s.faction];
      if (f) f.stability = Math.min(1, f.stability + 0.002);
    }
  }
}

const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
