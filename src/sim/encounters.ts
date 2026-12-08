// The encounter engine (§41.2). Whenever two beings cross paths they ALWAYS notice each other, then each decides
// what to do from who they are, what they need, what they remember of the other and where they are. One encounter
// is intent × manner × the other's response × outcome degree × context (place, weather, season), read from
// `src/data/encounters.json` (data-driven, moddable). 87 intents × their responses × 16 manners × 5 outcomes = 31,120
// distinct behaviours; with the 264 contexts, over 8 million situations, each with its own effects and sentence.
// Pure and deterministic: the caller passes the PRNG (the sim's own stream, or the live layer's cosmetic one).
import data from "../data/encounters.json";

export type BeingKind = "person" | "beast" | "creature" | "dragon";
/** traits in the sim's order: courage, cunning, animal, curiosity, ambition, leadership, piety, empathy (0..1) */
export interface Being {
  key: string;
  name: string;
  /** "a Dwarf miner", "Bera of House Tull", "the griffin Skarrow" */
  label: string;
  kind: BeingKind;
  species: string;
  faction: number;
  faith: number;
  role: string;
  sex: 0 | 1;
  stage: "young" | "adult" | "elder";
  traits: number[];
  /** needs 0..1 */
  hunger: number;
  fatigue: number;
  fear: number;
  social: number;
  greed: number;
  grief: number;
  /** -1..1 */
  mood: number;
  health: number;
  /** fighting strength (people ~1, a dragon ~30) */
  power: number;
  predator: boolean;
  /** how dangerous it is to others, 0..1 */
  danger: number;
  tamed?: boolean;
  legendary?: boolean;
  /** married to someone else (for flirting) */
  spouse?: boolean;
  /** standing at its own den or seat */
  atHome?: boolean;
  /** hurt now (wounded) */
  hurt?: number;
}
export interface Situation {
  /** remembered bond of a towards b, -1..1 (0: strangers) */
  rel: number;
  met: number;
  kin: boolean;
  sameRealm: boolean;
  atWar: boolean;
  /** a's realm is at war with anyone */
  atWarAny: boolean;
  sameFaith: boolean;
  place: string;
  weather: string;
  season: number;
  witnesses: number;
  /** a danger (creature, dragon, enemy) is close by */
  dangerNear: boolean;
  /** a god's touch on the place (§41.4): intent id or "tone:<tone>" → weight multiplier */
  bias?: Record<string, number>;
}
export interface Effects {
  rel: number; mood: number; hurt: number; fear: number; hunger: number; fatigue: number; greed: number; social: number;
  flee?: boolean; fight?: boolean; together?: boolean; chase?: boolean; captive?: boolean; tamed?: boolean; heal?: number;
  learn?: boolean; gift?: boolean; convert?: boolean; renown?: number; bond?: string; young?: boolean; dead?: boolean; help?: boolean;
}
export interface Encounter {
  a: string;
  b: string;
  intent: string;
  manner: string;
  response: string;
  outcome: string;
  icon: string;
  /** the actor's and the target's changes */
  ea: Effects;
  eb: Effects;
  tone: "neutral" | "tense" | "violent";
  /** 0 everyday, 1 notable, 2 memorable (a death, a taming, a love), 3 legendary */
  imp: number;
  text: string;
  /** the combination's key, e.g. "share_food/warmly/reciprocate/triumph@forest:rain:1" */
  combo: string;
}
export interface SoloAct { who: string; act: string; icon: string; text: string; fx: Partial<Effects> }

type W = Record<string, number>;
interface IntentDef { id: string; icon: string; actor: string[]; target: string[]; verbs: string[]; w: W; contest: string; resist: string; hostile: boolean; p: number; ok: W & { bond?: string }; bad: W; resp: string[]; imp: number; tone: string }
interface Pick { id: string; w: W; mod?: number; fx?: W; text?: string[] }
const D = data as unknown as {
  intents: IntentDef[]; manners: (Pick & { tone?: string[] })[]; mannerText: Record<string, Record<string, string[]>>; responses: Pick[];
  outcomes: { id: string; k: number; text: Record<string, string[]> }[]; notice: Record<string, string[]>;
  context: { place: Record<string, string[]>; weather: Record<string, string[]>; season: string[][] }; fill: Record<string, string[]>;
  acts: { id: string; icon: string; who: string[]; verbs: string[]; w: W; fx: W }[];
};
export const ENCOUNTER_DATA = D;
const TRAITS = ["courage", "cunning", "animal", "curiosity", "ambition", "leadership", "piety", "empathy"];

/** how many distinct behaviours and situations the grammar can make (shown in the Codex and the doc) */
export function encounterSpace(): { behaviours: number; situations: number; intents: number; acts: number } {
  const pairs = D.intents.reduce((s, i) => s + i.resp.length, 0);
  const behaviours = pairs * D.manners.length * D.outcomes.length;
  const ctx = Object.keys(D.context.place).length * Object.keys(D.context.weather).length * 4;
  return { behaviours, situations: behaviours * ctx, intents: D.intents.length, acts: D.acts.length };
}

/** the features one being sees in a meeting (keys used by the data's weights) */
function features(a: Being, b: Being, s: Situation): W {
  const f: W = { base: 1 };
  TRAITS.forEach((t, i) => { f[t] = (a.traits[i] ?? 0.5) - 0.5; f["t_" + t] = (b.traits[i] ?? 0.5) - 0.5; });
  f.hunger = a.hunger; f.fatigue = a.fatigue; f.fear = a.fear; f.social = a.social; f.greed = a.greed; f.grief = a.grief;
  f.t_hunger = b.hunger; f.t_fear = b.fear; f.t_lonely = b.social;
  f.mood_pos = Math.max(0, a.mood); f.mood_neg = Math.max(0, -a.mood);
  f.health_low = 1 - a.health; f.t_hurt_now = b.hurt ?? 0;
  f.rel = s.rel; f.neg = Math.max(0, -s.rel); f.met0 = s.met === 0 ? 1 : 0; f.stranger = s.met === 0 && !s.kin ? 1 : 0;
  f.kin = s.kin ? 1 : 0; f.sameRealm = s.sameRealm ? 1 : 0; f.otherRealm = s.sameRealm ? 0 : 1; f.atWar = s.atWar ? 1 : 0; f.atWarAny = s.atWarAny ? 1 : 0;
  f.allied = 0; f.sameFaith = s.sameFaith ? 1 : 0; f.otherFaith = s.sameFaith ? 0 : 1;
  f.sameSpecies = a.species === b.species ? 1 : 0; f.otherSpecies = a.species === b.species ? 0 : 1;
  f.opp_sex = a.sex !== b.sex ? 1 : 0; f.adult_pair = a.stage === "adult" && b.stage === "adult" ? 1 : 0; f.spouse_other = a.spouse ? 1 : 0;
  f.t_child = b.stage === "young" && b.kind === "person" ? 1 : 0; f.role_child = a.stage === "young" ? 1 : 0; f.role_young = f.role_child;
  f["role_" + a.role] = 1; f["trole_" + b.role] = 1; f.role_elder = a.stage === "elder" ? 1 : f.role_elder ?? 0; f.trole_elder = b.stage === "elder" ? 1 : f.trole_elder ?? 0;
  f.role_noble = a.role === "ruler" || a.role === "hero" ? 1 : 0;
  const ratio = (a.power * a.health + 0.01) / (b.power * b.health + 0.01);
  f.stronger_self = ratio > 1.5 ? 1 : 0; f.weaker_self = ratio < 0.67 ? 1 : 0; f.stronger_t = f.weaker_self; f.weaker_t = f.stronger_self;
  f.t_big = b.power > a.power * 2 ? 1 : 0; f.t_small = b.power < a.power * 0.3 ? 1 : 0;
  f.t_creature = b.kind === "creature" ? 1 : 0; f.t_dragon = b.kind === "dragon" ? 1 : 0; f.t_legend = b.legendary ? 1 : 0;
  f.t_danger = b.danger; f.t_danger_self = a.danger; f.t_hostile = b.danger > 0.4 && !b.tamed ? 1 : 0;
  f.t_prey = (b.kind === "beast" && !b.tamed) || (a.predator && b.power < a.power) ? 1 : 0;
  f.t_wild = b.tamed ? 0 : 1; f.t_tamed = b.tamed ? 1 : 0; f.t_animal = b.traits[2] - 0.5;
  f.predator = a.predator ? 1 : 0; f.territory = a.atHome ? 1 : 0; f.near_home = a.atHome ? 1 : 0;
  f.danger_near = s.dangerNear ? 1 : 0; f.witnesses = Math.min(3, s.witnesses) / 3; f.provoked = s.rel < -0.4 ? 1 : 0;
  f["place_" + s.place] = 1; f["weather_" + s.weather] = 1; f["season_" + s.season] = 1;
  if (s.place !== "town" && s.place !== "fields") f.place_wild = 1;
  return f;
}
const score = (w: W, f: W) => {
  let x = 0;
  for (const k in w) x += w[k] * (f[k] ?? 0);
  return Math.exp(Math.max(-12, Math.min(8, x)));
};
interface R { next(): number }
function weighted<T>(rng: R, items: T[], wt: (t: T) => number): T {
  let tot = 0;
  const ws = items.map((t) => { const w = wt(t); tot += w; return w; });
  let r = rng.next() * tot;
  for (let i = 0; i < items.length; i++) if ((r -= ws[i]) <= 0) return items[i];
  return items[items.length - 1];
}
const pick = <T>(rng: R, a: T[]): T => a[Math.floor(rng.next() * a.length)];
const MANNER_CLASH: Record<string, string[]> = {
  neutral: ["fiercely"],
  tense: ["warmly", "gently", "playfully"],
  violent: ["warmly", "gently", "playfully", "gracefully", "solemnly"],
};
const NEGATIVE = new Set(["refuse", "ignore_pointedly", "suspicious", "counter", "escalate", "flee", "call_for_help", "betray", "hide_from", "follow_after", "misunderstand"]);
const zero = (): Effects => ({ rel: 0, mood: 0, hurt: 0, fear: 0, hunger: 0, fatigue: 0, greed: 0, social: 0 });

/** which intents a being of this kind may try on that kind */
const byPair = new Map<string, IntentDef[]>();
function intentsFor(ak: BeingKind, bk: BeingKind): IntentDef[] {
  const k = ak + ">" + bk;
  let v = byPair.get(k);
  if (!v) byPair.set(k, (v = D.intents.filter((i) => i.actor.includes(ak) && i.target.includes(bk))));
  return v;
}

/** fill {target}, {food}… in a phrase */
function fill(rng: R, s: string, actor: string, target: string): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k === "target" ? target : k === "actor" ? actor : D.fill[k] ? pick(rng, D.fill[k]) : k));
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Two beings meet. `a` takes the initiative (the caller alternates or picks by courage and curiosity); `b` answers.
 * Always returns an encounter: noticing is never skipped, though the chosen act may be as small as a nod.
 */
export function meet(rng: R, a: Being, b: Being, s: Situation, sb: Situation): Encounter {
  const fa = features(a, b, s);
  const cands = intentsFor(a.kind, b.kind);
  const bias = s.bias;
  const intent = cands.length ? weighted(rng, cands, (i) => score(i.w, fa) * (bias ? (bias[i.id] ?? 1) * (bias["tone:" + i.tone] ?? 1) : 1)) : D.intents[0];
  // the manner must fit the act: no "warmly" ambush, no "fiercely" gift
  const tone0 = intent.hostile && intent.tone === "neutral" ? "tense" : (intent.tone as Encounter["tone"]) ?? "neutral";
  const okManner = D.manners.filter((m) => !(MANNER_CLASH[tone0] ?? []).includes(m.id));
  const manner = weighted(rng, okManner, (m) => score(m.w, fa));
  const fb = features(b, a, sb);
  const allowed = D.responses.filter((r) => intent.resp.includes(r.id));
  const resp = weighted(rng, allowed, (r) => score(r.w, fb));
  // the contest: the actor's trait against the target's resisting trait, plus manner and response
  const ti = TRAITS.indexOf(intent.contest), ri = TRAITS.indexOf(intent.resist || intent.contest);
  const skill = ti >= 0 ? a.traits[ti] - 0.5 : 0;
  const resist = intent.hostile && ri >= 0 ? b.traits[ri] - 0.5 : 0;
  const power = intent.hostile ? Math.log((a.power * a.health + 0.05) / (b.power * b.health + 0.05)) * 0.12 : 0;
  const p = Math.max(0.03, Math.min(0.97, intent.p + skill * 0.5 - resist * 0.4 + (manner.mod ?? 0) + (resp.mod ?? 0) + power));
  const roll = rng.next();
  const oi = roll < p * 0.18 ? 4 : roll < p ? 3 : roll < p + (1 - p) * 0.35 ? 2 : roll < 1 - (1 - p) * 0.15 ? 1 : 0;
  const out = D.outcomes[oi];
  const good = oi >= 2;
  const k = Math.abs(out.k) * (oi === 2 ? 0.5 : 1);
  const ea = zero(), eb = zero();
  const apply = (src: W & { bond?: string }, scale: number) => {
    for (const [key, v] of Object.entries(src)) {
      if (typeof v !== "number") continue;
      const t = key.startsWith("t_") ? eb : ea;
      const kk = key.startsWith("t_") ? key.slice(2) : key;
      switch (kk) {
        case "rel": ea.rel += v * scale; eb.rel += v * scale * 0.8; break;
        case "mood": case "hurt": case "fear": case "hunger": case "fatigue": case "greed": case "social": t[kk] += v * scale; break;
        case "heal": t.heal = (t.heal ?? 0) + v * scale; break;
        case "renown": t.renown = (t.renown ?? 0) + v; break;
        default: if (v > 0) (t as unknown as Record<string, boolean>)[kk === "pounce_next" ? "chase" : kk === "found" ? "fear" : kk] = true;
      }
    }
  };
  apply(good ? intent.ok : intent.bad, k);
  if (good && intent.ok.bond) ea.bond = eb.bond = intent.ok.bond;
  // the response's own consequences fall on the responder
  for (const [key, v] of Object.entries(resp.fx ?? {})) {
    if (key === "flee") eb.flee = true;
    else if (key === "fight") { ea.fight = eb.fight = true; ea.hurt += 0.08; eb.hurt += 0.08; }
    else if (key === "chase") eb.chase = true;
    else if (key === "help") eb.help = true;
    else if (key === "rel") { eb.rel += v; ea.rel += v * 0.5; }
    else if (key in eb) (eb as unknown as Record<string, number>)[key] += v;
  }
  if (eb.captive && b.kind === "person" && (intent.id === "carry_off" || intent.id === "lure")) eb.dead = oi === 4;
  if (eb.hurt >= Math.max(0.5, b.health)) eb.dead = true;
  if (ea.hurt >= Math.max(0.5, a.health)) ea.dead = true;
  // what it all meant
  // the telling follows how it went: a refusal or a cry for help reads as a stand-off, not a happy parting
  const tone: Encounter["tone"] = tone0 === "neutral" && NEGATIVE.has(resp.id) ? "tense" : tone0;
  let imp = intent.imp;
  if (ea.dead || eb.dead) imp = Math.max(imp, b.kind === "person" || a.kind === "person" ? 2 : 1);
  if (oi === 4 && intent.imp >= 1) imp++;
  if (a.legendary || b.legendary) imp++;
  // the sentence
  const ctxPlace = pick(rng, D.context.place[s.place] ?? D.context.place.wild);
  const ctxWeather = pick(rng, D.context.weather[s.weather] ?? [""]);
  const ctxSeason = rng.next() < 0.25 ? pick(rng, D.context.season[s.season] ?? [""]) : "";
  const notice = fill(rng, pick(rng, D.notice[a.kind] ?? D.notice.person), a.label, b.label);
  const mtext = pick(rng, D.mannerText[manner.id]?.[a.kind] ?? D.mannerText[manner.id]?.person ?? [manner.id]);
  // the second mention of the other is a pronoun
  const pron = b.kind === "person" ? "them" : "it";
  const verb = fill(rng, pick(rng, intent.verbs), a.label, pron);
  const obj = /\bthem\b|\bit\b/.test(verb) ? "" : " " + pron;
  const rtext = fill(rng, pick(rng, resp.text ?? [resp.id]), a.label, b.label);
  const otext = fill(rng, pick(rng, out.text[tone] ?? out.text.neutral), a.label, b.label);
  const where = [ctxPlace, ctxWeather, ctxSeason].filter(Boolean).join(", ");
  const death = eb.dead ? ` ${cap(b.label)} did not survive.` : ea.dead ? ` ${cap(a.label)} did not survive.` : "";
  const text = `${cap(a.label)} ${notice} ${where}, and ${mtext} ${verb}${obj}. ${cap(b.label)} ${rtext}; ${otext}.${death}`.replace(/\s+/g, " ").replace(" ,", ",");
  return {
    a: a.key, b: b.key, intent: intent.id, manner: manner.id, response: resp.id, outcome: out.id, icon: intent.icon, ea, eb, tone, imp: Math.min(3, imp), text,
    combo: `${intent.id}/${manner.id}/${resp.id}/${out.id}@${s.place}:${s.weather}:${s.season}`,
  };
}

/** A being alone with the land: what it does now (forage, fish, shelter, bask…). */
export function solo(rng: R, a: Being, s: Situation): SoloAct {
  const f = features(a, a, s);
  const acts = D.acts.filter((x) => x.who.includes(a.kind));
  const act = weighted(rng, acts, (x) => score(x.w, f));
  const where = pick(rng, D.context.place[s.place] ?? D.context.place.wild);
  return { who: a.key, act: act.id, icon: act.icon, text: `${cap(a.label)} ${pick(rng, act.verbs)} ${where}.`, fx: act.fx as Partial<Effects> };
}

/** Who speaks first when two meet: the bolder and the more curious (the predator, if hungry). */
export function initiative(rng: R, a: Being, b: Being): boolean {
  const sa = a.traits[0] + a.traits[3] + (a.predator ? a.hunger : 0) + (a.kind === "dragon" ? 1 : 0) + rng.next() * 0.6;
  const sb = b.traits[0] + b.traits[3] + (b.predator ? b.hunger : 0) + (b.kind === "dragon" ? 1 : 0) + rng.next() * 0.6;
  return sa >= sb;
}
