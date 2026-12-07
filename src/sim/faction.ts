// Faction Mode (§2.6, M10): the player leads one people. The rest of the world is unchanged AI; the player's realm
// makes the same kinds of decisions, bent by the player's standing policies (war, research, expansion, dragons,
// flights), plus direct commands: declare war, sue for peace, set the next art to learn. Commands are acts, kept
// and replayed like the god's, so the same seed and the same commands give the same history.
// Rulers still die and Houses still fall: the player plays the realm, then whoever replaces it. If the realm
// collapses, the player goes on as its largest successor.
import type { Faction, SimState, SpeciesId } from "./state";
import type { Rng } from "./rng";
import { emit } from "./chronicle";
import { TECHS, TECH_INDEX } from "./content";
import { atWar, contacts, declareWar, endWar, militaryStrength, rel, wars } from "./systems/politics";
import { factionSettlements } from "./util";

export type WarPolicy = "peaceful" | "defensive" | "opportunist" | "aggressive";
export type ExpandPolicy = "slow" | "normal" | "fast";
export type DragonPolicy = "leave" | "normal" | "steal" | "hunt";
export type FlightPolicy = "forbid" | "ruler" | "order";
export interface Policy {
  war: WarPolicy;
  expand: ExpandPolicy;
  dragons: DragonPolicy;
  flights: FlightPolicy;
  /** a tech line to favour ("" = the ruler's choice) */
  line: string;
  /** an art to learn next (-1 = none) */
  target: number;
}
export interface PlayerState {
  faction: number;
  /** every realm led, with the year it was taken up */
  led: { faction: number; from: number; name: string }[];
  policy: Policy;
  /** the first realm led still stands */
  firstStands: boolean;
}

export const DEFAULT_POLICY: Policy = { war: "opportunist", expand: "normal", dragons: "normal", flights: "ruler", line: "", target: -1 };

export const playerOf = (state: SimState): PlayerState | null => (state.ext.player as PlayerState | undefined) ?? null;
/** the player's policy, if this realm is the player's (null for every AI realm) */
export function policyOf(state: SimState, fid: number): Policy | null {
  const p = state.ext.player as PlayerState | undefined;
  return p && p.faction === fid ? p.policy : null;
}

/** Choose the player's realm at the start: the greatest realm of the chosen people. */
export function initPlayer(state: SimState): void {
  const want = state.setup.player;
  if (!want) return;
  const alive = state.factions.filter((f) => f.alive);
  // your people may have no realm yet: wait for one to rise (up to 600 years), then take the greatest realm there is
  const pick = alive.filter((f) => f.species === want.species).sort((a, b) => b.pop - a.pop)[0]
    ?? (state.year >= 600 ? [...alive].sort((a, b) => b.pop - a.pop)[0] : undefined);
  if (!pick) return;
  const p: PlayerState = { faction: pick.id, led: [{ faction: pick.id, from: state.year, name: pick.name }], policy: { ...DEFAULT_POLICY }, firstStands: true };
  state.ext.player = p;
}

/** Each year: if the realm has fallen, go on as its largest successor. */
export function playerStep(state: SimState): void {
  const p = playerOf(state);
  if (!p) return void (state.setup.player && initPlayer(state));
  const f = state.factions[p.faction];
  if (f?.alive) return;
  p.firstStands = false;
  const alive = state.factions.filter((x) => x.alive);
  // a breakaway of ours, then whoever holds our old capital, then the greatest realm of our people
  const heir = alive.filter((x) => x.parent === p.faction).sort((a, b) => b.pop - a.pop)[0]
    ?? alive.find((x) => state.settlements[f?.capital ?? -1]?.faction === x.id)
    ?? alive.filter((x) => x.species === f?.species).sort((a, b) => b.pop - a.pop)[0]
    ?? [...alive].sort((a, b) => b.pop - a.pop)[0];
  if (!heir) return;
  p.faction = heir.id;
  p.led.push({ faction: heir.id, from: state.year, name: heir.name });
  p.policy.target = -1;
  emit(state, {
    type: "player_succession", imp: 4, tile: state.settlements[heir.capital]?.tile ?? -1, factions: [heir.id],
    text: `${f?.name ?? "The old realm"} is no more. Its story goes on in ${heir.name}.`,
  });
}

// ---- policy effects, read by the AI's own decisions ----
export const EXPAND_MUL: Record<ExpandPolicy, number> = { slow: 0.4, normal: 1, fast: 2.2 };
export const WAR_MUL: Record<WarPolicy, number> = { peaceful: 0, defensive: 0, opportunist: 1, aggressive: 2.5 };
export const EGG_MUL: Record<DragonPolicy, number> = { leave: 0, normal: 1, steal: 4, hunt: 0.5 };

// ---- commands (acts) ----
export interface RuleResult { ok: boolean; msg: string; tile: number; factions: number[] }

/** A command from the player, as an act: "rule:policy" (param key=value), "rule:war" (target realm),
 *  "rule:peace" (target war), "rule:research" (param tech id, or "" to clear). */
export function ruleCommand(state: SimState, rng: Rng, power: string, target: number, param = ""): RuleResult {
  const p = playerOf(state);
  const no = (msg: string): RuleResult => ({ ok: false, msg, tile: -1, factions: [] });
  if (!p) return no("You lead no realm in this world.");
  const f = state.factions[p.faction];
  if (!f?.alive) return no("Your realm is gone.");
  const cap = state.settlements[f.capital]?.tile ?? -1;
  switch (power) {
    case "rule:policy": {
      const [k, v] = param.split("=");
      const pol = p.policy as unknown as Record<string, string | number>;
      if (!(k in pol) || k === "target") return no("No such policy.");
      pol[k] = v;
      return { ok: true, msg: `${f.name}: ${k} is now ${v || "the ruler's choice"}.`, tile: cap, factions: [f.id] };
    }
    case "rule:research": {
      if (!param) {
        p.policy.target = -1;
        return { ok: true, msg: "The scholars may choose their own work.", tile: cap, factions: [f.id] };
      }
      const i = TECH_INDEX[param];
      const t = TECHS[i];
      if (t === undefined) return no("No such art.");
      if (f.tech.known[i]) return no(`${f.name} already practises ${t.name}.`);
      if (!t.prereqIdx.every((x) => f.tech.known[x])) return no(`${t.name} needs ${t.prereqIdx.filter((x) => !f.tech.known[x]).map((x) => TECHS[x].name).join(" and ")} first.`);
      p.policy.target = i;
      f.tech.target = i;
      return { ok: true, msg: `The scholars of ${f.name} turn to ${t.name}.`, tile: cap, factions: [f.id] };
    }
    case "rule:war": {
      const g = state.factions[target];
      if (!g?.alive || g.id === f.id) return no("There is no such realm.");
      if (atWar(state, f.id, g.id)) return no(`${f.name} is already at war with ${g.name}.`);
      if (!(contacts(state)[f.id] ?? []).includes(g.id)) return no(`${f.name} has no road or sea lane to ${g.name}.`);
      const ruler = state.characters[f.ruler];
      const cause = rng.pick(["a border quarrel", "an old grievance", "a claim to their land", "an insult to the crown", "the riches of their towns"]);
      const w = declareWar(state, f, g, "war", cause, rng);
      // an unprovoked war against a friend unsettles the realm
      if (rel(f, g.id) > 0.2) f.stability = Math.max(0, f.stability - 0.1);
      emit(state, {
        type: "war", imp: 3, tile: state.settlements[g.capital]?.tile ?? -1, factions: [f.id, g.id], chars: ruler ? [ruler.id] : [],
        text: `${ruler ? `${ruler.name} of ` : ""}${f.name} went to war with ${g.name} over ${cause}: the ${w.name}.`,
      });
      return { ok: true, msg: `War: the ${w.name}.`, tile: state.settlements[g.capital]?.tile ?? -1, factions: [f.id, g.id] };
    }
    case "rule:peace": {
      const w = wars(state)[target];
      if (!w || w.end >= 0 || (w.a !== f.id && w.b !== f.id)) return no("There is no such war.");
      const o = state.factions[w.a === f.id ? w.b : w.a];
      // the other side weighs it: they take peace when they are losing, tired, or long at it
      const ratio = militaryStrength(state, f) / (militaryStrength(state, o) + 1);
      const years = state.year - w.start;
      const lost = w.taken.filter((t) => state.settlements[t]?.faction === f.id).length;
      const pAccept = Math.min(0.95, 0.15 + Math.min(0.4, (ratio - 0.6) * 0.4) + Math.min(0.3, years / 60) + (lost ? 0.15 : 0));
      if (!rng.chance(Math.max(0.05, pAccept))) {
        emit(state, { type: "peace_refused", imp: 2, tile: state.settlements[o.capital]?.tile ?? -1, factions: [f.id, o.id], text: `${o.name} refused the peace ${f.name} offered.` });
        return { ok: true, msg: `${o.name} refused your peace.`, tile: -1, factions: [f.id, o.id] };
      }
      endWar(state, w, null, "treaty");
      return { ok: true, msg: `Peace with ${o.name}.`, tile: state.settlements[o.capital]?.tile ?? -1, factions: [f.id, o.id] };
    }
  }
  return no("No such command.");
}

// ---- what the Rule panel shows ----
export interface PlayerView {
  faction: number;
  name: string;
  species: SpeciesId;
  ruler: string;
  house: string;
  pop: number;
  towns: number;
  stability: number;
  strength: number;
  policy: Policy;
  led: { faction: number; from: number; name: string }[];
  wars: { id: number; name: string; enemy: number; enemyName: string; years: number; deaths: number; taken: number; attacker: boolean }[];
  neighbours: { id: number; name: string; relation: number; strength: number; pop: number; atWar: boolean }[];
  research: { target: string; known: number; lines: string[]; next: { id: string; name: string; line: string; era: number }[] };
  riders: number;
}

export function playerView(state: SimState): PlayerView | null {
  const p = playerOf(state);
  if (!p) return null;
  const f: Faction | undefined = state.factions[p.faction];
  if (!f) return null;
  const ruler = state.characters[f.ruler];
  const mine = militaryStrength(state, f);
  const ws = wars(state);
  const towns = factionSettlements(state, f);
  let riders = 0;
  for (const id of state.livingDragons) {
    const d = state.dragons[id];
    if (d.rider >= 0 && state.characters[d.rider]?.faction === f.id) riders++;
  }
  return {
    faction: f.id, name: f.name, species: f.species, ruler: ruler?.name ?? "—", house: state.houses[f.rulingHouse]?.name ?? "",
    pop: Math.round(f.pop), towns: towns.length, stability: f.stability, strength: Math.round(mine), policy: { ...p.policy }, led: p.led,
    wars: f.wars.map((id) => ws[id]).filter((w) => w && w.end < 0).map((w) => {
      const enemy = w.a === f.id ? w.b : w.a;
      return { id: w.id, name: w.name, enemy, enemyName: state.factions[enemy]?.name ?? "?", years: state.year - w.start, deaths: w.deaths, taken: w.taken.length, attacker: w.a === f.id };
    }),
    neighbours: (contacts(state)[f.id] ?? []).map((o) => state.factions[o]).filter((g) => g?.alive).map((g) => ({
      id: g.id, name: g.name, relation: Math.round(rel(f, g.id) * 100) / 100, strength: Math.round((militaryStrength(state, g) / (mine + 1)) * 100) / 100, pop: Math.round(g.pop), atWar: !!atWar(state, f.id, g.id),
    })).sort((a, b) => a.relation - b.relation),
    research: {
      target: f.tech.target >= 0 ? TECHS[f.tech.target].name : "",
      known: f.tech.known.reduce((a, b) => a + b, 0),
      lines: [...new Set(TECHS.map((t) => t.line))],
      next: TECHS.filter((t) => !f.tech.known[t.index] && t.prereqIdx.every((x) => f.tech.known[x]) && (!t.optional || state.setup.eraSix)).map((t) => ({ id: t.id, name: t.name, line: t.line, era: t.era })),
    },
    riders,
  };
}
