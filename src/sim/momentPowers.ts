// Nudges (§34.3): the god's small acts on a waiting Moment. Each is a recorded act (target = the Moment's id,
// param = the side it favours), so a world replays exactly; it shifts the odds and is told in the Chronicle
// only when the Moment resolves, and only if it came true.
import type { Fx } from "./god";
import { MOMENT_KINDS, NUDGES, findPending, nudgeText, sideOdds } from "./moments";

export const MOMENT_EFFECTS: Record<string, Fx> = {};
for (const n of NUDGES) {
  MOMENT_EFFECTS[n.id] = (state, _rng, act) => {
    const m = findPending(state, act.target);
    if (!m || !n.kinds.includes(m.kind)) return null;
    const side = act.param === "1" ? 1 : 0;
    // the same nudge cannot be laid twice on one side
    if (m.hands.some((h) => h.god === -1 && h.power === n.id && h.side === side)) return null;
    const before = sideOdds(m, side);
    m.hands.push({ side, shift: n.shift, text: nudgeText(n, m, side), god: -1, power: n.id });
    const after = sideOdds(m, side);
    return {
      silent: true,
      where: { tile: m.tile },
      text: `${n.name} for ${m.sides[side]} (${MOMENT_KINDS[m.kind]?.name ?? m.kind} at ${m.place}): ${Math.round(before * 100)}% → ${Math.round(after * 100)}%.`,
    };
  };
}
