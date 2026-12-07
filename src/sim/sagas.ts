// Sagas (§34.1): the stories the god follows. Following changes nothing in the world, so sagas are kept by the
// worker beside the sim, not in its state: they never alter history, undo or replay. These pure functions
// match a saga against Moments and Chronicle entries, describe its stakes, and find stories worth watching.
import { godOf } from "./god";
import { momentsOf, odds, type Moment } from "./moments";
import type { ChronicleEntry, SimState } from "./state";
import { T } from "./state";
import { DRAGON_SPECIES } from "./systems/dragons";
import { portraitSeed, type PortraitSeed } from "./view";
import { armsOf } from "./systems/arms";
import { creatureDesign, dragonDesign, personDesign } from "./looks";
import { ARCH_BY_ID, creaturesOf } from "./systems/creatures";
import type { Design } from "./design";
import { wars } from "./systems/politics";

export type SagaKind = "character" | "house" | "faction" | "dragon" | "war";
export interface SagaMember {
  kind: SagaKind;
  id: number;
}
export type SagaStops = "decisive" | "turning" | "all" | "none";
export interface Saga {
  id: number;
  /** one member, or two for a rivalry */
  members: SagaMember[];
  name: string;
  hook: string;
  since: number;
  color: string;
  stops: SagaStops;
}
export const SAGA_COLORS = ["#e8b04a", "#6fc3df", "#e06c75", "#98c379", "#c678dd", "#d19a66", "#56b6c2", "#f0f0a0"];

const REFS: Record<SagaKind, keyof Moment["refs"] | null> = { character: "chars", house: "houses", faction: "factions", dragon: "dragons", war: null };
type Refs = Partial<Record<keyof Moment["refs"], number[]>>;

function involves(state: SimState, m: SagaMember, r: Refs): boolean {
  if (m.kind === "war") {
    const w = wars(state)[m.id];
    return !!w && !!r.factions?.includes(w.a) && !!r.factions?.includes(w.b);
  }
  const key = REFS[m.kind]!;
  if (r[key]?.includes(m.id)) return true;
  // a House is in every story of its members
  if (m.kind === "house") return !!r.chars?.some((c) => state.characters[c]?.house === m.id);
  return false;
}
/** Whether an event or Moment belongs to a saga: one member for a single saga, both for a rivalry. */
export function sagaInvolves(state: SimState, s: Saga, r: Refs): boolean {
  return s.members.every((m) => involves(state, m, r));
}
const entryRefs = (e: ChronicleEntry): Refs => ({ chars: e.chars, houses: e.houses, factions: e.factions, dragons: e.dragons, settlements: e.settlements, volcanoes: e.volcanoes });

/** Whether a Moment should stop time for this saga (§34.3 granularity). */
export function sagaStops(state: SimState, s: Saga, m: Moment): boolean {
  if (s.stops === "none" || sagaEnded(state, s) >= 0) return false;
  const need = s.stops === "decisive" ? 4 : s.stops === "turning" ? 3 : 0;
  return m.imp >= need && sagaInvolves(state, s, m.refs);
}

/** The year the saga's story ended (-1 if it goes on). */
export function sagaEnded(state: SimState, s: Saga): number {
  let end = -1;
  for (const m of s.members) {
    const y = memberEnded(state, m);
    if (y >= 0) end = end < 0 ? y : Math.min(end, y);
  }
  return end;
}
function memberEnded(state: SimState, m: SagaMember): number {
  switch (m.kind) {
    case "character": return state.characters[m.id]?.died ?? 0;
    case "house": return state.houses[m.id]?.extinct ?? 0;
    case "faction": {
      const f = state.factions[m.id];
      return !f ? 0 : f.alive ? -1 : f.fell ?? state.year;
    }
    case "dragon": return state.dragons[m.id]?.died ?? 0;
    case "war": return wars(state)[m.id]?.end ?? 0;
  }
}

export function memberName(state: SimState, m: SagaMember): string {
  switch (m.kind) {
    case "character": return state.characters[m.id]?.name ?? "someone";
    case "house": return `House ${state.houses[m.id]?.name ?? "?"}`;
    case "faction": return state.factions[m.id]?.name ?? "a realm";
    case "dragon": {
      const d = state.dragons[m.id];
      return d?.name || "a nameless dragon";
    }
    case "war": return wars(state)[m.id]?.name ?? "a war";
  }
}

/** Where the saga is now (for the focus camera and its map banner). */
export function sagaTile(state: SimState, s: Saga): number {
  const m = s.members[0];
  switch (m.kind) {
    case "character": {
      const c = state.characters[m.id];
      return state.settlements[c?.settlement ?? -1]?.tile ?? -1;
    }
    case "house": {
      const h = state.houses[m.id];
      const living = h?.members.map((id) => state.characters[id]).find((c) => c.died < 0 && c.role === "ruler")
        ?? h?.members.map((id) => state.characters[id]).find((c) => c.died < 0);
      return state.settlements[living?.settlement ?? h?.seat ?? -1]?.tile ?? -1;
    }
    case "faction": return state.settlements[state.factions[m.id]?.capital ?? -1]?.tile ?? -1;
    case "dragon": return state.dragons[m.id]?.tile ?? -1;
    case "war": {
      const w = wars(state)[m.id];
      const t = w?.taken[w.taken.length - 1];
      return state.settlements[t ?? state.factions[w?.b ?? -1]?.capital ?? -1]?.tile ?? -1;
    }
  }
}

/** What hangs on the saga now, in plain words. */
export function sagaStakes(state: SimState, s: Saga): string {
  const ended = sagaEnded(state, s);
  if (ended >= 0) return `The tale ended in the year ${ended}.`;
  const parts = s.members.map((m) => memberStakes(state, m));
  return parts.join(" · ");
}
function memberStakes(state: SimState, m: SagaMember): string {
  switch (m.kind) {
    case "character": {
      const c = state.characters[m.id];
      const f = state.factions[c.faction];
      const h = state.houses[c.house];
      const heirs = h ? h.living : 0;
      return `${c.name}, ${state.year - c.born} years old${c.role ? `, ${c.role}` : ""}${f ? ` of ${f.name}` : ""}${h && heirs <= 2 ? `; if ${c.name} falls, House ${h.name} has ${heirs - 1 > 0 ? "one other" : "no other"} living member` : ""}`;
    }
    case "house": {
      const h = state.houses[m.id];
      const rules = state.factions.filter((f) => f.alive && f.rulingHouse === h.id).map((f) => f.name);
      return `House ${h.name}: ${h.living} living${rules.length ? `, ruling ${rules.join(", ")}` : ""}${h.living <= 2 ? ", near its end" : ""}`;
    }
    case "faction": {
      const f = state.factions[m.id];
      const towns = state.settlements.filter((t) => t.alive && t.faction === f.id).length;
      const atWar = f.wars.map((w) => wars(state)[w]).filter((w) => w && w.end < 0).map((w) => state.factions[w.a === f.id ? w.b : w.a]?.name);
      return `${f.name}: ${Math.round(f.pop).toLocaleString()} people in ${towns} town${towns === 1 ? "" : "s"}${atWar.length ? `, at war with ${atWar.join(", ")}` : ", at peace"}`;
    }
    case "dragon": {
      const d = state.dragons[m.id];
      return `${d.name || "the dragon"}: ${state.year - d.born} years, ${d.kills.toLocaleString()} killed${d.legendary ? ", a legend" : ""}${d.rider >= 0 ? `, ridden by ${state.characters[d.rider]?.name}` : ""}`;
    }
    case "war": {
      const w = wars(state)[m.id];
      return `${w.name}: ${state.year - w.start} years, ${w.deaths.toLocaleString()} dead, ${w.taken.length} towns taken`;
    }
  }
}

/** The saga's events, newest last (the timeline). */
export function sagaTimeline(state: SimState, s: Saga, limit = 60): ChronicleEntry[] {
  const out: ChronicleEntry[] = [];
  const from = Math.min(s.since, ...s.members.map((m) => bornOf(state, m)));
  for (let i = state.chronicle.length - 1; i >= 0 && out.length < limit; i--) {
    const e = state.chronicle[i];
    if (e.year < from) break;
    if (sagaInvolves(state, s, entryRefs(e))) out.push(e);
  }
  return out.reverse();
}
function bornOf(state: SimState, m: SagaMember): number {
  switch (m.kind) {
    case "character": return state.characters[m.id]?.born ?? 0;
    case "house": return state.houses[m.id]?.founded ?? 0;
    case "faction": return state.factions[m.id]?.founded ?? 0;
    case "dragon": return state.dragons[m.id]?.born ?? 0;
    case "war": return wars(state)[m.id]?.start ?? 0;
  }
}

// ---- views ----------------------------------------------------------------------------------------------
export interface MomentView {
  id: number;
  kind: string;
  title: string;
  stakes: string;
  place: string;
  tile: number;
  imp: number;
  year: number;
  sides: [string, string];
  odds: { id: string; p: number; side: number }[];
  hands: { side: number; text: string; god: number; power?: string; shift: number }[];
  refs: Moment["refs"];
  /** sagas it belongs to */
  sagas: number[];
  /** a duel's two fighters (§35.8), for the duel scene */
  duel?: { renowned: boolean; why: string; fighters: DuelFighter[] };
  /** after resolution: outcome id ("" = it passed) and what the Chronicle said */
  resolved?: string;
  text?: string;
}
export interface DuelFighter {
  kind: "character" | "dragon" | "creature";
  id: number;
  name: string;
  portrait?: PortraitSeed;
  /** a dragon's colour and age */
  color?: string;
  age?: number;
  legendary?: boolean;
  /** what they carry (§35.2) */
  arm: string;
  armCls?: string;
  /** their body (§35.1) */
  design?: Design;
}
function fighter(state: SimState, kind: string, id: number): DuelFighter {
  if (kind === "creature") {
    const c = creaturesOf(state).list[id];
    return { kind: "creature", id, name: c.name, legendary: c.legendary, arm: ARCH_BY_ID[c.arch]?.name ?? "", design: creatureDesign(state, c) };
  }
  if (kind === "dragon") {
    const d = state.dragons[id];
    return { kind: "dragon", id, name: d.name || "the dragon", color: DRAGON_SPECIES[d.species]?.color ?? "#c55", age: state.year - d.born, legendary: d.legendary, arm: "fire and claw", design: dragonDesign(state, d) };
  }
  const c = state.characters[id];
  const arm = armsOf(state, c);
  return { kind: "character", id, name: c.name, portrait: portraitSeed(state, c), arm: arm.name, armCls: arm.cls, design: personDesign(state, c) };
}
export function momentView(state: SimState, m: Moment, sagas: Saga[]): MomentView {
  const entry = m.entry !== undefined ? state.chronicle.find((e) => e.id === m.entry) : undefined;
  const duel = m.kind === "duel"
    ? { renowned: !!m.data.renowned, why: String(m.data.why), fighters: [fighter(state, String(m.data.ak), m.data.a as number), fighter(state, String(m.data.bk), m.data.b as number)] }
    : undefined;
  return {
    duel,
    id: m.id, kind: m.kind, title: m.title, stakes: m.stakes, place: m.place, tile: m.tile, imp: m.imp, year: m.year, sides: m.sides,
    odds: odds(m), hands: m.hands.map((h) => ({ side: h.side, text: h.text, god: h.god, power: h.power, shift: h.shift })), refs: m.refs,
    sagas: sagas.filter((s) => sagaInvolves(state, s, m.refs)).map((s) => s.id),
    resolved: m.resolved, text: entry?.text,
  };
}
export function pendingMoments(state: SimState, sagas: Saga[]): MomentView[] {
  return momentsOf(state).pending.map((m) => momentView(state, m, sagas)).sort((a, b) => b.sagas.length - a.sagas.length || b.imp - a.imp);
}

export interface SagaBrief {
  id: number;
  name: string;
  hook: string;
  color: string;
  stops: SagaStops;
  members: SagaMember[];
  ended: number;
  tile: number;
  stakes: string;
  /** the last event of the saga */
  last: { year: number; text: string; id: number } | null;
}
export function sagaBriefs(state: SimState, sagas: Saga[]): SagaBrief[] {
  return sagas.map((s) => {
    const last = sagaTimeline(state, s, 1)[0];
    return {
      id: s.id, name: s.name, hook: s.hook, color: s.color, stops: s.stops, members: s.members, ended: sagaEnded(state, s),
      tile: sagaTile(state, s), stakes: sagaStakes(state, s), last: last ? { year: last.year, text: last.text, id: last.id } : null,
    };
  });
}

// ---- stories worth watching (A5 story threads, first pass) -------------------------------------------------
export interface StoryHint {
  members: SagaMember[];
  name: string;
  hook: string;
}
/** Stories forming now: a war, a contested throne, a legend of the skies, a champion, a gifted child, a usurper. */
export function storiesWorthWatching(state: SimState, sagas: Saga[]): StoryHint[] {
  const out: StoryHint[] = [];
  const followed = (ms: SagaMember[]) => sagas.some((s) => s.members.length === ms.length && s.members.every((m, i) => m.kind === ms[i].kind && m.id === ms[i].id));
  const add = (h: StoryHint) => {
    if (!followed(h.members) && !out.some((o) => o.name === h.name)) out.push(h);
  };
  // the Hand's champions
  for (const id of godOf(state).champions) {
    const c = state.characters[id];
    if (c?.died < 0) add({ members: [{ kind: "character", id }], name: c.name, hook: "Your champion, and the Hand's errand." });
  }
  // contested thrones and climbs and sieges waiting right now
  for (const m of momentsOf(state).pending) {
    if (m.kind === "succession") {
      add({ members: [{ kind: "character", id: m.refs.chars[0] }, { kind: "character", id: m.refs.chars[1] }], name: `${m.sides[0]} and ${m.sides[1]}`, hook: "Two claimants, one throne." });
    } else if (m.kind === "siege" && m.imp >= 4 && m.refs.factions.length === 2) {
      const w = wars(state).find((x) => x.end < 0 && ((x.a === m.refs.factions[0] && x.b === m.refs.factions[1]) || (x.b === m.refs.factions[0] && x.a === m.refs.factions[1])));
      if (w) add({ members: [{ kind: "war", id: w.id }], name: w.name, hook: m.stakes });
    }
  }
  // the bloodiest war now
  const war = wars(state).filter((w) => w.end < 0).sort((a, b) => b.deaths - a.deaths)[0];
  if (war && war.deaths > 2000) add({ members: [{ kind: "war", id: war.id }], name: war.name, hook: `${war.deaths.toLocaleString()} dead already, and no peace in sight.` });
  // legends of the skies, and the dragon that keeps coming back to one town
  const drag = state.livingDragons.map((id) => state.dragons[id]).filter((d) => d.name && (d.legendary || d.kills > 300)).sort((a, b) => b.kills - a.kills)[0];
  if (drag) {
    const grudge = Object.entries(drag.grudge).find(([, y]) => y > state.year);
    const town = grudge ? state.settlements[Number(grudge[0])] : null;
    add({ members: [{ kind: "dragon", id: drag.id }], name: drag.name, hook: town?.alive ? `It has not forgiven ${town.name}.` : `${drag.kills.toLocaleString()} dead under its wings.` });
  }
  // a rider and their dragon; a gifted child; a usurper in waiting
  for (const id of state.living) {
    if (out.length >= 9) break;
    const c = state.characters[id];
    const a = state.year - c.born;
    if (c.element && a < 20 && c.traits[T.CURIOSITY] > 0.6) add({ members: [{ kind: "character", id }], name: c.name, hook: `A gifted child of ${c.element.toLowerCase()}, ${a} years old.` });
    else if (c.role !== "ruler" && c.traits[T.AMBITION] > 0.9 && c.traits[T.LEADERSHIP] > 0.8 && a > 18 && a < 40 && state.factions[c.faction]?.alive)
      add({ members: [{ kind: "character", id }], name: c.name, hook: `Ambitious, and close to the throne of ${state.factions[c.faction].name}.` });
  }
  // the oldest ruling House, and the realm rising fastest
  const realm = state.factions.filter((f) => f.alive).sort((a, b) => b.pop - a.pop)[0];
  if (realm) add({ members: [{ kind: "faction", id: realm.id }], name: realm.name, hook: `The greatest realm of the age: ${Math.round(realm.pop).toLocaleString()} people.` });
  const house = state.houses.filter((h) => h.extinct < 0 && state.factions.some((f) => f.alive && f.rulingHouse === h.id)).sort((a, b) => a.founded - b.founded)[0];
  if (house) add({ members: [{ kind: "house", id: house.id }], name: `House ${house.name}`, hook: `Ruling since the year ${Math.max(house.founded, 0)}: the oldest crown in the world.` });
  // a rivalry: two realms that keep going to war
  const pairs = new Map<string, number>();
  for (const w of wars(state)) if (w.kind !== "civil war") {
    const k = [Math.min(w.a, w.b), Math.max(w.a, w.b)].join(":");
    pairs.set(k, (pairs.get(k) ?? 0) + 1);
  }
  const top = [...pairs].filter(([k, n]) => n >= 3 && k.split(":").every((x) => state.factions[Number(x)]?.alive)).sort((a, b) => b[1] - a[1])[0];
  if (top) {
    const [a, b] = top[0].split(":").map(Number);
    add({ members: [{ kind: "faction", id: a }, { kind: "faction", id: b }], name: `${state.factions[a].name} and ${state.factions[b].name}`, hook: `${top[1]} wars between them, and counting.` });
  }
  // threads found in the record (A5): holy wars, feuds between Houses, a House rising or failing, a dragon's grudge
  for (const h of storyThreads(state)) add(h);
  return out.slice(0, 14);
}

/** Ongoing stories spotted in the Chronicle and the state (A5). Read-only: finding a story never changes it. */
export function storyThreads(state: SimState): StoryHint[] {
  const out: StoryHint[] = [];
  // holy wars still being fought
  for (const w of wars(state)) {
    if (w.end >= 0 || !w.name.startsWith("Holy War")) continue;
    const a = state.factions[w.a], b = state.factions[w.b];
    out.push({ members: [{ kind: "war", id: w.id }], name: w.name, hook: `${a?.name ?? "The faithful"} against ${b?.name ?? "the unbelievers"}, for ${w.cause}, since Y${w.start}.` });
    break;
  }
  // feuds: two Houses whose blood keeps meeting in duels, usurpations and contested thrones
  const since = state.year - 300;
  const pairs = new Map<string, { n: number; first: number }>();
  for (let i = state.chronicle.length - 1; i >= 0; i--) {
    const e = state.chronicle[i];
    if (e.year < since) break;
    if (e.type !== "duel" && e.type !== "usurpation" && e.type !== "succession_crisis") continue;
    const hs = new Set<number>(e.houses ?? []);
    for (const c of e.chars ?? []) { const h = state.characters[c]?.house; if (h !== undefined && h >= 0) hs.add(h); }
    const list = [...hs].filter((h) => state.houses[h]).sort((x, y) => x - y);
    for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
      const k = `${list[x]}:${list[y]}`;
      const p = pairs.get(k) ?? { n: 0, first: e.year };
      p.n++;
      p.first = Math.min(p.first, e.year);
      pairs.set(k, p);
    }
  }
  const feud = [...pairs].filter(([k, p]) => p.n >= 2 && k.split(":").every((h) => state.houses[Number(h)].extinct < 0)).sort((a, b) => b[1].n - a[1].n)[0];
  if (feud) {
    const [a, b] = feud[0].split(":").map((x) => state.houses[Number(x)]);
    out.push({ members: [{ kind: "house", id: a.id }, { kind: "house", id: b.id }], name: `${a.name} and ${b.name}`, hook: `A feud: ${feud[1].n} times their blood has met in steel or over a throne since Y${feud[1].first}.` });
  }
  // a House rising: young, and already wearing a crown
  const rising = state.factions.filter((f) => f.alive && state.houses[f.rulingHouse] && state.houses[f.rulingHouse].extinct < 0 && state.year - state.houses[f.rulingHouse].founded < 80 && state.year - state.houses[f.rulingHouse].founded >= 10)
    .sort((a, b) => b.pop - a.pop)[0];
  if (rising) {
    const h = state.houses[rising.rulingHouse];
    out.push({ members: [{ kind: "house", id: h.id }], name: `House ${h.name}`, hook: `Founded only ${state.year - h.founded} years ago, and already wearing the crown of ${rising.name}.` });
  }
  // a House failing: once great, now down to its last few
  const failing = state.houses.filter((h) => h.extinct < 0 && h.living > 0 && h.living <= 2 && h.members.length >= 30 && state.year - h.founded > 150)
    .sort((a, b) => b.members.length - a.members.length)[0];
  if (failing) out.push({ members: [{ kind: "house", id: failing.id }], name: `House ${failing.name}`, hook: `${failing.members.length} have borne its name since Y${Math.max(0, failing.founded)}; ${failing.living === 1 ? "one remains" : "two remain"}.` });
  // a dragon's grudge against one town
  for (const id of state.livingDragons) {
    const d = state.dragons[id];
    if (!d.name) continue;
    const g = Object.entries(d.grudge).filter(([, y]) => y > state.year).map(([t]) => state.settlements[Number(t)]).find((t) => t?.alive);
    if (g) {
      out.push({ members: [{ kind: "dragon", id: d.id }], name: d.name, hook: `It keeps coming back to ${g.name}.` });
      break;
    }
  }
  return out;
}
