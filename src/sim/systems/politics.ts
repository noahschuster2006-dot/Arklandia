// Civilisation (§11, §3.3, §12.3): contact and tech diffusion, relations, wars and sieges, civil war and
// fracture (the Ashgrove pattern), ocean voyages, and the rediscovery of the Lost Homeland.
import { policyOf, WAR_MUL } from "../faction";
import { momentEmit, onMoment, openMoment } from "../moments";
import { openDuel } from "./duels";
import { afterlifeMilitary } from "./afterlife";
import { godMilitary } from "../god";
import { magicMilitary } from "./magic";
import { mountMilitary, mountReach } from "./mounts";
import { emit, first, grim } from "../chronicle";
import { SPECIES, TECHS, TECH_INDEX } from "../content";
import { createCulture, factionName, placeName } from "../culture";
import type { Rng } from "../rng";
import type { Character, Faction, Settlement, SimState } from "../state";
import { T } from "../state";
import { factionSettlements, settlementPop, techSum } from "../util";
import { killCharacter, raiseCommoner } from "./characters";
import { killPeople } from "./dragons";
import { newFaction } from "./factions";
import { addRecord, updateFactionPop } from "./knowledge";
import { findColonySite, newSettlement } from "./settlements";
import { peopleMods, seawormLoss } from "./peoples";

export interface War {
  id: number;
  a: number; // attacker
  b: number; // defender
  start: number;
  end: number;
  kind: "war" | "civil war" | "conquest";
  cause: string;
  deaths: number;
  taken: number[];
  name: string;
}

export function wars(state: SimState): War[] {
  return (state.ext.wars as War[]) ?? (state.ext.wars = []);
}
// The wars still being fought, kept incrementally: new wars are appended in order and ended ones pruned, so the
// result is exactly wars(state).filter(w => w.end < 0) without scanning every war ever fought on each call.
const ACTIVE = new WeakMap<War[], { n: number; list: War[] }>();
const activeWars = (state: SimState): War[] => {
  const all = wars(state);
  let a = ACTIVE.get(all);
  if (!a || a.n > all.length) ACTIVE.set(all, (a = { n: 0, list: [] }));
  for (; a.n < all.length; a.n++) a.list.push(all[a.n]);
  if (a.list.some((w) => w.end >= 0)) a.list = a.list.filter((w) => w.end < 0);
  return a.list;
};

export function atWar(state: SimState, a: number, b: number): War | undefined {
  return activeWars(state).find((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));
}

// ---- contact & diffusion -------------------------------------------------------------------
/** faction id → faction ids it touches by land (within 2 hexes) or by sea (sailing, within 10). */
export function contacts(state: SimState): Record<number, number[]> {
  return (state.ext.contacts as Record<number, number[]>) ?? {};
}

function updateContacts(state: SimState): void {
  const { grid, tiles } = state.world;
  const out: Record<number, Set<number>> = {};
  const add = (a: number, b: number) => {
    if (a === b || a < 0 || b < 0) return;
    (out[a] ??= new Set()).add(b);
    (out[b] ??= new Set()).add(a);
  };
  const towns = state.settlements.filter((s) => s.alive);
  for (const s of towns) {
    for (const t of s.catchment) {
      for (let k = 0; k < 6; k++) {
        const n = grid.neighbors[t * 6 + k];
        if (n < 0) continue;
        const o = state.tileOwner[n];
        if (o >= 0) add(s.faction, state.settlements[o].faction);
      }
    }
  }
  // sea contact between coastal towns of sailing peoples
  const sailors = towns.filter((s) => {
    const f = state.factions[s.faction];
    return f?.tech.known[TECH_INDEX.SAILING] && s.catchment.some((t) => tiles.land[t] === 0 || tiles.biome[t] === 1);
  });
  for (let i = 0; i < sailors.length; i++) {
    for (let j = i + 1; j < sailors.length; j++) {
      if (sailors[i].faction === sailors[j].faction) continue;
      const reach = state.factions[sailors[i].faction].tech.known[TECH_INDEX.OCEAN_HULLS] ? 18 : 10;
      if (grid.distance(sailors[i].tile, sailors[j].tile) <= reach) add(sailors[i].faction, sailors[j].faction);
    }
  }
  const res: Record<number, number[]> = {};
  for (const k in out) res[k] = [...out[k]];
  state.ext.contacts = res;
}

/** Research multiplier when neighbours already practise a tech (§9.4: humans adopt best). */
export function diffusionBonus(state: SimState, f: Faction, techIndex: number): number {
  const cs = contacts(state)[f.id];
  if (!cs) return 1;
  let n = 0;
  for (const o of cs) if (state.factions[o]?.alive && state.factions[o].tech.known[techIndex]) n++;
  if (!n) return 1;
  return (1 + Math.min(3, n) * 1.2) * SPECIES[f.species].diffusion;
}

// ---- relations ------------------------------------------------------------------------------
export function rel(f: Faction, o: number): number {
  return f.relations[o] ?? 0;
}
export function shiftRel(state: SimState, a: number, b: number, d: number) {
  const fa = state.factions[a], fb = state.factions[b];
  if (!fa || !fb) return;
  fa.relations[b] = Math.max(-1, Math.min(1, rel(fa, b) + d));
  fb.relations[a] = Math.max(-1, Math.min(1, rel(fb, a) + d));
}

function updateRelations(state: SimState, rng: Rng) {
  const cs = contacts(state);
  const pressure = (state.ext.dragonPressure as Record<number, number>) ?? {};
  const threatOf: number[] = [];
  for (const s of state.settlements) if (s.alive) threatOf[s.faction] = (threatOf[s.faction] ?? 0) + (pressure[s.id] ?? 0);
  for (const f of state.factions) {
    if (!f.alive) continue;
    for (const o of cs[f.id] ?? []) {
      if (o < f.id) continue;
      const g = state.factions[o];
      if (!g?.alive) continue;
      let d = -0.012; // border friction
      if (f.culture === g.culture || state.cultures[f.culture].parent === g.culture || state.cultures[g.culture].parent === f.culture) d += 0.008;
      if (f.species !== g.species) d -= 0.01;
      // a shared dragon threat unites neighbours (§11.2)
      const threat = (threatOf[f.id] ?? 0) + (threatOf[g.id] ?? 0);
      if (threat > 2) d += 0.01;
      if (atWar(state, f.id, o)) d -= 0.02;
      d += (rng.next() - 0.5) * 0.02;
      // drift back toward neutral slowly
      d -= rel(f, o) * 0.004;
      shiftRel(state, f.id, o, d);
    }
  }
}

// ---- strength & battles (§11.3) -----------------------------------------------------------------
/** The best commander of each realm: candidates ranked once a year; the first still alive and loyal leads. */
function general(state: SimState, f: Faction): Character | null {
  let cache = state.ext.generals as { year: number; ranked: Record<number, number[]> } | undefined;
  if (!cache || cache.year !== state.year || !cache.ranked) {
    // the best three of each realm, kept by insertion (no sort of every adult)
    const out: Record<number, number[]> = {};
    const sc: Record<number, number[]> = {};
    for (const id of state.living) {
      const c = state.characters[id];
      if (c.died >= 0 || state.year - c.born < SPECIES[c.species].maturity) continue;
      const s = (c.role === "general" ? 1 : 0.3) * (c.traits[T.COURAGE] + c.traits[T.LEADERSHIP] + c.traits[T.CUNNING] * 0.5);
      const ids = (out[c.faction] ??= []), ss = (sc[c.faction] ??= []);
      if (ids.length === 3 && s <= ss[2]) continue;
      let k = ids.length < 3 ? ids.length : 2;
      while (k > 0 && ss[k - 1] < s) k--;
      ids.splice(k, 0, id);
      ss.splice(k, 0, s);
      if (ids.length > 3) { ids.pop(); ss.pop(); }
    }
    cache = state.ext.generals = { year: state.year, ranked: out };
  }
  for (const id of cache.ranked[f.id] ?? []) {
    const c = state.characters[id];
    if (c.died < 0 && c.faction === f.id) return c;
  }
  return null;
}

export function militaryStrength(state: SimState, f: Faction): number {
  const cache = (state.ext.milCache as { year: number; v: Record<number, number> } | undefined);
  if (cache && cache.year === state.year && cache.v[f.id] !== undefined) return cache.v[f.id];
  const v = computeStrength(state, f);
  if (!cache || cache.year !== state.year) state.ext.milCache = { year: state.year, v: { [f.id]: v } };
  else cache.v[f.id] = v;
  return v;
}

function computeStrength(state: SimState, f: Faction): number {
  const soldiers = f.pop * 0.04;
  const tech = 1 + techSum(f, "military");
  const armour = 1 + Math.min(0.5, f.dragonScale * 0.004);
  const g = general(state, f);
  const morale = 0.7 + (g ? g.traits[T.COURAGE] * 0.3 + g.traits[T.LEADERSHIP] * 0.3 : 0.2);
  const riders = ((state.ext.riderPower as Record<number, number>) ?? {})[f.id] ?? 0;
  return soldiers * tech * armour * morale * peopleMods(state, f).military * mountMilitary(state, f) * magicMilitary(state, f) * godMilitary(state, f) * afterlifeMilitary(state, f) + riders * 350;
}

function frontTown(state: SimState, attacker: Faction, defender: Faction): Settlement | null {
  const mine = factionSettlements(state, attacker);
  const theirs = factionSettlements(state, defender);
  if (!mine.length || !theirs.length) return null;
  const { grid } = state.world;
  let best: Settlement | null = null;
  let bestD = Infinity;
  for (const t of theirs) {
    for (const m of mine) {
      const d = grid.distance(m.tile, t.tile);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
  }
  return best;
}

export function transferSettlement(state: SimState, s: Settlement, to: number): void {
  const from = s.faction;
  s.faction = to;
  for (const id of state.living) {
    const c = state.characters[id];
    if (c.settlement === s.id && c.faction === from) c.faction = to;
  }
  state.ext.catchmentDirty = true;
}

function warStep(state: SimState, rng: Rng, w: War) {
  const A = state.factions[w.a], B = state.factions[w.b];
  if (!A?.alive || !B?.alive) return endWar(state, w, A?.alive ? A : B?.alive ? B : null, "one side ceased to exist");
  const sA = militaryStrength(state, A), sB = militaryStrength(state, B);
  const years = state.year - w.start;
  // each side may strike this year; the stronger is likelier to take the initiative
  const attacker = rng.chance(sA / (sA + sB + 1e-6)) ? A : B;
  const defender = attacker === A ? B : A;
  const target = frontTown(state, attacker, defender);
  if (target && rng.chance(0.5)) {
    const sAtt = attacker === A ? sA : sB;
    const sDef = (attacker === A ? sB : sA) * 0.6 + settlementPop(target) * 0.03 * (1 + target.walls * 0.3 + techSum(defender, "defense"));
    const pTake = (sAtt / (sAtt + sDef + 1e-6)) * 0.45;
    const battleDead = Math.round(Math.min(settlementPop(target) * 0.08, (sAtt + sDef) * rng.range(0.03, 0.09)));
    killPeople(target, battleDead);
    // the attacker's losses come out of its biggest town
    const home = factionSettlements(state, attacker).sort((a, b) => settlementPop(b) - settlementPop(a))[0];
    if (home) killPeople(home, battleDead * rng.range(0.5, 1.2));
    w.deaths += battleDead * 2;
    const gen = general(state, attacker);
    if (gen && rng.chance(0.06)) killCharacter(state, gen, `killed in battle before ${target.name}`);
    // the outcome waits for the turn of the year: a Decisive Moment the god may tip (§34.3)
    const wasCapital = defender.capital === target.id;
    const lastTown = factionSettlements(state, defender).length === 1;
    const pop = settlementPop(target);
    const siege = openMoment(state, {
      kind: "siege", imp: wasCapital || lastTown || pop > 20000 ? 4 : 3, tile: target.tile, place: target.name,
      title: `The siege of ${target.name}`,
      stakes: lastTown ? `${target.name} is the last town of ${defender.name}: if it falls, the realm ends.`
        : wasCapital ? `${target.name} is the capital of ${defender.name}.`
        : `${Math.round(pop).toLocaleString()} souls; if it falls, it passes to ${attacker.name}.`,
      sides: [attacker.name, defender.name],
      refs: { settlements: [target.id], factions: [attacker.id, defender.id], chars: [gen && gen.died < 0 ? gen.id : -1, defender.ruler].filter((x) => x >= 0) },
      outcomes: [{ id: "fall", p: pTake, side: 0 }, { id: "hold", p: 1 - pTake, side: 1 }],
      data: { war: w.id, attacker: attacker.id, defender: defender.id, target: target.id, gen: gen?.id ?? -1, dead: battleDead },
    });
    // champions may meet between the lines before the assault (§35.8)
    const dgen = general(state, defender);
    if (gen && gen.died < 0 && dgen && dgen.id !== gen.id && rng.chance(0.06 + Math.max(0, gen.traits[T.COURAGE] + dgen.traits[T.COURAGE] - 1) * 0.15)) {
      openDuel(state, { kind: "character", id: gen.id }, { kind: "character", id: dgen.id }, "champions", {
        place: target.name, tile: target.tile, faction: attacker.id, link: siege, linkSide: [0, 1],
        stakes: `The heart of both armies before the walls of ${target.name}.`,
      });
    }
  }
  // exhaustion: wars rarely last more than a few decades
  const exhaustion = years / 40 + w.deaths / Math.max(1000, (A.pop + B.pop) * 0.15);
  // a peaceful player realm seeks peace sooner (Faction Mode)
  const seek = policyOf(state, w.a)?.war === "peaceful" || policyOf(state, w.b)?.war === "peaceful" ? 2 : 1;
  if (rng.chance(Math.min(0.5, exhaustion * 0.08 * seek))) {
    const winner = w.taken.length ? state.factions[state.settlements[w.taken[w.taken.length - 1]].faction] : null;
    endWar(state, w, winner ?? null, "exhaustion");
  }
}


export function endWar(state: SimState, w: War, winner: Faction | null, how: string) {
  w.end = state.year;
  const A = state.factions[w.a], B = state.factions[w.b];
  A.wars = A.wars.filter((x) => x !== w.id);
  B.wars = B.wars.filter((x) => x !== w.id);
  shiftRel(state, w.a, w.b, 0.25);
  if (how === "conquest") return;
  const text = w.kind === "civil war"
    ? winner?.id === w.b
      ? `The ${w.name} ended after ${state.year - w.start} years: ${B.name} won its freedom from ${A.name}.`
      : `The ${w.name} ended after ${state.year - w.start} years with an uneasy peace between ${A.name} and ${B.name}.`
    : `${A.name} and ${B.name} made peace after ${state.year - w.start} years of war${w.taken.length ? `; ${w.taken.length} towns changed hands` : ""}.`;
  emit(state, { type: "peace", imp: w.deaths > 20000 ? 4 : 3, tile: state.settlements[A.capital]?.tile ?? -1, factions: [w.a, w.b], deaths: w.deaths, text });
}

export function declareWar(state: SimState, a: Faction, b: Faction, kind: War["kind"], cause: string, rng: Rng): War {
  const all = wars(state);
  const name = kind === "civil war"
    ? `${rng.pick(["War of the", "Rising of the", "Breaking of the"])} ${state.settlements[b.capital]?.name ?? b.name} ${rng.pick(["Banners", "Houses", "Oath", "Crown"])}`
    : `${rng.pick(["War of", "Long War of", "Border War of", "War for"])} ${state.settlements[b.capital]?.name ?? b.name}`;
  const w: War = { id: all.length, a: a.id, b: b.id, start: state.year, end: -1, kind, cause, deaths: 0, taken: [], name };
  all.push(w);
  a.wars.push(w.id);
  b.wars.push(w.id);
  shiftRel(state, a.id, b.id, -0.4);
  return w;
}

function maybeDeclareWars(state: SimState, rng: Rng) {
  const cs = contacts(state);
  for (const f of state.factions) {
    if (!f.alive || f.wars.length >= 2) continue;
    const ruler = state.characters[f.ruler];
    if (!ruler) continue;
    // a player's realm goes to war as its war policy allows (Faction Mode)
    const pol = policyOf(state, f.id);
    const hawk = ruler.traits[T.AMBITION] * (1.2 - ruler.traits[T.EMPATHY]) * (pol ? WAR_MUL[pol.war] : 1);
    if (hawk <= 0) continue;
    for (const o of cs[f.id] ?? []) {
      const g = state.factions[o];
      if (!g?.alive || atWar(state, f.id, o)) continue;
      const r = rel(f, o);
      if (r > -0.15) continue;
      const odds = militaryStrength(state, f) / (militaryStrength(state, g) + 1);
      const p = 0.015 * hawk * (-r) * Math.min(2, odds);
      if (!rng.chance(p)) continue;
      const cause = rng.pick(["a border quarrel", "a stolen herd", "an insult at a wedding feast", "the murder of an envoy", "a disputed river", "old grievances", "a claim to the throne"]);
      const w = declareWar(state, f, g, "war", cause, rng);
      emit(state, {
        type: "war", imp: 3, tile: state.settlements[g.capital]?.tile ?? -1, factions: [f.id, g.id], chars: [ruler.id],
        text: `${ruler.name} of ${f.name} went to war with ${g.name} over ${cause}: the ${w.name}.`,
      });
      break;
    }
  }
}

// ---- fracture & civil war (§11.1) ---------------------------------------------------------------
function fracture(state: SimState, rng: Rng) {
  const { grid } = state.world;
  for (const f of state.factions) {
    if (!f.alive) continue;
    const towns = factionSettlements(state, f);
    const cap = state.settlements[f.capital];
    if (!cap?.alive) continue;
    const ruler = state.characters[f.ruler];
    const lead = ruler ? ruler.traits[T.LEADERSHIP] : 0.3;
    const crisis = ((state.ext.crisis as Record<number, number>)?.[f.id] ?? -99) > state.year - 5 ? 3 : 1;
    // far-flung, populous realms with weak rulers break apart
    const spread = towns.reduce((a, s) => a + grid.distance(cap.tile, s.tile), 0) / Math.max(1, towns.length);
    let p = 0.0002 * Math.max(0, towns.length - 3) * (1 + spread / 6) * (1.4 - lead) * crisis;
    // a single great city can split too (the video's civil war at 15k)
    if (towns.length <= 3 && f.pop > 12000) p += 0.003 * (1.4 - lead) * crisis;
    if (f.wars.length) p *= 1.5;
    p *= SPECIES[f.species].fractureMul * peopleMods(state, f).fracture;
    // F5: warren realms stay small; past a few towns their chiefs cannot hold them
    if (f.species === "GOBLIN" && towns.length > 3 + Math.round(lead * 4)) p += 0.002;
    if (!rng.chance(p)) continue;
    if (towns.length >= 4) secede(state, rng, f, towns, cap);
    else exodus(state, rng, f, cap);
  }
}

export function rebelLeader(state: SimState, rng: Rng, s: Settlement, _f: Faction): Character {
  let best: Character | null = null;
  let score = -1;
  for (const id of state.living) {
    const c = state.characters[id];
    if (c.settlement !== s.id || c.role === "ruler" || state.year - c.born < SPECIES[c.species].maturity) continue;
    const sc = c.traits[T.AMBITION] * 2 + c.traits[T.LEADERSHIP];
    if (sc > score) {
      score = sc;
      best = c;
    }
  }
  return best ?? raiseCommoner(state, rng, s, "ruler", 25);
}

export function setupBreakaway(state: SimState, rng: Rng, parent: Faction, capital: Settlement, leader: Character, towns: Settlement[]): Faction {
  const culture = state.cultures[capital.culture];
  const nf = newFaction(state, rng, capital, { parent: parent.id, name: factionName(rng, culture, capital.name), government: "Chiefdom" });
  for (const t of towns) transferSettlement(state, t, nf.id);
  leader.faction = nf.id;
  leader.settlement = capital.id;
  leader.role = "ruler";
  nf.ruler = leader.id;
  nf.rulingHouse = leader.house;
  nf.dynasties.push({ house: leader.house, from: state.year });
  // the new realm keeps what it knows
  // a breakaway keeps only the arts its people can practise; the rest live on in its books
  const newPop = towns.reduce((a, s) => a + settlementPop(s), 0);
  nf.tech.known = parent.tech.known.map((k, i) => (k && TECHS[i].maint <= newPop * 1.2 ? 1 : 0));
  nf.tech.everKnown = [...parent.tech.everKnown];
  nf.tech.toolStock = parent.tech.toolStock.map((x) => Math.floor(x / 2));
  nf.faith = parent.faith;
  nf.relations[parent.id] = -0.6;
  parent.relations[nf.id] = -0.6;
  return nf;
}

function secede(state: SimState, rng: Rng, f: Faction, towns: Settlement[], cap: Settlement) {
  const { grid } = state.world;
  // the rebel heartland: a big town far from the capital, and the towns nearer to it than to the throne
  const far = towns.filter((s) => s !== cap).sort((a, b) =>
    grid.distance(cap.tile, b.tile) * Math.sqrt(settlementPop(b)) - grid.distance(cap.tile, a.tile) * Math.sqrt(settlementPop(a)))[0];
  if (!far) return;
  const group = towns.filter((s) => s !== cap && grid.distance(s.tile, far.tile) < grid.distance(s.tile, cap.tile));
  if (group.length >= towns.length - 1 && towns.length > 2) group.pop();
  const leader = rebelLeader(state, rng, far, f);
  const house = state.houses[leader.house]?.name;
  const nf = setupBreakaway(state, rng, f, far, leader, group);
  updateFactionPop(state);
  const ruler = state.characters[f.ruler];
  const war = ruler && rng.chance(0.35 + ruler.traits[T.AMBITION] * 0.4 - ruler.traits[T.EMPATHY] * 0.2);
  const base = { tile: far.tile, factions: [f.id, nf.id], chars: [leader.id], settlements: group.map((s) => s.id), houses: [leader.house] };
  if (war) {
    const w = declareWar(state, f, nf, "civil war", "secession", rng);
    emit(state, { ...base, type: "civil_war", imp: f.pop > 40000 ? 4 : 3,
      text: `${leader.name}${house ? ` of House ${house}` : ""} raised ${far.name}${group.length > 1 ? ` and ${group.length - 1} other town${group.length > 2 ? "s" : ""}` : ""} against ${f.name}, proclaiming the ${nf.name}. ${ruler!.name} would not let them go: the ${w.name} began.` });
  } else {
    emit(state, { ...base, type: "secession", imp: f.pop > 40000 ? 4 : 3,
      text: `${far.name}${group.length > 1 ? ` and ${group.length - 1} other town${group.length > 2 ? "s" : ""}` : ""} broke away from ${f.name} under ${leader.name}${house ? ` of House ${house}` : ""}, and became the ${nf.name}.` });
  }
  first(state, "first_fracture", { ...base, type: "fracture", imp: 4, text: `It was the first time the people of the new land split into rival realms.` });
}

/** A divided city: the losing faction leaves and founds a new city far away (the Ashgrove pattern). */
function exodus(state: SimState, rng: Rng, f: Faction, cap: Settlement) {
  const g = cap.pops.reduce((a, b) => (b.count > a.count ? b : a));
  const site = findColonySite(state, rng, cap, g.species, 14 + mountReach(state, f), !!f.tech.known[TECH_INDEX.SAILING]);
  if (site < 0) return;
  const leader = rebelLeader(state, rng, cap, f);
  const share = rng.range(0.12, 0.25);
  const dead = killPeople(cap, settlementPop(cap) * rng.range(0.01, 0.05));
  const moved = cap.pops.map((p) => {
    const n = p.count * share;
    p.count -= n;
    return { ...p, count: n, traits: [...p.traits], exposure: { ...p.exposure } };
  }).filter((p) => p.count >= 1);
  const culture = state.cultures[cap.culture];
  const ns = newSettlement(state, site, f.id, cap.culture, placeName(rng, culture), moved);
  // the leader's whole House goes with them
  for (const id of state.living) {
    const c = state.characters[id];
    if (c.house === leader.house && c.settlement === cap.id) c.settlement = ns.id;
  }
  const nf = setupBreakaway(state, rng, f, ns, leader, [ns]);
  ns.founderChar = leader.id;
  const house = state.houses[leader.house]?.name;
  const danger = (state.ext.tileDanger as Float32Array | undefined)?.[site] ?? 0;
  emit(state, {
    type: "exodus", imp: 4, tile: ns.tile, factions: [f.id, nf.id], chars: [leader.id], settlements: [cap.id, ns.id], houses: [leader.house],
    text: `Civil strife tore ${cap.name} apart${dead ? `; ${dead.toLocaleString()} died in the streets` : ""}. ${leader.name}${house ? ` of House ${house}` : ""} led the losing side, ${Math.round(moved.reduce((a, p) => a + p.count, 0)).toLocaleString()} people, away to found ${ns.name}${danger > 0.5 ? " in the shadow of the dragon mountains" : ""}.`,
  });
  first(state, "first_fracture", { type: "fracture", imp: 4, tile: ns.tile, factions: [f.id, nf.id], text: `It was the first time the people of the new land split into rival realms.` });
}

// ---- ocean voyages & the Lost Homeland (§3.3, §10) ------------------------------------------------
function voyages(state: SimState, rng: Rng) {
  const { world } = state;
  for (const f of state.factions) {
    if (!f.alive) continue;
    const hulls = !!f.tech.known[TECH_INDEX.OCEAN_HULLS];
    const sailing = !!f.tech.known[TECH_INDEX.SAILING];
    if (!sailing) continue;
    if (!rng.chance(hulls ? 0.03 : 0.002)) continue;
    // ports: towns on the shore (catchments hold only land, so look at the town's own neighbours)
    const ports = factionSettlements(state, f).filter((s) => world.grid.within(s.tile, 1).some((t) => !world.tiles.land[t]));
    if (!ports.length) continue;
    const port = rng.pick(ports);
    const explorers = state.living.map((id) => state.characters[id]).filter((c) => c.faction === f.id && state.year - c.born >= 18 && c.role !== "ruler");
    const lead = explorers.length ? rng.weighted(explorers, explorers.map((c) => (c.role === "explorer" ? 4 : 1) * (c.traits[T.CURIOSITY] + c.traits[T.COURAGE]) ** 2)) : null;
    // a deliberate search for the old land, once ships can survive the deep
    const h0 = state.homeland;
    const hasRiders = (((state.ext.riderCount as Record<number, number>) ?? {})[f.id] ?? 0) > 0;
    if (h0 && h0.discovered < 0 && hasRiders && rng.chance(0.005)) {
      // dragons ignore the Seaworms: riders are often first back to the old land (§7.2)
      rediscoverHomeland(state, rng, f, port, lead);
      continue;
    }
    const nav = !!f.tech.known[TECH_INDEX.NAVIGATION];
    if (h0 && h0.discovered < 0 && nav && rng.chance(0.25)) {
      if (rng.chance(seawormLoss(state, f, port))) {
        if (lead) killCharacter(state, lead, "lost at sea");
        continue;
      }
      rediscoverHomeland(state, rng, f, port, lead);
      continue;
    }
    const home = world.tiles.continent[port.tile];
    const known = new Set(factionSettlements(state, f).map((s) => world.tiles.continent[s.tile]));
    const targets = world.continents.filter((c) => !known.has(c.id) && c.id !== home);
    if (!targets.length) continue;
    const dest = rng.pick(targets);
    // Seaworms (§10): the deep sea eats ships
    const loss = seawormLoss(state, f, port);
    const who = lead ? `${lead.name}${state.houses[lead.house] ? ` of House ${state.houses[lead.house].name}` : ""}` : "A fleet";
    if (rng.chance(loss)) {
      if (lead) killCharacter(state, lead, "lost at sea");
      emit(state, { type: "voyage_lost", imp: 2, tile: port.tile, factions: [f.id], chars: lead ? [lead.id] : [],
        text: `${who} sailed from ${port.name} for the far shores and was never seen again. The Seaworms, said the dockside.` });
      continue;
    }
    // land somewhere on the far continent
    const h = state.homeland;
    if (h && h.discovered < 0 && dest.id === h.continent && nav) {
      rediscoverHomeland(state, rng, f, port, lead);
      continue;
    }
    const landTiles: number[] = [];
    for (let t = 0; t < world.grid.count; t++) if (world.tiles.continent[t] === dest.id && world.tiles.land[t] && state.tileOwner[t] < 0) landTiles.push(t);
    if (!landTiles.length) continue;
    const g = port.pops.reduce((a, b) => (b.count > a.count ? b : a));
    // pick a decent landing spot
    let site = -1;
    let best = 0;
    for (let k = 0; k < 30; k++) {
      const t = rng.pick(landTiles);
      const danger = (state.ext.tileDanger as Float32Array | undefined)?.[t] ?? 0;
      const sc = world.tiles.fertility[t] * SPECIES[g.species].biomeAffinity[world.tiles.biome[t]] * (1 - danger) * (world.tiles.volcano[t] >= 0 ? 0 : 1);
      if (sc > best) {
        best = sc;
        site = t;
      }
    }
    if (site < 0 || settlementPop(port) < 300) continue;
    const moved = port.pops.map((p) => {
      const n = Math.min(p.count * 0.08, 150 * (p.count / settlementPop(port)));
      p.count -= n;
      return { ...p, count: n, traits: [...p.traits], exposure: { ...p.exposure } };
    }).filter((p) => p.count >= 1);
    const ns = newSettlement(state, site, f.id, port.culture, placeName(rng, state.cultures[port.culture]), moved);
    if (lead) {
      lead.settlement = ns.id;
      ns.founderChar = lead.id;
    }
    const base = { type: "voyage", imp: 3, tile: ns.tile, factions: [f.id], chars: lead ? [lead.id] : [], settlements: [ns.id],
      text: `${who} crossed the deep sea from ${port.name} and founded ${ns.name} on ${dest.name}.` };
    if (!first(state, "first_ocean_crossing", { ...base, imp: 5, text: base.text + " No one had crossed the open ocean since the Wreck." })) emit(state, base);
  }
}

function rediscoverHomeland(state: SimState, rng: Rng, f: Faction, port: Settlement, lead: Character | null) {
  const h = state.homeland!;
  if (!isFounderLineage(state, f.culture)) return;
  h.discovered = state.year;
  const who = lead ? lead.name : "Sailors";
  // book caches in the ruins (§3.3): lost techs come home as records
  const cap = state.settlements[f.capital] ?? port;
  let recovered = 0;
  for (const id of h.techs) {
    if (TECH_INDEX[id] === undefined) continue;
    if (!f.tech.known[TECH_INDEX[id]]) recovered++;
    addRecord(state, cap, { kind: "TECH", subject: id, integrity: rng.range(0.5, 0.9) });
  }
  addRecord(state, cap, { kind: "HISTORY", subject: "homeland-ruins", integrity: 0.8 });
  // relic survivors, now a people of their own
  let relicText = "";
  if (h.collapsed >= 0 && h.survivors > 0 && state.tileSettlement[h.tile] < 0 && state.tileOwner[h.tile] < 0) {
    // the survivors keep the old culture, drifted by their lost centuries
    const root = ((state.ext.founderCultures as number[]) ?? [cap.culture])[0];
    const culture = createCulture(state, rng, h.species, undefined, root, state.world.tiles.biome[h.tile]);
    const sp = SPECIES[h.species];
    const ns = newSettlement(state, h.tile, -1, culture.id, `${placeName(rng, culture)}`, [{
      species: h.species, variant: "", culture: culture.id, count: h.survivors * rng.range(1, 3),
      traits: [...sp.traits], layer: 0, exposure: {},
    }]);
    const rf = newFaction(state, rng, ns, { name: `Remnant of ${h.name.replace(/^.* of /, "")}`, government: "Camp" });
    rf.isHomeland = true;
    const leader = raiseCommoner(state, rng, ns, "ruler", 30);
    rf.ruler = leader.id;
    rf.rulingHouse = leader.house;
    relicText = ` Among the ruins they found ${Math.round(settlementPop(ns)).toLocaleString()} survivors, who had forgotten almost everything but the old tongue.`;
  }
  const cause = h.collapsed >= 0 ? ` The ${h.name} had fallen ${state.year - h.collapsed} years before, to ${h.collapseCause}.` : "";
  first(state, "homeland_found", {
    type: "homeland", imp: 5, tile: h.tile, factions: [f.id], chars: lead ? [lead.id] : [], thread: "homeland",
    text: `${who} of ${f.name} reached the ruins of the old homeland.${cause}${relicText} ${recovered ? `Book caches in the ruins held the lore of ${recovered} lost arts, carried home to ${cap.name}.` : ""}`,
  });
}

/** Is this culture descended from the founders' (the only people who remember the Homeland)? */
export function isFounderLineage(state: SimState, culture: number): boolean {
  const roots = (state.ext.founderCultures as number[]) ?? [];
  for (let c = culture, n = 0; c >= 0 && n < 50; c = state.cultures[c]?.parent ?? -1, n++) if (roots.includes(c)) return true;
  return false;
}

// ---- the system ----------------------------------------------------------------------------------
/** Colonists who wander close to the old capital's ruins find them by land. */
function homelandByLand(state: SimState, rng: Rng) {
  const h = state.homeland;
  if (!h || h.discovered >= 0 || state.year % 5 !== 0) return;
  for (const t of state.world.grid.within(h.tile, 4)) {
    const sid = state.tileSettlement[t];
    if (sid < 0 || sid === state.tileSettlement[h.tile]) continue;
    const s = state.settlements[sid];
    const f = state.factions[s.faction];
    if (!f?.alive || f.isHomeland) continue;
    const scouts = state.living.map((id) => state.characters[id]).filter((c) => c.settlement === s.id && state.year - c.born >= 18);
    rediscoverHomeland(state, rng, f, s, scouts.length ? rng.pick(scouts) : null);
    return;
  }
}

export function politicsStep(state: SimState, rng: Rng): void {
  homelandByLand(state, rng);
  if (state.year % 5 === 0 || !state.ext.contacts) updateContacts(state);
  updateRelations(state, rng);
  maybeDeclareWars(state, rng);
  for (const w of activeWars(state).slice()) warStep(state, rng, w);
  fracture(state, rng);
  voyages(state, rng);
}

export function markSuccessionCrisis(state: SimState, f: Faction): void {
  const c = (state.ext.crisis as Record<number, number>) ?? (state.ext.crisis = {});
  c[f.id] = state.year;
}

export { TECHS };

// ---- the siege as a Decisive Moment (§34.3) -------------------------------------------------------------
onMoment("siege", {
  valid: (state, m) => {
    const w = wars(state)[m.data.war as number];
    const t = state.settlements[m.data.target as number];
    return !!w && w.end < 0 && !!t?.alive && t.faction === m.data.defender && !!state.factions[m.data.attacker as number]?.alive;
  },
  resolve: (state, rng, m, outcome) => {
    const w = wars(state)[m.data.war as number];
    const attacker = state.factions[m.data.attacker as number], defender = state.factions[m.data.defender as number];
    const target = state.settlements[m.data.target as number];
    const g = state.characters[m.data.gen as number];
    const gen = g && g.died < 0 ? g : null;
    const battleDead = m.data.dead as number;
    if (outcome === "fall") {
      const wasCapital = defender.capital === target.id;
      transferSettlement(state, target, attacker.id);
      w.taken.push(target.id);
      // the sack (§22): cruel or vengeful commanders let the city burn
      const cruel = gen ? (1 - gen.traits[T.EMPATHY]) * (0.5 + gen.traits[T.AMBITION] * 0.5) : 0.4;
      let sackText = "";
      if (rng.chance(cruel * 0.6)) {
        const dead = killPeople(target, settlementPop(target) * rng.range(0.1, 0.4));
        w.deaths += dead;
        target.burned++;
        for (const r of target.records) if (rng.chance(0.5)) r.integrity *= rng.range(0.1, 0.5);
        sackText = " " + grim(state,
          rng.pick([
            `The city was sacked: ${dead.toLocaleString()} were put to the sword and the archives burned.`,
            `${dead.toLocaleString()} townsfolk were killed in the sack; the survivors were marched off as slaves.`,
            `The garrison was hanged from the walls and ${dead.toLocaleString()} more died as the city burned.`,
          ]),
          "The city was sacked.");
      }
      momentEmit(state, m, {
        type: "siege", imp: wasCapital || settlementPop(target) > 20000 ? 4 : 3, tile: target.tile,
        settlements: [target.id], factions: [attacker.id, defender.id], chars: gen ? [gen.id] : [],
        text: `${attacker.name} took ${target.name} from ${defender.name}${gen ? `, led by ${gen.name}` : ""}.${sackText}`,
        deaths: battleDead,
      });
      if (!factionSettlements(state, defender).length) {
        defender.alive = false;
        defender.fell = state.year;
        emit(state, { type: "faction_fell", imp: state.year - defender.founded > 300 || defender.isHomeland ? 4 : 3, tile: target.tile, factions: [defender.id, attacker.id],
          text: `${defender.name} was no more: its last town fell to ${attacker.name}.` });
        endWar(state, w, attacker, "conquest");
      }
    } else if (battleDead > 500 || m.imp >= 4 || m.hands.length || rng.chance(0.1)) {
      momentEmit(state, m, { type: "battle", imp: battleDead > 3000 ? 4 : battleDead > 500 ? 3 : 2, tile: target.tile, settlements: [target.id],
        factions: [attacker.id, defender.id], chars: gen ? [gen.id] : [], deaths: battleDead,
        text: `${attacker.name} assaulted ${target.name} and was thrown back; ${battleDead.toLocaleString()} died before the walls.` });
    }
  },
});
