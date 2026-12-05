// Ruins and archaeology (§24). Every fallen town leaves a ruin holding whatever survived: its records,
// the memory of what it knew, the remains of its Great Works. Ruins sink into the earth over the
// centuries (harder to find, better kept). Curious neighbours, miners and new settlers dig them up, and
// later ages rediscover the earlier ones.
import { realmMagic } from "./magic";
import { emit } from "../chronicle";
import type { Rng } from "../rng";
import type { KRecord, SimState } from "../state";
import { T } from "../state";
import { addRecord, DECAY, READABLE, recordTitle } from "./knowledge";
import { TECH_INDEX, TECHS } from "../content";

export interface Ruin {
  settlement: number;
  tile: number;
  year: number;
  cause: string;
  /** 0..1: how deep it lies */
  buried: number;
  found: boolean;
  /** the name it had when it fell */
  name?: string;
  /** arts its realm practised when it fell ("what they knew") */
  knew?: string[];
  /** Great Works that stood there */
  works?: string[];
  /** year it was excavated, and by which town */
  dugYear?: number;
  dugBy?: number;
}

export const ruinsOf = (state: SimState): Ruin[] => ((state.ext.ruins as Ruin[]) ??= []);

/** Record what a falling town knew (called from abandonSettlement). */
export function makeRuin(state: SimState, settlementId: number, cause: string): Ruin {
  const s = state.settlements[settlementId];
  const f = state.factions[s.faction];
  const knew = f ? TECHS.filter((t) => f.tech.known[t.index]).map((t) => t.id) : [];
  const r: Ruin = { settlement: s.id, tile: s.tile, year: state.year, cause, buried: 0, found: false, name: s.name, knew, works: s.buildings.filter((b) => b.startsWith("gw_")) };
  ruinsOf(state).push(r);
  state.ext.ruinsVer = ((state.ext.ruinsVer as number) ?? 0) + 1;
  return r;
}

/** Every 5 years: ruins sink and their records rot; neighbours dig. */
export function ruinsStep(state: SimState, rng: Rng): void {
  const ruins = ruinsOf(state);
  if (!ruins.length) return;
  const { grid } = state.world;
  for (const r of ruins) {
    const s = state.settlements[r.settlement];
    r.buried = Math.min(1, r.buried + 0.012);
    // records in a ruin rot, more slowly the deeper they lie, and much more slowly in a Great Library's ruin
    if (s && !r.found && s.records.length) {
      const keep = (1 - r.buried * 0.8) * (r.works?.includes("gw_great_library") ? 0.2 : 1);
      for (const rec of s.records) rec.integrity -= DECAY[rec.medium] * 5 * 0.5 * keep;
      s.records = s.records.filter((x) => x.integrity > 0.05);
    }
    if (r.found) continue;
    // who is close enough to dig? a town on the very spot, or within two hexes
    let digger = -1;
    let onSite = false;
    const here = state.tileSettlement[r.tile];
    if (here >= 0 && here !== r.settlement && state.settlements[here]?.alive) {
      digger = here;
      onSite = true;
    } else {
      outer: for (let k = 0; k < 6; k++) {
        const n = grid.neighbors[r.tile * 6 + k];
        if (n < 0) continue;
        for (const m of [n, ...Array.from({ length: 6 }, (_, j) => grid.neighbors[n * 6 + j])]) {
          if (m < 0) continue;
          const t = state.tileSettlement[m];
          if (t >= 0 && t !== r.settlement && state.settlements[t]?.alive) {
            digger = t;
            break outer;
          }
        }
      }
    }
    if (digger < 0) continue;
    const d = state.settlements[digger];
    const f = state.factions[d.faction];
    const ruler = f ? state.characters[f.ruler] : undefined;
    const curiosity = ruler && ruler.died < 0 ? ruler.traits[T.CURIOSITY] : 0.4;
    const miners = f?.tech.known[TECH_INDEX.DEEP_MINING] ? 0.02 : 0;
    // Earth mages feel the old walls under the soil (§21.2)
    const earth = Math.min(0.1, realmMagic(state, f, "EARTH") * 0.02);
    const p = (onSite ? 0.25 : 0.02 + curiosity * 0.04 + miners + earth) * (1 - r.buried * 0.6);
    if (!rng.chance(p)) continue;
    excavate(state, r, digger);
  }
}

/** Dig up the nearest unexcavated ruin within `radius` of a town (a champion's quest, §2.5). Returns its name. */
export function excavateNearest(state: SimState, from: { id: number; tile: number }, radius: number): string | null {
  const g = state.world.grid;
  let best: Ruin | undefined;
  let bd = Infinity;
  for (const r of ruinsOf(state)) {
    if (r.found) continue;
    const d = g.distance(r.tile, from.tile);
    if (d <= radius && d < bd) {
      bd = d;
      best = r;
    }
  }
  if (!best) return null;
  excavate(state, best, from.id);
  return best.name ?? "a lost town";
}

function excavate(state: SimState, r: Ruin, digger: number): void {
  const d = state.settlements[digger];
  const s = state.settlements[r.settlement];
  const f = state.factions[d.faction];
  r.found = true;
  r.dugYear = state.year;
  r.dugBy = digger;
  state.ext.ruinsVer = ((state.ext.ruinsVer as number) ?? 0) + 1;
  // readable records come home; deeper ruins kept them better
  const found: KRecord[] = [];
  for (const rec of s?.records ?? []) {
    if (rec.integrity < READABLE) continue;
    found.push(addRecord(state, d, { ...rec, integrity: Math.min(1, rec.integrity * (0.8 + r.buried * 0.2)), medium: rec.medium }));
  }
  if (s) s.records = [];
  // the shape of the old town hints at what its builders knew: lost arts are easier to rediscover
  const hints = (r.knew ?? []).filter((t) => f && !f.tech.known[TECH_INDEX[t]] && !f.tech.everKnown[TECH_INDEX[t]]);
  if (f) for (const t of hints.slice(0, 3)) f.tech.progress[TECH_INDEX[t]] += TECHS[TECH_INDEX[t]].cost * 0.25;
  const newArts = found.filter((x) => x.kind === "TECH" && f && !f.tech.known[TECH_INDEX[x.subject]]);
  const titles = found.slice(0, 3).map((x) => recordTitle(state, x));
  const age = state.year - r.year;
  const what = found.length
    ? `They brought out ${found.length} record${found.length > 1 ? "s" : ""}: ${titles.join("; ")}${found.length > 3 ? "; and more" : ""}.`
    : hints.length ? "No writing survived, but the ruins showed how their builders had worked." : "Nothing readable survived; only broken walls and bones.";
  emit(state, {
    type: "ruins_found", imp: newArts.length ? 4 : found.length ? 3 : 2, tile: r.tile, settlements: [digger, r.settlement], factions: f ? [f.id] : [],
    text: `Diggers from ${d.name} uncovered the ruins of ${r.name ?? s?.name ?? "a lost town"}, ${age > 1000 ? `buried for ${Math.round(age / 100) * 100} years` : `fallen in Y${r.year}`} (${r.cause}). ${what}${newArts.length ? ` ${f!.name} had forgotten ${newArts.map((x) => TECHS[TECH_INDEX[x.subject]].name).join(" and ")}.` : ""}`,
  });
}
