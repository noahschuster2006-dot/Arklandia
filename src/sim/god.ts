// The player as God (§2.1–2.5): Divine Favor earned from belief, a data-driven catalogue of powers, the
// Divine Ledger's one-click acts, champions with quests, and the record of every act so a world replays
// exactly (same seed + same acts by year = same history). Effects live here; the systems read the few
// lasting ones through the hook functions at the bottom (godMilitary, isSpared, goldenAge).
import { ruleCommand } from "./faction";
import powerData from "../data/powers.json";
import { emit, grim } from "./chronicle";
import { SPECIES, TECHS, TECH_INDEX } from "./content";
import { createCulture, factionName, placeName } from "./culture";
import { Rng, hashSeed } from "./rng";
import type { Character, Faction, Settlement, SimState, SpeciesId } from "./state";
import { CF, T, TRAIT_NAMES } from "./state";
import { Biome } from "./types";
import { clamp01, settlementPop } from "./util";
import { killCharacter, raiseCommoner } from "./systems/characters";
import { erupt, killDragon, killPeople, leaveLair, settlementsNear, supervolcano } from "./systems/dragons";
import { newFaction } from "./systems/factions";
import { faithOf, forkFaith, newFaith, nativeFaith } from "./systems/faith";
import { addRecord } from "./systems/knowledge";
import { ELEMENT_BY_ID, magesOf, touchMages, type ElementId } from "./systems/magic";
import { contacts, shiftRel, wars } from "./systems/politics";
import { bond } from "./systems/riders";
import { excavateNearest } from "./systems/ruins";
import { findColonySite, newSettlement, recomputeCatchments } from "./systems/settlements";
import { climateOf } from "./systems/climate";
import { projectsOf, startWork } from "./systems/works";
import { HEAVEN_EFFECTS, claimAct, denied, heavenIncome, warInHeaven } from "./systems/pantheons";
import { MOMENT_EFFECTS } from "./momentPowers";
import { summonCreature } from "./systems/creatures";
import { momentEmit, onMoment, openMoment, setMomentWitness } from "./moments";

export type Tier = "W" | "B" | "Wo" | "C" | "Cr";
export type TargetKind = "character" | "house" | "settlement" | "faction" | "dragon" | "volcano" | "faith" | "culture" | "tile" | "world" | "god" | "moment";
export interface PowerDef {
  id: string;
  name: string;
  domain: string;
  tier: Tier;
  target: TargetKind;
  param?: string;
  kind: "good" | "ill" | "neutral";
  visible: boolean;
  hotkey?: string;
  desc: string;
}
export const POWERS: PowerDef[] = powerData.powers as PowerDef[];
export const POWER_BY_ID: Record<string, PowerDef> = Object.fromEntries(POWERS.map((p) => [p.id, p]));
export const TIERS = powerData.tiers as Record<Tier, { name: string; cost: number }>;
export const QUESTS = powerData.quests as { id: string; name: string; trait: keyof typeof T }[];

/** One act of the god: kept so a world replays exactly. */
export interface Act {
  year: number;
  power: string;
  /** entity id, or tile for tile powers, -1 for world powers */
  target: number;
  param?: string;
}
export interface GodState {
  favor: number;
  /** belief in the god per faith, 0..1 */
  belief: Record<number, number>;
  /** good and ill acts each faith has seen */
  seen: Record<number, { good: number; ill: number }>;
  cult: number;
  champions: number[];
  acts: Act[];
  /** lasting effects: faction or settlement id → until year */
  golden: Record<number, number>;
  spared: Record<number, number>;
  army: Record<number, number>;
  chosen: Record<number, number>;
  addled: Record<number, number>;
  /** quests given to champions */
  quests: Record<number, { quest: string; since: number }>;
  everBelieved: boolean;
  income: number;
}

export function godOf(state: SimState): GodState {
  return ((state.ext.god as GodState) ??= {
    favor: state.setup.sandbox ? 99999 : 150, belief: {}, seen: {}, cult: -1, champions: [], acts: [],
    golden: {}, spared: {}, army: {}, chosen: {}, addled: {}, quests: {}, everBelieved: false, income: 1,
  });
}
export const powerCost = (p: PowerDef) => TIERS[p.tier].cost;
export const maxChampions = (g: GodState) => Math.min(12, 3 + Math.floor(g.income / 5));
/** Forgotten: believed once, no longer; only Whispers remain (§2.4). */
/** The god is almighty (§41.4): no one's belief limits what it can do, so it is never "forgotten" in power. */
export const forgotten = (_state: SimState, _g: GodState) => false;

/** Whether a power can be cast now, and why not. */
export function canCast(state: SimState, p: PowerDef): string {
  const g = godOf(state);
  // Faction Mode: you rule, and the gods are silent; a Chosen People still hears Whispers (§2.6)
  if (state.setup.player && !(state.setup.player.chosen && p.tier === "W")) return state.setup.player.chosen ? "A Chosen People hears only Whispers." : "In Faction Mode you rule: the gods are silent.";
  if (state.setup.sandbox) return "";
  if (p.id === "champion" && g.champions.length >= maxChampions(g)) return `You can hold only ${maxChampions(g)} champions at once.`;
  return "";
}

/** Cast a power now (from the UI) or during replay. Returns the outcome in words. */
export function castPower(state: SimState, rng: Rng, act: Act, record = true): { ok: boolean; msg: string } {
  // a ruler's command in Faction Mode: free, its own random stream, kept with the acts for replay
  if (act.power.startsWith("rule:")) {
    const g = godOf(state);
    const r = new Rng(hashSeed(state.setup.seed, "rule", act.year, act.power, act.target, act.param ?? "", g.acts.length));
    const res = ruleCommand(state, r, act.power, act.target, act.param);
    if (res.ok && record) g.acts.push({ ...act });
    return { ok: res.ok, msg: res.msg };
  }
  const p = POWER_BY_ID[act.power];
  if (!p) return { ok: false, msg: "No such power." };
  const g = godOf(state);
  const why = canCast(state, p);
  if (why) return { ok: false, msg: why };
  const fx = EFFECTS[p.id] ?? HEAVEN_EFFECTS[p.id] ?? MOMENT_EFFECTS[p.id];
  if (!fx) return { ok: false, msg: "That power is not yet in the world." };
  // each act draws from its own stream, so a refused act leaves no trace and a replay matches exactly
  void rng;
  const r = new Rng(hashSeed(state.setup.seed, "act", act.year, act.power, act.target, act.param ?? "", g.acts.length));
  const res = fx(state, r, act, p);
  if (res) res.text = res.text.charAt(0).toUpperCase() + res.text.slice(1);
  if (!res) return { ok: false, msg: "Nothing happened: the target is beyond this power." };
  if (record) g.acts.push({ ...act, year: act.year });
  // a nudge on a waiting Moment is told when the Moment resolves (§34.3)
  if (res.silent) return { ok: true, msg: res.text };
  // the act enters history; visible acts are credited to a god, and believed
  const e = emit(state, { type: "divine_act", imp: p.tier === "W" ? 2 : p.tier === "B" ? 3 : 4, ...res.where, text: res.text, divine: p.visible ? "seen" : "hidden" });
  if (p.visible) witness(state, r, p, res.where.factions ?? [], res.where.settlements?.[0]);
  return { ok: true, msg: e.text };
}

export interface FxResult {
  text: string;
  /** nothing enters the chronicle now (a nudge: told when its Moment resolves) */
  silent?: boolean;
  where: { tile: number; chars?: number[]; settlements?: number[]; factions?: number[]; dragons?: number[]; volcanoes?: number[]; houses?: number[] };
}
export type Fx = (state: SimState, rng: Rng, act: Act, p: PowerDef) => FxResult | null;

// a sign sent into a Moment is witnessed when the Moment resolves, if it came true
setMomentWitness((state, power, factions, at) => {
  const p = POWER_BY_ID[power];
  if (p) witness(state, new Rng(hashSeed(state.setup.seed, "witness", state.year, power, at ?? -1)), p, factions, at);
});

/** Peoples who saw a miracle come to believe in (or fear) the god that did it (§2.4). */
function witness(state: SimState, rng: Rng, p: PowerDef, factions: number[], at?: number): void {
  const g = godOf(state);
  const seenBy = new Set<number>();
  for (const fid of factions) {
    const f = state.factions[fid];
    if (!f?.alive) continue;
    // a people without the god in its faith may found a cult of the Hand
    if (g.cult < 0 && rng.chance(0.4)) {
      const s = state.settlements[at ?? f.capital] ?? state.settlements[f.capital];
      const cult = newFaith(state, { name: "the Cult of the Hand", culture: f.culture, holySite: s?.id ?? -1, dragonStance: faithOf(state, f)?.dragonStance ?? "INDIFFERENT" });
      g.cult = cult.id;
      f.faith = cult.id;
      emit(state, { type: "cult_founded", imp: 4, tile: s?.tile ?? -1, factions: [f.id], text: `After what they had seen, the people of ${f.name} turned to a new faith: the Cult of the Hand, who worshipped the unseen god that had touched their world.` });
    }
    if (f.faith >= 0) seenBy.add(f.faith);
  }
  for (const fa of seenBy) {
    // a false god's priests may claim the act for their own god (§32.6)
    if (p.domain !== "The Heavens" && claimAct(state, rng, fa, p)) {
      g.belief[fa] = Math.min(1, (g.belief[fa] ?? 0) + 0.02);
      continue;
    }
    g.belief[fa] = Math.min(1, (g.belief[fa] ?? 0) + (fa === g.cult ? 0.3 : 0.12));
    const s = (g.seen[fa] ??= { good: 0, ill: 0 });
    if (p.kind === "good") s.good++;
    else if (p.kind === "ill") s.ill++;
    g.everBelieved = true;
  }
}

/** How a faith sees the god (§2.4). */
export function godReputation(state: SimState, faithId: number): string {
  const g = godOf(state);
  const b = g.belief[faithId] ?? 0;
  if (b < 0.02) return "";
  const s = g.seen[faithId] ?? { good: 0, ill: 0 };
  if (s.ill > s.good * 2) return b > 0.3 ? "wrathful" : "false";
  if (s.good > s.ill * 2) return "benevolent";
  return "capricious";
}

/** Every year: Favor from belief, belief fades, champions live their quests. */
export function godStep(state: SimState, rng: Rng): void {
  const g = godOf(state);
  let worship = 0;
  for (const [fid, b] of Object.entries(g.belief)) {
    const fa = state.faiths[Number(fid)];
    if (!fa?.alive) {
      delete g.belief[Number(fid)];
      continue;
    }
    // the god's own cult keeps faith longer; a wrathful god is worshipped from fear (fewer offerings)
    const rep = godReputation(state, fa.id);
    worship += fa.followers * b * (rep === "false" ? 0.2 : rep === "wrathful" ? 0.7 : 1);
    g.belief[fa.id] = b * (fa.id === g.cult ? 0.998 : 0.993) * (denied(state, fa.id) ? 0.985 : 1);
  }
  g.income = Math.max(0.2, (1 + worship / 5000 + heavenIncome(state)) * (warInHeaven(state) ? 0.5 : 1));
  champions(state, rng, g);
}

// ---- champions and quests (§2.5) ------------------------------------------------------------------------
function champions(state: SimState, rng: Rng, g: GodState): void {
  g.champions = g.champions.filter((id) => {
    const c = state.characters[id];
    if (c && c.died < 0) return true;
    if (c) {
      const s = state.settlements[c.settlement];
      emit(state, { type: "champion_died", imp: 4, tile: s?.tile ?? -1, chars: [c.id], settlements: s ? [s.id] : [],
        text: `${c.name}, champion of the Hand, died (${c.deathCause || "of age"}). Their ${rng.pick(["sword", "cloak", "bones", "ring", "staff"])} was kept as a relic, and a hero cult grew around the grave.` });
      if (s) addRecord(state, s, { kind: "HISTORY", subject: `relic_${c.id}` });
      const fa = faithOf(state, state.factions[c.faction]);
      if (fa) g.belief[fa.id] = Math.min(1, (g.belief[fa.id] ?? 0) + 0.1);
    }
    delete g.quests[id];
    return false;
  });
  for (const id of g.champions) {
    const q = g.quests[id];
    if (!q) continue;
    const c = state.characters[id];
    const def = QUESTS.find((x) => x.id === q.quest);
    if (!def) continue;
    // the quest reweights their choices; it does not script them (§2.5)
    const drive = c.traits[T[def.trait]];
    if (!rng.chance(0.04 * (0.4 + drive))) continue;
    // the turning point of the quest waits for the turn of the year: a Decisive Moment (§34.3)
    const pOk = 0.35 + drive * 0.5;
    const s = state.settlements[c.settlement];
    openMoment(state, {
      kind: "quest", imp: 4, tile: s?.tile ?? -1, place: s?.name ?? "the wilds",
      title: `${c.name}'s quest: ${def.name.toLowerCase()}`,
      stakes: q.quest === "slay" || q.quest === "bond" ? `The champion's life: a dragon does not forgive failure.` : `The Hand's errand, and the champion's name.`,
      sides: [c.name, "fate"],
      refs: { chars: [c.id], settlements: s ? [s.id] : [], factions: [c.faction], houses: c.house >= 0 ? [c.house] : [] },
      outcomes: [{ id: "done", p: pOk, side: 0 }, { id: "fail", p: 1 - pOk, side: 1 }],
      data: { champion: c.id, quest: q.quest },
    });
  }
}

onMoment("quest", {
  valid: (state, m) => {
    const g = godOf(state);
    const id = m.data.champion as number;
    return state.characters[id]?.died < 0 && g.champions.includes(id) && g.quests[id]?.quest === m.data.quest;
  },
  resolve: (state, rng, m, outcome) => {
    const g = godOf(state);
    const c = state.characters[m.data.champion as number];
    const quest = m.data.quest as string;
    const def = QUESTS.find((x) => x.id === quest)!;
    const out = outcome === "done" ? questSuccess(state, rng, c, quest) : null;
    if (out) {
      delete g.quests[c.id];
      c.deeds.push(momentEmit(state, m, { type: "quest_done", imp: 4, tile: out.tile, chars: [c.id], text: out.text }).id);
      return;
    }
    const s = state.settlements[c.settlement];
    if (outcome === "fail" && rng.chance(0.25)) {
      if (quest === "slay" || quest === "bond") killCharacter(state, c, "killed by a dragon on a god's quest");
      else delete g.quests[c.id];
      momentEmit(state, m, { type: "quest_failed", imp: 3, tile: s?.tile ?? -1, chars: [c.id],
        text: c.died >= 0 ? `${c.name} went up the mountain on the Hand's errand and did not come back.` : `${c.name} gave up the quest to ${def.name.toLowerCase()}; the Hand was silent after that.` });
    } else {
      momentEmit(state, m, { type: "quest_setback", imp: 2, tile: s?.tile ?? -1, chars: [c.id],
        text: `${c.name} was turned back on the quest to ${def.name.toLowerCase()}, but did not give up.` });
    }
  },
});

function questSuccess(state: SimState, rng: Rng, c: Character, quest: string): { text: string; tile: number } | null {
  const s = state.settlements[c.settlement];
  if (!s?.alive) return null;
  switch (quest) {
    case "slay": {
      const ds = state.livingDragons.map((x) => state.dragons[x]).filter((d) => d.tamedAt < 0 && d.tile >= 0 && state.world.grid.distance(d.tile, s.tile) <= 10);
      if (!ds.length) return null;
      const d = ds.reduce((a, b) => (b.kills > a.kills ? b : a));
      killDragon(state, d, `slain by ${c.name}, champion of the Hand`, c.faction);
      return { tile: s.tile, text: `${c.name}, champion of the Hand, went up alone and killed ${d.name || "a dragon"}${d.kills ? `, which had killed ${d.kills.toLocaleString()} people` : ""}.` };
    }
    case "unite": {
      const f = state.factions[c.faction];
      if (!f) return null;
      for (const w of wars(state).filter((w) => w.end < 0 && (w.a === f.id || w.b === f.id))) endWarByGod(state, w.id);
      for (const o of contacts(state)[f.id] ?? []) shiftRel(state, f.id, o, 0.3);
      return { tile: s.tile, text: `${c.name}, champion of the Hand, rode from hall to hall until every lord of ${f.name} and its neighbours had sworn peace.` };
    }
    case "library": {
      const found = excavateNearest(state, s, 12);
      return found ? { tile: s.tile, text: `${c.name}, champion of the Hand, followed an old song to the ruins of ${found}, and dug out what the ruins had kept.` } : null;
    }
    case "found": {
      const g0 = s.pops.reduce((a, b) => (b.count > a.count ? b : a));
      const site = findColonySite(state, rng, s, g0.species, 10, false);
      if (site < 0) return null;
      const n = Math.max(10, Math.round(g0.count * 0.1));
      g0.count -= n;
      const culture = state.cultures[s.culture];
      const t = newSettlement(state, site, s.faction, s.culture, placeName(rng, culture), [{ ...g0, count: n, exposure: {} }]);
      t.founderChar = c.id;
      c.settlement = t.id;
      recomputeCatchments(state);
      return { tile: site, text: `${c.name}, champion of the Hand, led ${n.toLocaleString()} people out of ${s.name} and founded ${t.name}.` };
    }
    case "bond": {
      const ds = state.livingDragons.map((x) => state.dragons[x]).filter((d) => d.tamedAt < 0 && d.tile >= 0 && d.rider < 0 && state.world.grid.distance(d.tile, s.tile) <= 10);
      if (!ds.length || c.dragon >= 0) return null;
      const d = rng.pick(ds);
      leaveLair(state, d);
      d.lair = -1;
      d.tamedAt = s.id;
      d.tile = s.tile;
      bond(state, c, d);
      return { tile: s.tile, text: `${c.name}, champion of the Hand, came down from the mountain on the back of ${d.name || "a dragon"}.` };
    }
    case "convert": {
      const g = godOf(state);
      if (g.cult < 0) return null;
      const f = state.factions[c.faction];
      const targets = (contacts(state)[c.faction] ?? []).map((x) => state.factions[x]).filter((x) => x?.alive && x.faith !== g.cult);
      const to = f && f.faith !== g.cult ? f : targets.length ? rng.pick(targets) : undefined;
      if (!to) return null;
      to.faith = g.cult;
      return { tile: s.tile, text: `${c.name}, champion of the Hand, preached until ${to.name} took up the Cult of the Hand.` };
    }
  }
  return null;
}

function endWarByGod(state: SimState, warId: number): void {
  const w = wars(state).find((x) => x.id === warId);
  if (!w || w.end >= 0) return;
  w.end = state.year;
  const A = state.factions[w.a], B = state.factions[w.b];
  A.wars = A.wars.filter((x) => x !== w.id);
  B.wars = B.wars.filter((x) => x !== w.id);
  shiftRel(state, w.a, w.b, 0.4);
}

// ---- the effects ----------------------------------------------------------------------------------------
const C = (state: SimState, id: number) => {
  const c = state.characters[id];
  return c && c.died < 0 ? c : undefined;
};
const S = (state: SimState, id: number) => {
  const s = state.settlements[id];
  return s?.alive ? s : undefined;
};
const F = (state: SimState, id: number) => {
  const f = state.factions[id];
  return f?.alive ? f : undefined;
};
const atChar = (state: SimState, c: Character) => ({ tile: state.settlements[c.settlement]?.tile ?? -1, chars: [c.id], settlements: [c.settlement], factions: [c.faction] });
const atTown = (s: Settlement) => ({ tile: s.tile, settlements: [s.id], factions: [s.faction] });
const atRealm = (state: SimState, f: Faction) => ({ tile: state.settlements[f.capital]?.tile ?? -1, factions: [f.id] });
const bump = (c: Character, t: number, d: number) => (c.traits[t] = clamp01(c.traits[t] + d));
const he = (c: Character) => (c.sex ? "he" : "she");
const his = (c: Character) => (c.sex ? "his" : "her");

const EFFECTS: Record<string, Fx> = {
  inspire: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    bump(c, T.AMBITION, 0.12);
    bump(c, T.CURIOSITY, 0.12);
    return { where: atChar(state, c), text: `${c.name} woke one morning certain of what ${he(c)} must do.` };
  },
  nudge_trait: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    const [name, dir] = (a.param ?? "COURAGE:+").split(":");
    const t = T[name as keyof typeof T];
    if (t === undefined) return null;
    bump(c, t, dir === "-" ? -0.15 : 0.15);
    return { where: atChar(state, c), text: `Something in ${c.name} shifted: ${dir === "-" ? "less" : "more"} ${TRAIT_NAMES[t].toLowerCase()} than before.` };
  },
  dream: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    bump(c, T.PIETY, 0.2);
    return { where: atChar(state, c), text: `${c.name} dreamed of a great hand reaching down through the clouds, and woke weeping.` };
  },
  champion: (state, r, a) => {
    const c = C(state, a.target);
    if (!c || c.flags & CF.CHAMPION) return null;
    const g = godOf(state);
    c.flags |= CF.CHAMPION;
    bump(c, T.COURAGE, 0.15);
    bump(c, T.LEADERSHIP, 0.15);
    g.champions.push(c.id);
    const quest = QUESTS.find((q) => q.id === a.param);
    if (quest) g.quests[c.id] = { quest: quest.id, since: state.year };
    void r;
    return { where: atChar(state, c), text: `A sign was set on ${c.name}${quest ? `, and a task: ${quest.name.toLowerCase()}` : ""}. From that day ${he(c)} was called the champion of the Hand.` };
  },
  prophet: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    c.flags |= CF.PROPHET;
    bump(c, T.PIETY, 0.25);
    const fa = faithOf(state, state.factions[c.faction]);
    if (fa) godOf(state).belief[fa.id] = Math.min(1, (godOf(state).belief[fa.id] ?? 0) + 0.2);
    return { where: atChar(state, c), text: `${c.name} began to preach in the streets of ${state.settlements[c.settlement]?.name ?? "the town"} of a god who walked unseen among them.` };
  },
  bless: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    c.flags |= CF.BLESSED;
    c.flags &= ~CF.CURSED;
    bump(c, T.LEADERSHIP, 0.08);
    return { where: atChar(state, c), text: `Light fell on ${c.name} in the middle of a crowd; ${he(c)} was never ill again.` };
  },
  curse: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    c.flags |= CF.CURSED;
    c.flags &= ~CF.BLESSED;
    return { where: atChar(state, c), text: `${c.name} was cursed: ${his(c)} crops failed, ${his(c)} friends fell away, and the priests would not touch ${c.sex ? "him" : "her"}.` };
  },
  heal: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    c.flags &= ~CF.CURSED;
    c.born = Math.min(state.year, c.born + 5);
    return { where: atChar(state, c), text: `${c.name}, who had been failing, rose from ${his(c)} bed whole.` };
  },
  madness: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    bump(c, T.AMBITION, 0.3);
    bump(c, T.EMPATHY, -0.4);
    bump(c, T.CUNNING, -0.2);
    return { where: atChar(state, c), text: `${c.name} went mad: ${he(c)} spoke to people who were not there and trusted no one who was.` };
  },
  early_death: (state, r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    killCharacter(state, c, r.pick(["a sudden fever", "a fall", "a bad winter", "a bee sting"]));
    return { where: atChar(state, c), text: `${c.name} died of ${c.deathCause}.` };
  },
  saint: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    c.flags |= CF.SAINT | CF.BLESSED;
    bump(c, T.PIETY, 0.3);
    bump(c, T.EMPATHY, 0.2);
    return { where: atChar(state, c), text: `Wonders gathered around ${c.name}: water turned sweet where ${he(c)} walked, and the sick were healed by ${his(c)} touch. ${c.sex ? "He" : "She"} was called a saint while still alive.` };
  },
  bless_line: (state, _r, a) => line(state, a.target, true),
  curse_line: (state, _r, a) => line(state, a.target, false),
  resurrect: (state, _r, a) => {
    const c = state.characters[a.target];
    if (!c || c.died < 0 || state.year - c.died > 30) return null;
    c.died = -1;
    c.deathCause = "";
    state.living.push(c.id);
    const h = state.houses[c.house];
    if (h) {
      h.living++;
      h.extinct = -1;
    }
    return { where: atChar(state, c), text: `${c.name}, three days in the grave, sat up in the burial clothes and asked for water.` };
  },
  kindle_gift: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c || c.element) return null;
    const el = (ELEMENT_BY_ID[a.param ?? ""] ? a.param : "LIGHT") as ElementId;
    c.element = el;
    c.magicRank = 3;
    c.flags |= CF.GIFTED;
    magesOf(state)[c.id] = { id: c.id, element: el, awoke: state.year, cap: 5, fate: "revered", learned: false, codex: false };
    touchMages(state);
    return { where: atChar(state, c), text: `${c.name} ${ELEMENT_BY_ID[el].verb}, though ${he(c)} had never shown the gift: a god had kindled it.` };
  },
  snuff_gift: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c || !c.element) return null;
    const el = ELEMENT_BY_ID[c.element]?.name ?? c.element;
    c.element = "";
    c.magicRank = 0;
    c.flags &= ~(CF.GIFTED | CF.LEARNED_MAGE);
    delete magesOf(state)[c.id];
    touchMages(state);
    return { where: atChar(state, c), text: `${c.name}'s gift of ${el.toLowerCase()} went out like a lamp.` };
  },
  smite: (state, _r, a) => {
    const c = C(state, a.target);
    if (!c) return null;
    killCharacter(state, c, "struck by lightning from a clear sky");
    return { where: atChar(state, c), text: `Lightning fell from a clear sky on ${c.name}, before ${his(c)} people. No one doubted whose hand had thrown it.` };
  },
  golden_age: (state, _r, a) => {
    const f = F(state, a.target);
    if (!f) return null;
    godOf(state).golden[f.id] = state.year + 30;
    f.stability = Math.min(1, f.stability + 0.3);
    return { where: atRealm(state, f), text: `A golden age began in ${f.name}: good harvests, quiet borders and new learning, year after year.` };
  },
  discord: (state, _r, a) => {
    const f = F(state, a.target);
    if (!f) return null;
    f.stability = Math.max(0, f.stability - 0.5);
    const crisis = ((state.ext.crisis as Record<number, number>) ??= {});
    crisis[f.id] = state.year;
    return { where: atRealm(state, f), text: `Old quarrels woke among the lords of ${f.name}.` };
  },
  unite: (state, _r, a) => {
    const f = F(state, a.target);
    if (!f) return null;
    for (const w of wars(state).filter((w) => w.end < 0 && (w.a === f.id || w.b === f.id))) endWarByGod(state, w.id);
    for (const o of contacts(state)[f.id] ?? []) shiftRel(state, f.id, o, 0.35);
    return { where: atRealm(state, f), text: `On one day the armies around ${f.name} laid down their spears, and no one could say why. Envoys followed.` };
  },
  inspire_work: (state, r, a) => {
    const f = F(state, a.target);
    if (!f || projectsOf(state).some((p) => p.status === "building" && p.faction === f.id)) return null;
    const w = startWork(state, r, f, true);
    return w ? { where: atRealm(state, f), text: `${state.characters[f.ruler]?.name ?? "The ruler"} of ${f.name} dreamed of ${w}, and woke and began it.` } : null;
  },
  topple: (state, _r, a) => {
    const f = F(state, a.target);
    const c = f && C(state, f.ruler);
    if (!f || !c) return null;
    killCharacter(state, c, "struck down by the gods");
    return { where: { ...atRealm(state, f), chars: [c.id] }, text: `${c.name}, ruler of ${f.name}, fell dead upon the throne as the court watched.` };
  },
  chosen: (state, _r, a) => {
    const f = F(state, a.target);
    if (!f) return null;
    godOf(state).chosen[f.id] = state.year + 200;
    f.stability = 1;
    for (const o of contacts(state)[f.id] ?? []) shiftRel(state, f.id, o, -0.15);
    return { where: atRealm(state, f), text: `${f.name} came to believe itself chosen by a god, and fought and built like it. Its neighbours watched with fear.` };
  },
  migration: (state, r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    const g0 = s.pops.reduce((x, y) => (y.count > x.count ? y : x));
    const site = findColonySite(state, r, s, g0.species, 12, true);
    if (site < 0) return null;
    const n = Math.round(g0.count * 0.2);
    g0.count -= n;
    const t = newSettlement(state, site, s.faction, s.culture, placeName(r, state.cultures[s.culture]), [{ ...g0, count: n, exposure: {} }]);
    recomputeCatchments(state);
    return { where: { ...atTown(s), settlements: [s.id, t.id] }, text: `A restlessness came over ${s.name}; ${n.toLocaleString()} people packed their carts and went to found ${t.name}.` };
  },
  confound: (state, r, a) => {
    const f = F(state, a.target);
    if (!f) return null;
    const old = state.cultures[f.culture];
    const c = createCulture(state, r, old.species, undefined, old.id);
    f.culture = c.id;
    for (const s of state.settlements) if (s.alive && s.faction === f.id) {
      s.culture = c.id;
      for (const g of s.pops) if (g.culture === old.id) g.culture = c.id;
    }
    return { where: atRealm(state, f), text: `In one generation the speech of ${f.name} broke away from the ${old.name}; parents and children could barely understand each other. They called themselves the ${c.name}.` };
  },
  prophecy: (state, r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    const fa = faithOf(state, state.factions[s.faction]);
    if (fa) godOf(state).belief[fa.id] = Math.min(1, (godOf(state).belief[fa.id] ?? 0) + 0.04);
    return { where: atTown(s), text: `A saying began to go round ${s.name}: "${r.pick(["When the mountain sleeps, the hand will wake.", "A child of fire will open the old doors.", "The last dragon will die on a feast day.", "What was buried will be found by a stranger."])}"` };
  },
  omen: (state, r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    const kind = a.param ?? r.pick(["comet", "eclipse", "blood", "beasts"]);
    const text = { comet: "a comet hung over the town for forty nights", eclipse: "the sun went black at noon", blood: "it rained blood for an hour", beasts: "the cattle spoke, all at once, a word no one knew" }[kind] ?? "the sky burned green";
    return { where: atTown(s), text: `Over ${s.name} ${text}.` };
  },
  answer_prayer: (state, _r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    s.food = Math.max(s.food, 1);
    s.plague = 0;
    return { where: atTown(s), text: `The people of ${s.name} prayed for help, and were answered: the granaries filled and the sick got up.` };
  },
  found_cult: (state, _r, a) => {
    const s = S(state, a.target);
    const g = godOf(state);
    if (!s) return null;
    const f = state.factions[s.faction];
    if (g.cult < 0) g.cult = newFaith(state, { name: "the Cult of the Hand", culture: s.culture, holySite: s.id, dragonStance: faithOf(state, f)?.dragonStance ?? "INDIFFERENT" }).id;
    if (f) f.faith = g.cult;
    g.belief[g.cult] = Math.min(1, (g.belief[g.cult] ?? 0) + 0.4);
    return { where: atTown(s), text: `In ${s.name} a voice spoke out of a burning bush, and those who heard it founded the Cult of the Hand.` };
  },
  schism: (state, r, a) => {
    const fa = state.faiths[a.target];
    const f = state.factions.find((x) => x.alive && x.faith === a.target);
    if (!fa?.alive || !f) return null;
    const nf = forkFaith(state, r, f, "a quarrel no one could later explain");
    return nf ? { where: atRealm(state, f), text: `${fa.name} split; ${nf.name} went its own way.` } : null;
  },
  reveal: (state, r, a) => {
    const s = S(state, a.target);
    const f = s && state.factions[s.faction];
    if (!s || !f) return null;
    const lost = TECHS.filter((t) => f.tech.everKnown[t.index] && !f.tech.known[t.index]);
    const near = TECHS.filter((t) => !f.tech.known[t.index] && t.prereqs.every((p) => f.tech.known[TECH_INDEX[p]]));
    const pick = lost.length ? r.pick(lost) : near.length ? r.pick(near) : undefined;
    if (!pick) return null;
    addRecord(state, s, { kind: "TECH", subject: pick.id, integrity: 0.8 });
    return { where: atTown(s), text: `Workmen in ${s.name} broke into a sealed room full of old writings: the lore of ${pick.name}.` };
  },
  spark: (state, _r, a) => {
    const f = F(state, a.target);
    if (!f || f.tech.target < 0) return null;
    const t = TECHS[f.tech.target];
    f.tech.progress[t.index] = t.cost;
    return { where: atRealm(state, f), text: `In ${f.name} someone saw at once how ${t.name.toLowerCase()} could be done.` };
  },
  preserve: (state, _r, a) => {
    const s = S(state, a.target);
    if (!s || !s.records.length) return null;
    for (const r of s.records) r.integrity = 1;
    return { where: atTown(s), text: `The old writings of ${s.name} stopped crumbling; the ink stood dark as the day it was laid.` };
  },
  burn_library: (state, _r, a) => {
    const s = S(state, a.target);
    if (!s || !s.records.length) return null;
    const n = s.records.length;
    s.records = [];
    return { where: atTown(s), text: `Fire broke out in the archive of ${s.name} and burned ${n} records to ash.` };
  },
  grant_calendar: (state, _r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    const { world } = state;
    let best = -1, bd = Infinity;
    for (const ch of world.chains) {
      const v = world.volcanoes[ch.volcanoes[0]];
      const d = world.grid.distance(v.tile, s.tile);
      if (d < bd) {
        bd = d;
        best = ch.id;
      }
    }
    if (best < 0) return null;
    const fl = world.chains[best].flight;
    addRecord(state, s, { kind: "CALENDAR", subject: String(best), period: fl.period, phase: fl.nextYear % fl.period, integrity: 1 });
    if (!s.calendars.includes(best)) s.calendars.push(best);
    return { where: atTown(s), text: `A priest of ${s.name} woke with the years of the Burning Flight written on the wall of the cell in a hand not his own.` };
  },
  erase_tech: (state, _r, a) => {
    const f = F(state, a.target);
    if (!f) return null;
    const known = TECHS.filter((t) => f.tech.known[t.index] && !TECHS.some((o) => f.tech.known[o.index] && o.prereqs.includes(t.id)));
    if (!known.length) return null;
    const t = known.reduce((x, y) => (y.era > x.era ? y : x));
    f.tech.known[t.index] = 0;
    for (const s of state.settlements) if (s.faction === f.id) s.records = s.records.filter((r) => !(r.kind === "TECH" && r.subject === t.id));
    return { where: atRealm(state, f), text: `${f.name} forgot ${t.name.toLowerCase()}; the last who knew it died, and the books were nowhere to be found.` };
  },
  // §41.4: more acts on a town and its neighbours
  fertility: (state, _r, a) => region(state, a.target, (s) => { for (const g of s.pops) g.count = Math.round(g.count * 1.1); }, (s) => `Cradles filled in ${s.name}: children came as if called.`),
  barren: (state, _r, a) => region(state, a.target, (s) => { for (const g of s.pops) g.count = Math.max(1, Math.round(g.count * 0.92)); }, (s) => `No children were born in ${s.name} that year, nor the next.`),
  bounty: (state, _r, a) => region(state, a.target, (s) => { s.food = Math.max(s.food + 0.8, 1.2); s.wealth += 10; }, (s) => `Soft rains and full markets: ${s.name} had food and coin to spare.`),
  drought: (state, _r, a) => region(state, a.target, (s) => (s.food = Math.min(s.food, 0.3)), (s) => `The rains failed around ${s.name}; the wells sank and the fields cracked.`),
  wildfire: (state, _r, a) => region(state, a.target, (s) => { s.food *= 0.4; if (s.buildings.length > 1) s.buildings.pop(); }, (s) => `Wildfire swept the fields and roofs of ${s.name}.`),
  raise_walls: (state, _r, a) => { const s = S(state, a.target); if (!s || s.walls >= 5) return null; s.walls++; return { where: { tile: s.tile, settlements: [s.id], factions: [s.faction] }, text: `The walls of ${s.name} rose overnight, stone on stone, with no mason's hand.` }; },
  crumble_walls: (state, _r, a) => { const s = S(state, a.target); if (!s || s.walls <= 0) return null; s.walls = Math.max(0, s.walls - 2); return { where: { tile: s.tile, settlements: [s.id], factions: [s.faction] }, text: `The walls of ${s.name} cracked and slumped into rubble.` }; },
  calm_unrest: (state, _r, a) => region(state, a.target, (s) => (s.tension = 0), (s) => `A quiet fell on the streets of ${s.name}; old grievances cooled.`),
  stir_unrest: (state, _r, a) => region(state, a.target, (s) => (s.tension = Math.min(1, s.tension + 0.5)), (s) => `Grievances boiled over in the streets of ${s.name}.`),
  gold_vein: (state, _r, a) => { const s = S(state, a.target); if (!s) return null; s.wealth += 30; return { where: { tile: s.tile, settlements: [s.id], factions: [s.faction] }, text: `Miners near ${s.name} struck a vein of gold.` }; },
  great_hunt: (state, _r, a) => region(state, a.target, (s) => (s.food += 0.5), (s) => `Game crowded the woods around ${s.name}; there was meat on every table.`),
  sanctify: (state, _r, a) => { const s = S(state, a.target); if (!s) return null; const f = state.factions[s.faction]; const fa = f ? faithOf(state, f) : undefined; s.tension *= 0.3; if (fa) s.holySite = fa.id; return { where: { tile: s.tile, settlements: [s.id], factions: [s.faction] }, text: `${s.name} became holy ground${fa ? ` to ${fa.name}` : ""}; pilgrims came from far away.` }; },
  harvest: (state, _r, a) => region(state, a.target, (s) => (s.food = Math.max(s.food, 1.5)), (s) => `The harvest around ${s.name} was the richest anyone remembered.`),
  blight: (state, _r, a) => region(state, a.target, (s) => (s.food = 0), (s) => `Blight blackened the fields around ${s.name}; the granaries were empty by spring.`),
  locusts: (state, _r, a) => region(state, a.target, (s) => (s.food = Math.min(s.food, 0.1)), (s) => `Locusts came over ${s.name} in a cloud that hid the sun, and left nothing green.`),
  flood: (state, r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    const dead = killPeople(s, settlementPop(s) * r.range(0.05, 0.15));
    s.food *= 0.3;
    for (const rec of s.records) rec.integrity *= 0.6;
    return { where: { ...atTown(s) }, text: grim(state, `The river rose over ${s.name} in one night; ${dead.toLocaleString()} drowned and the water stood in the streets for a month.`, `A great flood came over ${s.name}; ${dead.toLocaleString()} died.`) };
  },
  earthquake: (state, r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    let dead = 0;
    for (const t of settlementsNear(state, s.tile, 2)) dead += killPeople(t, settlementPop(t) * (t === s ? r.range(0.06, 0.14) : r.range(0.01, 0.04)));
    s.walls = Math.max(0, s.walls - 1);
    s.burned++;
    return { where: atTown(s), text: grim(state, `The earth opened under ${s.name}. Walls fell on the sleepers; ${dead.toLocaleString()} died in the town and the villages around.`, `An earthquake struck ${s.name}; ${dead.toLocaleString()} died.`) };
  },
  summon_creature: (state, r, a) => {
    if (a.target < 0 || a.target >= state.world.grid.count) return null;
    const c = summonCreature(state, r, a.target, a.param || undefined);
    if (!c) return null;
    return { where: { tile: a.target, settlements: c.home >= 0 ? [c.home] : [] }, text: `${c.name[0].toUpperCase()}${c.name.slice(1)} came into the world.` };
  },
  meteor: (state, r, a) => {
    const tile = a.target;
    if (tile < 0 || tile >= state.world.grid.count) return null;
    let dead = 0;
    const hit: number[] = [];
    for (const t of settlementsNear(state, tile, 1)) {
      dead += killPeople(t, settlementPop(t) * (t.tile === tile ? r.range(0.5, 0.9) : 0.08));
      hit.push(t.id);
    }
    state.world.tiles.scorch[tile] = 1;
    return { where: { tile, settlements: hit }, text: hit.length ? `A star fell on ${state.settlements[hit[0]].name}. ${dead.toLocaleString()} died in the fire.` : "A star fell in the wilderness and burned a crater a mile across." };
  },
  climate: (state, _r, a) => {
    const c = climateOf(state);
    const d = a.param === "-" ? -0.03 : 0.03;
    c.target = Math.max(-0.06, Math.min(0.06, c.target + d));
    c.turn = Math.max(c.turn, state.year + 150);
    return { where: { tile: -1 }, text: d < 0 ? "Year by year the winters began to lengthen." : "Year by year the summers began to lengthen." };
  },
  calm_volcano: (state, _r, a) => volc(state, a.target, (v) => (v.heat = Math.max(0, v.heat - 0.4)), (v) => `${v.name} fell quiet; its smoke thinned to nothing.`),
  stir_volcano: (state, _r, a) => volc(state, a.target, (v) => (v.heat = Math.min(1, v.heat + 0.4)), (v) => `${v.name} began to smoke and rumble.`),
  wake_volcano: (state, _r, a) => volc(state, a.target, (v) => {
    if (v.state === "DORMANT" || v.state === "EXTINCT") {
      v.state = "ACTIVE";
      v.heat = Math.max(v.heat, 0.6);
    } else {
      v.state = "DORMANT";
      v.heat = 0.1;
    }
  }, (v) => (v.state === "ACTIVE" ? `${v.name}, cold for generations, woke.` : `${v.name} went to sleep.`)),
  eruption: (state, r, a) => {
    const v = state.world.volcanoes[a.target];
    if (!v || v.state === "EXTINCT") return null;
    erupt(state, r, v.id);
    return { where: { tile: v.tile, volcanoes: [v.id] }, text: `${v.name} erupted at the touch of a god.` };
  },
  supervolcano: (state, r, a) => {
    const v = state.world.volcanoes[a.target];
    if (!v) return null;
    supervolcano(state, r, v.id);
    return { where: { tile: v.tile, volcanoes: [v.id] }, text: `${v.name} tore itself open.` };
  },
  calm_dragon: (state, _r, a) => {
    const d = state.dragons[a.target];
    if (!d || d.died >= 0) return null;
    d.hunger = 0;
    d.grudge = {};
    d.nextRaid = state.year + 30;
    return { where: { tile: d.tile, dragons: [d.id] }, text: `${d.name || "A dragon"} lay down on its mountain and slept through a whole generation.` };
  },
  enrage_dragon: (state, _r, a) => {
    const d = state.dragons[a.target];
    if (!d || d.died >= 0 || d.tamedAt >= 0) return null;
    d.hunger = 1.5;
    d.nextRaid = state.year;
    return { where: { tile: d.tile, dragons: [d.id] }, text: `${d.name || "A dragon"} woke hungry and angry.` };
  },
  legend: (state, r, a) => {
    const d = state.dragons[a.target];
    if (!d || d.died >= 0 || d.legendary) return null;
    makeLegend(state, r, d);
    return { where: { tile: d.tile, dragons: [d.id] }, text: `${d.name} ${d.epithet} became a legend in a single season.` };
  },
  bond: (state, _r, a) => {
    const d = state.dragons[a.target];
    if (!d || d.died >= 0 || d.rider >= 0) return null;
    const towns = settlementsNear(state, d.tile, 6);
    const ids = new Set(towns.map((t) => t.id));
    const cands = state.living.map((x) => state.characters[x]).filter((c) => ids.has(c.settlement) && c.dragon < 0 && state.year - c.born >= 14 && state.year - c.born <= 60);
    if (!cands.length) return null;
    const c = cands.reduce((x, y) => (y.traits[T.ANIMAL] + y.traits[T.COURAGE] > x.traits[T.ANIMAL] + x.traits[T.COURAGE] ? y : x));
    leaveLair(state, d);
    d.lair = -1;
    d.tamedAt = c.settlement;
    d.tile = state.settlements[c.settlement].tile;
    bond(state, c, d);
    return { where: { ...atChar(state, c), dragons: [d.id] }, text: `${d.name || "A dragon"} flew down into ${state.settlements[c.settlement].name}, past the archers, and lowered its head before ${c.name}.` };
  },
  addle: (state, _r, a) => {
    const v = state.world.volcanoes[a.target];
    if (!v) return null;
    godOf(state).addled[v.id] = state.year + 50;
    const n = state.eggs.filter((e) => e.volcano === v.id && e.heldBy < 0).length;
    state.eggs = state.eggs.filter((e) => !(e.volcano === v.id && e.heldBy < 0));
    return { where: { tile: v.tile, volcanoes: [v.id] }, text: `The clutches at ${v.name} went cold in the shell${n ? ` (${n} eggs)` : ""}.` };
  },
  seaworms: (state, _r, a) => {
    const t = a.target;
    const { grid, tiles } = state.world;
    if (t < 0 || t >= grid.count) return null;
    const d = a.param === "-" ? -0.5 : 0.5;
    for (const h of grid.within(t, 4)) if (!tiles.land[h]) tiles.seaworm[h] = clamp01(tiles.seaworm[h] + d);
    return { where: { tile: t }, text: d > 0 ? "The deep water boiled with Seaworms." : "The Seaworms sank into the deep and slept." };
  },
  plague: (state, _r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    s.plague = 0.25;
    return { where: atTown(s), text: `A sickness came to ${s.name} that no one had seen before.` };
  },
  cure: (state, _r, a) => {
    const s = S(state, a.target);
    if (!s || s.plague <= 0) return null;
    for (const t of settlementsNear(state, s.tile, 3)) t.plague = 0;
    return { where: atTown(s), text: `The plague left ${s.name} overnight, and the towns around it too.` };
  },
  spare: (state, _r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    godOf(state).spared[s.id] = state.year + 20;
    s.plague = 0;
    return { where: atTown(s), text: `A pale light settled over ${s.name}, and stayed.` };
  },
  firstborn: (state, _r, a) => {
    const h = state.houses[a.target];
    if (!h) return null;
    const dead: Character[] = [];
    for (const id of h.members) {
      const c = state.characters[id];
      if (!c || c.died >= 0) continue;
      const parent = state.characters[c.father] ?? state.characters[c.mother];
      if (parent && parent.children[0] === c.id) dead.push(c);
    }
    if (!dead.length) return null;
    for (const c of dead) killCharacter(state, c, "the angel of death");
    return { where: { tile: state.settlements[h.seat]?.tile ?? -1, houses: [h.id], chars: dead.map((c) => c.id) }, text: `In one night every firstborn of House ${h.name} died: ${dead.map((c) => c.name).slice(0, 5).join(", ")}${dead.length > 5 ? " and more" : ""}.` };
  },
  bless_army: (state, _r, a) => {
    const f = F(state, a.target);
    if (!f) return null;
    godOf(state).army[f.id] = state.year + 10;
    return { where: atRealm(state, f), text: `The armies of ${f.name} marched under a sky that seemed to march with them.` };
  },
  panic: (state, _r, a) => {
    const f = F(state, a.target);
    if (!f) return null;
    godOf(state).army[f.id] = -(state.year + 10);
    return { where: atRealm(state, f), text: `Fog lay on every field ${f.name}'s armies took, and they broke at shadows.` };
  },
  smite_dragon: (state, _r, a) => {
    const d = state.dragons[a.target];
    if (!d || d.died >= 0) return null;
    killDragon(state, d, "struck down by lightning");
    return { where: { tile: d.tile, dragons: [d.id] }, text: `Lightning fell on ${d.name || "a dragon"} in flight, and it fell burning out of the sky.` };
  },
  glimpse: () => ({ where: { tile: -1 }, text: "The god looked ahead." }),
  place_people: (state, r, a) => {
    const tile = a.target;
    const { tiles, grid } = state.world;
    if (tile < 0 || tile >= grid.count || !tiles.land[tile] || state.tileSettlement[tile] >= 0 || tiles.biome[tile] === Biome.VOLCANIC_CALDERA) return null;
    const sp = ((SPECIES as Record<string, unknown>)[a.param ?? ""] ? a.param : "HUMAN") as SpeciesId;
    const def = SPECIES[sp];
    const culture = createCulture(state, r, sp, undefined, -1, tiles.biome[tile]);
    const count = r.int(80, 300);
    const town = newSettlement(state, tile, -1, culture.id, placeName(r, culture), [{
      species: sp, variant: "", culture: culture.id, count, traits: def.traits.map((t) => clamp01(t + r.normal() * 0.04)), layer: def.underground ? 1 : 0, exposure: {},
    }]);
    town.food = 1;
    const f = newFaction(state, r, town, { name: factionName(r, culture, town.name, true), government: "Camp" });
    for (const id of ["FIRE", "STONE_TOOLS", "FORAGING", "ORAL_TRADITION"]) if (TECH_INDEX[id] !== undefined) f.tech.known[TECH_INDEX[id]] = f.tech.everKnown[TECH_INDEX[id]] = 1;
    nativeFaith(state, r, culture, town.id, false);
    f.faith = culture.faith;
    recomputeCatchments(state);
    const chief = raiseCommoner(state, r, town, "ruler", Math.max(18, def.maturity + 4));
    f.ruler = chief.id;
    f.rulingHouse = chief.house;
    f.dynasties.push({ house: chief.house, from: state.year });
    return { where: { tile, settlements: [town.id], factions: [f.id], chars: [chief.id] }, text: `Out of nowhere ${count} ${def.plural} walked into the valley, led by ${chief.name}, and built ${town.name}. They said a god had made them that morning.` };
  },
  create_character: (state, r, a) => {
    const s = S(state, a.target);
    if (!s) return null;
    const role = a.param && ["smith", "scholar", "general", "priest", "merchant", "explorer"].includes(a.param) ? a.param : "";
    const c = raiseCommoner(state, r, s, role, 16);
    if (role === "smith") bump(c, T.ANIMAL, 0.1);
    if (role === "scholar") bump(c, T.CURIOSITY, 0.25);
    if (role === "general") bump(c, T.LEADERSHIP, 0.25);
    return { where: atChar(state, c), text: `${c.name} of ${s.name}${role ? `, a ${role},` : ""} stepped out of the crowd of history.` };
  },
};

function line(state: SimState, hid: number, good: boolean): FxResult | null {
  const h = state.houses[hid];
  if (!h) return null;
  const living = h.members.map((x) => state.characters[x]).filter((c) => c && c.died < 0);
  if (!living.length) return null;
  for (const c of living) {
    if (good) {
      c.flags |= CF.BLESSED;
      c.flags &= ~CF.CURSED;
    } else {
      c.flags |= CF.CURSED;
      c.flags &= ~CF.BLESSED;
    }
  }
  return { where: { tile: state.settlements[h.seat]?.tile ?? -1, houses: [h.id], chars: living.slice(0, 6).map((c) => c.id) },
    text: good ? `A blessing fell on House ${h.name}: ${living.length} living, and every one of them lucky from that day.` : `A curse fell on House ${h.name}: its ${living.length} living members sickened, quarrelled and lost their children.` };
}

function region(state: SimState, sid: number, f: (s: Settlement) => void, text: (s: Settlement) => string): FxResult | null {
  const s = S(state, sid);
  if (!s) return null;
  const near = settlementsNear(state, s.tile, 2);
  for (const t of near) f(t);
  return { where: { tile: s.tile, settlements: near.map((t) => t.id), factions: [...new Set(near.map((t) => t.faction))] }, text: text(s) };
}

function volc(state: SimState, vid: number, f: (v: SimState["world"]["volcanoes"][number]) => void, text: (v: SimState["world"]["volcanoes"][number]) => string): FxResult | null {
  const v = state.world.volcanoes[vid];
  if (!v) return null;
  f(v);
  return { where: { tile: v.tile, volcanoes: [v.id] }, text: text(v) };
}

function makeLegend(_state: SimState, rng: Rng, d: SimState["dragons"][number]): void {
  d.legendary = true;
  if (!d.name) d.name = rng.pick(["Vaex", "Orrith", "Kaelthar", "Sundrax", "Ymre"]);
  d.epithet = rng.pick(["the God-Touched", "the Waking Storm", "Heaven's Ember", "the Chosen Beast"]);
  d.personality = rng.pick(["Greedy", "Wrathful", "Patient", "Curious", "Territorial"]);
}

// ---- replay ---------------------------------------------------------------------------------------------
/** Apply recorded acts due this year (replaying a shared world: same seed + same acts = same history). */
export function replayActs(state: SimState, rng: Rng): void {
  const acts = state.setup.acts;
  if (!acts?.length) return;
  for (const a of acts) if (a.year === state.year) castPower(state, rng, a);
}

/** A power's effect without Favor, record or witnesses: how the false gods act in the world (§32.4). */
export function applyPower(state: SimState, rng: Rng, power: string, target: number, param?: string): FxResult | null {
  const p = POWER_BY_ID[power];
  const fx = EFFECTS[power];
  if (!p || !fx) return null;
  const res = fx(state, rng, { year: state.year, power, target, param }, p);
  if (res) res.text = res.text.charAt(0).toUpperCase() + res.text.slice(1);
  return res;
}

// ---- hooks the systems read -----------------------------------------------------------------------------
export function godMilitary(state: SimState, f: Faction): number {
  const g = state.ext.god as GodState | undefined;
  if (!g) return 1;
  const a = g.army[f.id];
  const army = a === undefined ? 1 : a > state.year ? 1.4 : -a > state.year ? 0.6 : 1;
  return army * ((g.chosen[f.id] ?? 0) > state.year ? 1.15 : 1);
}
export function isSpared(state: SimState, s: Settlement): boolean {
  const g = state.ext.god as GodState | undefined;
  return !!g && (g.spared[s.id] ?? 0) > state.year;
}
export function goldenAge(state: SimState, f: Faction | undefined): boolean {
  const g = state.ext.god as GodState | undefined;
  return !!g && !!f && (g.golden[f.id] ?? 0) > state.year;
}
export function eggsAddled(state: SimState, volcano: number): boolean {
  const g = state.ext.god as GodState | undefined;
  return !!g && (g.addled[volcano] ?? 0) > state.year;
}

/** The god bar (§37.3): turn a place on the map into the target a power needs — the nearest town, the realm or faith
 *  that holds it, the nearest volcano or dragon, the town's ruler or ruling House. -1 when nothing is near. */
export function resolveTarget(state: SimState, power: string, tile: number): number {
  const p = POWER_BY_ID[power];
  if (!p || tile < 0) return -1;
  const g = state.world.grid;
  const d2 = (t: number) => {
    let dx = Math.abs(g.cx[t] - g.cx[tile]);
    dx = Math.min(dx, g.unitWidth - dx);
    const dy = g.cy[t] - g.cy[tile];
    return dx * dx + dy * dy;
  };
  const town = (): Settlement | undefined => {
    const own = state.settlements[state.tileSettlement[tile] ?? -1];
    if (own?.alive) return own;
    return settlementsNear(state, tile, 4).sort((a, b) => d2(a.tile) - d2(b.tile))[0];
  };
  switch (p.target) {
    case "tile":
    case "world":
      return tile;
    case "settlement":
      return town()?.id ?? -1;
    case "faction": {
      const s = town();
      return s && s.faction >= 0 ? s.faction : -1;
    }
    case "faith": {
      const s = town();
      return s && s.faction >= 0 ? state.factions[s.faction]?.faith ?? -1 : -1;
    }
    case "character": {
      const s = town();
      const f = s && s.faction >= 0 ? state.factions[s.faction] : undefined;
      // the town's ruler if the realm's seat is here; else its most notable living person
      if (f && f.capital === s!.id && state.characters[f.ruler]?.died === -1) return f.ruler;
      let best = -1, bs = -1;
      for (const id of state.living) {
        const c = state.characters[id];
        if (c?.settlement !== s?.id) continue;
        const score = (c.role === "ruler" ? 10 : c.role === "heir" ? 6 : c.role === "general" ? 5 : 1) + c.deeds.length;
        if (score > bs) [best, bs] = [id, score];
      }
      return best >= 0 ? best : f?.ruler ?? -1;
    }
    case "house": {
      const s = town();
      const f = s && s.faction >= 0 ? state.factions[s.faction] : undefined;
      return f ? f.rulingHouse : -1;
    }
    case "volcano": {
      let best = -1, bd = 36;
      state.world.volcanoes.forEach((v, i) => {
        const dd = d2(v.tile);
        if (dd < bd) [best, bd] = [i, dd];
      });
      return best;
    }
    case "dragon": {
      let best = -1, bd = 25;
      for (const id of state.livingDragons) {
        const dd = d2(state.dragons[id].tile);
        if (dd < bd) [best, bd] = [id, dd];
      }
      return best;
    }
    default:
      return -1;
  }
}
