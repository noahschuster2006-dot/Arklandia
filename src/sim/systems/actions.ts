// Character actions (§8.3): each adult notable may take one action a year, weighted by traits and role.
// Later milestones register more actions (egg theft, forge, hunts, voyages, rebellion…) via registerAction.
import type { Rng } from "../rng";
import type { Character, Settlement, SimState } from "../state";
import { T } from "../state";
import { SPECIES } from "../content";
import { copyRecord } from "./knowledge";

export interface ActionDef {
  id: string;
  /** weight for this character now (0 = not available) */
  weight: (state: SimState, c: Character, s: Settlement) => number;
  run: (state: SimState, rng: Rng, c: Character, s: Settlement) => void;
}

const ACTIONS: ActionDef[] = [];
export function registerAction(a: ActionDef): void {
  const i = ACTIONS.findIndex((x) => x.id === a.id);
  if (i >= 0) ACTIONS[i] = a;
  else ACTIONS.push(a);
}

registerAction({
  id: "copy",
  weight: (_s, c, s) => (s.records.length ? (c.role === "scribe" || c.role === "priest" ? 1.5 : 0.15) * (c.traits[T.CURIOSITY] + c.traits[T.PIETY]) : 0),
  run: (state, _rng, c, s) => {
    copyRecord(state, c, s);
  },
});

registerAction({
  id: "study",
  weight: (_s, c) => (c.role === "scribe" || c.role === "smith" ? 1 : 0.3) * c.traits[T.CURIOSITY] ** 2,
  run: (state, _rng, c) => {
    const sp = (state.ext.studyPoints as Record<number, number>) ?? (state.ext.studyPoints = {});
    sp[c.faction] = (sp[c.faction] ?? 0) + c.traits[T.CURIOSITY] * 4 * (c.flags & 1 ? 3 : 1);
  },
});

registerAction({
  id: "rest",
  weight: () => 0.6,
  run: () => {},
});

export function characterActions(state: SimState, rng: Rng): void {
  const n = state.living.length;
  // Only a slice of notables act each year (keeps 6,000 characters cheap).
  for (let k = 0; k < n; k++) {
    if (!rng.chance(0.35)) continue;
    const c = state.characters[state.living[k]];
    if (c.died >= 0 || state.year - c.born < SPECIES[c.species].maturity) continue;
    const s = state.settlements[c.settlement];
    if (!s?.alive) continue;
    let total = 0;
    const w: number[] = [];
    for (const a of ACTIONS) {
      const x = Math.max(0, a.weight(state, c, s));
      w.push(x);
      total += x;
    }
    if (total <= 0) continue;
    let roll = rng.next() * total;
    for (let i = 0; i < ACTIONS.length; i++) {
      roll -= w[i];
      if (roll < 0) {
        ACTIONS[i].run(state, rng, c, s);
        break;
      }
    }
  }
}
