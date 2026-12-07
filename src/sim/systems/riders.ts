// Dragon Riders (§7, §6.6): egg theft, dead eggs in hearths, the forge-hatching discovery, bonding and
// bloodlines, re-bonding and feral dragons, captive breeding, riders at war, and Flight Leading /
// Weaponization of Burning Flights.
import { EGG_MUL, policyOf } from "../faction";
import { momentEmit, onMoment, openMoment } from "../moments";
import { townMagic } from "./magic";
import { emit, first, grim } from "../chronicle";
import { SPECIES, TECH_INDEX } from "../content";
import type { Rng } from "../rng";
import type { Character, Dragon, Faction, Settlement, SimState } from "../state";
import { CF, T } from "../state";
import { factionSettlements, settlementPop } from "../util";
import { registerAction } from "./actions";
import { killCharacter } from "./characters";
import { AGE, DRAGON_SPECIES, dragonLabel, killDragon, newDragon, raid, setFlightLeader, type FlightPlan } from "./dragons";
import { addRecord, READABLE } from "./knowledge";
import { atWar, transferSettlement } from "./politics";
import { flightStanceOf } from "./faith";
import { peopleMods } from "./peoples";

const RIDEABLE = 15;

const age = (state: SimState, d: Dragon) => state.year - d.born;
const charAge = (state: SimState, c: Character) => state.year - c.born;

export function knowsForge(state: SimState, f: Faction | undefined): boolean {
  if (!f) return false;
  return factionSettlements(state, f).some((s) => s.records.some((r) => r.kind === "CODEX" && r.subject === "FORGE_HATCHING" && r.integrity >= READABLE));
}

function hasForge(state: SimState, c: Character): boolean {
  const f = state.factions[c.faction];
  // Dark Elves tame beasts without a forge (§9.6)
  // a Fire mage's heat can hatch an egg with no forge at all (§21.2)
  return !!f?.tech.known[TECH_INDEX.IRON_WORKING] || !!f?.tech.known[TECH_INDEX.COPPER] && c.role === "smith" || peopleMods(state, f).beastTamer || c.element === "FIRE" || townMagic(state, state.settlements[c.settlement], "FIRE") >= 2;
}

function failures(state: SimState, culture: number): number {
  return ((state.ext.eggFailures as Record<number, number>) ?? {})[culture] ?? 0;
}

// ---- egg theft (§7.1) -----------------------------------------------------------------------
function nearbyEggVolcano(state: SimState, s: Settlement): number {
  const { grid } = state.world;
  let best = -1;
  let bestD = 7;
  for (const e of state.eggs) {
    if (e.volcano < 0) continue;
    const v = state.world.volcanoes[e.volcano];
    const d = grid.distance(s.tile, v.tile);
    if (d < bestD) {
      bestD = d;
      best = v.id;
    }
  }
  return best;
}

registerAction({
  id: "steal_egg",
  weight: (state, c, s) => {
    if (state.year % 3 !== c.id % 3) return 0; // cheap: only look every few years
    const bold = c.traits[T.COURAGE] * 0.6 + c.traits[T.CUNNING] * 0.8 + c.traits[T.ANIMAL] * 0.3;
    if (bold < 0.75 || c.role === "ruler") return 0;
    if (settlementPop(s) < 300 || state.eggs.some((e) => e.heldBy === s.id) || nearbyEggVolcano(state, s) < 0) return 0;
    const pol = policyOf(state, s.faction);
    return (bold - 0.7) * (c.role === "hunter" || c.role === "explorer" ? 0.5 : 0.12) * (pol ? EGG_MUL[pol.dragons] : 1);
  },
  run: (state, _rng, c, s) => {
    const vid = nearbyEggVolcano(state, s);
    if (vid < 0) return;
    const v = state.world.volcanoes[vid];
    const guards = v.residents.map((x) => state.dragons[x]).filter((d) => d.died < 0 && age(state, d) >= AGE.JUVENILE);
    const pSuccess = Math.min(0.85, 0.15 + c.traits[T.CUNNING] * 0.45 + c.traits[T.COURAGE] * 0.15 - guards.length * 0.05);
    const house = state.houses[c.house]?.name;
    // the climb waits for the turn of the year: a Decisive Moment (§34.3)
    openMoment(state, {
      kind: "egg_theft", imp: "first_egg_theft" in state.firsts ? 3 : 4, tile: v.tile, place: v.name,
      title: `${c.name} climbs ${v.name}`,
      stakes: `A dragon's egg for ${s.name}${guards.length ? `, under the eyes of ${guards.length} dragon${guards.length > 1 ? "s" : ""}` : ""}; failure is death.`,
      sides: [`${c.name}${house ? ` of House ${house}` : ""}`, guards.length ? `the dragons of ${v.name}` : `the mountain`],
      refs: { chars: [c.id], volcanoes: [vid], settlements: [s.id], dragons: guards.map((g) => g.id), houses: c.house >= 0 ? [c.house] : [], factions: [c.faction] },
      outcomes: [{ id: "stolen", p: pSuccess, side: 0 }, { id: "caught", p: 1 - pSuccess, side: 1 }],
      data: { thief: c.id, volcano: vid, town: s.id },
    });
  },
});

onMoment("egg_theft", {
  valid: (state, m) => {
    const c = state.characters[m.data.thief as number];
    const vid = m.data.volcano as number;
    return c?.died < 0 && !!state.settlements[m.data.town as number]?.alive && state.eggs.some((e) => e.volcano === vid);
  },
  resolve: (state, rng, m, outcome) => {
    const c = state.characters[m.data.thief as number];
    const s = state.settlements[m.data.town as number];
    const vid = m.data.volcano as number;
    const v = state.world.volcanoes[vid];
    const guards = v.residents.map((x) => state.dragons[x]).filter((d) => d.died < 0 && age(state, d) >= AGE.JUVENILE);
    const house = state.houses[c.house]?.name;
    const who = `${c.name}${house ? ` of House ${house}` : ""}`;
    if (outcome === "caught") {
      const g = guards.length ? rng.pick(guards) : null;
      killCharacter(state, c, g ? `burned by ${g.name || "a dragon"} while stealing an egg` : "fell in the caldera");
      if (g) {
        g.grudge[s.id] = state.year + 40;
        g.nextRaid = state.year + 1;
        g.hunger = 1;
      }
      momentEmit(state, m, { type: "egg_theft_failed", imp: 2, tile: v.tile, chars: [c.id], volcanoes: [vid], settlements: [s.id],
        text: `${who} climbed ${v.name} to steal a dragon's egg and ${g ? `was burned alive by ${dragonLabel(state, g)}` : "never came back"}.` });
      return;
    }
    const egg = state.eggs.find((e) => e.volcano === vid)!;
    egg.volcano = -1;
    egg.heldBy = s.id;
    (egg as typeof egg & { holder: number }).holder = c.id;
    (egg as typeof egg & { stolen: number }).stolen = state.year;
    const sp = DRAGON_SPECIES[egg.species].name;
    const base = { type: "egg_theft", imp: 2, tile: v.tile, chars: [c.id], volcanoes: [vid], settlements: [s.id],
      text: `${who} stole ${/^[AEIOU]/.test(sp) ? "an" : "a"} ${sp} egg from ${v.name} and carried it home to ${s.name}.` };
    if ("first_egg_theft" in state.firsts) momentEmit(state, m, base);
    else first(state, "first_egg_theft", { ...base, imp: 4, text: base.text + " No one had dared it before." });
    // the dragons notice
    for (const g of guards) g.grudge[s.id] = state.year + 30;
  },
});

// ---- stolen eggs: hearths kill them, forges hatch them (§7.1) ------------------------------------------
function stolenEggs(state: SimState, rng: Rng) {
  const keep = [];
  const fails = (state.ext.eggFailures as Record<number, number>) ?? (state.ext.eggFailures = {});
  for (const e of state.eggs) {
    if (e.heldBy < 0) {
      keep.push(e);
      continue;
    }
    const s = state.settlements[e.heldBy];
    const ex = e as typeof e & { holder: number; stolen: number };
    let holder = state.characters[ex.holder];
    if (!s?.alive) continue;
    if (!holder || holder.died >= 0) {
      // the egg passes to someone in the holder's House, or to the town's smith
      const cands = state.living.map((id) => state.characters[id]).filter((c) => c.settlement === s.id && charAge(state, c) >= 16);
      const heir = cands.find((c) => holder && c.house === holder.house) ?? cands.find((c) => c.role === "smith") ?? cands[0];
      if (!heir) continue;
      ex.holder = heir.id;
      holder = heir;
    }
    const f = state.factions[s.faction];
    const knows = knowsForge(state, f);
    const forge = hasForge(state, holder);
    if (forge) {
      const p = knows ? 0.5 + holder.traits[T.ANIMAL] * 0.4
        : 0.03 * (0.4 + holder.traits[T.CURIOSITY]) * (0.4 + holder.traits[T.ANIMAL]) * (failures(state, s.culture) / (failures(state, s.culture) + 10)) * (holder.role === "smith" ? 2 : 1) * peopleMods(state, state.factions[holder.faction]).forge;
      if (rng.chance(p * (s.buildings.includes("gw_forge_temple") ? 1.6 : 1))) {
        forgeHatch(state, rng, e.species, e.mother, holder, s, !knows);
        continue;
      }
    }
    // without the forge's heat the egg cools and dies in its hearth
    if (state.year - ex.stolen > rng.int(2, 6) && rng.chance(knows && forge ? 0.05 : 0.4)) {
      fails[s.culture] = (fails[s.culture] ?? 0) + 1;
      const where = rng.pick(["a hearth", "a bread oven", "a temple brazier", "a nest of warm ashes", "a bed of hot stones"]);
      emit(state, { type: "egg_died", imp: 2, tile: s.tile, chars: [holder.id], settlements: [s.id],
        text: `The ${DRAGON_SPECIES[e.species].name} egg kept by ${holder.name} in ${s.name} died in ${where}, as such eggs always had. It was the ${ordinal(fails[s.culture])} attempt the people remembered.` });
      continue;
    }
    keep.push(e);
  }
  state.eggs = keep;
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const DRAGON_NAMES = ["Pride", "Ember", "Vigil", "Cinder", "Sorrow", "Oath", "Hearthfire", "Grief", "Valour", "Thistle", "Morrow",
  "Ashling", "Kindle", "Tempest", "Dusk", "Brand", "Mercy", "Wrath", "Hope", "Clamour", "Lantern", "Scald", "Harrow", "Gleam"];

function forgeHatch(state: SimState, rng: Rng, species: Dragon["species"], mother: number, c: Character, s: Settlement, discovery: boolean) {
  const d = newDragon(state, rng, species, -1, state.year, mother);
  d.tile = s.tile;
  d.tamedAt = s.id;
  d.rider = c.id;
  d.name = rng.pick(DRAGON_NAMES);
  state.dragonStats.hatched++;
  state.dragonStats.hatchedBySpecies[species] = (state.dragonStats.hatchedBySpecies[species] ?? 0) + 1;
  bond(state, c, d);
  const h = state.houses[c.house];
  addRecord(state, s, { kind: "CODEX", subject: "FORGE_HATCHING" });
  const sp = DRAGON_SPECIES[species].name;
  const who = `${c.name}${h ? ` of House ${h.name}` : ""}`;
  if (discovery) {
    const fails = failures(state, s.culture);
    const base = { type: "forge_hatching", imp: 4, tile: s.tile, chars: [c.id], settlements: [s.id], houses: h ? [h.id] : [], dragons: [d.id], factions: [s.faction],
      text: `${who}, a ${c.role || "smith"} of ${s.name}, buried a stolen ${sp} egg in the coals of a forge, and it hatched. After ${fails} dead eggs, someone had found the secret. ${who.split(" ")[0]} named the hatchling ${d.name}.${h ? ` House ${h.name} became a rider bloodline.` : ""}` };
    if (!first(state, "first_forge_hatching", { ...base, imp: 5 })) emit(state, base);
  } else {
    emit(state, { type: "forge_hatching", imp: 2, tile: s.tile, chars: [c.id], settlements: [s.id], dragons: [d.id],
      text: `${/^[AEIOU]/.test(sp) ? "An" : "A"} ${sp} egg hatched in the forges of ${s.name}; ${who} named it ${d.name}.` });
  }
}

export function bond(state: SimState, c: Character, d: Dragon) {
  c.dragon = d.id;
  d.rider = c.id;
  c.flags |= CF.RIDER;
  c.role = c.role === "ruler" ? "ruler" : "rider";
  const h = state.houses[c.house];
  if (h) h.isBloodline = true;
}

// ---- bonds over generations (§7.2) --------------------------------------------------------------------
function bonds(state: SimState, rng: Rng) {
  let riders = 0;
  for (const id of state.livingDragons) {
    const d = state.dragons[id];
    if (d.died >= 0 || d.tamedAt < 0) continue;
    const r = state.characters[d.rider];
    const home = state.settlements[d.tamedAt];
    if (r && r.died < 0) {
      d.tile = state.settlements[r.settlement]?.tile ?? d.tile;
      if (age(state, d) >= RIDEABLE) riders++;
      continue;
    }
    // the rider is gone: a descendant may take the bond
    const kin: Character[] = [];
    if (r) {
      const queue = [...r.children];
      for (let k = 0; k < queue.length && k < 60; k++) {
        const c = state.characters[queue[k]];
        if (!c) continue;
        if (c.died < 0 && charAge(state, c) >= 12 && c.dragon < 0) kin.push(c);
        queue.push(...c.children);
      }
      for (const lid of state.living) {
        const c = state.characters[lid];
        if (c.house === r.house && c.dragon < 0 && charAge(state, c) >= 12 && !kin.includes(c)) kin.push(c);
      }
    }
    kin.sort((a, b) => b.traits[T.ANIMAL] - a.traits[T.ANIMAL]);
    let bonded = false;
    for (const c of kin.slice(0, 3)) {
      if (rng.chance(0.25 + c.traits[T.ANIMAL] * 0.6)) {
        bond(state, c, d);
        const n = ((d as Dragon & { riders?: number }).riders = ((d as Dragon & { riders?: number }).riders ?? 1) + 1);
        emit(state, { type: "rebond", imp: n >= 5 ? 3 : 2, tile: d.tile, chars: [c.id], dragons: [d.id], houses: [c.house],
          text: `${d.name} accepted ${c.name} of House ${state.houses[c.house]?.name ?? "?"}${r ? `, ${relation(state, r, c)}` : ""}, as its rider: its ${ordinal(n)}.` });
        bonded = true;
        break;
      }
    }
    if (bonded) continue;
    // no heir it will accept: the dragon goes feral (§7.2)
    d.tamedAt = -1;
    d.rider = -1;
    d.lair = -1;
    if (home?.alive) {
      d.grudge[home.id] = state.year + 20;
      if (age(state, d) >= AGE.JUVENILE) raid(state, rng, d, home, "vengeance");
    }
    emit(state, { type: "feral", imp: 3, tile: d.tile, dragons: [d.id], settlements: home ? [home.id] : [],
      text: `With no one left that it would carry, ${d.name} went feral${home ? ` and turned on ${home.name} before flying off to find a mountain` : ""}.` });
  }
  state.ext.ridersAlive = riders;
  const rc: Record<number, number> = {};
  const rpow: Record<number, number> = {};
  for (const f of state.factions) {
    if (!f.alive) continue;
    const rp = riderPower(state, f);
    if (rp.dragons.length) {
      rc[f.id] = rp.dragons.length;
      rpow[f.id] = rp.power;
    }
  }
  state.ext.riderCount = rc;
  state.ext.riderPower = rpow;
  // captive breeding: tame pairs breed rarely, and only with a Great Forge or a lair nearby
  for (const f of state.factions) {
    if (!f.alive || state.year % 5 !== 0) continue;
    const tame = state.livingDragons.map((x) => state.dragons[x]).filter((d) => d.died < 0 && d.tamedAt >= 0 && state.settlements[d.tamedAt]?.faction === f.id && age(state, d) >= 120);
    const fem = tame.filter((d) => d.sex === 0);
    if (!fem.length || !tame.some((d) => d.sex === 1)) continue;
    const forge = !!f.tech.known[TECH_INDEX.GREAT_FORGE];
    for (const m of fem) {
      if (!rng.chance(forge ? 0.03 : 0.012)) continue;
      const s = state.settlements[m.tamedAt];
      const holder = state.characters[m.rider];
      if (!s?.alive || !holder || holder.died >= 0) continue;
      const kin = state.living.map((x) => state.characters[x]).filter((c) => c.house === holder.house && c.dragon < 0 && charAge(state, c) >= 12);
      if (!kin.length) continue;
      const c = kin.sort((a, b) => b.traits[T.ANIMAL] - a.traits[T.ANIMAL])[0];
      forgeHatch(state, rng, m.species, m.id, c, s, false);
    }
  }
}

function relation(state: SimState, a: Character, b: Character): string {
  if (b.father === a.id || b.mother === a.id) return `${a.name}'s ${b.sex === 0 ? "daughter" : "son"}`;
  const p = state.characters[b.father] ?? state.characters[b.mother];
  if (p && (p.father === a.id || p.mother === a.id)) return `${a.name}'s grand${b.sex === 0 ? "daughter" : "son"}`;
  return `of ${a.name}'s blood`;
}

// ---- riders at war (§11.3) ------------------------------------------------------------------------------
export function riderPower(state: SimState, f: Faction): { power: number; dragons: Dragon[] } {
  const dragons: Dragon[] = [];
  let power = 0;
  for (const id of state.livingDragons) {
    const d = state.dragons[id];
    if (d.died >= 0 || d.tamedAt < 0 || age(state, d) < RIDEABLE) continue;
    const r = state.characters[d.rider];
    if (!r || r.died >= 0 || r.faction !== f.id) continue;
    dragons.push(d);
    const a = age(state, d);
    power += (a < AGE.YOUNG ? 0.5 : a < AGE.ADULT ? 1 : 1.5) * (0.6 + r.traits[T.COURAGE] * 0.4);
  }
  return { power, dragons };
}

/** Called once a year per war: aerial battle, then riders burn the enemy (§6.6, §11.3). */
function riderWar(state: SimState, rng: Rng) {
  const wars = ((state.ext.wars as { a: number; b: number; end: number; deaths: number; name: string }[]) ?? []).filter((w) => w.end < 0);
  for (const w of wars) {
    const A = state.factions[w.a], B = state.factions[w.b];
    if (!A?.alive || !B?.alive) continue;
    const ra = riderPower(state, A), rb = riderPower(state, B);
    if (!ra.dragons.length && !rb.dragons.length) continue;
    if (!rng.chance(0.3)) continue;
    if (ra.dragons.length && rb.dragons.length) aerialBattle(state, rng, A, B, ra, rb, w.name);
    for (const [att, def, rp] of [[A, B, ra], [B, A, rb]] as const) {
      const alive = rp.dragons.filter((d) => d.died < 0);
      if (!alive.length) continue;
      const towns = factionSettlements(state, def);
      if (!towns.length) continue;
      const t = rng.weighted(towns, towns.map((s) => Math.sqrt(settlementPop(s))));
      const dead = Math.round(Math.min(settlementPop(t) * 0.15, alive.length * rng.range(30, 150)));
      const lost = t.pops.reduce((a, g) => a + g.count, 0);
      for (const g of t.pops) g.count = Math.max(0, g.count - dead * (g.count / Math.max(1, lost)));
      t.burned++;
      w.deaths += dead;
      // guns can bring riders down
      const guns = def.tech.known[TECH_INDEX.FIREARMS] ? 0.12 : def.tech.known[TECH_INDEX.CANNON] ? 0.06 : def.tech.known[TECH_INDEX.BALLISTA] ? 0.03 : 0.01;
      let downed = "";
      for (const d of alive) {
        if (!rng.chance(guns)) continue;
        const r = state.characters[d.rider];
        killDragon(state, d, `shot down over ${t.name}`, def.id);
        if (r) killCharacter(state, r, `shot down with ${d.name} over ${t.name}`);
        downed = ` ${def.name} brought down ${d.name}${r ? ` and its rider ${r.name}` : ""}.`;
        if (def.tech.known[TECH_INDEX.FIREARMS]) {
          first(state, "first_rider_shot", { type: "rider_shot", imp: 5, tile: t.tile, dragons: [d.id], chars: r ? [r.id] : [], factions: [def.id, att.id],
            text: `Musket fire over ${t.name} killed ${r ? r.name : "a rider"} and ${d.name}: the first ridden dragon ever shot down by firearms. Nothing in the sky was safe any more.` });
        }
        break;
      }
      emit(state, { type: "rider_attack", imp: dead > 1000 ? 4 : 3, tile: t.tile, factions: [att.id, def.id], settlements: [t.id], deaths: dead, dragons: alive.slice(0, 6).map((d) => d.id),
        text: `${alive.length} dragon rider${alive.length > 1 ? "s" : ""} of ${att.name} burned ${t.name}; ${grim(state, `${dead.toLocaleString()} died in the fire`, "there were many dead")}.${downed}` });
      // a city with no answer to the sky may simply surrender
      if (!def.tech.known[TECH_INDEX.BALLISTA] && rng.chance(0.15) && t.id !== def.capital) {
        transferSettlement(state, t, att.id);
        emit(state, { type: "surrender", imp: 3, tile: t.tile, factions: [att.id, def.id], settlements: [t.id], text: `${t.name} opened its gates to ${att.name} rather than burn again.` });
      }
    }
  }
}

function aerialBattle(state: SimState, rng: Rng, A: Faction, B: Faction, ra: ReturnType<typeof riderPower>, rb: ReturnType<typeof riderPower>, war: string): Faction {
  const pa = ra.power / (ra.power + rb.power);
  const winner = rng.chance(pa) ? A : B;
  const loserSide = winner === A ? rb : ra;
  const winnerSide = winner === A ? ra : rb;
  const deadNames: string[] = [];
  for (const d of loserSide.dragons) {
    if (!rng.chance(0.35)) continue;
    const r = state.characters[d.rider];
    killDragon(state, d, `killed in the sky over the ${war}`, winner.id);
    if (r) killCharacter(state, r, `fell with ${d.name} in an aerial battle`);
    deadNames.push(d.name);
  }
  for (const d of winnerSide.dragons) {
    if (!rng.chance(0.1)) continue;
    const r = state.characters[d.rider];
    killDragon(state, d, `killed in the sky over the ${war}`, winner === A ? B.id : A.id);
    if (r) killCharacter(state, r, `fell with ${d.name} in an aerial battle`);
    deadNames.push(d.name);
  }
  const base = { type: "aerial_battle", imp: deadNames.length >= 3 ? 4 : 3, tile: state.settlements[(winner === A ? B : A).capital]?.tile ?? -1, factions: [A.id, B.id],
    text: `Dragon riders of ${A.name} and ${B.name} met in the sky during the ${war}. ${winner.name} won the air${deadNames.length ? `; ${deadNames.join(", ")} fell burning` : ""}.` };
  if (!first(state, "first_aerial_battle", { ...base, imp: 5, text: base.text + " It was the first battle ever fought between dragons and riders." })) emit(state, base);
  return winner;
}

// ---- Flight Leading & Weaponization (§6.6) ----------------------------------------------------------------
function knowsCalendar(state: SimState, f: Faction, chainId: number): boolean {
  return factionSettlements(state, f).some((s) => s.records.some((r) => r.kind === "CALENDAR" && r.subject === String(chainId) && r.integrity >= READABLE));
}

setFlightLeader((state, rng, chainId, flyers): FlightPlan | null => {
  const species = new Set(flyers.map((d) => d.species));
  const claimants: { f: Faction; power: number; riders: Dragon[] }[] = [];
  for (const f of state.factions) {
    if (!f.alive || flightStanceOf(state, f) === "SACRILEGE" || !knowsCalendar(state, f, chainId)) continue;
    const rp = riderPower(state, f);
    // a rider of the same kind, or a bold enough rider of any kind
    const able = rp.dragons.filter((d) => {
      const r = state.characters[d.rider];
      return species.has(d.species) || (r && r.traits[T.LEADERSHIP] + r.traits[T.COURAGE] > 1.3);
    });
    if (able.length) claimants.push({ f, power: rp.power, riders: able });
  }
  if (!claimants.length) return null;
  let lead = claimants[0];
  if (claimants.length > 1) {
    // a contest in the sky before the flight
    claimants.sort((a, b) => b.power - a.power);
    lead = claimants[0];
    const other = claimants[1];
    aerialBattle(state, rng, lead.f, other.f, riderPower(state, lead.f), riderPower(state, other.f), `contest for the flight`);
    if (lead.riders.every((d) => d.died >= 0)) lead = other;
  }
  if (lead.riders.every((d) => d.died >= 0)) return null;
  const f = lead.f;
  const rider = state.characters[lead.riders.find((d) => d.died < 0)!.rider];
  const ruler = state.characters[f.ruler];
  // the Tilda Vain move: aim the flight at an enemy (§6.6)
  const divine = flightStanceOf(state, f) === "DIVINE_RIGHT";
  // a monstrous choice, not a routine one: each ruler decides, and a realm that has done it waits a generation
  const cool = (state.ext.weaponCooldown as Record<number, number>) ?? (state.ext.weaponCooldown = {});
  // a player's realm: never, the ruler's own choice, or on the player's order (Faction Mode)
  const fp = policyOf(state, f.id)?.flights;
  const willing = fp === "forbid" ? false : fp === "order" ? !!ruler && (cool[f.id] ?? -1) <= state.year :
    ruler && ruler.traits[T.AMBITION] > (divine ? 0.45 : 0.55) && ruler.traits[T.EMPATHY] < (divine ? 0.55 : 0.45) &&
    (cool[f.id] ?? -1) <= state.year && rng.chance(divine ? 0.3 : 0.15);
  if (ruler && willing) {
    const enemies = state.factions.filter((g) => g.alive && atWar(state, f.id, g.id));
    const { grid } = state.world;
    const chain = state.world.chains[chainId];
    const pathTiles = chain.flight.tiles;
    let targets: Settlement[] = [];
    for (const g of enemies) {
      for (const s of factionSettlements(state, g)) {
        let near = Infinity;
        for (const t of pathTiles) near = Math.min(near, grid.distance(t, s.tile));
        if (near <= 8) targets.push(s);
      }
    }
    targets = targets.sort((a, b) => settlementPop(b) - settlementPop(a)).slice(0, 4);
    if (targets.length) {
      cool[f.id] = state.year + rng.int(40, 120);
      return { leader: f.id, rider: rider?.id ?? -1, spare: new Set(factionSettlements(state, f).map((s) => s.id)), targets: targets.map((s) => s.id), weaponized: true, ruler: ruler.id };
    }
  }
  return { leader: f.id, rider: rider?.id ?? -1, spare: new Set(factionSettlements(state, f).map((s) => s.id)), targets: [], weaponized: false, ruler: ruler?.id ?? -1 };
});

// ---- the system --------------------------------------------------------------------------------------------
export function ridersStep(state: SimState, rng: Rng): void {
  stolenEggs(state, rng);
  bonds(state, rng);
  riderWar(state, rng);
}

export { SPECIES };
