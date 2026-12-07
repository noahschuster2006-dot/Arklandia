// Afterlives (§35.5): every faith believes the dead go somewhere: a hall of the brave, a weighing of hearts, a
// turning wheel, a grey house, the ancestors, the long sleep in stone. Notable dead are counted where their faith
// sends them (the honored or the rest, by its rule), belief in a glorious death steels armies and duellists,
// the famous dead sometimes return as ghosts, saints or revenants, and in False Idols and Mixed modes the god
// who rules the dead gains from every soul.
import data from "../../data/afterlives.json";
import { emit } from "../chronicle";
import { Rng, hashSeed } from "../rng";
import type { Character, Faction, SimState } from "../state";
import { T } from "../state";
import { godOf } from "../god";
import { godsActive, godsOf, heavensOf, pantheonOfCulture } from "./pantheons";

export interface AfterlifeDef {
  id: string;
  name: string;
  honored: string;
  others: string;
  rule: string;
  desc: string;
  military: number;
  duel: number;
  ghosts: number;
  return: string;
  styles: string[];
  domains: string[];
  species: Record<string, number>;
}
export const AFTERLIVES = data.afterlives as AfterlifeDef[];
export const AFTERLIFE_BY_ID: Record<string, AfterlifeDef> = Object.fromEntries(AFTERLIVES.map((a) => [a.id, a]));

interface Souls {
  honored: number;
  others: number;
  /** the most renowned dead, best first (character ids) */
  famous: number[];
  returned: number[];
}
interface AfterlifeExt {
  byFaith: Record<number, string>;
  souls: Record<number, Souls>;
}
const ext = (state: SimState): AfterlifeExt => ((state.ext.afterlife as AfterlifeExt) ??= { byFaith: {}, souls: {} });

/** The afterlife a faith believes in, chosen once from its people, its gods and its stances (seeded). */
export function afterlifeOf(state: SimState, faithId: number, store = true): AfterlifeDef | null {
  const fa = state.faiths[faithId];
  if (!fa) return null;
  const E = ext(state);
  const known = E.byFaith[faithId];
  if (known) return AFTERLIFE_BY_ID[known];
  const g = godOf(state);
  let pick: AfterlifeDef;
  if (faithId === g.cult) pick = AFTERLIFE_BY_ID.HAND;
  else {
    const culture = state.cultures[fa.culture];
    const species = culture?.species ?? "HUMAN";
    const H = godsActive(state) ? heavensOf(state) : null;
    const p = H && culture ? pantheonOfCulture(state, H, culture.id) : undefined;
    const domains = H && p ? godsOf(H, p).flatMap((x) => x.domains) : [];
    const sea = !!culture && state.settlements.some((s) => s.alive && s.culture === culture.id && s.pops.some((x) => x.variant === "SEA_ELF"));
    const w = AFTERLIVES.filter((a) => a.id !== "HAND").map((a) => {
      let v = 0.4 + (a.species[species] ?? 0);
      if (p && a.styles.includes(p.style)) v += 4;
      v += a.domains.filter((d) => domains.includes(d)).length * 1.2;
      if (a.id === "FIRE" && fa.dragonStance === "WORSHIP") v += 5;
      if (a.id === "DEEP" && sea) v += 5;
      if (a.id === "NOTHING") v *= 0.4;
      return v;
    });
    const rng = new Rng(hashSeed(state.setup.seed, "afterlife", faithId));
    // a daughter faith usually keeps its mother's afterlife
    const parent = fa.parent >= 0 ? afterlifeOf(state, fa.parent, store) : null;
    pick = parent && rng.chance(0.7) ? parent : rng.weighted(AFTERLIVES.filter((a) => a.id !== "HAND"), w);
  }
  if (store) E.byFaith[faithId] = pick.id;
  return pick;
}

function honored(a: AfterlifeDef, c: Character, cause: string): boolean {
  switch (a.rule) {
    case "battle": return /battle|combat|slain|killed|siege|war/i.test(cause);
    case "pious": return c.traits[T.PIETY] > 0.5;
    case "kind": return c.traits[T.EMPATHY] > 0.5;
    case "kin": return c.house >= 0;
    case "craft": return c.traits[T.CURIOSITY] > 0.55 || ["smith", "scholar", "builder"].includes(c.role);
    case "brave": return c.traits[T.COURAGE] > 0.6;
    case "deeds": return c.deeds.length >= 3;
    default: return true;
  }
}

/** A notable has died: their soul goes where their faith says (called by killCharacter). */
export function soulDeparts(state: SimState, c: Character, cause: string): void {
  const f = state.factions[c.faction];
  if (!f || f.faith < 0) return;
  const a = afterlifeOf(state, f.faith);
  if (!a) return;
  const S = (ext(state).souls[f.faith] ??= { honored: 0, others: 0, famous: [], returned: [] });
  if (honored(a, c, cause)) S.honored++;
  else S.others++;
  const fame = (id: number) => state.characters[id].deeds.length + (state.characters[id].role === "ruler" ? 3 : 0);
  if (c.deeds.length >= 2 || c.role === "ruler") {
    S.famous.push(c.id);
    S.famous.sort((x, y) => fame(y) - fame(x));
    if (S.famous.length > 12) S.famous.length = 12;
  }
  // the god who rules the dead grows on them (§35.5)
  if (godsActive(state)) {
    const H = heavensOf(state);
    const culture = state.cultures[f.culture];
    const p = culture ? pantheonOfCulture(state, H, culture.id) : undefined;
    const lord = p ? godsOf(H, p).find((g) => g.domains.includes("DEATH") || g.domains.includes("ANCESTOR")) : undefined;
    if (lord) lord.bonus += 4;
  }
}

/** Belief in a glorious death steels a realm's armies. */
export function afterlifeMilitary(state: SimState, f: Faction): number {
  return f.faith >= 0 ? afterlifeOf(state, f.faith)?.military ?? 1 : 1;
}
export function afterlifeDuel(state: SimState, c: Character): number {
  const f = state.factions[c.faction];
  return f && f.faith >= 0 ? afterlifeOf(state, f.faith)?.duel ?? 0 : 0;
}

const RETURNS: Record<string, string[]> = {
  ghost: ["The ghost of {n} was seen on the walls of {s}, as in life, and the town did not sleep for a month.", "In {s} they said {n} walked again at the turning of the year; offerings were left at the gate."],
  saint: ["Pilgrims at {s} said {n} had been raised to {h}; a shrine was built, and the sick were brought to it.", "{n} was named a saint of {fa}; their bones were carried in procession through {s}."],
  reborn: ["A child born in {s} knew things only {n} had known; the priests of {fa} said {n} had come back.", "In {s} a girl spoke of a life she had not lived: the life of {n}."],
  ancestor: ["The ancestors spoke through a seer in {s}: {n} was among them, and angry.", "{n} came to the dreams of their House at {s}, with a warning."],
  revenant: ["Something that wore the face of {n} came out of {h} near {s}; it was put down with fire.", "The dead {n} was said to have risen from {h} to defend {s} one last time."],
  star: ["A new star rose over {s}; the people of {fa} named it for {n}.", "The astronomers of {s} named a wandering star {n}, who had climbed the Road."],
};

/** Every five years: the famous dead sometimes return. */
export function afterlifeStep(state: SimState, rng: Rng): void {
  const E = ext(state);
  // every living faith settles what it believes of death (here, inside the step, so history stays exact)
  for (const fa of state.faiths) if (fa.alive) afterlifeOf(state, fa.id);
  for (const key of Object.keys(E.souls)) {
    const fid = Number(key);
    const fa = state.faiths[fid];
    const a = afterlifeOf(state, fid);
    const S = E.souls[fid];
    if (!fa?.alive || !a || a.return === "none" || !S.famous.length || !rng.chance(a.ghosts * 2.5)) continue;
    const id = S.famous.find((x) => !S.returned.includes(x));
    if (id === undefined) continue;
    const c = state.characters[id];
    const f = state.factions.filter((x) => x.alive && x.faith === fid).sort((x, y) => y.pop - x.pop)[0];
    const s = state.settlements[c.settlement]?.alive ? state.settlements[c.settlement] : f ? state.settlements[f.capital] : undefined;
    if (!s) continue;
    S.returned.push(id);
    const text = rng.pick(RETURNS[a.return] ?? RETURNS.ghost).replace(/\{n\}/g, c.name).replace(/\{s\}/g, s.name).replace(/\{fa\}/g, fa.name).replace(/\{h\}/g, a.honored);
    emit(state, { type: `afterlife_${a.return}`, imp: 3, tile: s.tile, chars: [c.id], settlements: [s.id], text });
  }
}

export interface AfterlifeView {
  id: string;
  name: string;
  desc: string;
  honored: string;
  others: string;
  honoredCount: number;
  othersCount: number;
  famous: number[];
}
export function afterlifeView(state: SimState, faithId: number): AfterlifeView | null {
  // the inspector must not decide it: a faith that has not settled its belief yet is shown as it would choose
  const a = afterlifeOf(state, faithId, false);
  if (!a) return null;
  const S = ext(state).souls[faithId];
  return { id: a.id, name: a.name, desc: a.desc, honored: a.honored, others: a.others, honoredCount: S?.honored ?? 0, othersCount: S?.others ?? 0, famous: S?.famous ?? [] };
}
