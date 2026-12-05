// Legendary elder dragons acting on their personalities (§28), beyond what raids already do:
// - Territorial elders fight every rival nearby and claim the neighbouring mountains as their range.
// - Curious elders, late in life, may let a person bold and gentle enough with beasts climb on their back.
// - Greedy elders' hoards draw treasure-hunters, some of whom never come back (and some do, rich).
// (Wrathful grudges, Patient raiding and Greedy targeting live in dragons.ts.)
import { emit, first } from "../chronicle";
import type { Rng } from "../rng";
import type { Dragon, SimState } from "../state";
import { T } from "../state";
import { AGE, adultsAt, dragonLabel, killDragon, leaveLair, settlementsNear, WANDERING } from "./dragons";
import { bond } from "./riders";

const age = (state: SimState, d: Dragon) => state.year - d.born;

/** Every 5 years. */
export function eldersStep(state: SimState, rng: Rng): void {
  const { world } = state;
  for (const id of [...state.livingDragons]) {
    const d = state.dragons[id];
    if (d.died >= 0 || !d.legendary || d.tamedAt >= 0) continue;
    if (d.personality === "Territorial" && d.lair >= 0 && rng.chance(0.12)) territorial(state, rng, d);
    else if (d.personality === "Curious" && age(state, d) >= AGE.ELDER && rng.chance(0.015)) curious(state, rng, d);
    else if (d.personality === "Greedy" && d.lair >= 0 && world.volcanoes[d.lair].hoard > 20 && rng.chance(0.08)) treasureHunters(state, rng, d);
  }
}

function territorial(state: SimState, rng: Rng, d: Dragon): void {
  const { world } = state;
  const home = world.volcanoes[d.lair];
  const near = world.volcanoes.filter((v) => v.id !== d.lair && v.state !== "EXTINCT" && world.grid.distance(v.tile, home.tile) <= 8 && adultsAt(state, v.id).some((x) => x.tamedAt < 0));
  if (!near.length) return;
  const v = rng.pick(near);
  const rivals = adultsAt(state, v.id).filter((x) => x.id !== d.id && x.tamedAt < 0);
  if (!rivals.length) return;
  const rival = rivals.reduce((a, b) => (age(state, b) > age(state, a) ? b : a));
  const might = (x: Dragon) => Math.min(age(state, x), 900) / 900 + (x.legendary ? 0.5 : 0) - x.wounds * 0.15 + rng.next() * 0.5;
  const wins = might(d) + 0.2 > might(rival);
  const loser = wins ? rival : d;
  const winner = wins ? d : rival;
  let text: string;
  if (rng.chance(0.3)) {
    killDragon(state, loser, `a fight with ${winner.name || "a rival"} over ${v.name}`);
    text = wins
      ? `${dragonLabel(state, d)} flew to ${v.name}, which it had come to count as its own, and killed ${dragonLabel(state, rival)} there.`
      : `${dragonLabel(state, d)} came to drive ${dragonLabel(state, rival)} from ${v.name}, and died in the attempt.`;
  } else {
    loser.wounds++;
    if (wins) {
      leaveLair(state, rival);
      rival.lair = WANDERING;
      text = `${dragonLabel(state, d)} drove ${dragonLabel(state, rival)} from ${v.name}; for years after, no dragon nested there without its leave.`;
      const claims = ((state.ext.dragonClaims as Record<number, number[]>) ??= {});
      const mine = (claims[d.id] ??= []);
      if (!mine.includes(v.id)) mine.push(v.id);
    } else {
      text = `${dragonLabel(state, d)} challenged ${dragonLabel(state, rival)} for ${v.name} and was beaten off, wounded.`;
    }
  }
  emit(state, { type: "dragon_fight", imp: 3, tile: v.tile, dragons: [d.id, rival.id], volcanoes: [v.id, home.id], text });
}

function curious(state: SimState, _rng: Rng, d: Dragon): void {
  const towns = settlementsNear(state, d.tile, 4);
  if (!towns.length) return;
  const ids = new Set(towns.map((s) => s.id));
  const cands = state.living.map((x) => state.characters[x]).filter((c) => ids.has(c.settlement) && c.dragon < 0 && state.year - c.born >= 16 && state.year - c.born <= 50 && c.traits[T.ANIMAL] >= 0.7 && c.traits[T.COURAGE] >= 0.5);
  if (!cands.length) return;
  const c = cands.reduce((a, b) => (b.traits[T.ANIMAL] + b.traits[T.COURAGE] > a.traits[T.ANIMAL] + a.traits[T.COURAGE] ? b : a));
  const s = state.settlements[c.settlement];
  leaveLair(state, d);
  d.lair = -1;
  d.tile = s.tile;
  d.tamedAt = s.id;
  bond(state, c, d);
  const firstOne = first(state, "elder_rider", {
    type: "elder_rider", imp: 5, tile: s.tile, dragons: [d.id], chars: [c.id], settlements: [s.id], factions: [s.faction],
    text: `${c.name} of ${s.name} walked up the mountain alone and stood before ${dragonLabel(state, d)}, ${age(state, d)} years old. The dragon looked at the small creature a long time, and lowered its head. No one had ever ridden a wild elder before.`,
  });
  if (!firstOne) {
    emit(state, {
      type: "elder_rider", imp: 4, tile: s.tile, dragons: [d.id], chars: [c.id], settlements: [s.id], factions: [s.faction],
      text: `${dragonLabel(state, d)}, old and curious, let ${c.name} of ${s.name} climb onto its back, and carried them from then on.`,
    });
  }
}

function treasureHunters(state: SimState, rng: Rng, d: Dragon): void {
  const v = state.world.volcanoes[d.lair];
  const towns = settlementsNear(state, v.tile, 6);
  if (!towns.length) return;
  const s = rng.pick(towns);
  if (rng.chance(0.15)) {
    const take = v.hoard * rng.range(0.05, 0.2);
    v.hoard -= take;
    s.wealth += take;
    emit(state, { type: "hoard_robbed", imp: 3, tile: v.tile, dragons: [d.id], settlements: [s.id],
      text: `Treasure-hunters from ${s.name} crept into ${v.name} while ${dragonLabel(state, d)} slept, and came home rich. The dragon counted its hoard and knew.` });
    d.grudge[s.id] = state.year + 200;
  } else if (rng.chance(0.3)) {
    emit(state, { type: "hoard_hunters", imp: 2, tile: v.tile, dragons: [d.id], settlements: [s.id],
      text: `A band of treasure-hunters from ${s.name} went up ${v.name} after the hoard of ${dragonLabel(state, d)}. None came back.` });
  }
}
