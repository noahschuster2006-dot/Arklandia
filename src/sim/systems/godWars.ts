// Wars of the gods (§35.6): gods of rival pantheons go to war in the Heavens over worshippers, holy places and
// old insults. Each battle there is a Decisive Moment; its winner's peoples fight with fresh heart on earth
// (a hand on their sieges and battles), relations between the two faiths' realms sour, and holy wars break
// out. When the war ends, the victor grows and the loser is diminished. False Idols and Mixed modes only.
import { emit } from "../chronicle";
import { momentEmit, onMoment, openMoment, setRivalHands, type Moment, type MomentHand } from "../moments";
import type { Rng } from "../rng";
import type { SimState } from "../state";
import { applyPower } from "../god";
import { atWar, contacts, declareWar, shiftRel } from "./politics";
import { alive, godName, godsActive, godsOf, heavensOf, pantheonOfCulture, tileOfPantheon, type Deity, type Pantheon } from "./pantheons";

export interface GodWar {
  id: number;
  name: string;
  a: number;
  b: number;
  start: number;
  end: number;
  /** battles won by a minus battles won by b */
  score: number;
  battles: number;
  cause: string;
  winner: number;
}
interface GodWarsExt {
  wars: GodWar[];
  /** pantheon id → the year until which its peoples fight with the momentum of a victory in the Heavens */
  momentum: Record<number, { until: number; god: number; shift: number }>;
}
export const godWarsOf = (state: SimState): GodWarsExt => ((state.ext.godWars as GodWarsExt) ??= { wars: [], momentum: {} });
export const activeGodWars = (state: SimState) => godWarsOf(state).wars.filter((w) => w.end < 0);

const might = (g: Deity) => Math.max(1, g.belief + g.bonus) * (1 + g.tier * 0.25);
const pantheonOf = (state: SimState, g: Deity): Pantheon | undefined => heavensOf(state).pantheons[g.pantheon];

export function godWarStep(state: SimState, rng: Rng): void {
  if (!godsActive(state)) return;
  const W = godWarsOf(state);
  const H = heavensOf(state);
  if (state.year % 10 === 7 && activeGodWars(state).length < 2) startWar(state, rng, W);
  for (const w of activeGodWars(state)) {
    const a = H.gods[w.a], b = H.gods[w.b];
    if (!a || !b || !alive(a) || !alive(b)) {
      endWar(state, w, a && alive(a) ? a : b && alive(b) ? b : null, "one of them faded");
      continue;
    }
    if (Math.abs(w.score) >= 3 || state.year - w.start > 40) {
      endWar(state, w, w.score > 0 ? a : w.score < 0 ? b : null, Math.abs(w.score) >= 3 ? "victory" : "exhaustion");
      continue;
    }
    if (rng.chance(0.45)) battle(state, w, a, b);
    // the war spills onto the earth: the two faiths' realms turn on each other (§35.6)
    if (rng.chance(0.25)) spill(state, rng, w, a, b);
  }
}

function startWar(state: SimState, rng: Rng, W: GodWarsExt): void {
  const H = heavensOf(state);
  const cs = contacts(state);
  const busy = new Set(activeGodWars(state).flatMap((w) => [w.a, w.b]));
  const live = H.pantheons.filter((p) => p.faded < 0 && p.stage >= 3 && p.reach.length);
  const cands: { a: Deity; b: Deity; cause: string; w: number }[] = [];
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const p = live[i], q = live[j];
      // they must touch: realms in contact or at war
      let touch = 0, warring = 0;
      for (const fa of p.reach) for (const fb of q.reach) {
        if ((cs[fa] ?? []).includes(fb)) touch++;
        if (atWar(state, fa, fb)) warring++;
      }
      if (!touch && !warring) continue;
      const ga = godsOf(H, p).filter((g) => g.tier >= 2 && !busy.has(g.id) && !g.demoted).sort((x, y) => might(y) - might(x))[0];
      const gb = godsOf(H, q).filter((g) => g.tier >= 2 && !busy.has(g.id) && !g.demoted).sort((x, y) => might(y) - might(x))[0];
      if (!ga || !gb) continue;
      const war = ga.domains.includes("WAR") || gb.domains.includes("WAR");
      const cause = warring ? "the war of their peoples" : war ? "a quarrel over the field of battle" : rng.pick(["a holy place both claimed", "worshippers who had changed their prayers", "an insult in an old hymn", "the same mountain"]);
      cands.push({ a: ga, b: gb, cause, w: 1 + warring * 2 + (war ? 1 : 0) + (ga.traits[4] + gb.traits[4]) });
    }
  }
  if (!cands.length || !rng.chance(0.35)) return;
  const c = rng.weighted(cands, cands.map((x) => x.w));
  const pa = pantheonOf(state, c.a)!, pb = pantheonOf(state, c.b)!;
  const w: GodWar = {
    id: W.wars.length, a: c.a.id, b: c.b.id, start: state.year, end: -1, score: 0, battles: 0, cause: c.cause, winner: -1,
    name: `War of ${c.a.name} and ${c.b.name}`,
  };
  W.wars.push(w);
  for (const r of [[c.a, c.b], [c.b, c.a]]) if (!r[0].relations.some((x) => x.god === r[1].id && x.kind === "RIVAL")) r[0].relations.push({ god: r[1].id, kind: "RIVAL" });
  emit(state, { type: "god_war", imp: 4, tile: tileOfPantheon(state, pa), gods: [c.a.id, c.b.id], factions: [...pa.reach.slice(0, 2), ...pb.reach.slice(0, 2)],
    text: `War broke out in the Heavens: ${c.a.name}, ${c.a.epithet}, and ${c.b.name}, ${c.b.epithet}, over ${c.cause}. Priests on both sides called their peoples to prayer, and to arms.` });
}

function battle(state: SimState, w: GodWar, a: Deity, b: Deity): void {
  const pa = pantheonOf(state, a), pb = pantheonOf(state, b);
  const ma = might(a), mb = might(b);
  const p = ma / (ma + mb);
  const fa = pa?.reach ?? [], fb = pb?.reach ?? [];
  openMoment(state, {
    kind: "heaven_battle", imp: 4, tile: pa ? tileOfPantheon(state, pa) : -1, place: "the Heavens",
    title: `${a.name} against ${b.name}`,
    stakes: `${w.name}: the winner's peoples fight with fresh heart on earth (${w.score > 0 ? `${a.name} leads ${w.score}` : w.score < 0 ? `${b.name} leads ${-w.score}` : "even so far"}).`,
    sides: [`${a.name}, ${a.epithet}`, `${b.name}, ${b.epithet}`],
    refs: { factions: [fa[0], fb[0]].filter((x) => x !== undefined) },
    outcomes: [{ id: "a", p, side: 0 }, { id: "b", p: 1 - p, side: 1 }],
    data: { war: w.id, a: a.id, b: b.id },
  });
}

const DEEDS = [
  "{w} broke {l}'s spear above the clouds, and the shards fell as hail on {lp}",
  "{w} drove {l} from the sky; for three nights the stars over {lp} were red",
  "{w} cast {l} down into the sea of clouds; there were earthquakes in the lands of {lp}",
  "{w} and {l} fought from dusk to dawn, and at dawn {l} fled; the priests of {wp} sang in the streets",
  "{w} bound {l} with a chain of lightning for a season; in {lp} the harvest failed",
];
onMoment("heaven_battle", {
  valid: (state, m) => {
    const H = heavensOf(state);
    const w = godWarsOf(state).wars[m.data.war as number];
    return !!w && w.end < 0 && alive(H.gods[m.data.a as number]) && alive(H.gods[m.data.b as number]);
  },
  resolve: (state, rng, m, outcome) => {
    const H = heavensOf(state);
    const W = godWarsOf(state);
    const w = W.wars[m.data.war as number];
    const win = H.gods[(outcome === "a" ? m.data.a : m.data.b) as number];
    const lose = H.gods[(outcome === "a" ? m.data.b : m.data.a) as number];
    w.score += outcome === "a" ? 1 : -1;
    w.battles++;
    win.bonus += 150;
    lose.bonus = Math.max(0, lose.bonus - 100);
    const wp = pantheonOf(state, win), lp = pantheonOf(state, lose);
    const people = (p?: Pantheon) => state.factions[p?.reach[0] ?? -1]?.name ?? "the lowlands";
    // the victor's peoples fight with fresh heart for fifteen years
    if (wp) W.momentum[wp.id] = { until: state.year + 15, god: win.id, shift: 0.5 + Math.min(0.5, win.tier * 0.1) };
    if (lp) delete W.momentum[lp.id];
    const text = rng.pick(DEEDS).replace(/\{w\}/g, win.name).replace(/\{l\}/g, lose.name).replace(/\{wp\}/g, people(wp)).replace(/\{lp\}/g, people(lp));
    momentEmit(state, m, { type: "god_battle", imp: 4, tile: m.tile, gods: [win.id, lose.id], factions: m.refs.factions, text: text + "." });
    // signs on the loser's land
    const f = state.factions[lp?.reach[0] ?? -1];
    const s = f ? state.settlements[f.capital] : undefined;
    if (s?.alive && rng.chance(0.5)) applyPower(state, rng, "omen", s.id, rng.pick(["blood", "eclipse", "comet"]));
  },
});

function spill(state: SimState, rng: Rng, w: GodWar, a: Deity, b: Deity): void {
  const pa = pantheonOf(state, a), pb = pantheonOf(state, b);
  if (!pa || !pb) return;
  const cs = contacts(state);
  for (const x of pa.reach) for (const y of pb.reach) {
    if (!(cs[x] ?? []).includes(y)) continue;
    shiftRel(state, x, y, -0.08);
    const A = state.factions[x], B = state.factions[y];
    if (!A?.alive || !B?.alive || atWar(state, x, y) || A.wars.length > 1 || !rng.chance(0.06)) continue;
    // the stronger side's priests carry the day
    const [agg, def] = A.pop >= B.pop ? [A, B] : [B, A];
    const god = agg === A ? a : b;
    const war = declareWar(state, agg, def, "war", `the ${w.name}`, rng);
    war.name = `Holy War of ${godName(god, agg.culture)}`;
    emit(state, { type: "holy_war", imp: 4, tile: state.settlements[def.capital]?.tile ?? -1, factions: [agg.id, def.id], gods: [a.id, b.id],
      text: `As ${a.name} and ${b.name} fought in the Heavens, their peoples took up the quarrel: ${agg.name} marched on ${def.name} in the name of ${godName(god, agg.culture)}. So began the ${war.name}.` });
    return;
  }
}

function endWar(state: SimState, w: GodWar, winner: Deity | null, how: string): void {
  const H = heavensOf(state);
  w.end = state.year;
  w.winner = winner?.id ?? -1;
  const a = H.gods[w.a], b = H.gods[w.b];
  const loser = winner === a ? b : winner === b ? a : null;
  if (winner) winner.bonus += 600;
  if (loser && alive(loser)) {
    loser.bonus = 0;
    loser.belief *= 0.8;
  }
  const p = winner ? pantheonOf(state, winner) : a ? pantheonOf(state, a) : undefined;
  emit(state, { type: "god_war_end", imp: 4, tile: p ? tileOfPantheon(state, p) : -1, gods: [w.a, w.b],
    text: winner && loser
      ? `The ${w.name} ended after ${state.year - w.start} years: ${winner.name} stood over ${loser.name}${how === "victory" ? ", whose temples emptied" : ""}. The peoples of ${winner.name} took it as a sign.`
      : `The ${w.name} ended after ${state.year - w.start} years with neither god the master; ${how}.` });
}

// ---- momentum: a hand on the earthly Moments of the victor's peoples ---------------------------------------
setRivalHands((state, _rng, m: Moment): MomentHand[] => {
  if (!godsActive(state) || (m.kind !== "siege" && m.kind !== "duel")) return [];
  const W = godWarsOf(state);
  const H = heavensOf(state);
  const out: MomentHand[] = [];
  for (const side of [0, 1] as const) {
    const f = state.factions[m.refs.factions[side] ?? -1];
    if (!f) continue;
    const p = pantheonOfCulture(state, H, f.culture);
    const mo = p ? W.momentum[p.id] : undefined;
    if (!mo || mo.until < state.year) continue;
    const g = H.gods[mo.god];
    if (g && alive(g)) out.push({ side, god: g.id, shift: mo.shift, text: `Fresh from victory in the Heavens, ${godName(g, f.culture)} stood behind ${m.sides[side]}.` });
  }
  return out;
});
