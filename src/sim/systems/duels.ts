// Duels to the death (§35.8): champions before a siege, a trial by combat for a contested throne, a hero
// against a legendary dragon. Each is a Decisive Moment (§34) resolved before the Moment it belongs to, which
// the winner then tips. Renowned duels are marked so the UI can play the duel scene when it is watched.
import { emit } from "../chronicle";
import { SPECIES } from "../content";
import { godOf } from "../god";
import { momentEmit, onMoment, openMoment, tip, type Moment } from "../moments";
import type { Character, Dragon, SimState } from "../state";
import { T } from "../state";
import { killCharacter } from "./characters";
import { killDragon } from "./dragons";
import { armsOf } from "./arms";
import { afterlifeDuel } from "./afterlife";
import { creatureRenown, creatureSkill, creaturesOf, killCreature } from "./creatures";

export type Fighter = { kind: "character" | "dragon" | "creature"; id: number };

/** How dangerous someone is in single combat (0..~1.4). */
export function duelSkill(state: SimState, c: Character): number {
  const age = state.year - c.born;
  const mat = SPECIES[c.species].maturity;
  const prime = age < mat ? 0.3 : age < mat * 1.6 ? 0.95 : age < mat * 2.6 ? 1 : Math.max(0.35, 1 - (age - mat * 2.6) / (mat * 3));
  const champ = godOf(state).champions.includes(c.id) ? 0.15 : 0;
  return (0.15 + c.traits[T.COURAGE] * 0.35 + c.traits[T.CUNNING] * 0.25 + c.traits[T.LEADERSHIP] * 0.1 + champ + armsOf(state, c).bonus + afterlifeDuel(state, c)) * prime;
}
function dragonSkill(state: SimState, d: Dragon): number {
  const age = state.year - d.born;
  return Math.min(1.6, 0.5 + age / 900) * (d.legendary ? 1.35 : 1) * Math.max(0.5, 1 - d.wounds * 0.1);
}
/** Renown: deeds, rank and legend. */
export function renown(state: SimState, f: Fighter): number {
  if (f.kind === "creature") return creatureRenown(creaturesOf(state).list[f.id]);
  if (f.kind === "dragon") {
    const d = state.dragons[f.id];
    return (d.legendary ? 20 : 0) + d.kills / 50 + (d.name ? 4 : 0);
  }
  const c = state.characters[f.id];
  const g = godOf(state);
  return c.deeds.length + (c.role === "ruler" ? 8 : c.role === "general" ? 5 : 0) + (g.champions.includes(c.id) ? 12 : 0) + (c.element ? 6 : 0);
}
const skill = (state: SimState, f: Fighter) =>
  f.kind === "creature" ? creatureSkill(state, creaturesOf(state).list[f.id]) : f.kind === "dragon" ? dragonSkill(state, state.dragons[f.id]) : duelSkill(state, state.characters[f.id]);
const nameOf = (state: SimState, f: Fighter) =>
  f.kind === "creature" ? creaturesOf(state).list[f.id].name : f.kind === "dragon" ? state.dragons[f.id].name || "the dragon" : state.characters[f.id].name;
const alive = (state: SimState, f: Fighter) =>
  f.kind === "creature" ? creaturesOf(state).list[f.id]?.died < 0 : f.kind === "dragon" ? state.dragons[f.id]?.died < 0 : state.characters[f.id]?.died < 0;

/**
 * Open a duel. `link` is the Moment it belongs to (the siege, the raid): the winner's side of the duel is the
 * same side there (`linkSide[0]` is the side fighter a stands for), and the victory tips it.
 */
export function openDuel(state: SimState, a: Fighter, b: Fighter, why: "champions" | "throne" | "monster", o: { place: string; tile: number; stakes: string; link?: Moment; linkSide?: [0 | 1, 0 | 1]; faction?: number }): Moment {
  const sa = skill(state, a), sb = skill(state, b);
  const pa = (sa * sa) / (sa * sa + sb * sb + 1e-6);
  const renowned = renown(state, a) >= 10 && renown(state, b) >= 10 ? 1 : 0;
  const both = 0.04;
  const na = nameOf(state, a), nb = nameOf(state, b);
  const chars = [a, b].filter((f) => f.kind === "character").map((f) => f.id);
  const dragons = [a, b].filter((f) => f.kind === "dragon").map((f) => f.id);
  const houses = chars.map((id) => state.characters[id].house).filter((h) => h >= 0);
  return openMoment(state, {
    kind: "duel", imp: renowned ? 4 : 3, tile: o.tile, place: o.place,
    title: why === "throne" ? `Trial by combat: ${na} and ${nb}` : why === "monster" ? `${na} stands against ${nb}` : `${na} and ${nb} meet before ${o.place}`,
    stakes: o.stakes, sides: [na, nb],
    refs: { chars, dragons, houses, settlements: [], factions: o.faction !== undefined ? [o.faction] : [] },
    outcomes: [{ id: "a", p: pa * (1 - both), side: 0 }, { id: "b", p: (1 - pa) * (1 - both), side: 1 }, { id: "both", p: both, side: -1 }],
    data: { ak: a.kind, a: a.id, bk: b.kind, b: b.id, why, renowned, link: o.link?.id ?? -1, ls0: o.linkSide?.[0] ?? 0, ls1: o.linkSide?.[1] ?? 1, faction: o.faction ?? -1 },
  });
}

onMoment("duel", {
  valid: (state, m) => alive(state, { kind: m.data.ak as Fighter["kind"], id: m.data.a as number }) && alive(state, { kind: m.data.bk as Fighter["kind"], id: m.data.b as number }),
  resolve: (state, rng, m, outcome) => {
    const a: Fighter = { kind: m.data.ak as Fighter["kind"], id: m.data.a as number };
    const b: Fighter = { kind: m.data.bk as Fighter["kind"], id: m.data.b as number };
    const why = m.data.why as string;
    const win = outcome === "a" ? a : outcome === "b" ? b : null;
    const lose = outcome === "a" ? b : outcome === "b" ? a : null;
    const strike = rng.pick(["with a blow to the neck", "after a long hour", "with the last of their strength", "when the other slipped", "with a borrowed spear", "at the third pass"]);
    const kill = (f: Fighter, by: string) => {
      if (f.kind === "creature") killCreature(state, creaturesOf(state).list[f.id], `slain in single combat by ${by}`);
      else if (f.kind === "dragon") killDragon(state, state.dragons[f.id], `slain in single combat by ${by}`, m.data.faction as number);
      else killCharacter(state, state.characters[f.id], `slain in single combat by ${by}`);
    };
    if (!win || !lose) {
      kill(a, nameOf(state, b));
      kill(b, nameOf(state, a));
      momentEmit(state, m, { type: "duel", imp: m.imp, tile: m.tile, chars: m.refs.chars, dragons: m.refs.dragons, houses: m.refs.houses,
        text: `${nameOf(state, a)} and ${nameOf(state, b)} fought to the death at ${m.place}, and both died of their wounds.` });
      return;
    }
    const wn = nameOf(state, win), ln = nameOf(state, lose);
    kill(lose, wn);
    if (lose.kind === "creature" && win.kind === "character") creaturesOf(state).list[lose.id].slayer = win.id;
    const e = momentEmit(state, m, { type: "duel", imp: m.imp, tile: m.tile, chars: m.refs.chars, dragons: m.refs.dragons, houses: m.refs.houses,
      text: why === "monster"
        ? (win.kind === "character" ? `${wn} killed ${ln} in single combat at ${m.place} ${strike}; the songs began that night.` : `${wn} killed ${ln}, who had stood alone against it at ${m.place}.`)
        : `${wn} killed ${ln} in single combat at ${m.place} ${strike}.` });
    if (win.kind === "character") state.characters[win.id].deeds.push(e.id);
    for (const f of [a, b]) if (f.kind === "creature") creaturesOf(state).list[f.id].deeds.push(e.id);
    // the victory tips the Moment the duel belonged to
    const link = m.data.link as number;
    if (link >= 0 && !(why === "monster" && win.kind === "character")) {
      const side = (win === a ? m.data.ls0 : m.data.ls1) as 0 | 1;
      tip(state, link, { side, god: -2, shift: 0.7, text: why === "monster" ? `With ${ln} dead, no one dared stand against ${wn}.` : `${wn}'s victory over ${ln} put heart into the ranks.` });
    }
    if (why === "throne") throneByCombat(state, m, win, lose);
  },
});

function throneByCombat(state: SimState, m: Moment, win: Fighter, lose: Fighter): void {
  const f = state.factions[m.data.faction as number];
  if (!f?.alive || win.kind !== "character") return;
  const c = state.characters[win.id];
  if (f.ruler === c.id) return;
  void lose;
  c.role = "ruler";
  f.ruler = c.id;
  if (c.house !== f.rulingHouse && c.house >= 0) {
    f.rulingHouse = c.house;
    f.dynasties.push({ house: c.house, from: state.year });
    emit(state, { type: "new_dynasty", imp: 3, tile: m.tile, chars: [c.id], houses: [c.house], factions: [f.id], text: `By right of combat, House ${state.houses[c.house].name} ruled ${f.name} now.` });
  }
}
