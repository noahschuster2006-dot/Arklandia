// Faith (§12.1): founding and native faiths, dragon and Flight-Leading stances, conversion along contacts,
// holy cities and holy wars, and schisms on great events (the first riders, the first steered or weaponized
// flight, the supervolcano winters). False Idols and pantheons (§32) build on top of this later.
import { emit, first } from "../chronicle";
import { SPECIES } from "../content";
import type { Rng } from "../rng";
import type { Culture, DragonStance, Faction, Faith, FlightStance, Settlement, SimState, SpeciesId } from "../state";
import { T } from "../state";
import { settlementPop } from "../util";
import { atWar, contacts, declareWar, rel, shiftRel } from "./politics";

const NATIVE_NAMES: Record<string, string[]> = {
  HUMAN: ["the Sky Fathers", "the Old Ways", "the Sun Wheel", "the Hearth Spirits", "the Twin Rivers", "the Horned Mother"],
  ELF: ["the Old Groves", "the Starlit Path", "the Green Song", "the Moon Vigil", "the First Light"],
  DWARF: ["the Deep Fathers", "the Stone Oath", "the Ancestors' Hall", "the Anvil Saints", "the Root of Mountains"],
  ORC: ["the Blood Moon", "the Spirit-Wolves", "the Skull Path", "the Thunder Mother", "the Red Sky"],
  GOBLIN: ["the Hungry Dark", "the Grub Mother", "the Rot Spirits", "the Shiny Gods", "the Big Mouth"],
  HALF_ELF: ["the Twilight Way", "the Bridge of Stars"],
  ORC_MAN: ["the Iron Sky", "the Two Bloods"],
};
const STANCE_BIAS: Record<string, [number, number, number]> = {
  // WORSHIP, SLAY, INDIFFERENT
  HUMAN: [1, 1, 2], ELF: [2, 1, 2], DWARF: [0.3, 3, 1], ORC: [1, 3, 1], GOBLIN: [2, 1, 1], HALF_ELF: [1, 1, 2], ORC_MAN: [1, 2, 1],
};
const STANCES: DragonStance[] = ["WORSHIP", "SLAY", "INDIFFERENT"];

export const STANCE_WORDS: Record<string, string> = {
  WORSHIP: "dragons are holy",
  SLAY: "dragons must be destroyed",
  INDIFFERENT: "dragons are beasts like any other",
  SACRILEGE: "to steer the flights is sacrilege",
  DUTY: "riders have a duty to steer the flights from the innocent",
  DIVINE_RIGHT: "the flights are a weapon the gods put in the faithful's hands",
  "": "",
};

function hue(id: number): number {
  const h = (id * 97.3 + 40) % 360;
  const k = (n: number) => (n + h / 30) % 12;
  const a = 0.5 * Math.min(0.55, 0.45);
  const f = (n: number) => 0.55 - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}

export function newFaith(state: SimState, o: Partial<Faith> & { name: string; culture: number }): Faith {
  const id = state.faiths.length;
  const fa: Faith = {
    id, name: o.name, founded: state.year, culture: o.culture, parent: o.parent ?? -1, cause: o.cause ?? "",
    scripture: o.scripture ?? "", dragonStance: o.dragonStance ?? "INDIFFERENT", flightStance: o.flightStance ?? "",
    holySite: o.holySite ?? -1, founder: o.founder ?? -1, alive: true, died: -1, realms: 0, followers: 0, peakFollowers: 0,
    color: hue(id),
  };
  state.faiths.push(fa);
  return fa;
}

/** A native or newly founded faith for a culture (no scripture yet). */
export function nativeFaith(state: SimState, rng: Rng, culture: Culture, holySite: number, nearDragons: boolean): Faith {
  const used = new Set(state.faiths.map((f) => f.name));
  const opts = (NATIVE_NAMES[culture.species] ?? SPECIES[culture.species]?.gods ?? NATIVE_NAMES.HUMAN).filter((n) => !used.has(n));
  const name = opts.length ? rng.pick(opts) : `the ${culture.name} ${rng.pick(["Way", "Rite", "Mysteries", "Spirits"])}`;
  const bias = [...(STANCE_BIAS[culture.species] ?? SPECIES[culture.species]?.faithBias ?? STANCE_BIAS.HUMAN)];
  if (nearDragons) bias[0] *= 2;
  const fa = newFaith(state, { name, culture: culture.id, holySite, dragonStance: rng.weighted(STANCES, bias) });
  culture.faith = fa.id;
  return fa;
}

export function faithOf(state: SimState, f: Faction | undefined): Faith | undefined {
  return f && f.faith >= 0 ? state.faiths[f.faith] : undefined;
}

/** First syllables of a long name, so sects read "the Zaegites" and not "the Zaegashkadrunakites". */
function shortName(n: string): string {
  const m = n.match(/^[^aeiouyáéíóúëâ]*[aeiouyáéíóúëâ]+[^aeiouyáéíóúëâ]*/i);
  let s = m ? m[0] : n;
  if (s.length < 4 && n.length > s.length) s = n.slice(0, Math.min(n.length, 5));
  return s.replace(/[aeiouy]+$/, "").replace(/-/g, "") || n;
}

const SCHISM_PREFIX = ["Reformed", "True", "Old", "Purified", "Burning", "Orthodox", "Free"];

function schismName(state: SimState, rng: Rng, base: Faith, founder: string | undefined, cause: string): string {
  const root = base.name.replace(/^the /, "").replace(/^(Reformed|True|Old|Purified|Burning|Orthodox|Free|Riders'|Ashen) /, "");
  const opts = [
    `the ${rng.pick(SCHISM_PREFIX)} ${root}`,
    ...(founder ? [`the ${shortName(founder)}ites`, `the Church of ${shortName(founder)}`] : []),
    ...(cause === "rider" ? [`the Riders' ${root}`] : cause === "dark years" ? [`the Ashen ${root}`] : []),
  ];
  const used = new Set(state.faiths.map((f) => f.name));
  return opts.find((n) => !used.has(n) && rng.chance(0.6)) ?? opts.find((n) => !used.has(n)) ?? `the ${root} of ${state.year}`;
}

/** Split off a daughter faith for one realm (used by cultural divergence). */
export function forkFaith(state: SimState, rng: Rng, f: Faction, cause: string): Faith | null {
  const base = faithOf(state, f);
  if (!base) return null;
  const culture = state.cultures[f.culture];
  const nf = newFaith(state, {
    name: `the ${culture.name} ${rng.pick(["Rite", "Church", "Communion", "Way"])}`, culture: culture.id, parent: base.id, cause,
    scripture: base.scripture, dragonStance: base.dragonStance, flightStance: base.flightStance, holySite: f.capital,
  });
  f.faith = nf.id;
  return nf;
}

/** A controversy within a faith: `f` takes a new position; realms of the same faith either follow or split away. */
function controversy(state: SimState, rng: Rng, f: Faction, issue: string, change: { dragonStance?: DragonStance; flightStance?: FlightStance }, victims: Set<number>) {
  const base = faithOf(state, f);
  if (!base) return;
  if ((change.dragonStance === undefined || change.dragonStance === base.dragonStance) && (change.flightStance === undefined || change.flightStance === base.flightStance)) return;
  const others = state.factions.filter((g) => g.alive && g.id !== f.id && g.faith === base.id);
  const dissent: Faction[] = [];
  for (const g of others) {
    const r = state.characters[g.ruler];
    const piety = r ? r.traits[T.PIETY] : 0.5;
    const p = Math.min(0.95, 0.3 + 0.45 * piety - 0.3 * Math.max(0, rel(g, f.id)) + (victims.has(g.id) ? 0.5 : 0));
    if (rng.chance(p)) dissent.push(g);
  }
  const ruler = state.characters[f.ruler];
  const what = STANCE_WORDS[change.flightStance ?? change.dragonStance ?? ""];
  if (!dissent.length) {
    Object.assign(base, change);
    emit(state, { type: "doctrine", imp: 3, tile: state.settlements[f.capital]?.tile ?? -1, factions: [f.id],
      text: `After ${issue}, the priests of ${base.name} taught that ${what}.` });
    return;
  }
  // the innovators split off; the dissenters keep the old faith
  const nf = newFaith(state, {
    name: schismName(state, rng, base, ruler?.name, issue.includes("rider") ? "rider" : issue.includes("dark") ? "dark years" : ""),
    culture: f.culture, parent: base.id, cause: issue, scripture: base.scripture,
    dragonStance: change.dragonStance ?? base.dragonStance, flightStance: change.flightStance ?? base.flightStance,
    holySite: f.capital, founder: ruler?.id ?? -1,
  });
  const followers = [f, ...others.filter((g) => !dissent.includes(g))];
  for (const g of followers) g.faith = nf.id;
  for (const a of followers) for (const b of dissent) shiftRel(state, a.id, b.id, -0.3);
  if (change.flightStance && base.flightStance === "") base.flightStance = change.flightStance === "SACRILEGE" ? "DUTY" : "SACRILEGE";
  const e = {
    type: "schism", imp: 4, tile: state.settlements[f.capital]?.tile ?? -1, factions: [...followers, ...dissent].map((g) => g.id).slice(0, 12),
    chars: ruler ? [ruler.id] : [],
    text: `${base.name.charAt(0).toUpperCase() + base.name.slice(1)} broke apart over ${issue}. ${f.name.charAt(0).toUpperCase() + f.name.slice(1)}${followers.length > 1 ? ` and ${followers.length - 1} other realm${followers.length > 2 ? "s" : ""}` : ""} held that ${what}; ${dissent.map((g) => g.name).slice(0, 3).join(", ")}${dissent.length > 3 ? " and others" : ""} called it heresy. The new church was named ${nf.name}.`,
  };
  if (!first(state, "first_schism", { ...e, imp: 4 })) emit(state, e);
}

/** Read new chronicle entries for the events that shake faiths (§12.1). */
function events(state: SimState, rng: Rng) {
  const cursor = (state.ext.faithCursor as number) ?? 0;
  const news = [];
  for (let i = state.chronicle.length - 1; i >= 0 && state.chronicle[i].id >= cursor; i--) news.push(state.chronicle[i]);
  state.ext.faithCursor = state.nextId.chronicle;
  const asked = (state.ext.faithAsked as Record<string, boolean>) ?? (state.ext.faithAsked = {});
  for (const e of news.reverse()) {
    const f = state.factions[e.factions?.[0] ?? -1];
    if (e.type === "supervolcano") {
      for (const fa of state.faiths) {
        if (!fa.alive || fa.realms < 2 || !rng.chance(0.4)) continue;
        const realms = state.factions.filter((g) => g.alive && g.faith === fa.id);
        const zealot = realms.sort((a, b) => (state.characters[b.ruler]?.traits[T.PIETY] ?? 0) - (state.characters[a.ruler]?.traits[T.PIETY] ?? 0))[0];
        if (zealot) controversy(state, rng, zealot, "the dark years", { dragonStance: fa.dragonStance === "WORSHIP" ? "SLAY" : "WORSHIP" }, new Set());
      }
      continue;
    }
    if (!f?.alive) continue;
    const fa = faithOf(state, f);
    if (!fa) continue;
    const ruler = state.characters[f.ruler];
    if (e.type === "forge_hatching" && !asked[`rider:${fa.id}`]) {
      asked[`rider:${fa.id}`] = true;
      const stance: DragonStance = ruler && ruler.traits[T.PIETY] > 0.6 ? "WORSHIP" : "INDIFFERENT";
      controversy(state, rng, f, "the riding of dragons", { dragonStance: stance }, new Set());
    } else if (e.type === "flight_led" && fa.flightStance === "") {
      const stance: FlightStance = ruler && ruler.traits[T.AMBITION] > 0.6 ? "DIVINE_RIGHT" : "DUTY";
      const victims = new Set((e.settlements ?? []).map((s) => state.settlements[s]?.faction).filter((x) => x !== undefined && x !== f.id));
      controversy(state, rng, f, "the steering of the Burning Flights", { flightStance: stance }, victims);
    } else if (e.type === "weaponized_flight" && fa.flightStance !== "DIVINE_RIGHT") {
      const victims = new Set((e.factions ?? []).slice(1));
      controversy(state, rng, f, "the burning of cities with dragons", { flightStance: "DIVINE_RIGHT" }, victims);
    }
  }
}

/** Faiths spread along contacts (trade and piety), towards larger and more devout neighbours. */
function conversion(state: SimState, rng: Rng) {
  const cs = contacts(state);
  for (const f of state.factions) {
    if (!f.alive) continue;
    const mine = faithOf(state, f);
    const r = state.characters[f.ruler];
    const piety = r ? r.traits[T.PIETY] : 0.5;
    for (const o of cs[f.id] ?? []) {
      const g = state.factions[o];
      if (!g?.alive || g.faith === f.faith || g.faith < 0 || atWar(state, f.id, o)) continue;
      // faith travels with trade and friendship, mostly among kin; foreign gods are a hard sell
      if (rel(f, o) < 0) continue;
      const sameSpecies = g.species === f.species ? 1 : 0.25;
      const p = 0.0025 * (g.pop / (f.pop + g.pop + 1)) * 2 * (1.2 - piety) * sameSpecies * (mine ? 1 : 4) * (rel(f, o) > 0.3 ? 1.5 : 1);
      if (!rng.chance(p)) continue;
      const old = mine?.name;
      f.faith = g.faith;
      emit(state, {
        type: "conversion", imp: f.pop > 20000 ? 3 : 2, tile: state.settlements[f.capital]?.tile ?? -1, factions: [f.id, g.id], chars: r ? [r.id] : [],
        text: `${r ? `${r.name} of ${f.name}` : f.name} took up ${state.faiths[g.faith].name}${old ? `, forsaking ${old}` : ""}, as ${g.name} had.`,
      });
      break;
    }
  }
}

function relations(state: SimState) {
  const cs = contacts(state);
  for (const f of state.factions) {
    if (!f.alive) continue;
    const fa = faithOf(state, f);
    for (const o of cs[f.id] ?? []) {
      if (o < f.id) continue;
      const g = state.factions[o];
      if (!g?.alive) continue;
      const ga = faithOf(state, g);
      if (!fa || !ga) continue;
      if (fa.id === ga.id) shiftRel(state, f.id, o, 0.02);
      else {
        const piety = ((state.characters[f.ruler]?.traits[T.PIETY] ?? 0.5) + (state.characters[g.ruler]?.traits[T.PIETY] ?? 0.5)) / 2;
        let d = -0.012 * piety;
        if (fa.parent === ga.id || ga.parent === fa.id) d -= 0.008; // heretics are hated more than strangers
        if ((fa.dragonStance === "WORSHIP" && ga.dragonStance === "SLAY") || (fa.dragonStance === "SLAY" && ga.dragonStance === "WORSHIP")) d -= 0.01;
        shiftRel(state, f.id, o, d);
      }
    }
    // kin feuds (F5): warrens of the same people fight among themselves
    const feud = SPECIES[f.species].kinFeud;
    if (feud) for (const o of cs[f.id] ?? []) if (o > f.id && state.factions[o]?.species === f.species) shiftRel(state, f.id, o, -feud * 5);
  }
}

function holyWars(state: SimState, rng: Rng) {
  const cs = contacts(state);
  for (const fa of state.faiths) {
    if (!fa.alive) continue;
    const realms = state.factions.filter((g) => g.alive && g.faith === fa.id);
    let site: Settlement | undefined = state.settlements[fa.holySite];
    if (!site?.alive && realms.length) {
      const big = realms.reduce((a, b) => (b.pop > a.pop ? b : a));
      const cap = state.settlements[big.capital];
      if (cap?.alive) {
        fa.holySite = cap.id;
        if (site) emit(state, { type: "holy_city", imp: 2, tile: cap.tile, factions: [big.id], settlements: [cap.id],
          text: `With ${site.name} gone, the faithful of ${fa.name} made ${cap.name} their holy city.` });
      }
      continue;
    }
    if (!site) continue;
    const holder = state.factions[site.faction];
    if (!holder?.alive || holder.faith === fa.id) continue;
    for (const g of realms) {
      const r = state.characters[g.ruler];
      if (!r || r.traits[T.PIETY] < 0.6 || g.wars.length || !(cs[g.id] ?? []).includes(holder.id)) continue;
      if (!rng.chance(0.04 * r.traits[T.PIETY])) continue;
      const w = declareWar(state, g, holder, "war", `the holy city of ${site.name}`, rng);
      w.name = `Holy War for ${site.name}`;
      emit(state, { type: "holy_war", imp: 4, tile: site.tile, factions: [g.id, holder.id], chars: [r.id], settlements: [site.id],
        text: `${r.name} of ${g.name} called the faithful of ${fa.name} to war: ${site.name}, their holy city, was held by unbelievers of ${holder.name}. So began the ${w.name}.` });
      break;
    }
  }
}

function census(state: SimState) {
  const realms = new Array(state.faiths.length).fill(0);
  const followers = new Array(state.faiths.length).fill(0);
  for (const f of state.factions) {
    if (!f.alive || f.faith < 0) continue;
    realms[f.faith]++;
    followers[f.faith] += f.pop;
  }
  for (const fa of state.faiths) {
    fa.realms = realms[fa.id];
    fa.followers = Math.round(followers[fa.id]);
    if (fa.followers > fa.peakFollowers) fa.peakFollowers = fa.followers;
    if (fa.alive && fa.realms === 0 && state.year - fa.founded > 5) {
      fa.alive = false;
      fa.died = state.year;
      if (fa.peakFollowers > 5000) emit(state, { type: "faith_died", imp: fa.peakFollowers > 100000 ? 4 : 3, tile: state.settlements[fa.holySite]?.tile ?? -1,
        text: `No realm any longer kept ${fa.name}. At its height it had ${fa.peakFollowers.toLocaleString()} followers; now its prayers were a memory.` });
    }
  }
}

/** Factions without a faith take their culture's, or found one (natives, breakaways of faithless peoples). */
function ensureFaiths(state: SimState, rng: Rng) {
  for (const f of state.factions) {
    if (!f.alive || f.faith >= 0) continue;
    const c = state.cultures[f.culture];
    if (c.faith >= 0 && state.faiths[c.faith]?.alive) f.faith = c.faith;
    else {
      const cap = state.settlements[f.capital];
      const nearDragons = ((state.ext.tileDanger as Float32Array | undefined)?.[cap?.tile ?? 0] ?? 0) > 0.4;
      f.faith = nativeFaith(state, rng, c, f.capital, nearDragons).id;
    }
  }
}

export function faithStep(state: SimState, rng: Rng): void {
  ensureFaiths(state, rng);
  events(state, rng);
  if (state.year % 5 === 0) {
    relations(state);
    holyWars(state, rng);
    census(state);
  }
  if (state.year % 10 === 0) conversion(state, rng);
}

/** Stance effects used by other systems. */
export function dragonStanceOf(state: SimState, f: Faction | undefined): DragonStance {
  return faithOf(state, f)?.dragonStance ?? "INDIFFERENT";
}
export function flightStanceOf(state: SimState, f: Faction | undefined): FlightStance {
  return faithOf(state, f)?.flightStance ?? "";
}

export function speciesFaithBias(sp: SpeciesId) {
  return STANCE_BIAS[sp] ?? SPECIES[sp]?.faithBias ?? STANCE_BIAS.HUMAN;
}
void settlementPop;
