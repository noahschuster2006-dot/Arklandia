// Decisive Moments (§34.3): an event that would decide a story does not resolve at once. It is opened during
// the year with its sides and odds, waits at the turn of the year (the god may nudge it), and resolves at the
// start of the next step, after the god's acts of that year and before the new year begins. Every Moment
// waits, whether or not anyone is watching, so holding one without nudging gives exactly the history the
// world would have had; the outcome is rolled from the Moment's own seeded stream (seed + key) and each nudge
// is a recorded act, so a world still replays exactly (§34.4).
import data from "../data/moments.json";
import { emit, type EmitInput } from "./chronicle";
import { Rng, hashSeed } from "./rng";
import type { ChronicleEntry, SimState } from "./state";

export interface MomentOutcome {
  id: string;
  /** base probability (they are renormalised) */
  p: number;
  /** the side this outcome favours: 0 or 1 (-1: neither) */
  side: 0 | 1 | -1;
}
export interface MomentHand {
  side: 0 | 1;
  shift: number;
  text: string;
  /** a god of the pantheons (§32), -1 for the player-god, -2 for a mortal deed (a duel won before the battle) */
  god: number;
  power?: string;
}
export interface Moment {
  id: number;
  key: string;
  kind: string;
  year: number;
  imp: number;
  tile: number;
  title: string;
  /** what hangs on it, in plain words */
  stakes: string;
  place: string;
  sides: [string, string];
  refs: { chars: number[]; settlements: number[]; factions: number[]; dragons: number[]; houses: number[]; volcanoes: number[] };
  outcomes: MomentOutcome[];
  /** nudges and other gods' hands, in order */
  hands: MomentHand[];
  /** resolver data */
  data: Record<string, number | string>;
  /** set when resolved: the outcome id, or "" if the moment passed (its cause was gone) */
  resolved?: string;
  /** the chronicle entry it became */
  entry?: number;
}
interface MomentsExt {
  next: number;
  pending: Moment[];
  /** the last resolved moments, newest last (for the cards and the saga timelines) */
  recent: Moment[];
  /** counters for achievements and stats */
  won: number;
  nudged: number;
}

export interface NudgeDef {
  id: string;
  name: string;
  tier: "W" | "B";
  shift: number;
  visible: boolean;
  kinds: string[];
  text: string;
}
export const MOMENT_KINDS = data.kinds as Record<string, { name: string; outcomes: Record<string, string> }>;
export const NUDGES = data.nudges as NudgeDef[];
export const NUDGE_BY_ID: Record<string, NudgeDef> = Object.fromEntries(NUDGES.map((n) => [n.id, n]));

export function momentsOf(state: SimState): MomentsExt {
  return ((state.ext.moments as MomentsExt) ??= { next: 0, pending: [], recent: [], won: 0, nudged: 0 });
}

// ---- resolvers (registered by the systems that open moments) ---------------------------------------------
export type Resolver = (state: SimState, rng: Rng, m: Moment, outcome: string) => void;
export interface ResolverDef {
  resolve: Resolver;
  /** false if the moment's cause is gone (the town already fell, the dragon died): it passes unresolved */
  valid?: (state: SimState, m: Moment) => boolean;
}
const RESOLVERS: Record<string, ResolverDef> = {};
export function onMoment(kind: string, def: ResolverDef): void {
  RESOLVERS[kind] = def;
}

// other gods' hands (§34.3): set by the pantheons, so this module does not depend on them
type Hands = (state: SimState, rng: Rng, m: Moment) => MomentHand[];
const handProviders: Hands[] = [];
/** Add a source of other hands on new Moments (the pantheons' gods, the momentum of wars in the Heavens). */
export function setRivalHands(fn: Hands): void {
  handProviders.push(fn);
}
// believers who saw a sign come to the god that sent it: set by god.ts (it owns witnessing)
type Witness = (state: SimState, power: string, factions: number[], at?: number) => void;
let witness: Witness | null = null;
export function setMomentWitness(fn: Witness): void {
  witness = fn;
}

export type MomentInput = Omit<Moment, "id" | "key" | "year" | "hands" | "resolved" | "entry" | "refs" | "data"> & {
  refs: Partial<Moment["refs"]>;
  data?: Moment["data"];
};

/** Open a moment: it waits until the turn of the year. */
export function openMoment(state: SimState, input: MomentInput): Moment {
  const M = momentsOf(state);
  const id = M.next++;
  const r = input.refs;
  const m: Moment = {
    ...input,
    id,
    key: `${input.kind}:${state.year}:${id}`,
    year: state.year,
    hands: [],
    data: input.data ?? {},
    refs: { chars: r.chars ?? [], settlements: r.settlements ?? [], factions: r.factions ?? [], dragons: r.dragons ?? [], houses: r.houses ?? [], volcanoes: r.volcanoes ?? [] },
  };
  if (handProviders.length) {
    const r = new Rng(hashSeed(state.setup.seed, "hands", m.key));
    for (const fn of handProviders) m.hands.push(...fn(state, r, m));
  }
  M.pending.push(m);
  return m;
}

export const MAX_SHIFT = 2.5;
/** The odds of each outcome now, with every hand on the scale (sums to 1). */
export function odds(m: Moment): { id: string; p: number; side: 0 | 1 | -1 }[] {
  const shift = [0, 0];
  for (const h of m.hands) shift[h.side] += h.shift;
  // hands tip the scale; they never script it (§34.3): at most ×12 for one side
  for (const k of [0, 1]) shift[k] = Math.max(-MAX_SHIFT, Math.min(MAX_SHIFT, shift[k]));
  const w = m.outcomes.map((o) => Math.max(0.005, o.p) * (o.side >= 0 ? Math.exp(shift[o.side]) : 1));
  const total = w.reduce((a, b) => a + b, 0) || 1;
  return m.outcomes.map((o, i) => ({ id: o.id, p: w[i] / total, side: o.side }));
}
/** The chance that side wins, now. */
export const sideOdds = (m: Moment, side: 0 | 1) => odds(m).filter((o) => o.side === side).reduce((a, o) => a + o.p, 0);

/** Resolve every pending moment (start of the step, after the god's acts, before the year turns). */
export function resolveMoments(state: SimState): void {
  const M = momentsOf(state);
  if (!M.pending.length) return;
  // duels and battles in the Heavens come first: their outcome tips the Moments linked to them (§35.6, §35.8)
  const first = (m: Moment) => (m.kind === "duel" || m.kind === "heaven_battle" ? 0 : 1);
  const due = M.pending.slice().sort((a, b) => first(a) - first(b) || a.id - b.id);
  M.pending = [];
  dueNow = due;
  for (const m of due) {
    const def = RESOLVERS[m.kind];
    if (!def || (def.valid && !def.valid(state, m))) {
      m.resolved = "";
    } else {
      const rng = new Rng(hashSeed(state.setup.seed, "moment", m.key));
      const os = odds(m);
      const roll = rng.next();
      let acc = 0;
      let pick = os[os.length - 1].id;
      for (const o of os) {
        acc += o.p;
        if (roll < acc) {
          pick = o.id;
          break;
        }
      }
      m.resolved = pick;
      current = m;
      try {
        def.resolve(state, rng, m, pick);
      } finally {
        current = null;
      }
      const side = m.outcomes.find((o) => o.id === pick)?.side ?? -1;
      const mine = m.hands.filter((h) => h.god === -1);
      if (mine.length) {
        M.nudged++;
        if (mine.some((h) => h.side === side)) {
          M.won++;
          // a sign that was seen and came true is believed (§2.4)
          const seen = mine.find((h) => h.side === side && h.power && NUDGE_BY_ID[h.power]?.visible);
          if (seen && witness) witness(state, seen.power!, m.refs.factions, m.refs.settlements[0]);
        }
      }
    }
    M.recent.push(m);
  }
  dueNow = [];
  if (M.recent.length > 80) M.recent.splice(0, M.recent.length - 80);
}

let current: Moment | null = null;
let dueNow: Moment[] = [];
/** A Moment resolving later this same turn (for a duel or a battle in the Heavens to tip it). */
export const laterMoment = (id: number) => dueNow.find((m) => m.id === id && m.resolved === undefined);
/** Lay a mortal or divine hand on a Moment that has not resolved yet. */
export function tip(state: SimState, id: number, hand: MomentHand): void {
  const m = laterMoment(id) ?? findPending(state, id);
  if (m) m.hands.push(hand);
}
/** Emit a moment's outcome: the hands that tipped it are told first, and the entry is marked divine. */
export function momentEmit(state: SimState, m: Moment, e: EmitInput): ChronicleEntry {
  const side = m.outcomes.find((o) => o.id === m.resolved)?.side ?? -1;
  const helped = m.hands.filter((h) => h.side === side);
  const prefix = helped.map((h) => h.text).join(" ");
  const mine = helped.filter((h) => h.god === -1);
  const divine = mine.length ? (mine.some((h) => h.power && NUDGE_BY_ID[h.power]?.visible) ? "seen" : "hidden") : e.divine;
  const entry = emit(state, { ...e, text: prefix ? `${prefix} ${e.text}` : e.text, divine, imp: Math.max(e.imp, m.imp - 1) });
  if (m.entry === undefined) m.entry = entry.id;
  return entry;
}
/** The moment being resolved now (for resolvers that call shared code). */
export const resolving = () => current;

/** Fill a nudge's text for one side of a moment. */
export function nudgeText(n: NudgeDef, m: Moment, side: 0 | 1): string {
  return n.text.replace(/\{side\}/g, m.sides[side]).replace(/\{other\}/g, m.sides[1 - side]).replace(/\{place\}/g, m.place);
}
export const findPending = (state: SimState, id: number) => momentsOf(state).pending.find((m) => m.id === id);
