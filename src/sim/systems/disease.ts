// Plague (§12.2): outbreaks in dense, starving or dragon-smoked cities; spread along contact; scaled by
// species resistance (applied in growSettlements via settlement.plague).
import { isSpared } from "../god";
import { emit, grim } from "../chronicle";
import { SPECIES } from "../content";
import type { Rng } from "../rng";
import type { Settlement, SimState } from "../state";
import { settlementPop } from "../util";
import { groupPlagueResist } from "./peoples";

interface Outbreak {
  name: string;
  start: number;
  origin: number;
  towns: number[];
  popBefore: number;
  reported: boolean;
}

const NAMES = ["the Sweating Sickness", "the Grey Cough", "the Red Flux", "the Spotted Death", "the Shaking Fever",
  "the Black Swell", "the Bone Fever", "the Weeping Pox", "the Ash Lung", "the Bloody Flux"];

export function diseaseStep(state: SimState, rng: Rng): void {
  const list = (state.ext.outbreaks as Outbreak[]) ?? (state.ext.outbreaks = []);
  const dark = ((state.ext.darkYears as number) ?? 0) > 0;
  const towns = state.settlements.filter((s) => s.alive);
  // new outbreaks
  for (const s of towns) {
    if (s.plague > 0 || isSpared(state, s)) continue;
    const pop = settlementPop(s);
    if (pop < 2500) continue;
    const crowd = pop / Math.max(1, s.K);
    const hunger = s.food < 0.15 ? 2 : 1;
    const p = 0.0009 * Math.sqrt(pop / 10000) * crowd * hunger * (dark ? 4 : 1);
    if (!rng.chance(p)) continue;
    const ob: Outbreak = { name: rng.pick(NAMES), start: state.year, origin: s.id, towns: [s.id], popBefore: 0, reported: false };
    s.plague = rng.range(0.12, 0.25);
    list.push(ob);
  }
  // spread along roads and sea lanes
  const { grid } = state.world;
  for (const ob of list) {
    if (ob.reported) continue;
    const sick = ob.towns.map((id) => state.settlements[id]).filter((x) => x.alive && x.plague > 0.05);
    for (const s of sick) {
      for (const o of towns) {
        if (o.plague > 0 || ob.towns.includes(o.id) || isSpared(state, o)) continue;
        const d = grid.distance(s.tile, o.tile);
        if (d > 7) continue;
        if (rng.chance(0.25 / d)) {
          o.plague = s.plague * rng.range(0.6, 1);
          ob.towns.push(o.id);
        }
      }
    }
    // once the disease has burned out, write it up
    const active = ob.towns.some((id) => state.settlements[id].plague > 0.02);
    if (!active && state.year - ob.start > 2) report(state, ob);
  }
  if (list.length > 40) state.ext.outbreaks = list.filter((o) => !o.reported || state.year - o.start < 10);
}

function report(state: SimState, ob: Outbreak) {
  ob.reported = true;
  // estimated deaths: about plague × 1.5 of the affected towns' people (it decays 0.05/yr)
  let dead = 0;
  for (const id of ob.towns) {
    const s = state.settlements[id];
    for (const g of s.pops) dead += Math.round(g.count * 0.25 * (1 - groupPlagueResist(g)) * SPECIES[g.species].plagueMul);
  }
  const origin: Settlement = state.settlements[ob.origin];
  if (dead < 300) return;
  emit(state, {
    type: "plague", imp: dead > 50000 ? 5 : dead > 5000 ? 4 : 3, tile: origin.tile, settlements: ob.towns.slice(0, 20), deaths: dead,
    text: `${ob.name.charAt(0).toUpperCase() + ob.name.slice(1)} broke out in ${origin.name} in Year ${ob.start} and spread to ${ob.towns.length - 1} other towns. ${grim(state,
      `Perhaps ${dead.toLocaleString()} died; the dead were burned in pits outside the walls, and the sick were shut in their houses to die.`,
      `Perhaps ${dead.toLocaleString()} died.`)}`,
  });
}
