// False Idols (§32): in the False Idols and Mixed modes every people invents its own gods out of what it lives
// through. Religion moves through stages (animism, ancestors, nature gods, a pantheon in one of the styles of
// data/pantheons.json, and sometimes reform); each god's domain comes from the people's history; belief makes
// the gods real, and gods act in their domain where they are believed. They see the player-god in their own
// way (servant, rival, usurper, appeaser, denier, seeker, trickster), claim the player's miracles, marry, are
// born, overthrow each other, father demigods, fade when forgotten, and history becomes their myths.
import data from "../../data/pantheons.json";
import { emit, first, grim } from "../chronicle";
import { TECH_INDEX } from "../content";
import { cultureWord, personName } from "../culture";
import { applyPower, godOf, powerCost, type Fx, type FxResult, type PowerDef } from "../god";
import { Rng, hashSeed } from "../rng";
import { drift } from "../soundChanges";
import type { Character, ChronicleEntry, Faction, SimState } from "../state";
import { CF, T } from "../state";
import { clamp01, settlementPop } from "../util";
import { killPeople } from "./dragons";
import { wars } from "./politics";
import { setRivalHands, type Moment, type MomentHand } from "../moments";

// ---- data -----------------------------------------------------------------------------------------------
export interface DomainDef {
  id: string;
  name: string;
  color: string;
  glyph: string;
  epithets: string[];
  forms: string[];
  animals: string[];
  events: Record<string, number>;
  acts: { power: string; target: string; tier: number; war?: boolean; ill?: boolean; param?: string }[];
}
export interface StyleDef {
  id: string;
  name: string;
  inspired: string;
  realm: string;
  head: string;
  species: Record<string, number>;
  boost: Record<string, number>;
  forms: string[];
  stance: Record<string, number>;
  flags: Record<string, number | boolean>;
  desc: string;
}
export const DOMAINS = data.domains as unknown as DomainDef[];
export const DOMAIN_BY_ID: Record<string, DomainDef> = Object.fromEntries(DOMAINS.map((d) => [d.id, d]));
export const STYLES = data.styles as unknown as StyleDef[];
export const STYLE_BY_ID: Record<string, StyleDef> = Object.fromEntries(STYLES.map((s) => [s.id, s]));
export const TIER_NAMES = data.tiers.map((t) => t.name);
export const STANCE_TEXT = data.stances as Record<string, string>;
export const STAGE_NAMES = data.stages;
const TIER_BELIEF = data.tiers.map((t) => t.belief);
const SPECIES_DOMAINS = data.speciesDomains as Record<string, Record<string, number>>;
const MYTHS = data.myths as Record<string, string[]>;
const MYTHS_ANY = (data as unknown as { mythsAny: string[] }).mythsAny ?? [];
const EP = data as unknown as { epithetTemplates: string[]; epithetPlaces: string[]; epithetMany: string[] };
const PLURAL = (w: string) => (/(s|x|ch|sh)$/.test(w) ? w + "es" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ies" : w + "s");
/** A god's title (§36.2): the domain's old titles, or one made from its words and the people's own tongue.
 *  Cosmetic: its own seed, so the sim's streams are untouched. */
export function makeEpithet(state: SimState, d: DomainDef, base: string, seed: number, sex: number, culture: number): string {
  const r = new Rng(hashSeed("epithet", state.setup.seed, seed));
  const x = d as DomainDef & { adj?: string[]; nouns?: string[]; deeds?: string[] };
  if (!x.adj || r.chance(0.2)) return base;
  const c = state.cultures[culture];
  const word = c ? cultureWord(r, c) : r.pick(x.nouns!);
  const t = r.pick(EP.epithetTemplates);
  return t.replace(/\{(\w+)\}/g, (_, k: string) =>
    k === "Adj" ? r.pick(x.adj!) : k === "Noun" ? r.pick(x.nouns!) : k === "Deed" ? r.pick(x.deeds!) : k === "Place" ? r.pick(EP.epithetPlaces) :
    k === "Pron" ? (sex ? "He" : "She") : k === "Word" ? word : k === "Many" ? r.pick(EP.epithetMany) : k === "Plural" ? PLURAL(r.pick(x.nouns!)) : k);
}
/** chronicle event type → the domains it makes a people feel */
const EVENT_DOMAINS: Record<string, [string, number][]> = {};
for (const d of DOMAINS) for (const [ev, w] of Object.entries(d.events)) (EVENT_DOMAINS[ev] ??= []).push([d.id, w]);
/** which god's domain a player power belongs to, for misattribution */
const POWER_DOMAIN: Record<string, string> = {
  "Weather & land": "HARVEST", "Fire & mountains": "FIRE", "Dragons & beasts": "DRAGON", "Disease & death": "DEATH", War: "WAR",
  Knowledge: "SCRIBE", Peoples: "SKY", Mortals: "HEARTH", Faith: "", Creation: "ANCESTOR", "Sight & time": "SCRIBE",
};
const STANCES = ["SERVANT", "RIVAL", "USURPER", "APPEASER", "DENIER", "SEEKER", "TRICKSTER"] as const;
export type Stance = (typeof STANCES)[number];

// ---- state ----------------------------------------------------------------------------------------------
export interface Deity {
  id: number;
  name: string;
  epithet: string;
  /** the god's name in each culture that worships it (cognates drift apart) */
  names: Record<number, string>;
  pantheon: number;
  domains: string[];
  form: string;
  animal: string;
  sex: 0 | 1;
  traits: number[];
  belief: number;
  /** belief added by claimed miracles, myths and offerings; fades */
  bonus: number;
  peak: number;
  tier: number;
  stance: Stance;
  relations: { god: number; kind: "PARENT" | "SPOUSE" | "CHILD" | "RIVAL" | "ALLY" }[];
  born: number;
  faded: number;
  lowSince: number;
  /** settlement id */
  holySite: number;
  boundUntil: number;
  /** after reform: what became of a lesser god */
  demoted: "" | "saint" | "demon" | "angel" | "aspect" | "deposed";
  /** where the god came from ("" = the people's experience) */
  source: string;
  acts: number;
  claimed: number;
  myths: number[];
}
export interface Pantheon {
  id: number;
  name: string;
  culture: number;
  cultures: number[];
  /** "" until the gods form a pantheon */
  style: string;
  stage: number;
  since: number;
  head: number;
  born: number;
  reform: string;
  worshippers: number;
  grandeur: number;
  faded: number;
  emptySince: number;
  /** believing realms, largest first */
  reach: number[];
}
export interface Myth {
  id: number;
  title: string;
  text: string;
  god: number;
  pantheon: number;
  source: number;
  sourceYear: number;
  year: number;
}
export interface Heavens {
  gods: Deity[];
  pantheons: Pantheon[];
  myths: Myth[];
  exp: Record<number, Record<string, number>>;
  last: number;
  mythed: Record<number, 1>;
  rulers: Record<number, number>;
  /** the usurper waging War in Heaven (-1: peace) */
  war: number;
}

export const godsActive = (state: SimState) => state.setup.divinity !== "TRUE_GOD";
export const heavensOf = (state: SimState): Heavens =>
  ((state.ext.heavens as Heavens) ??= { gods: [], pantheons: [], myths: [], exp: {}, last: -1, mythed: {}, rulers: {}, war: -1 });
export const godName = (g: Deity, culture = -1) => g.names[culture] ?? g.name;
export const alive = (g: Deity) => g.faded < 0;
export const godsOf = (H: Heavens, p: Pantheon) => H.gods.filter((g) => g.pantheon === p.id && alive(g));
const cultureLabel = (state: SimState, p: Pantheon) => state.cultures[p.culture]?.name ?? "the old people";

// ---- birth of gods --------------------------------------------------------------------------------------
function newGod(state: SimState, rng: Rng, H: Heavens, p: Pantheon, domain: string, o: Partial<Deity> = {}): Deity {
  const c = state.cultures[p.culture];
  const d = DOMAIN_BY_ID[domain] ?? DOMAINS[0];
  const style = STYLE_BY_ID[p.style];
  const sex = (o.sex ?? (rng.chance(0.5) ? 1 : 0)) as 0 | 1;
  const forms = style?.forms.filter((f) => d.forms.includes(f) || f === "animal-headed") ?? [];
  // a god's character comes from its people's ideals: a warlike, cruel people makes cruel gods (§32.5)
  const base = Array.from({ length: 8 }, () => rng.next());
  const ruler = state.characters[state.factions.find((f) => f.alive && f.culture === p.culture)?.ruler ?? -1];
  const traits = base.map((v, i) => clamp01(ruler ? (v + ruler.traits[i]) / 2 : v));
  if (domain === "WAR") traits[T.COURAGE] = Math.max(traits[T.COURAGE], 0.7);
  if (domain === "SCRIBE" || domain === "MAGIC") traits[T.CURIOSITY] = Math.max(traits[T.CURIOSITY], 0.7);
  if (domain === "DEATH") traits[T.EMPATHY] = Math.min(traits[T.EMPATHY], 0.4);
  const towns = state.settlements.filter((s) => s.alive && p.cultures.includes(s.culture));
  const holy = towns.length ? towns.reduce((a, b) => (settlementPop(b) > settlementPop(a) ? b : a)) : undefined;
  const g: Deity = {
    id: H.gods.length, name: c ? personName(rng, c, sex) : "Nameless", epithet: makeEpithet(state, d, rng.pick(d.epithets), H.gods.length, sex, p.culture), names: {}, pantheon: p.id,
    domains: [domain], form: forms.length ? rng.pick(forms) : rng.pick(d.forms), animal: rng.pick(d.animals), sex, traits,
    belief: 0, bonus: 0, peak: 0, tier: 0, stance: "DENIER", relations: [], born: state.year, faded: -1, lowSince: -1,
    holySite: style?.flags.patronCities && towns.length ? rng.pick(towns).id : holy?.id ?? -1, boundUntil: -1, demoted: "", source: "",
    acts: 0, claimed: 0, myths: [], ...o,
  };
  g.stance = stanceFor(rng, g, style);
  for (const cu of p.cultures) if (cu !== p.culture) g.names[cu] = drift(state.cultures[cu], g.name);
  H.gods.push(g);
  return g;
}

/** How a god reads the greater power above it (§32.6). */
function stanceFor(rng: Rng, g: Deity, style: StyleDef | undefined): Stance {
  const w: Record<string, number> = { SERVANT: 1, RIVAL: 1, USURPER: 0.3, APPEASER: 1, DENIER: 1.5, SEEKER: 1, TRICKSTER: 0.5, ...(style?.stance ?? {}) };
  const t = g.traits;
  w.USURPER *= 0.3 + 2 * t[T.AMBITION] * (1 - t[T.EMPATHY]);
  w.RIVAL *= 0.5 + t[T.AMBITION] + t[T.COURAGE] * 0.5;
  w.SEEKER *= 0.4 + 1.5 * t[T.CURIOSITY];
  w.SERVANT *= 0.4 + t[T.PIETY] + t[T.EMPATHY] * 0.5;
  w.APPEASER *= 0.5 + (1 - t[T.COURAGE]);
  w.TRICKSTER *= 0.3 + 1.5 * t[T.CUNNING];
  if (g.domains.includes("TRADE")) w.TRICKSTER *= 3;
  return rng.weighted([...STANCES], STANCES.map((s) => Math.max(0.01, w[s] ?? 0)));
}

/** Domains this pantheon's people live through most, strongest first. */
function topDomains(state: SimState, H: Heavens, p: Pantheon): string[] {
  const exp = H.exp[p.id] ?? {};
  const mul = SPECIES_DOMAINS[state.cultures[p.culture]?.species ?? "HUMAN"] ?? {};
  return DOMAINS.filter((d) => d.id !== "ANCESTOR")
    .map((d) => [d.id, (exp[d.id] ?? 0) * (mul[d.id] ?? 1) + (mul[d.id] ?? 1) * 0.5] as [string, number])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id);
}

function newPantheon(state: SimState, rng: Rng, H: Heavens, cultureId: number): Pantheon {
  const c = state.cultures[cultureId];
  const p: Pantheon = {
    id: H.pantheons.length, name: `the spirits of the ${c.name}`, culture: cultureId, cultures: [cultureId], style: "", stage: 1, since: state.year,
    head: -1, born: state.year, reform: "", worshippers: 0, grandeur: 0, faded: -1, emptySince: -1, reach: [],
  };
  H.pantheons.push(p);
  H.exp[p.id] = {};
  c.pantheon = p.id;
  // animism: a spirit or two of the strongest things in their world
  const doms = topDomains(state, H, p);
  const n = rng.int(1, 2);
  for (let i = 0; i < n; i++) newGod(state, rng, H, p, doms[i], { epithet: `spirit of ${DOMAIN_BY_ID[doms[i]].name.toLowerCase()}`, form: rng.pick(["abstract", "beast", "elemental"]) });
  return p;
}

// ---- the yearly step ------------------------------------------------------------------------------------
export function pantheonStep(state: SimState, rng: Rng): void {
  if (!godsActive(state)) return;
  const H = heavensOf(state);
  const y = state.year;
  if (y % 5 === 1) ensurePantheons(state, rng, H);
  scanEvents(state, rng, H);
  if (y % 5 === 0) belief(state, H);
  godActs(state, rng, H);
  if (y % 10 === 0) {
    baseline(state, H);
    stages(state, rng, H);
  }
  if (y % 10 === 5) heavenly(state, rng, H);
}

/** Every living culture has its spirits; daughter cultures keep their parents' gods under drifting names. */
function ensurePantheons(state: SimState, rng: Rng, H: Heavens): void {
  const living = new Set<number>();
  for (const f of state.factions) if (f.alive) living.add(f.culture);
  const g = godOf(state);
  for (const cid of [...living].sort((a, b) => a - b)) {
    const c = state.cultures[cid];
    if (!c || c.pantheon >= 0) continue;
    // in Mixed mode a people who already believe in the player do not invent gods of their own
    if (state.setup.divinity === "MIXED" && c.faith >= 0 && (c.faith === g.cult || (g.belief[c.faith] ?? 0) > 0.3)) continue;
    const parent = c.parent >= 0 ? state.cultures[c.parent] : undefined;
    if (parent && parent.pantheon >= 0) {
      const p = H.pantheons[parent.pantheon];
      c.pantheon = p.id;
      p.cultures.push(cid);
      for (const d of godsOf(H, p)) d.names[cid] = drift(c, godName(d, parent.id));
      continue;
    }
    newPantheon(state, rng, H, cid);
  }
}

function culturesOf(state: SimState, e: ChronicleEntry): number[] {
  const fs = e.factions?.length ? e.factions.slice(0, 2)
    : e.settlements?.length ? [state.settlements[e.settlements[0]]?.faction ?? -1]
    : e.tile >= 0 ? [state.tileOwner[e.tile]] : [];
  const out: number[] = [];
  for (const f of fs) {
    const c = state.factions[f]?.culture;
    if (c !== undefined && c >= 0 && !out.includes(c)) out.push(c);
  }
  return out;
}
export const pantheonOfCulture = (state: SimState, H: Heavens, c: number): Pantheon | undefined => H.pantheons[state.cultures[c]?.pantheon ?? -1];

/** What happens to a people becomes their gods' domains, and some events touch the Heavens directly. */
function scanEvents(state: SimState, rng: Rng, H: Heavens): void {
  const ch = state.chronicle;
  let i = ch.length - 1;
  while (i >= 0 && ch[i].id > H.last) i--;
  const fresh = ch.slice(i + 1);
  if (!fresh.length) return;
  H.last = fresh[fresh.length - 1].id;
  for (const e of fresh) {
    if (e.type.startsWith("god_") || e.type === "myth" || e.type === "divine_act") continue;
    const cs = culturesOf(state, e);
    const doms = EVENT_DOMAINS[e.type];
    for (const c of cs) {
      const p = pantheonOfCulture(state, H, c);
      if (!p || p.faded >= 0) continue;
      if (doms) {
        const ex = (H.exp[p.id] ??= {});
        for (const [d, w] of doms) ex[d] = (ex[d] ?? 0) + w * (e.imp / 3);
      }
      special(state, rng, H, p, e);
    }
  }
}

function special(state: SimState, rng: Rng, H: Heavens, p: Pantheon, e: ChronicleEntry): void {
  const style = STYLE_BY_ID[p.style];
  const gods = godsOf(H, p);
  const ofDomain = (d: string) => gods.find((g) => g.domains.includes(d));
  switch (e.type) {
    case "dragon_legendary": {
      // a people who hold dragons holy may simply worship the dragon (§32.3)
      const d = state.dragons[e.dragons?.[0] ?? -1];
      const f = state.factions[state.tileOwner[e.tile] ?? -1];
      const fa = f ? state.faiths[f.faith] : undefined;
      if (!d || !fa || fa.dragonStance !== "WORSHIP" || p.stage < 2 || gods.some((g) => g.source === `dragon_${d.id}`) || !rng.chance(0.5)) return;
      const g = newGod(state, rng, H, p, "DRAGON", { name: d.name || "the Nameless Wyrm", epithet: "the Dragon made God", form: "dragon", animal: "dragon", source: `dragon_${d.id}`, bonus: 3000 });
      emit(state, { type: "god_born", imp: 4, tile: e.tile, dragons: [d.id], gods: [g.id], factions: f ? [f.id] : [],
        text: `The people of ${f!.name} began to worship ${g.name} itself: the dragon was a god, and its lair a temple.` });
      return;
    }
    case "champion_died": {
      // Apotheosis (§32.9): the player's champion rises to godhood among a people who have gods
      const c = state.characters[e.chars?.[0] ?? -1];
      if (!c || p.stage < 3 || !rng.chance(0.3)) return;
      const g = newGod(state, rng, H, p, c.traits[T.COURAGE] > 0.6 ? "WAR" : "HEARTH", { name: c.name, sex: c.sex, epithet: "the Risen Champion", form: "human", source: `char_${c.id}`, traits: [...c.traits], stance: "SERVANT", bonus: 4000 });
      first(state, "apotheosis", { type: "god_born", imp: 5, tile: e.tile, chars: [c.id], gods: [g.id], text: `Apotheosis: ${c.name}, champion of the Hand, did not stay dead. The ${cultureLabel(state, p)} said ${c.sex ? "he" : "she"} had risen to sit among the gods, and built ${c.sex ? "him" : "her"} a temple.` });
      return;
    }
    case "settlement_fell": {
      // the Adoptive Empire takes in the gods of the conquered under new names (syncretism)
      if (!style?.flags.syncretism || !e.factions || e.factions.length < 2) return;
      const loser = state.factions[e.factions[1]];
      const q = loser ? pantheonOfCulture(state, H, loser.culture) : undefined;
      if (!q || q.id === p.id || !rng.chance(0.25)) return;
      const theirs = godsOf(H, q).filter((g) => g.tier >= 1 && !gods.some((m) => m.source === `god_${g.id}`));
      if (!theirs.length) return;
      const o = theirs.reduce((a, b) => (b.belief > a.belief ? b : a));
      const g = newGod(state, rng, H, p, o.domains[0], { form: o.form, animal: o.animal, sex: o.sex, source: `god_${o.id}`, relations: [{ god: o.id, kind: "ALLY" }] });
      emit(state, { type: "god_adopted", imp: 3, tile: e.tile, gods: [g.id, o.id], factions: e.factions,
        text: `The conquerors took ${o.name}, god of ${DOMAIN_BY_ID[o.domains[0]].name.toLowerCase()}, into their own heavens and called ${o.sex ? "him" : "her"} ${g.name}.` });
      return;
    }
    case "burning_flight": {
      const fire = ofDomain("FIRE");
      if (!fire) return;
      fire.bonus += 300;
      if (!style?.flags.sacrifice || !rng.chance(0.4)) return;
      // the Sun's Debt: the flights are the gods' hunger, and the debt is paid in people (§22)
      const f = state.factions[p.reach[0] ?? -1];
      const s = f ? state.settlements[f.capital] : undefined;
      if (!s?.alive) return;
      const n = killPeople(s, Math.max(5, Math.round(settlementPop(s) * 0.004)));
      fire.bonus += n * 40;
      emit(state, { type: "god_sacrifice", imp: 3, tile: s.tile, settlements: [s.id], factions: [f!.id], gods: [fire.id], deaths: n,
        text: grim(state, `When the dragons flew, the priests of ${s.name} cut the hearts from ${n} captives on the steps of ${fire.name}'s temple, to pay what the world owed the burning sky.`,
          `When the dragons flew, ${s.name} paid ${fire.name}'s debt with ${n} lives.`) });
      return;
    }
    case "battle":
    case "aerial_battle":
      if (style?.flags.warBelief) {
        const w = ofDomain("WAR");
        if (w) w.bonus += 400;
      }
      return;
    case "plague":
    case "supervolcano":
    case "eruption":
      if (e.imp < 4) return;
      // the Celestial Court: disaster shows that the dynasty has lost the Mandate of Heaven
      if (style?.flags.mandate && rng.chance(0.4)) {
        const f = state.factions[e.factions?.[0] ?? (e.tile >= 0 ? state.tileOwner[e.tile] : -1)];
        if (f?.alive) {
          const r = state.characters[f.ruler];
          emit(state, { type: "god_mandate", imp: 3, tile: e.tile, factions: [f.id], chars: r ? [r.id] : [],
            text: `In ${f.name} they said the disaster proved that ${r?.name ?? "the ruler"} had lost the Mandate of Heaven.` });
          for (const s of state.settlements) if (s.alive && s.faction === f.id) s.tension = Math.min(1, s.tension + 0.25);
        }
      }
      // the One is brittle: when it fails its people, the old gods come back (§32.3)
      if (p.style === "THE_ONE" && rng.chance(0.12)) {
        p.style = p.reform === "MONOTHEISM" ? styleFor(state, rng, H, p).id : p.style;
        p.stage = 4;
        p.reform = "";
        for (const g of H.gods) if (g.pantheon === p.id && (g.demoted === "saint" || g.demoted === "demon")) g.demoted = "";
        emit(state, { type: "god_reform_failed", imp: 4, tile: e.tile, gods: p.head >= 0 ? [p.head] : [],
          text: `The One had not saved them. Among the ${cultureLabel(state, p)} the old gods came back out of hiding, and their temples were rebuilt.` });
      }
      return;
  }
}

/** Every decade: what a people lives with every day (fields, hearths, the mountain on the skyline). */
function baseline(state: SimState, H: Heavens): void {
  const g = state.world.grid;
  const vols = state.world.volcanoes.filter((v) => v.state === "ACTIVE");
  for (const s of state.settlements) {
    if (!s.alive) continue;
    const p = pantheonOfCulture(state, H, s.culture);
    if (!p) continue;
    const ex = (H.exp[p.id] ??= {});
    const k = Math.log10(Math.max(10, settlementPop(s)));
    ex.HARVEST = (ex.HARVEST ?? 0) + 0.12 * k;
    ex.HEARTH = (ex.HEARTH ?? 0) + 0.08 * k;
    if (vols.some((v) => g.distance(v.tile, s.tile) <= 4)) ex.FIRE = (ex.FIRE ?? 0) + 0.15 * k;
  }
  for (const ex of Object.values(H.exp)) for (const d of Object.keys(ex)) ex[d] *= 0.93;
}

/** Every five years: worshippers, belief, tiers, fading (§32.4). */
function belief(state: SimState, H: Heavens): void {
  const g0 = godOf(state);
  const W: Record<number, number> = {};
  const reach: Record<number, Faction[]> = {};
  for (const f of state.factions) {
    if (!f.alive) continue;
    const fa = state.faiths[f.faith];
    if (!fa || fa.id === g0.cult) continue;
    const p = pantheonOfCulture(state, H, fa.culture);
    if (!p) continue;
    const ruler = state.characters[f.ruler];
    const piety = ruler && ruler.died < 0 ? 0.6 + ruler.traits[T.PIETY] * 0.8 : 1;
    const theirs = state.setup.divinity === "MIXED" ? 1 - (g0.belief[fa.id] ?? 0) : 1;
    W[p.id] = (W[p.id] ?? 0) + f.pop * piety * theirs;
    (reach[p.id] ??= []).push(f);
  }
  const y = state.year;
  for (const p of H.pantheons) {
    if (p.faded >= 0) continue;
    p.worshippers = Math.round(W[p.id] ?? 0);
    p.reach = (reach[p.id] ?? []).sort((a, b) => b.pop - a.pop || a.id - b.id).slice(0, 12).map((f) => f.id);
    const gods = godsOf(H, p);
    const ex = H.exp[p.id] ?? {};
    const stageF = [0, 0.3, 0.5, 0.8, 1, 1][p.stage] ?? 1;
    const weight = (g: Deity) => {
      let w = 1 + (ex[g.domains[0]] ?? 0) / 8;
      if (g.id === p.head) w *= p.reform === "HENOTHEISM" ? 4 : p.reform === "MONOTHEISM" ? 8 : 1.8;
      if (g.demoted === "saint" || g.demoted === "angel" || g.demoted === "aspect") w *= 0.3;
      if (g.demoted === "demon" || g.demoted === "deposed") w *= 0.1;
      if (p.reform === "PHILOSOPHY") w *= 0.5;
      return w;
    };
    const sum = gods.reduce((a, g) => a + weight(g), 0) || 1;
    const steady = !!STYLE_BY_ID[p.style]?.flags.steady;
    let grand = 0;
    for (const g of gods) {
      const target = p.worshippers * stageF * (weight(g) / sum) * (g.boundUntil > y ? 0.3 : 1);
      g.belief = Math.round(target < g.belief && steady ? g.belief * 0.92 + target * 0.08 : g.belief * 0.6 + target * 0.4 + g.bonus);
      g.bonus *= 0.5;
      g.peak = Math.max(g.peak, g.belief);
      let tier = 0;
      for (let t = 1; t <= 4; t++) if (g.belief >= TIER_BELIEF[t]) tier = t;
      if (tier === 4 && g.tier < 4) {
        const tile = state.settlements[g.holySite]?.tile ?? -1;
        if (!first(state, "great_god", { type: "god_rose", imp: 4, tile, gods: [g.id], text: `${g.name}, ${g.epithet}, had become a great god: so many believed that ${g.sex ? "he" : "she"} could walk the world.` }))
          emit(state, { type: "god_rose", imp: 3, tile, gods: [g.id], text: `${g.name}, ${g.epithet}, rose to be a great god among the ${cultureLabel(state, p)}.` });
      }
      g.tier = tier;
      grand += g.belief;
      // forgotten gods fade (§32.4)
      if (g.belief < 30) {
        if (g.lowSince < 0) g.lowSince = y;
        if (y - g.lowSince >= 150) {
          g.faded = y;
          if (g.peak >= TIER_BELIEF[2]) emit(state, { type: "god_faded", imp: 3, tile: state.settlements[g.holySite]?.tile ?? -1, gods: [g.id], text: `No one prayed to ${g.name}, ${g.epithet}, any more. The god faded, and the temple became a ruin.` });
        }
      } else g.lowSince = -1;
    }
    // the largest god of a pantheon rules it, and may be Supreme
    const live = godsOf(H, p);
    if (live.length && p.stage >= 4) {
      const top = live.reduce((a, b) => (b.belief > a.belief ? b : a));
      if (top.tier >= 4) top.tier = 5;
      if (p.head < 0 || !alive(H.gods[p.head])) p.head = top.id;
    }
    p.grandeur = grand;
    if (p.worshippers <= 0) {
      if (p.emptySince < 0) p.emptySince = y;
      if (y - p.emptySince >= 200 && !live.length) {
        p.faded = y;
        if (p.stage >= 3) emit(state, { type: "god_heaven_ruined", imp: 3, tile: -1, text: `The heavens of the ${cultureLabel(state, p)} stood empty: their people were gone and their gods with them.` });
      }
    } else p.emptySince = -1;
  }
  // War in Heaven ends when the usurper falls (§32.6)
  if (H.war >= 0) {
    const u = H.gods[H.war];
    if (!u || !alive(u) || u.tier < 4 || u.boundUntil > y) {
      H.war = -1;
      emit(state, { type: "god_war_won", imp: 5, tile: state.settlements[u?.holySite ?? -1]?.tile ?? -1, gods: u ? [u.id] : [],
        text: `The War in Heaven was over. ${u?.name ?? "The usurper"} had fallen, and the omens stopped.` });
    }
  }
}

/** Gods act in their domain, where they are believed (§32.4). */
function godActs(state: SimState, rng: Rng, H: Heavens): void {
  const y = state.year;
  for (const g of H.gods) {
    if (!alive(g) || g.tier < 1 || g.boundUntil > y || g.demoted === "demon" || g.demoted === "deposed") continue;
    const p = H.pantheons[g.pantheon];
    if (!p?.reach.length || !rng.chance(0.012 * g.tier)) continue;
    const pool = p.reach.map((id) => state.factions[id]).filter((f) => f?.alive);
    if (!pool.length) continue;
    const f = rng.weighted(pool, pool.map((x) => Math.max(1, x.pop)));
    const atWarNow = wars(state).some((w) => w.end < 0 && (w.a === f.id || w.b === f.id));
    const cruel = g.traits[T.EMPATHY] < 0.35;
    const acts = g.domains.flatMap((d) => DOMAIN_BY_ID[d]?.acts ?? [])
      .filter((a) => a.tier <= g.tier && (!a.war || atWarNow) && (!a.ill || a.target.startsWith("enemy") || cruel));
    if (!acts.length) continue;
    const a = rng.pick(acts);
    const target = resolve(state, rng, a.target, f);
    if (target < 0) continue;
    const res = applyPower(state, rng, a.power, target, a.param);
    if (!res) continue;
    g.acts++;
    const fa = state.faiths[f.faith];
    const who = fa ? `the priests of ${fa.name}` : `the people of ${f.name}`;
    const nm = godName(g, f.culture);
    const tail = a.ill ? ` ${cap(who)} said it was the work of ${nm}, ${g.epithet}.` : ` ${cap(who)} gave thanks to ${nm}, ${g.epithet}.`;
    emit(state, { type: "god_act", imp: g.tier >= 4 ? 4 : g.tier >= 3 ? 3 : 2, ...res.where, gods: [g.id], text: res.text + tail });
  }
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function resolve(state: SimState, rng: Rng, rule: string, f: Faction): number {
  const grid = state.world.grid;
  const capTile = state.settlements[f.capital]?.tile ?? -1;
  const enemy = (() => {
    const w = wars(state).find((x) => x.end < 0 && (x.a === f.id || x.b === f.id));
    return w ? state.factions[w.a === f.id ? w.b : w.a] : undefined;
  })();
  const townOf = (fac: Faction | undefined) => {
    if (!fac) return -1;
    const ts = state.settlements.filter((s) => s.alive && s.faction === fac.id);
    return ts.length ? rng.weighted(ts, ts.map((s) => Math.max(1, settlementPop(s)))).id : -1;
  };
  const living = (id: number) => (state.characters[id]?.died ?? 0) < 0 ? id : -1;
  switch (rule) {
    case "own_town": return townOf(f);
    case "enemy_town": return townOf(enemy);
    case "own_realm": return f.id;
    case "enemy_realm": return enemy?.id ?? -1;
    case "own_ruler": return living(f.ruler);
    case "enemy_ruler": return enemy ? living(enemy.ruler) : -1;
    case "own_char": {
      const cs = state.living.filter((id) => state.characters[id].faction === f.id);
      return cs.length ? rng.pick(cs) : -1;
    }
    case "own_tile": return capTile;
    case "near_volcano": {
      if (capTile < 0) return -1;
      let best = -1, bd = 9;
      for (const v of state.world.volcanoes) {
        if (v.state === "EXTINCT") continue;
        const d = grid.distance(v.tile, capTile);
        if (d < bd) [best, bd] = [v.id, d];
      }
      return best;
    }
    case "near_dragon": {
      if (capTile < 0) return -1;
      const ds = state.livingDragons.filter((id) => {
        const d = state.dragons[id];
        return d.tamedAt < 0 && d.tile >= 0 && grid.distance(d.tile, capTile) <= 8;
      });
      return ds.length ? rng.pick(ds) : -1;
    }
  }
  return -1;
}

// ---- stages of religion (§32.2) -------------------------------------------------------------------------
function stages(state: SimState, rng: Rng, H: Heavens): void {
  const y = state.year;
  for (const p of H.pantheons) {
    if (p.faded >= 0 || p.worshippers <= 0) continue;
    const age = y - p.since;
    const c = state.cultures[p.culture];
    const gods = godsOf(H, p);
    if (p.stage === 1 && age >= 60) {
      // ancestor veneration: the founders and great dead are honoured
      const houses = state.houses.filter((h) => p.cultures.includes(h.culture) && state.characters[h.founder]?.died >= 0);
      const h = houses.length ? houses.reduce((a, b) => (b.founded < a.founded || (b.founded === a.founded && b.id < a.id) ? b : a)) : undefined;
      const founder = h ? state.characters[h.founder] : undefined;
      p.stage = 2;
      p.since = y;
      if (founder) {
        const g = newGod(state, rng, H, p, "ANCESTOR", { name: founder.name, sex: founder.sex, form: "human", source: `char_${founder.id}`, traits: [...founder.traits] });
        emit(state, { type: "god_born", imp: 3, tile: state.settlements[founder.settlement]?.tile ?? -1, chars: [founder.id], gods: [g.id],
          text: `The ${c.name} began to pray to ${founder.name}, founder of House ${h!.name}, as ${g.epithet}.` });
      }
    } else if (p.stage === 2 && age >= 90 && p.worshippers >= 1500) {
      // nature gods: the strongest spirits become gods of what matters most
      p.stage = 3;
      p.since = y;
      const doms = topDomains(state, H, p).slice(0, 3);
      const named: string[] = [];
      for (const d of doms) {
        let g = gods.find((x) => x.domains.includes(d));
        if (g) g.epithet = makeEpithet(state, DOMAIN_BY_ID[d], rng.pick(DOMAIN_BY_ID[d].epithets), g.id * 7919 + y, g.sex, p.culture);
        else g = newGod(state, rng, H, p, d);
        named.push(`${g.name}, ${g.epithet}`);
      }
      emit(state, { type: "god_born", imp: 3, tile: tileOfPantheon(state, p), gods: gods.map((g) => g.id),
        text: `The ${c.name} worshipped gods now, not only spirits: ${named.join("; ")}.` });
    } else if (p.stage === 3 && age >= 150 && p.worshippers >= 6000) {
      formPantheon(state, rng, H, p);
    } else if (p.stage === 4 && age >= 200 && rng.chance(0.03)) {
      reform(state, rng, H, p);
    }
    // a new god when a people lives through something none of its gods yet answers for
    if (p.stage >= 3) {
      const max = STYLE_BY_ID[p.style]?.flags.manySpirits ? 14 : 9;
      const ex = H.exp[p.id] ?? {};
      const fresh = topDomains(state, H, p).find((d) => (ex[d] ?? 0) > 25 && !gods.some((g) => g.domains.includes(d)));
      if (fresh && gods.length < max && rng.chance(0.5)) {
        const parents = p.stage >= 4 ? gods.filter((g) => g.relations.some((r) => r.kind === "SPOUSE")).slice(0, 2) : [];
        const g = newGod(state, rng, H, p, fresh, { relations: parents.map((x) => ({ god: x.id, kind: "PARENT" as const })) });
        for (const x of parents) x.relations.push({ god: g.id, kind: "CHILD" });
        emit(state, { type: "god_born", imp: 3, tile: tileOfPantheon(state, p), gods: [g.id, ...parents.map((x) => x.id)],
          text: parents.length === 2 ? `A new god was born in the heavens of the ${c.name}: ${g.name}, ${g.epithet}, child of ${parents[0].name} and ${parents[1].name}.`
            : `The ${c.name} came to worship a new god: ${g.name}, ${g.epithet}.` });
      }
      // style mechanics: rulers made gods (Adoptive Empire, River of Judgement)
      if (STYLE_BY_ID[p.style]?.flags.deifyRulers) deifyRulers(state, rng, H, p);
    }
  }
}

export const tileOfPantheon = (state: SimState, p: Pantheon) => state.settlements[state.factions[p.reach[0] ?? -1]?.capital ?? -1]?.tile ?? -1;

function styleFor(state: SimState, rng: Rng, H: Heavens, p: Pantheon): StyleDef {
  const c = state.cultures[p.culture];
  const top = topDomains(state, H, p).slice(0, 2);
  const opts = STYLES.filter((s) => !s.flags.reformOnly);
  const w = opts.map((s) => {
    let v = s.species[c.species] ?? 0.4;
    for (const d of top) v *= s.boost[d] ?? 1;
    // riders and horse peoples favour the Eternal Sky
    if (s.flags.riders && p.reach.some((f) => (state.ext.mounts as Record<number, unknown> | undefined)?.[f])) v *= 3;
    return v;
  });
  return rng.weighted(opts, w);
}

/** Gods gain families, a ruler and a style (§32.2 stage 4, §32.3). */
function formPantheon(state: SimState, rng: Rng, H: Heavens, p: Pantheon): void {
  const style = styleFor(state, rng, H, p);
  p.style = style.id;
  p.stage = 4;
  p.since = state.year;
  const c = state.cultures[p.culture];
  p.name = `the ${c.name} gods`;
  const gods = godsOf(H, p).sort((a, b) => b.belief - a.belief || a.id - b.id);
  for (const g of gods) {
    g.stance = stanceFor(rng, g, style);
    if (style.forms.length && !style.forms.includes(g.form) && g.source === "") g.form = rng.pick(style.forms);
  }
  const head = gods[0];
  p.head = head?.id ?? -1;
  if (head && gods[1]) {
    head.relations.push({ god: gods[1].id, kind: "SPOUSE" });
    gods[1].relations.push({ god: head.id, kind: "SPOUSE" });
    for (const g of gods.slice(2)) if (rng.chance(0.5)) {
      g.relations.push({ god: head.id, kind: "PARENT" }, { god: gods[1].id, kind: "PARENT" });
      head.relations.push({ god: g.id, kind: "CHILD" });
      gods[1].relations.push({ god: g.id, kind: "CHILD" });
    }
  }
  // Twin Flames: the Light against the Dark
  if (style.flags.dualism && head) {
    const dark = gods.find((g) => g !== head && (g.domains.includes("DEATH") || g.domains.includes("FIRE"))) ?? gods[1];
    if (dark) {
      dark.demoted = "demon";
      dark.relations.push({ god: head.id, kind: "RIVAL" });
      head.relations.push({ god: dark.id, kind: "RIVAL" });
    }
    for (const g of gods) if (g !== head && g !== dark) g.demoted = "angel";
  }
  const text = `The gods of the ${c.name} became a family in the heavens, ruled by ${head?.name ?? "no one"}, ${head?.epithet ?? ""}: ${style.name}. ${style.desc}`;
  if (!first(state, "pantheon", { type: "god_pantheon", imp: 4, tile: tileOfPantheon(state, p), gods: gods.map((g) => g.id), text }))
    emit(state, { type: "god_pantheon", imp: 3, tile: tileOfPantheon(state, p), gods: gods.map((g) => g.id), text: `The gods of the ${c.name} became ${style.name}, ruled by ${head?.name ?? "no one"}.` });
}

function reform(state: SimState, rng: Rng, H: Heavens, p: Pantheon): void {
  const f = state.factions[p.reach[0] ?? -1];
  if (!f?.alive || !f.tech.known[TECH_INDEX.WRITING]) return;
  const head = H.gods[p.head];
  if (!head || !alive(head)) return;
  const reformer = state.characters[f.ruler];
  if (!reformer || reformer.died >= 0 || reformer.traits[T.PIETY] < 0.55) return;
  const opts = data.reforms;
  const r = rng.weighted(opts, opts.map((o) => o.weight));
  const gods = godsOf(H, p);
  let foe = gods.find((g) => g !== head && (g.domains.includes("DEATH") || g.domains.includes("FIRE"))) ?? gods.find((g) => g !== head);
  p.reform = r.id;
  p.stage = 5;
  p.since = state.year;
  if (r.id === "MONOTHEISM") {
    p.style = "THE_ONE";
    for (const g of gods) if (g !== head) g.demoted = ["DEATH", "FIRE", "WAR"].includes(g.domains[0]) ? "demon" : "saint";
  } else if (r.id === "DUALISM") {
    p.style = "TWIN_FLAMES";
    if (foe) foe.demoted = "demon";
    for (const g of gods) if (g !== head && g !== foe) g.demoted = "angel";
  } else if (r.id === "HENOTHEISM") {
    for (const g of gods) if (g !== head) g.demoted = "aspect";
  } else foe = undefined;
  const text = r.text.replace(/\{reformer\}/g, reformer.name).replace(/\{realm\}/g, f.name).replace(/\{god\}/g, head.name)
    .replace(/\{foe\}/g, foe?.name ?? "the Dark").replace(/\{demoted\}/g, "saints if they had been kind, and demons if they had not");
  const base = { tile: state.settlements[f.capital]?.tile ?? -1, factions: [f.id], chars: [reformer.id], gods: [head.id] };
  if (!first(state, `reform_${r.id}`, { ...base, type: "god_reform", imp: 4, text: `${text}` })) emit(state, { ...base, type: "god_reform", imp: 3, text });
}

function deifyRulers(state: SimState, rng: Rng, H: Heavens, p: Pantheon): void {
  for (const fid of p.reach) {
    const f = state.factions[fid];
    const prev = H.rulers[fid];
    H.rulers[fid] = f.ruler;
    if (prev === undefined || prev === f.ruler) continue;
    const r = state.characters[prev];
    if (!r || r.died < 0 || f.pop < 30000 || !rng.chance(0.35)) continue;
    const g = newGod(state, rng, H, p, "SKY", { name: r.name, sex: r.sex, epithet: `the Divine ${r.name}`, form: "human", source: `char_${r.id}`, traits: [...r.traits], bonus: 2000 });
    emit(state, { type: "god_born", imp: 3, tile: state.settlements[f.capital]?.tile ?? -1, chars: [r.id], gods: [g.id], factions: [f.id],
      text: `${f.name} declared its dead ruler ${r.name} a god. Temples to ${g.epithet} went up in every town.` });
  }
}

// ---- life in the Heavens: myths, marriages, succession wars, demigods, avatars, stances -----------------
function heavenly(state: SimState, rng: Rng, H: Heavens): void {
  const g0 = godOf(state);
  for (const p of H.pantheons) {
    if (p.faded >= 0 || p.stage < 3 || !p.worshippers) continue;
    const style = STYLE_BY_ID[p.style];
    const gods = godsOf(H, p);
    if (rng.chance(0.2)) makeMyth(state, rng, H, p);
    if (p.stage >= 4 && gods.length >= 3) {
      // a divine marriage
      const single = gods.filter((g) => !g.relations.some((r) => r.kind === "SPOUSE") && !g.demoted);
      if (single.length >= 2 && rng.chance(0.12)) {
        const [a, b] = [single[0], single[1]];
        a.relations.push({ god: b.id, kind: "SPOUSE" });
        b.relations.push({ god: a.id, kind: "SPOUSE" });
        emit(state, { type: "god_marriage", imp: 2, tile: tileOfPantheon(state, p), gods: [a.id, b.id], text: `In the heavens of the ${cultureLabel(state, p)}, ${a.name} married ${b.name}; the priests held a feast in every temple.` });
      }
      // Succession War: a younger, stronger, ambitious god overthrows the ruler (§32.5)
      const head = H.gods[p.head];
      const rival = gods.filter((g) => g !== head && !g.demoted && g.traits[T.AMBITION] > 0.55).sort((a, b) => b.belief - a.belief)[0];
      if (head && rival && rival.belief > head.belief * 1.3 && rng.chance(0.5)) {
        head.demoted = "deposed";
        head.relations.push({ god: rival.id, kind: "RIVAL" });
        rival.relations.push({ god: head.id, kind: "RIVAL" });
        p.head = rival.id;
        const promote = style?.flags.promote;
        emit(state, { type: "god_succession", imp: 4, tile: tileOfPantheon(state, p), gods: [rival.id, head.id],
          text: promote ? `The Celestial Court demoted ${head.name} and raised ${rival.name}, ${rival.epithet}, to its throne; the priests rewrote the registers of heaven.`
            : `War broke out in the heavens of the ${cultureLabel(state, p)}: ${rival.name}, ${rival.epithet}, threw down ${head.name} and took the throne. On earth there were storms and a red moon.` });
        const f = state.factions[p.reach[0]];
        const s = f ? state.settlements[f.capital] : undefined;
        if (s?.alive) applyPower(state, rng, "omen", s.id, "blood");
      }
    }
    for (const g of gods) {
      if (g.tier < 2 || g.boundUntil > state.year) continue;
      const f = state.factions[p.reach[0] ?? -1];
      // demigods and avatars (§32.4–5)
      if (g.tier >= 4 && f) {
        const mul = Number(style?.flags.demigods ?? 1);
        if (rng.chance(0.08 * mul)) demigod(state, rng, g, p);
        if (rng.chance(0.03 * Number(style?.flags.avatars ?? 1))) avatar(state, rng, g, f);
      }
      stanceStep(state, rng, H, g, p, g0);
    }
  }
}

function makeMyth(state: SimState, rng: Rng, H: Heavens, p: Pantheon): void {
  const y = state.year;
  const pool = state.chronicle.filter((e) => e.imp >= 4 && y - e.year >= 120 && y - e.year <= 1500 && !H.mythed[e.id] && !e.type.startsWith("god_") && e.type !== "divine_act"
    && culturesOf(state, e).some((c) => p.cultures.includes(c)));
  if (!pool.length) return;
  const e = rng.pick(pool);
  H.mythed[e.id] = 1;
  const gods = godsOf(H, p);
  const dom = (EVENT_DOMAINS[e.type] ?? []).map(([d]) => d).find((d) => gods.some((g) => g.domains.includes(d)));
  // with no god of the matter, the story goes to whichever god is loved most at the telling
  const god = (dom ? gods.find((g) => g.domains.includes(dom)) : undefined) ?? (gods.length ? rng.weighted(gods, gods.map((g) => 1 + g.belief)) : undefined);
  if (!god) return;
  const c = state.cultures[p.culture];
  const ch = state.characters[e.chars?.[0] ?? -1];
  const place = state.settlements[e.settlements?.[0] ?? state.tileSettlement[e.tile] ?? -1];
  const hero = ch ? drift(c, ch.name) : "a hero";
  const temps = MYTHS[dom ?? god.domains[0]] ?? MYTHS.ANCESTOR;
  // the sim draws as before; the wider stock of tales comes from a cosmetic seed
  let tmpl = rng.pick(temps);
  const mr = new Rng(hashSeed("myth", state.setup.seed, e.id));
  if (MYTHS_ANY.length && mr.chance(0.4)) tmpl = mr.pick(MYTHS_ANY);
  const title = tmpl.replace(/\{god\}/g, god.name).replace(/\{hero\}/g, hero).replace(/\{place\}/g, place ? drift(c, place.name) : "the old city").replace(/\{years\}/g, String(rng.int(30, 90)));
  // the story is told bigger, and the god is in it (§32.7)
  const told = e.text.replace(/^Year \d+\.\s*/, "").replace(/\b(\d[\d,]*)\b/g, (m) => {
    const n = Number(m.replace(/,/g, ""));
    return n >= 10 && n < 1e7 ? Math.round(n * rng.range(2, 8)).toLocaleString() : m;
  });
  const m: Myth = { id: H.myths.length, title: cap(title), text: `${told} And it was ${god.name}, ${god.epithet}, who willed it.`, god: god.id, pantheon: p.id, source: e.id, sourceYear: e.year, year: y };
  H.myths.push(m);
  god.myths.push(m.id);
  god.bonus += 500;
  emit(state, { type: "myth", imp: 2, tile: e.tile, gods: [god.id], text: `Among the ${c.name}, what happened in Year ${e.year} had become a myth: "${m.title}".` });
}

function demigod(state: SimState, rng: Rng, g: Deity, p: Pantheon): void {
  const cs = state.living.map((id) => state.characters[id]).filter((c) => p.reach.includes(c.faction) && state.year - c.born < 2 && !(c.flags & CF.DEMIGOD));
  if (!cs.length) return;
  const c = rng.pick(cs);
  c.flags |= CF.DEMIGOD;
  c.patronGod = g.id;
  for (const t of [T.COURAGE, T.AMBITION, T.LEADERSHIP]) c.traits[t] = clamp01(c.traits[t] + 0.2);
  emit(state, { type: "god_demigod", imp: 3, tile: state.settlements[c.settlement]?.tile ?? -1, chars: [c.id], gods: [g.id],
    text: `A child was born in ${state.settlements[c.settlement]?.name ?? "the city"} whom everyone said was the child of ${g.name}: ${c.name}, the demigod.` });
}

function avatar(state: SimState, rng: Rng, g: Deity, f: Faction): void {
  const res = applyPower(state, rng, "create_character", f.capital, "priest");
  if (!res) return;
  const c = state.characters[res.where.chars?.[0] ?? -1];
  if (c) {
    c.flags |= CF.AVATAR;
    c.patronGod = g.id;
  }
  emit(state, { type: "god_avatar", imp: 4, tile: res.where.tile, chars: c ? [c.id] : [], gods: [g.id], factions: [f.id],
    text: `${g.name}, ${g.epithet}, walked among the people of ${f.name} as ${c?.name ?? "a stranger"}; the sick were healed where ${g.sex ? "he" : "she"} passed.` });
}

/** What each stance does, every decade (§32.6). */
function stanceStep(state: SimState, rng: Rng, H: Heavens, g: Deity, p: Pantheon, g0: ReturnType<typeof godOf>): void {
  const f = state.factions[p.reach[0] ?? -1];
  const tile = state.settlements[g.holySite]?.tile ?? tileOfPantheon(state, p);
  switch (g.stance) {
    case "USURPER":
      if (g.tier >= 5 && H.war < 0) {
        H.war = g.id;
        first(state, "war_in_heaven", { type: "god_war", imp: 5, tile, gods: [g.id],
          text: `War in Heaven: ${g.name}, ${g.epithet}, declared that there was no god above ${g.sex ? "him" : "her"}, and made war on the god beyond the sky. Comets and meteor showers filled the nights.` });
      } else if (H.war === g.id && f && rng.chance(0.5)) {
        const s = state.settlements[f.capital];
        if (s?.alive) applyPower(state, rng, "omen", s.id, "comet");
      }
      return;
    case "RIVAL": {
      // a rival god strikes at the player's champions among its people
      if (g.tier < 3 || !rng.chance(0.15)) return;
      const champ = g0.champions.map((id) => state.characters[id]).find((c): c is Character => !!c && c.died < 0 && p.reach.includes(c.faction));
      if (!champ) return;
      const res = applyPower(state, rng, "curse", champ.id);
      if (res) emit(state, { type: "god_rival", imp: 3, ...res.where, gods: [g.id], text: `${g.name}, ${g.epithet}, struck at the champion of the Hand: ${res.text}` });
      return;
    }
    case "SEEKER":
      if (!f || !rng.chance(0.15)) return;
      {
        const res = applyPower(state, rng, "spark", f.id);
        if (!res) return;
        g0.favor = Math.min(3000, g0.favor + 10);
        emit(state, { type: "god_seeker", imp: 2, ...res.where, gods: [g.id], text: `The priests of ${g.name} said their god had climbed to the edge of heaven to speak with the greater power, and came back with knowledge. ${res.text}` });
      }
      return;
    case "TRICKSTER":
      if (state.setup.sandbox || !rng.chance(0.12) || g0.favor < 20) return;
      {
        const n = Math.min(Math.floor(g0.favor / 4), rng.int(5, 30));
        g0.favor -= n;
        g.bonus += n * 50;
        emit(state, { type: "god_trick", imp: 2, tile, gods: [g.id], text: `${g.name}, ${g.epithet}, tricked the god beyond the sky out of a little of its glory, and laughed about it in every tavern of the ${cultureLabel(state, p)}.` });
      }
      return;
    case "APPEASER":
      if (!f || !rng.chance(0.15)) return;
      g0.favor = Math.min(3000, g0.favor + 5 + g.tier * 3);
      emit(state, { type: "god_offering", imp: 2, tile, gods: [g.id], factions: [f.id], text: `The priests of ${g.name} burned offerings to the greater god above ${g.sex ? "him" : "her"}, so that it would stay its hand.` });
      return;
  }
}

// ---- hooks for the player-god (god.ts) ------------------------------------------------------------------
/** A false god's priests claim the player's miracle (§32.6 misattribution). True if the credit was stolen. */
export function claimAct(state: SimState, rng: Rng, faithId: number, p: PowerDef): boolean {
  if (!godsActive(state)) return false;
  const H = heavensOf(state);
  const fa = state.faiths[faithId];
  const pa = fa ? pantheonOfCulture(state, H, fa.culture) : undefined;
  if (!pa || pa.stage < 2 || fa.id === godOf(state).cult) return false;
  const gods = godsOf(H, pa).filter((g) => g.tier >= 1);
  if (!gods.length) return false;
  const rival = gods.some((g) => g.stance === "RIVAL" || g.stance === "USURPER");
  const servants = gods.every((g) => g.stance === "SERVANT");
  const chance = (state.setup.divinity === "FALSE_IDOLS" ? 0.6 : 0.3) * (rival ? 1.4 : 1) * (servants ? 0.3 : 1);
  if (!rng.chance(chance)) return false;
  const dom = POWER_DOMAIN[p.domain] ?? "";
  const god = gods.find((g) => g.domains.includes(dom)) ?? H.gods[pa.head] ?? gods[0];
  if (!god || !alive(god)) return false;
  god.bonus += powerCost(p) * 30;
  god.claimed++;
  emit(state, { type: "god_claimed", imp: 2, tile: state.settlements[god.holySite]?.tile ?? -1, gods: [god.id],
    text: `The priests of ${fa.name} said it was ${god.name}, ${god.epithet}, who had done it, and ${god.name}'s temples filled.` });
  return true;
}
/** Favor shared by servant gods and paid by appeasers, less what tricksters take (§32.6). */
export function heavenIncome(state: SimState): number {
  if (!godsActive(state)) return 0;
  let n = 0;
  for (const g of heavensOf(state).gods) {
    if (!alive(g) || g.tier < 2) continue;
    if (g.stance === "SERVANT") n += g.belief / 100000;
    else if (g.stance === "APPEASER") n += g.belief / 160000;
  }
  return Math.min(5, n);
}
/** A faith whose ruling god denies the player forgets the player faster. */
export function denied(state: SimState, faithId: number): boolean {
  if (!godsActive(state)) return false;
  const H = heavensOf(state);
  const fa = state.faiths[faithId];
  const pa = fa ? pantheonOfCulture(state, H, fa.culture) : undefined;
  return !!pa && H.gods[pa.head]?.stance === "DENIER" && alive(H.gods[pa.head]);
}
export const warInHeaven = (state: SimState): boolean => godsActive(state) && heavensOf(state).war >= 0;

// ---- Heavens powers (§2.3 The Heavens) --------------------------------------------------------------------
const atGod = (state: SimState, g: Deity): FxResult["where"] => {
  const p = heavensOf(state).pantheons[g.pantheon];
  return { tile: state.settlements[g.holySite]?.tile ?? tileOfPantheon(state, p), factions: p?.reach.slice(0, 6) ?? [] };
};
const G = (state: SimState, id: number) => {
  const g = heavensOf(state).gods[id];
  return g && alive(g) ? g : undefined;
};
const res = (state: SimState, g: Deity, text: string): FxResult => ({ where: { ...atGod(state, g) }, text });

export const HEAVEN_EFFECTS: Record<string, Fx> = {
  speak: (state, rng, a) => {
    const g = G(state, a.target);
    if (!g) return null;
    const t = g.traits;
    const before = g.stance;
    g.stance = t[T.PIETY] + t[T.EMPATHY] > 1.1 ? "SERVANT" : t[T.COURAGE] < 0.4 ? "APPEASER" : t[T.AMBITION] > 0.6 ? (g.tier >= 4 ? "USURPER" : "RIVAL") : t[T.CURIOSITY] > 0.5 ? "SEEKER" : rng.pick(["SERVANT", "APPEASER", "RIVAL"] as Stance[]);
    const how = g.stance === "SERVANT" ? "in awe, and bowed" : g.stance === "APPEASER" ? "in fear, and promised offerings" : g.stance === "SEEKER" ? "with endless questions" : "with defiance";
    return res(state, g, `You spoke to ${g.name}, ${g.epithet}. The god answered ${how}${before === g.stance ? "" : `; it was ${STANCE_TEXT[g.stance].split(":")[0]} from then on`}.`);
  },
  empower: (state, _r, a) => {
    const g = heavensOf(state).gods[a.target];
    if (!g) return null;
    const woke = g.faded >= 0;
    g.faded = -1;
    g.lowSince = -1;
    g.bonus += Math.max(800, g.belief * 0.5);
    return res(state, g, woke ? `${g.name}, ${g.epithet}, long forgotten, woke again: old prayers were found and said once more.` : `${g.name}, ${g.epithet}, grew stronger; ${g.sex ? "his" : "her"} priests could not say why.`);
  },
  diminish: (state, _r, a) => {
    const g = G(state, a.target);
    if (!g) return null;
    g.belief = Math.round(g.belief * 0.5);
    g.bonus = 0;
    return res(state, g, `The prayers to ${g.name}, ${g.epithet}, went unanswered, and half the faithful stopped coming.`);
  },
  bind: (state, _r, a) => {
    const g = G(state, a.target);
    if (!g) return null;
    g.boundUntil = state.year + 100;
    return res(state, g, `${g.name}, ${g.epithet}, was bound in chains of light for a hundred years; the god's temples were silent.`);
  },
  smite_god: (state, _r, a) => {
    const g = G(state, a.target);
    if (!g) return null;
    g.faded = state.year;
    g.belief = 0;
    const H = heavensOf(state);
    const p = H.pantheons[g.pantheon];
    if (p && p.head === g.id) p.head = -1;
    return res(state, g, `A spear of light fell from beyond the sky on ${g.name}, ${g.epithet}. The priests found the altar split in two and their god silent for ever.`);
  },
  elevate: (state, _r, a) => {
    const g = G(state, a.target);
    if (!g) return null;
    g.stance = "SERVANT";
    if (g.demoted === "deposed" || g.demoted === "demon") g.demoted = "";
    g.bonus += 500;
    return res(state, g, `${g.name}, ${g.epithet}, was raised up as the servant of the god beyond the sky, and ${g.sex ? "his" : "her"} hall drifted nearer the Throne.`);
  },
  merge: (state, _r, a) => {
    const g = G(state, a.target);
    if (!g) return null;
    const H = heavensOf(state);
    const other = H.gods.filter((o) => o !== g && alive(o) && o.domains[0] === g.domains[0]).sort((x, y) => (y.pantheon !== g.pantheon ? 1 : 0) - (x.pantheon !== g.pantheon ? 1 : 0) || y.belief - x.belief)[0];
    if (!other) return null;
    g.belief += other.belief;
    g.names = { ...other.names, ...g.names, [H.pantheons[other.pantheon]?.culture ?? -1]: other.name };
    other.faded = state.year;
    g.relations.push({ god: other.id, kind: "ALLY" });
    return res(state, g, `${other.name} and ${g.name}, both gods of ${DOMAIN_BY_ID[g.domains[0]].name.toLowerCase()}, were found to be one god under two names; their temples became one.`);
  },
  absorb: (state, _r, a) => {
    const g = G(state, a.target);
    if (!g) return null;
    const H = heavensOf(state);
    const p = H.pantheons[g.pantheon];
    const g0 = godOf(state);
    for (const fid of p?.reach ?? []) {
      const fa = state.factions[fid]?.faith ?? -1;
      if (fa >= 0) g0.belief[fa] = Math.min(1, (g0.belief[fa] ?? 0) + 0.4);
    }
    g.faded = state.year;
    if (p && p.head === g.id) p.head = -1;
    return res(state, g, `The worshippers of ${g.name}, ${g.epithet}, turned their prayers to the god beyond the sky; ${g.name} became only a name for one of its faces.`);
  },
  trial: (state, rng, a) => {
    const g = G(state, a.target);
    if (!g) return null;
    const won = rng.chance(0.92 - 0.1 * g.tier);
    const g0 = godOf(state);
    const p = heavensOf(state).pantheons[g.pantheon];
    if (won) {
      g.belief = Math.round(g.belief * 0.4);
      for (const fid of p?.reach ?? []) {
        const fa = state.factions[fid]?.faith ?? -1;
        if (fa >= 0) g0.belief[fa] = Math.min(1, (g0.belief[fa] ?? 0) + 0.25);
      }
      return res(state, g, `A Trial of Gods: before a great crowd the priests of ${g.name} called down fire and nothing came; then fire fell from a clear sky at the word of the unseen god. Thousands turned from ${g.name} that day.`);
    }
    g.bonus += 3000;
    return res(state, g, `A Trial of Gods: ${g.name}'s priests called down a storm, and the sign of the unseen god came late and small. The crowd laughed; ${g.name}'s temples filled.`);
  },
};
export const HEAVEN_POWER_IDS = Object.keys(HEAVEN_EFFECTS);

// ---- other gods' hands on a Decisive Moment (§34.3) ----------------------------------------------------
const HAND_DOMAINS: Record<string, string[]> = {
  siege: ["WAR", "SKY", "DEATH", "FORGE"],
  raid: ["DRAGON", "SKY", "FIRE", "HEARTH"],
  egg_theft: ["DRAGON", "FIRE", "MAGIC"],
  succession: ["ANCESTOR", "WAR", "SCRIBE"],
  quest: ["SKY", "MAGIC", "ANCESTOR"],
};
const HAND_DEEDS: Record<string, string> = {
  WAR: "sent crows wheeling over the field", SKY: "sent a wind out of nowhere", DEATH: "walked among the wounded",
  FORGE: "made their blades ring true", DRAGON: "spoke to the dragon in its sleep", FIRE: "turned the flames aside",
  HEARTH: "kept the hearth-fires burning", MAGIC: "laid a charm on the night", ANCESTOR: "sent the ancestors to stand behind them",
  SCRIBE: "made the old oaths remembered", SEA: "raised the waters", HARVEST: "filled the stores", TRADE: "turned the gold",
};
/** The gods of each side may lay their own hands on the scale; the card shows it, and the god may answer. */
function godsOnTheScale(state: SimState, rng: Rng, m: Moment): MomentHand[] {
  if (!godsActive(state)) return [];
  const H = heavensOf(state);
  const out: MomentHand[] = [];
  const doms = HAND_DOMAINS[m.kind] ?? [];
  for (const side of [0, 1] as const) {
    // the realm behind each side: a siege has two; a raid, a theft or a quest has the mortal side only
    const fid = m.kind === "siege" ? m.refs.factions[side] : side === 0 && m.kind !== "succession" ? m.refs.factions[0] : -1;
    const f = state.factions[fid ?? -1];
    if (!f?.alive) continue;
    const p = pantheonOfCulture(state, H, f.culture);
    if (!p) continue;
    const cands = godsOf(H, p).filter((g) => g.tier >= 1 && g.boundUntil <= state.year && g.domains.some((d) => doms.includes(d)));
    if (!cands.length) continue;
    const g = cands.sort((a, b) => b.tier - a.tier)[0];
    if (!rng.chance(0.08 + g.tier * 0.06)) continue;
    const dom = g.domains.find((d) => doms.includes(d))!;
    out.push({ side, god: g.id, shift: 0.25 + g.tier * 0.15, text: `${godName(g, f.culture)}, ${g.epithet}, ${HAND_DEEDS[dom] ?? "stretched out a hand"} for ${m.sides[side]}.` });
  }
  // a rival god works against the Hand's champions
  if (m.kind === "quest") {
    const rival = H.gods.filter((g) => alive(g) && g.tier >= 2 && (g.stance === "RIVAL" || g.stance === "USURPER"))[0];
    if (rival && rng.chance(0.35)) out.push({ side: 1, god: rival.id, shift: 0.4 + rival.tier * 0.1, text: `${godName(rival)}, ${rival.epithet}, who envied the Hand, set snares on the way.` });
  }
  return out;
}
setRivalHands(godsOnTheScale);
