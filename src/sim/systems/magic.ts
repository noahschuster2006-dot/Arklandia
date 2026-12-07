// Magic (§21). A gift born by pure luck, about once in 500,000 births and never inherited; it surfaces in
// childhood and what happens next depends on the local faith's stance on magic. A gifted mage who studies
// long enough may write a Codex of their element; a Codex lets a town train learned mages (rank ≤ 3), many
// more with an Academy. Mages change the world through the hooks read by other systems: war, raids,
// harvests, plague, building, digging, hatching eggs, crossing the sea.
import magicData from "../../data/magic.json";
import { emit, first, grim } from "../chronicle";
import { SPECIES } from "../content";
import type { Rng } from "../rng";
import type { Character, Faction, Settlement, SimState } from "../state";
import { CF, T } from "../state";
import { clamp01, settlementPop } from "../util";
import { killCharacter, lifespanMean, newCharacter, newHouse } from "./characters";
import { faithOf } from "./faith";
import { addRecord, READABLE } from "./knowledge";
import { contacts, rel } from "./politics";

export const MAGIC = magicData;
export type ElementId = "FIRE" | "FROST" | "STORM" | "WIND" | "EARTH" | "WATER" | "LIGHT" | "ASH" | "LIFE";
export interface ElementDef { id: ElementId; name: string; kin: string; color: string; verb: string }
export const ELEMENTS: ElementDef[] = MAGIC.elements as ElementDef[];
export const ELEMENT_BY_ID: Record<string, ElementDef> = Object.fromEntries(ELEMENTS.map((e) => [e.id, e]));
export type MagicStance = "REVERE" | "REGULATE" | "BURN";

/** what the sim remembers about each gifted or learned notable */
export interface MageRecord {
  id: number;
  element: ElementId;
  awoke: number;
  cap: number;
  fate: string;
  learned: boolean;
  codex: boolean;
}

interface MagicCache {
  year: number;
  /** settlement → element → power (sum of ranks, learned mages counted gently) */
  s: Record<number, Partial<Record<ElementId, number>>>;
  f: Record<number, Partial<Record<ElementId, number>>>;
}

export const magesOf = (state: SimState): Record<number, MageRecord> => ((state.ext.mages as Record<number, MageRecord>) ??= {});
// Every mage who ever lived stays in the record for the histories; the yearly systems only need the living, so
// they read a list rebuilt once a year (or when a mage is added or removed: see touchMages).
const LIVE = new WeakMap<object, { year: number; list: MageRecord[] }>();
export function touchMages(state: SimState): void {
  LIVE.delete(magesOf(state));
}
export function livingMages(state: SimState): MageRecord[] {
  const all = magesOf(state);
  let c = LIVE.get(all);
  if (!c || c.year !== state.year) {
    c = { year: state.year, list: Object.values(all).filter((m) => state.characters[m.id]?.died < 0) };
    LIVE.set(all, c);
  }
  return c.list;
}
/** learned (unnamed) mages per settlement and element */
export const learnedOf = (state: SimState): Record<number, Partial<Record<ElementId, number>>> =>
  ((state.ext.learned as Record<number, Partial<Record<ElementId, number>>>) ??= {});
const stances = (state: SimState): Record<number, MagicStance> => ((state.ext.magicStance as Record<number, MagicStance>) ??= {});

/** The faith's stance on magic, decided the first time it matters (§21.5). */
export function magicStanceOf(state: SimState, rng: Rng | null, faithId: number): MagicStance {
  const st = stances(state);
  if (st[faithId]) return st[faithId];
  const fa = state.faiths[faithId];
  const w = (MAGIC.stances as Record<string, Record<string, number>>)[fa?.dragonStance ?? "NONE"] ?? MAGIC.stances.NONE;
  const keys = Object.keys(w) as MagicStance[];
  // without an rng (a read from the UI) report the most likely stance without fixing it
  if (!rng) return keys.reduce((a, b) => (w[b] > w[a] ? b : a));
  st[faithId] = rng.weighted(keys, keys.map((k) => w[k]));
  return st[faithId];
}
const stanceAt = (state: SimState, rng: Rng | null, f: Faction | undefined): MagicStance => {
  const fa = faithOf(state, f);
  return fa ? magicStanceOf(state, rng, fa.id) : "REGULATE";
};

// ---- the power other systems read ---------------------------------------------------------------------
function cache(state: SimState): MagicCache {
  const c = state.ext.magicPow as MagicCache | undefined;
  if (c && c.year === state.year) return c;
  const out: MagicCache = { year: state.year, s: {}, f: {} };
  const add = (sid: number, el: ElementId, v: number) => {
    const s = state.settlements[sid];
    if (!s?.alive) return;
    const a = (out.s[sid] ??= {});
    a[el] = (a[el] ?? 0) + v;
    const b = (out.f[s.faction] ??= {});
    b[el] = (b[el] ?? 0) + v;
  };
  for (const m of livingMages(state)) {
    const c2 = state.characters[m.id];
    if (!c2 || c2.died >= 0 || m.fate === "hidden") continue;
    add(c2.settlement, m.element, c2.magicRank);
  }
  for (const [sid, els] of Object.entries(learnedOf(state))) {
    for (const [el, n] of Object.entries(els)) if (n && n > 0) add(Number(sid), el as ElementId, 2 * Math.sqrt(n));
  }
  state.ext.magicPow = out;
  return out;
}
/** Magic power of an element in a town (0 = none). */
export const townMagic = (state: SimState, s: Settlement | undefined, el: ElementId): number => (s ? cache(state).s[s.id]?.[el] ?? 0 : 0);
/** Magic power of an element across a realm. */
export const realmMagic = (state: SimState, f: Faction | undefined, el: ElementId): number => (f ? cache(state).f[f.id]?.[el] ?? 0 : 0);
/** Army multiplier from war magic: Fire, Storm and Light (§21.2). */
export function magicMilitary(state: SimState, f: Faction): number {
  const p = realmMagic(state, f, "FIRE") * 0.03 + realmMagic(state, f, "STORM") * 0.02 + realmMagic(state, f, "LIGHT") * 0.01 + realmMagic(state, f, "ASH") * 0.01;
  return 1 + Math.min(0.4, p);
}

// ---- the yearly step -------------------------------------------------------------------------------------
export function magicStep(state: SimState, rng: Rng): void {
  births(state, rng);
  for (const m of livingMages(state)) {
    const c = state.characters[m.id];
    if (!c || c.died >= 0) continue;
    const s = state.settlements[c.settlement];
    if (!s?.alive) continue;
    const f = state.factions[s.faction];
    // a hidden gift can be found out, and where magic is burned that is the end of it
    if (m.fate === "hidden" && rng.chance(0.01)) {
      const stance = stanceAt(state, rng, f);
      if (stance === "BURN" && rng.chance(0.6)) {
        killCharacter(state, c, "burned as a witch");
        emit(state, { type: "witch_burned", imp: 3, tile: s.tile, chars: [c.id], settlements: [s.id],
          text: grim(state, `${c.name} of ${s.name}, who had hidden a gift of ${ELEMENT_BY_ID[m.element].name.toLowerCase()} for ${state.year - m.awoke} years, was found out and burned in the square.`,
            `${c.name} of ${s.name}, who had hidden a gift of ${ELEMENT_BY_ID[m.element].name.toLowerCase()}, was found out and put to death.`) });
        continue;
      }
      m.fate = stance === "REVERE" ? "revered" : "claimed";
    }
    // training and great deeds raise the rank, up to the cap
    if (!m.learned && c.magicRank < m.cap && m.fate !== "hidden" && rng.chance(0.012 + c.traits[T.CURIOSITY] * 0.01)) c.magicRank++;
    // study: after 20 years a curious mage may write down the gift (§21.4); long-lived peoples far more often
    const years = state.year - m.awoke;
    if (!m.codex && !m.learned && years >= 20 && c.traits[T.CURIOSITY] > 0.5) {
      const long = lifespanMean(c.species) / 70;
      const willing = c.traits[T.EMPATHY] > 0.45 || c.traits[T.AMBITION] > 0.6;
      if (willing && stanceAt(state, rng, f) !== "BURN" && rng.chance(0.004 * long * (0.5 + c.traits[T.CURIOSITY]))) {
        m.codex = true;
        addRecord(state, s, { kind: "CODEX", subject: m.element });
        const base = { tile: s.tile, chars: [c.id], settlements: [s.id], factions: [s.faction] };
        const was = first(state, "first_codex", { ...base, type: "codex_written", imp: 5,
          text: `${c.name} of ${s.name}, after ${years} years of study, wrote down how a gift of ${ELEMENT_BY_ID[m.element].name.toLowerCase()} might be taught to those born without one. It was the first Codex of magic in the world.` });
        if (!was) emit(state, { ...base, type: "codex_written", imp: 4,
          text: `${c.name} of ${s.name} wrote a Codex of ${ELEMENT_BY_ID[m.element].name.toLowerCase()} magic after ${years} years of study.` });
      }
    }
    // a mighty and ambitious mage may take the realm (mage-kings, §21.3)
    if (f && f.ruler !== c.id && c.magicRank >= 4 && c.traits[T.AMBITION] > 0.75 && s.id === f.capital && rng.chance(0.004)) seize(state, f, c, m);
  }
  if (state.year % 10 === 0) {
    schools(state, rng);
    spreadCodices(state, rng);
  }
  // Life mages hasten the end of plague in their town
  for (const [sid, els] of Object.entries(cache(state).s)) {
    const life = (els.LIFE ?? 0) + (els.LIGHT ?? 0) * 0.5;
    if (!life) continue;
    const s = state.settlements[Number(sid)];
    if (s.plague > 0) s.plague = Math.max(0, s.plague * (1 - Math.min(0.5, life * 0.06)));
  }
}

function births(state: SimState, rng: Rng): void {
  let pop = 0;
  const live = state.settlements.filter((s) => s.alive);
  const pops = live.map((s) => settlementPop(s));
  for (const p of pops) pop += p;
  const expected = pop * MAGIC.birthRate * MAGIC.giftChance;
  // Poisson by repeated chance (expected is small)
  let n = 0;
  let left = expected;
  while (left > 0 && n < 5) {
    if (rng.chance(Math.min(1, left))) n++;
    left -= 1;
  }
  for (let k = 0; k < n; k++) {
    const s = rng.weighted(live, pops);
    if (s) awaken(state, rng, s);
  }
}

/** A gifted child shows its gift (§21.1). The child was born years ago; it becomes notable now. */
export function awaken(state: SimState, rng: Rng, s: Settlement, element?: ElementId): Character | undefined {
  const g = rng.weighted(s.pops, s.pops.map((p) => p.count));
  if (!g) return undefined;
  const sp = SPECIES[g.species];
  const traits = (g.traits ?? sp.traits).map((m) => clamp01(m + rng.normal() * sp.traitSpread));
  const h = newHouse(state, rng, s.culture, -1, s.id);
  const c = newCharacter(state, rng, { house: h.id, species: g.species, variant: g.variant, culture: s.culture, born: state.year - rng.int(6, 16), settlement: s.id, faction: s.faction, traits });
  h.founder = c.id;
  const el = element ?? rng.pick(ELEMENTS).id;
  const rank = 1 + rng.weighted([0, 1, 2, 3, 4], MAGIC.ranks);
  c.element = el;
  c.magicRank = rank;
  c.flags |= CF.GIFTED;
  const f = state.factions[s.faction];
  const stance = stanceAt(state, rng, f);
  const w = { ...(MAGIC.fates as Record<string, Record<string, number>>)[stance] };
  // loving families hide their children; grasping ones sell them
  if (w.hidden !== undefined) w.hidden *= 0.6 + c.traits[T.EMPATHY];
  if (w.sold !== undefined) w.sold *= 0.6 + c.traits[T.AMBITION];
  const keys = Object.keys(w);
  const fate = rng.weighted(keys, keys.map((k) => w[k]));
  const m: MageRecord = { id: c.id, element: el, awoke: state.year, cap: Math.min(6, rank + 1), fate, learned: false, codex: false };
  magesOf(state)[c.id] = m;
  touchMages(state);
  const E = ELEMENT_BY_ID[el];
  const age = state.year - c.born;
  const base = { tile: s.tile, chars: [c.id], settlements: [s.id], factions: [s.faction] };
  let text = `${c.name}, a child of ${age} in ${s.name}, ${E.verb}: the gift of ${E.name.toLowerCase()}${rank >= 4 ? ", and strong" : ""}.`;
  switch (fate) {
    case "revered":
      c.role = "priest";
      c.flags |= CF.SAINT;
      text += ` The priests took ${c.sex ? "him" : "her"} in as one chosen by the gods.`;
      break;
    case "claimed": {
      c.role = "court mage";
      const cap = f ? state.settlements[f.capital] : undefined;
      if (cap?.alive) c.settlement = cap.id;
      text += ` ${f ? `The rulers of ${f.name}` : "The lord of the place"} took the child for their service.`;
      break;
    }
    case "sold": {
      const buyers = (contacts(state)[s.faction] ?? []).map((x) => state.factions[x]).filter((x) => x?.alive && state.settlements[x.capital]?.alive);
      const b = buyers.length ? rng.pick(buyers) : undefined;
      if (b) {
        c.settlement = b.capital;
        c.faction = b.id;
        c.role = "court mage";
        m.fate = "claimed";
        text += ` The family sold the child to ${b.name}.`;
      } else {
        m.fate = "hidden";
        text += " The family tried to sell the child, found no buyer, and hid it.";
      }
      break;
    }
    case "flees": {
      const far = state.settlements.filter((x) => x.alive && x.faction !== s.faction && state.world.grid.distance(x.tile, s.tile) <= 14);
      if (far.length) {
        const to = rng.pick(far);
        c.settlement = to.id;
        c.faction = to.faction;
        text += ` Before the priests could come, the child ran, and reached ${to.name}.`;
      } else text += " The child ran into the wild and was not seen again for years.";
      m.fate = "wandering";
      break;
    }
    case "killed":
      text += grim(state, " The elders said it was a curse, and the child was drowned in the river before the next moon.", " The elders said it was a curse, and the child was put to death.");
      killCharacter(state, c, "drowned as a witch-child");
      break;
    default:
      text += " The family told no one.";
  }
  const imp = rank >= 4 || fate === "killed" ? 3 : 2;
  const firstGift = first(state, "first_gift", { ...base, type: "gift_awakened", imp: 5,
    text: `${text} No one living had seen such a thing; it was the first gift of magic in the world.` });
  if (!firstGift) emit(state, { ...base, type: fate === "killed" ? "witch_child" : "gift_awakened", imp, text });
  first(state, `first_element_${el}`, { ...base, type: "gift_awakened", imp: 4, text: `It was the first gift of ${E.name.toLowerCase()} anyone had seen.` });
  return c;
}

function seize(state: SimState, f: Faction, c: Character, m: MageRecord): void {
  const old = state.characters[f.ruler];
  if (old && old.died < 0) old.role = "";
  f.ruler = c.id;
  c.role = "ruler";
  c.faction = f.id;
  f.government = "Magocracy";
  if (c.house !== f.rulingHouse) {
    f.rulingHouse = c.house;
    f.dynasties.push({ house: c.house, from: state.year });
  }
  const s = state.settlements[f.capital];
  emit(state, { type: "mage_king", imp: 4, tile: s?.tile ?? -1, chars: old ? [c.id, old.id] : [c.id], factions: [f.id],
    text: `${c.name}, a mage of ${ELEMENT_BY_ID[m.element].name.toLowerCase()} of the ${["", "first", "second", "third", "fourth", "fifth", "sixth"][c.magicRank]} rank, took the rule of ${f.name}${old ? ` from ${old.name}` : ""}. None dared oppose ${c.sex ? "him" : "her"}.` });
}

/** Every 10 years: towns with a readable Codex train learned mages; learned mages age out (§21.4). */
function schools(state: SimState, rng: Rng): void {
  const learned = learnedOf(state);
  const mages = magesOf(state);
  // teachers: living, willing gifted mages by settlement and element
  const teachers = new Set<string>();
  for (const m of livingMages(state)) {
    const c = state.characters[m.id];
    if (c && c.died < 0 && m.fate !== "hidden" && (c.traits[T.EMPATHY] > 0.45 || c.traits[T.AMBITION] > 0.6)) teachers.add(`${c.settlement}:${m.element}`);
  }
  const seats: Record<number, number> = {};
  for (const s of state.settlements) if (s.alive && s.buildings.includes("gw_academy")) seats[s.faction] = s.id;
  const opened = ((state.ext.schools as Record<string, number>) ??= {});
  for (const s of state.settlements) {
    const mine = learned[s.id];
    if (!s.alive) {
      if (mine) delete learned[s.id];
      continue;
    }
    // the old learned mages die or scatter
    if (mine) for (const el of Object.keys(mine) as ElementId[]) mine[el] = (mine[el] ?? 0) * (1 - MAGIC.learnedLoss);
    const codices = s.records.filter((r) => r.kind === "CODEX" && ELEMENT_BY_ID[r.subject] && r.integrity >= READABLE);
    if (!codices.length) continue;
    const f = state.factions[s.faction];
    if (stanceAt(state, rng, f) === "BURN") continue;
    // students come from all over the realm to its seat of learning (an Academy town, else the capital)
    const seat = f ? seats[f.id] ?? f.capital : -1;
    const apt = (s.id === seat ? Math.max(settlementPop(s), (f?.pop ?? 0) * 0.5) : settlementPop(s)) * MAGIC.aptitude;
    const academy = s.buildings.includes("gw_academy");
    for (const r of codices) {
      const el = r.subject as ElementId;
      const mul = (teachers.has(`${s.id}:${el}`) ? MAGIC.teacherMul : 1) * (academy ? MAGIC.academyMul : 1);
      const l = (learned[s.id] ??= {});
      const before = l[el] ?? 0;
      l[el] = Math.min(apt, before + apt * MAGIC.train * mul);
      if (before < 3 && (l[el] ?? 0) >= 3 && opened[`${s.id}:${el}`] === undefined) {
        opened[`${s.id}:${el}`] = state.year;
        const base = { tile: s.tile, settlements: [s.id], factions: [s.faction] };
        const was = first(state, "first_school", { ...base, type: "magic_school", imp: 5,
          text: `In ${s.name} people born without the gift began to learn ${ELEMENT_BY_ID[el].name.toLowerCase()} magic from a Codex. It was the first school of magic in the world.` });
        if (!was) emit(state, { ...base, type: "magic_school", imp: 3, text: `A school of ${ELEMENT_BY_ID[el].name.toLowerCase()} magic opened in ${s.name}.` });
      }
      // now and then a learned mage makes a name
      if ((l[el] ?? 0) >= 3 && rng.chance(0.05 * mul)) {
        const g = rng.weighted(s.pops, s.pops.map((p) => p.count));
        if (!g) continue;
        const sp = SPECIES[g.species];
        const h = newHouse(state, rng, s.culture, -1, s.id);
        const c = newCharacter(state, rng, { house: h.id, species: g.species, variant: g.variant, culture: s.culture, born: state.year - rng.int(20, 40), settlement: s.id, faction: s.faction,
          traits: (g.traits ?? sp.traits).map((x) => clamp01(x + rng.normal() * sp.traitSpread)), role: "mage" });
        h.founder = c.id;
        c.element = el;
        c.magicRank = rng.int(1, MAGIC.learnedCap);
        c.flags |= CF.LEARNED_MAGE;
        mages[c.id] = { id: c.id, element: el, awoke: state.year, cap: MAGIC.learnedCap, fate: "learned", learned: true, codex: false };
        touchMages(state);
      }
    }
  }
}

/** Every 10 years: a Codex in a capital may be copied by friendly neighbours (and translated). */
function spreadCodices(state: SimState, rng: Rng): void {
  for (const f of state.factions) {
    if (!f.alive) continue;
    const cap = state.settlements[f.capital];
    if (!cap?.alive) continue;
    const codices = cap.records.filter((r) => r.kind === "CODEX" && ELEMENT_BY_ID[r.subject] && r.integrity >= READABLE);
    if (!codices.length) continue;
    for (const o of contacts(state)[f.id] ?? []) {
      const of = state.factions[o];
      const oc = of && state.settlements[of.capital];
      if (!of?.alive || !oc?.alive || rel(f, o) < 0.2 || stanceAt(state, rng, of) === "BURN") continue;
      // translation is easier between peoples of one kind
      if (!rng.chance(of.species === f.species ? 0.08 : 0.03)) continue;
      const r = rng.pick(codices);
      if (oc.records.some((x) => x.kind === "CODEX" && x.subject === r.subject)) continue;
      addRecord(state, oc, { kind: "CODEX", subject: r.subject, integrity: r.integrity * 0.9 });
      emit(state, { type: "codex_copied", imp: 2, tile: oc.tile, settlements: [oc.id, cap.id], factions: [of.id, f.id],
        text: `Scholars of ${of.name} copied the Codex of ${ELEMENT_BY_ID[r.subject].name.toLowerCase()} magic kept in ${cap.name}.` });
    }
  }
}
