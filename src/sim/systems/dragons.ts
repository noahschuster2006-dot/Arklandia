// Dragons and volcanoes (§5, §6, §20 F8/F9, §28): lifecycle, breeding, hunger and provocation raids,
// Burning Flights, the Dragon Calendar, eruptions and supervolcanoes, succession and wanderers.
import { policyOf } from "../faction";
import { momentEmit, onMoment, openMoment, resolving } from "../moments";
import { openDuel } from "./duels";
import { eggsAddled, isSpared } from "../god";
import { townMagic, type ElementId } from "./magic";
import dragonData from "../../data/dragons.json";
import { emit, first, grim, type EmitInput } from "../chronicle";
import { CLIMATE } from "./climate";
import type { Rng } from "../rng";
import type { Dragon, DragonSpeciesId, Settlement, SimState } from "../state";
import { T } from "../state";
import { Biome } from "../types";
import { settlementPop, techSum } from "../util";
import { TECH_INDEX } from "../content";
import { addRecord, READABLE } from "./knowledge";
import { abandonSettlement } from "./settlements";
import { dragonStanceOf } from "./faith";
import { peopleMods } from "./peoples";

export interface DragonSpecies {
  id: DragonSpeciesId;
  name: string;
  climate: string;
  color: string;
  element: string;
  raidEvery: [number, number];
  strength: number;
  rangeMod: number;
  herdBias: number;
  burnChance: number;
  plague: number;
  desert: number;
  regen: number;
  sea: number;
  lifespan: number;
  cunning: number;
  epithets: string[];
}

export const DRAGON_SPECIES: Record<DragonSpeciesId, DragonSpecies> = Object.fromEntries(
  (dragonData.species as unknown as DragonSpecies[]).map((s) => [s.id, s]),
) as Record<DragonSpeciesId, DragonSpecies>;
export const SPECIES_BY_CLIMATE: Record<string, DragonSpeciesId> = Object.fromEntries(
  Object.values(DRAGON_SPECIES).map((s) => [s.climate, s.id]),
);

export const AGE = { JUVENILE: 20, YOUNG: 80, ADULT: 200, ELDER: 600 };
export type Stage = "Hatchling" | "Juvenile" | "Young adult" | "Adult" | "Elder";
export function stageOf(d: Dragon, year: number): Stage {
  const a = year - d.born;
  return a < AGE.JUVENILE ? "Hatchling" : a < AGE.YOUNG ? "Juvenile" : a < AGE.ADULT ? "Young adult" : a < AGE.ELDER ? "Adult" : "Elder";
}

const NON_VOLCANIC = -2;
export const WANDERING = -1;

// ---- names -------------------------------------------------------------------------
const ON = ["V", "Th", "Kr", "S", "Z", "Gh", "Ar", "Or", "Y", "Xa", "Dr", "Sk", "M", "N", "Ul", "Ith", "R", "Bal", "Hr", "Ae"];
const MID = ["ae", "y", "o", "ra", "ith", "u", "ae", "e", "ora", "i", "aa", "yr"];
const END = ["x", "th", "ss", "rn", "gon", "ra", "mir", "drax", "zul", "nyx", "vel", "rath", "keth", "a", "orr"];
function dragonName(rng: Rng): string {
  return rng.pick(ON) + rng.pick(MID) + (rng.chance(0.35) ? rng.pick(["l", "r", "z", "k", "v"]) + rng.pick(MID) : "") + rng.pick(END);
}

export function dragonLabel(_state: SimState, d: Dragon): string {
  const sp = DRAGON_SPECIES[d.species].name;
  if (!d.name) return `a ${sp}`;
  return d.epithet ? `${d.name} ${d.epithet}` : `${d.name} the ${sp}`;
}

// ---- helpers -------------------------------------------------------------------------
const age = (state: SimState, d: Dragon) => state.year - d.born;
const isAdult = (state: SimState, d: Dragon) => age(state, d) >= AGE.YOUNG;

export function adultsAt(state: SimState, v: number): Dragon[] {
  return state.world.volcanoes[v].residents.map((id) => state.dragons[id]).filter((d) => d.died < 0 && isAdult(state, d));
}

export function newDragon(state: SimState, rng: Rng, species: DragonSpeciesId, lair: number, born: number, mother = -1): Dragon {
  const vol = state.world.volcanoes[lair];
  const d: Dragon = {
    id: state.dragons.length, name: "", epithet: "", species, sex: rng.chance(0.5) ? 0 : 1, born, died: -1, deathCause: "",
    killedBy: -1, mother, lair, tile: vol ? vol.tile : -1, hunger: rng.next(), nextRaid: state.year + rng.int(1, 8),
    kills: 0, raids: 0, wounds: 0, avoid: {}, grudge: {}, legendary: false, personality: "", rider: -1, tamedAt: -1,
  };
  if (born <= state.year - AGE.YOUNG) d.name = dragonName(rng);
  state.dragons.push(d);
  state.livingDragons.push(d.id);
  if (vol) vol.residents.push(d.id);
  return d;
}

export function leaveLair(state: SimState, d: Dragon) {
  if (d.lair >= 0) {
    const v = state.world.volcanoes[d.lair];
    v.residents = v.residents.filter((x) => x !== d.id);
  }
}

export function killDragon(state: SimState, d: Dragon, cause: string, byFaction = -1): void {
  if (d.died >= 0) return;
  d.died = state.year;
  d.deathCause = cause;
  d.killedBy = byFaction;
  leaveLair(state, d);
  state.ext.dragonsDirty = true;
  if (byFaction >= 0) {
    state.dragonStats.killed++;
    state.dragonStats.killedBySpecies[d.species] = (state.dragonStats.killedBySpecies[d.species] ?? 0) + 1;
    const f = state.factions[byFaction];
    if (f) {
      f.dragonScale += isAdult(state, d) ? 3 : 1;
      f.dragonBone += isAdult(state, d) ? 2 : 1;
    }
  }
  // the last of a species?
  if (!state.livingDragons.some((id) => id !== d.id && state.dragons[id].died < 0 && state.dragons[id].species === d.species)) {
    const anyEgg = state.eggs.some((e) => e.species === d.species);
    if (!anyEgg) {
      first(state, `last_${d.species}`, {
        type: "species_extinct", imp: 5, tile: d.tile,
        text: `${dragonLabel(state, d)} died (${cause}): the last ${DRAGON_SPECIES[d.species].name} in the world. The species is gone.`,
        dragons: [d.id], factions: byFaction >= 0 ? [byFaction] : [],
      });
    }
  }
}

export function settlementsNear(state: SimState, tile: number, radius: number): Settlement[] {
  const out: Settlement[] = [];
  for (const t of state.world.grid.within(tile, radius)) {
    const sid = state.tileSettlement[t];
    if (sid >= 0 && state.settlements[sid].alive) out.push(state.settlements[sid]);
  }
  return out;
}

export function huntRadius(state: SimState, d: Dragon): number {
  const a = age(state, d);
  const base = a < AGE.YOUNG ? 1 : a < AGE.ADULT ? 2 : a < AGE.ELDER ? 3 : 4;
  return Math.max(1, base + DRAGON_SPECIES[d.species].rangeMod + (d.personality === "Wrathful" ? 1 : 0));
}

function stageStrength(state: SimState, d: Dragon): number {
  const a = age(state, d);
  const s = a < AGE.JUVENILE ? 0.1 : a < AGE.YOUNG ? 0.35 : a < AGE.ADULT ? 0.8 : a < AGE.ELDER ? 1 : 1.25;
  return s * DRAGON_SPECIES[d.species].strength * (d.legendary ? 1.3 : 1);
}

/** Remove people from a settlement in proportion to its groups. Returns deaths. */
export function killPeople(s: Settlement, n: number): number {
  const total = settlementPop(s);
  if (total <= 0) return 0;
  const frac = Math.min(1, n / total);
  let dead = 0;
  for (const g of s.pops) {
    const k = g.count * frac;
    g.count -= k;
    dead += k;
  }
  return Math.round(dead);
}

function pressureMap(state: SimState): Record<number, number> {
  return (state.ext.dragonPressure as Record<number, number>) ?? (state.ext.dragonPressure = {});
}

function defenseOf(state: SimState, s: Settlement): number {
  const f = state.factions[s.faction];
  const riders = ((state.ext.riderCount as Record<number, number>) ?? {})[s.faction] ?? 0;
  // zealots who hold that dragons must die fight harder; worshippers will not raise a hand (§12.1)
  const stance = dragonStanceOf(state, f);
  const faith = stance === "SLAY" ? 0.15 : stance === "WORSHIP" ? -0.1 : 0;
  return Math.max(0, (f ? techSum(f, "dragonDefense") : 0) + s.walls * 0.15 + Math.min(1, riders * 0.25) + peopleMods(state, f).dragonDefense + faith);
}

function burnRecords(rng: Rng, s: Settlement, chance: number) {
  for (const r of s.records) if (rng.chance(chance)) r.integrity *= rng.range(0.2, 0.7);
}

// ---- init -----------------------------------------------------------------------------
export function initDragons(state: SimState, rng: Rng): void {
  const abundance = state.setup.dragonAbundance;
  for (const v of state.world.volcanoes) {
    v.residents = [];
    if (v.state === "EXTINCT") continue;
    const species = SPECIES_BY_CLIMATE[v.climate];
    if (!species) continue;
    let adults = v.state === "DORMANT" ? rng.int(0, Math.max(1, v.sizeTier - 1)) : rng.int(Math.min(2, v.sizeTier), v.sizeTier);
    adults = Math.max(0, Math.round(adults * abundance));
    for (let k = 0; k < adults; k++) {
      const d = newDragon(state, rng, species, v.id, state.year - Math.round(AGE.YOUNG + rng.next() ** 1.6 * 820));
      if (k === 1) d.sex = (1 - state.dragons[v.residents[0]].sex) as 0 | 1;
    }
    const young = rng.int(0, 2);
    for (let k = 0; k < young; k++) newDragon(state, rng, species, v.id, state.year - rng.int(0, AGE.YOUNG - 1));
    if (adults >= 2 && rng.chance(0.4)) layClutch(state, rng, v.id, v.residents[0]);
  }
  for (const d of state.dragons) if (age(state, d) >= 800) makeLegendary(state, rng, d, true);
  state.ext.dragonsAlive = state.livingDragons.length;
}

function layClutch(state: SimState, rng: Rng, volcano: number, mother: number) {
  const d = state.dragons[mother];
  const n = d.species === "SUN_DRAGON" ? 1 : rng.int(1, 3);
  for (let k = 0; k < n; k++) {
    state.eggs.push({
      id: state.nextId.egg++, species: d.species, mother, volcano, heldBy: -1, laid: state.year,
      hatchAt: state.year + rng.int(5, 15),
    });
  }
}

const PERSONALITIES = ["Greedy", "Wrathful", "Patient", "Curious", "Territorial"];
function makeLegendary(state: SimState, rng: Rng, d: Dragon, quiet = false) {
  if (d.legendary) return;
  d.legendary = true;
  if (!d.name) d.name = dragonName(rng);
  d.epithet = rng.pick(DRAGON_SPECIES[d.species].epithets);
  d.personality = d.species === "SUN_DRAGON" && rng.chance(0.5) ? "Patient" : rng.pick(PERSONALITIES);
  if (quiet) return;
  const where = d.lair >= 0 ? `of ${state.world.volcanoes[d.lair].name}` : "the wanderer";
  emit(state, {
    type: "dragon_legendary", imp: d.kills >= 500 ? 4 : 3, tile: d.tile, dragons: [d.id],
    text: d.kills > 0
      ? `${d.name}, ${DRAGON_SPECIES[d.species].name} ${where}, had lived ${age(state, d)} years and killed ${d.kills.toLocaleString()} people. Now they called it ${d.name} ${d.epithet}.`
      : `${d.name}, ${DRAGON_SPECIES[d.species].name} ${where}, had lived ${age(state, d)} years. Those who knew of it called it ${d.name} ${d.epithet}.`,
  });
}

// ---- volcanoes, eruptions, supervolcanoes (§5) ----------------------------------------------
export function volcanoStep(state: SimState, rng: Rng): void {
  const { world } = state;
  const dark = (state.ext.darkYears as number) ?? 0;
  if (dark > 0) state.ext.darkYears = dark - 1;
  // scorch fades
  const sc = world.tiles.scorch;
  if (state.year % 5 === 0) for (let i = 0; i < sc.length; i++) if (sc[i] > 0) sc[i] = Math.max(0, sc[i] * 0.85 - 0.005);
  // post-eruption fertility expires
  const fert = (state.ext.fertility as { tile: number; until: number; mul: number }[]) ?? [];
  if (fert.length && state.year % 10 === 0) {
    const baseK = state.ext.baseK as Float32Array | undefined;
    state.ext.fertility = fert.filter((e) => {
      if (e.until > state.year) return true;
      if (baseK) baseK[e.tile] /= e.mul;
      return false;
    });
  }

  for (const v of world.volcanoes) {
    if (v.state === "ERUPTING") v.state = "ACTIVE";
    const target = v.state === "ACTIVE" ? 0.75 : v.state === "DORMANT" ? 0.3 : 0;
    v.heat += (target - v.heat) * 0.02;
    if (v.state === "ACTIVE") {
      if (rng.chance((1 / 275) * ((state.ext.eruptionMul as number) ?? 1))) erupt(state, rng, v.id);
      else if (rng.chance(1 / 4000)) {
        v.state = "DORMANT";
        emit(state, { type: "volcano_dormant", imp: 2, tile: v.tile, volcanoes: [v.id], text: `${v.name} fell quiet and began to cool.` });
      }
    } else if (v.state === "DORMANT") {
      if (rng.chance(1 / 1000)) {
        v.state = "ACTIVE";
        v.heat = Math.max(v.heat, 0.5);
        emit(state, { type: "volcano_wakes", imp: 3, tile: v.tile, volcanoes: [v.id], text: `${v.name} woke after a long sleep. Its fires drew dragons looking for a home.` });
      } else if (rng.chance(1 / 8000)) v.state = "EXTINCT";
    } else if (rng.chance(1 / 20000)) v.state = "DORMANT";
  }

  // Supervolcano (§5.3): about once per 3,000 years.
  if (rng.chance(1 / 3000)) {
    const cands = world.volcanoes.filter((v) => v.state === "ACTIVE" && v.sizeTier >= 3);
    if (cands.length) supervolcano(state, rng, rng.pick(cands).id);
  }
}

export function erupt(state: SimState, rng: Rng, vid: number): void {
  const { world } = state;
  const v = world.volcanoes[vid];
  v.state = "ERUPTING";
  v.heat = 1;
  state.dragonStats.eruptions++;
  let dead = 0;
  const hit: number[] = [];
  for (const s of settlementsNear(state, v.tile, 1)) {
    const frac = rng.range(0.3, 0.9);
    dead += killPeople(s, settlementPop(s) * frac);
    s.burned++;
    burnRecords(rng, s, 0.5);
    hit.push(s.id);
    if (settlementPop(s) < 3) abandonSettlement(state, s, `buried by ${v.name}`);
  }
  // ash for ~10 years, then richer soil for ~200
  const ash = (state.ext.ash as Record<number, number>) ?? (state.ext.ash = {});
  for (const s of settlementsNear(state, v.tile, 3)) ash[s.id] = state.year + 10;
  const baseK = state.ext.baseK as Float32Array | undefined;
  const fert = (state.ext.fertility as { tile: number; until: number; mul: number }[]) ?? (state.ext.fertility = []);
  if (baseK) {
    for (const t of world.grid.within(v.tile, 2)) {
      if (!world.tiles.land[t]) continue;
      baseK[t] *= 1.3;
      fert.push({ tile: t, until: state.year + 200, mul: 1.3 });
    }
  }
  // dragons wake hungry
  for (const id of v.residents) {
    const d = state.dragons[id];
    d.hunger = 1;
    d.nextRaid = state.year + 1;
  }
  // F9: the ridge's flight cycle is knocked out of phase
  const chain = world.chains[v.chainId];
  if (chain) {
    chain.flight.period = Math.max(40, Math.min(90, chain.flight.period + rng.int(-10, 10)));
    chain.flight.nextYear = state.year + rng.int(5, chain.flight.period);
  }
  const text = hit.length
    ? `${v.name} erupted. ${grim(state, `${dead.toLocaleString()} people died under ash and fire in ${hit.map((i) => state.settlements[i].name).join(", ")}.`, `The towns on its slopes suffered heavy losses.`)} Its dragons came out hungry.`
    : `${v.name} erupted, lighting the sky for a season. Its dragons came out hungry.`;
  emit(state, { type: "eruption", imp: dead > 2000 ? 4 : hit.length ? 3 : 2, tile: v.tile, volcanoes: [v.id], settlements: hit, deaths: dead, text });
}

export function supervolcano(state: SimState, rng: Rng, vid: number): void {
  const { world } = state;
  const v = world.volcanoes[vid];
  const years = rng.int(3, 8);
  state.ext.darkYears = Math.max((state.ext.darkYears as number) ?? 0, years);
  state.dragonStats.supervolcanoes++;
  let dead = 0;
  for (const s of settlementsNear(state, v.tile, 4)) {
    const d = world.grid.distance(v.tile, s.tile);
    dead += killPeople(s, settlementPop(s) * (d <= 1 ? 0.95 : d <= 2 ? 0.7 : 0.4));
    s.burned++;
    burnRecords(rng, s, 0.7);
    if (settlementPop(s) < 3) abandonSettlement(state, s, `buried by ${v.name}`);
  }
  for (const id of [...v.residents]) {
    const d = state.dragons[id];
    if (age(state, d) < AGE.YOUNG || rng.chance(0.3)) killDragon(state, d, `the great eruption of ${v.name}`);
  }
  state.eggs = state.eggs.filter((e) => e.volcano !== vid);
  v.state = "ERUPTING";
  const name = rng.pick(["the Year the Sun Died", "the Long Dark", "the Ashen Winter", "the Grey Years", "the Sunless Time"]);
  const names = (state.ext.eventNames as Record<string, string>) ?? (state.ext.eventNames = {});
  names[`super_${state.year}`] = name;
  emit(state, {
    type: "supervolcano", imp: 5, tile: v.tile, volcanoes: [v.id], deaths: dead,
    text: `${v.name} tore itself open. Ash darkened the whole sky for ${years} years: ${name}. ${grim(state, `${dead ? `${dead.toLocaleString()} died in the first days around the mountain; the` : "No one lived near the mountain, but the"} hunger that followed reached every coast, and the starving ate what they could.`, `${dead ? "Heavy losses followed near the mountain and famine" : "Famine followed"} everywhere.`)}`,
  });
}

// ---- dragon lifecycle (§6.3, §6.7) -------------------------------------------------------------
export function dragonLife(state: SimState, rng: Rng): void {
  const { world } = state;
  const abundance = state.setup.dragonAbundance;
  // eggs
  const keep = [];
  for (const e of state.eggs) {
    if (e.heldBy >= 0) {
      keep.push(e); // stolen eggs are handled by M5 (hearths kill them, forges hatch them)
      continue;
    }
    const v = world.volcanoes[e.volcano];
    if (state.year < e.hatchAt) {
      if (v.heat < 0.25 && rng.chance(0.2)) continue; // the lair went cold
      keep.push(e);
      continue;
    }
    if (v.heat < 0.4 || eggsAddled(state, v.id)) continue; // never hatched (or a god addled it)
    const d = newDragon(state, rng, e.species, v.id, state.year, e.mother);
    d.tile = v.tile;
    state.dragonStats.hatched++;
    state.dragonStats.hatchedBySpecies[e.species] = (state.dragonStats.hatchedBySpecies[e.species] ?? 0) + 1;
  }
  state.eggs = keep;

  const speciesCount: Record<string, number> = {};
  for (const id of state.livingDragons) {
    const sp = state.dragons[id].species;
    speciesCount[sp] = (speciesCount[sp] ?? 0) + 1;
  }
  // world-scale density dependence (M9 tuning): when few dragons are left the hunting is easy and the young
  // thrive, so a hunted population recovers toward a few hundred instead of dwindling away
  // (not in a Twilight start, where the last dragons are meant to be able to vanish)
  const scarce = state.ext.noHiddenClutches ? 1 : Math.max(1, Math.min(3, (450 * abundance) / Math.max(1, state.livingDragons.length)));
  for (const id of state.livingDragons) {
    const d = state.dragons[id];
    if (d.died >= 0) continue;
    const a = age(state, d);
    const sp = DRAGON_SPECIES[d.species];
    const vol = d.lair >= 0 ? world.volcanoes[d.lair] : null;
    // mortality
    let m: number;
    // (M9 tuning: more hatchlings live to breed, so a hunted population can hold; crowded lairs still cap it)
    if (a < AGE.JUVENILE) m = 0.015;
    else if (a < AGE.YOUNG) m = 0.005;
    else if (a < AGE.ADULT) m = 0.003;
    else if (a < AGE.ELDER) m = 0.0015;
    else m = 0.003 + 0.12 * Math.max(0, (a - AGE.ELDER) / (sp.lifespan - AGE.ELDER)) ** 4;
    // young dragons starve and fight in crowded lairs, and thrive in empty ones (density dependence)
    if (a < AGE.YOUNG && vol) m *= 0.45 + 0.55 * Math.min(2, adultsAt(state, d.lair).length / vol.sizeTier);
    if (a < AGE.YOUNG && vol && vol.heat < 0.3) m *= 1.5;
    if (a < AGE.YOUNG) m /= scarce;
    if (d.lair < 0 && d.tamedAt < 0) m *= a < AGE.YOUNG ? 2 : 1.6;
    if (d.tamedAt >= 0) m *= 0.6; // fed and sheltered
    m *= 1 + d.wounds * 0.25;
    if (d.wounds > 0 && rng.chance(0.02)) d.wounds--; // old wounds heal
    if (d.species === "SUN_DRAGON") m *= 0.75;
    if (rng.chance(m)) {
      const cause = a < AGE.JUVENILE ? rng.pick(["starvation", "a rival's jaws", "a lair fight", "the cold"])
        : a < AGE.YOUNG ? rng.pick(["starvation", "a lair fight", "a fall"])
        : a > sp.lifespan * 0.85 ? "old age" : rng.pick(["old wounds", "a lair fight", "sickness"]);
      killDragon(state, d, cause);
      if (d.legendary || (d.name && a >= AGE.ELDER && d.kills > 0)) {
        emit(state, {
          type: "dragon_died", imp: d.legendary && d.kills >= 500 ? 4 : d.legendary ? 3 : 2, tile: d.tile, dragons: [d.id],
          text: `${dragonLabel(state, d)} died of ${cause} at ${a}, ${d.kills ? `having killed ${d.kills.toLocaleString()} people` : "having killed no one"}.`,
        });
      }
      continue;
    }
    d.hunger = Math.min(1.5, d.hunger + 1 / ((sp.raidEvery[0] + sp.raidEvery[1]) / 2));
    // coming of age: a name, and a place among the adults
    if (a === AGE.YOUNG) {
      d.name = d.name || dragonName(rng);
      if (vol && adultsAt(state, d.lair).length > vol.sizeTier) lairChallenge(state, rng, d.lair);
      // dispersal: many young adults leave to claim an empty mountain of their own
      else if (vol && rng.chance(0.5) && vacantLair(state, d, 40) >= 0) {
        leaveLair(state, d);
        d.lair = WANDERING;
      }
    }
    if (!d.legendary && (a >= 800 || d.kills >= 2500)) makeLegendary(state, rng, d);
    // breeding: a mate at home, or a male of her kind from a nearby lair (§6.3)
    if (vol && d.sex === 0 && a >= 120 && (vol.state === "ACTIVE" || vol.state === "ERUPTING") && vol.heat >= 0.4) {
      const adults = adultsAt(state, vol.id).length;
      const pending = state.eggs.filter((e) => e.volcano === vol.id).length;
      const kin = speciesCount[d.species] ?? 0;
      const rare = kin < 8 ? 3 : kin < 20 ? 1.8 : 1; // hidden clutches: the survival floor (§6.8)
      // a volcano whose climate has drifted away from its kind breeds poorly (§23)
      const misfit = vol.climate !== sp.climate && vol.climate !== "PEAK" ? CLIMATE.misfitBreeding : 1;
      const p = (adults < vol.sizeTier ? 0.25 : 0.025) * abundance * rare * misfit * scarce / (1 + pending * 0.5);
      if (rng.chance(p) && hasMate(state, d)) layClutch(state, rng, vol.id, d.id);
    }
    // cold or dead volcanoes are slowly abandoned, and so are those whose climate no longer suits the kind
    const misfitHome = !!vol && vol.climate !== sp.climate && vol.climate !== "PEAK" && a >= AGE.YOUNG && rng.chance(CLIMATE.misfitLeave);
    if (vol && (misfitHome || (vol.state === "DORMANT" && rng.chance(a >= AGE.YOUNG && vacantLair(state, d, 40) >= 0 ? 0.05 : 0.005)) || (vol.state === "EXTINCT" && rng.chance(0.1)))) {
      leaveLair(state, d);
      d.lair = WANDERING;
    }
    if (d.lair < 0 && d.tamedAt < 0 && a >= AGE.YOUNG && (d.lair === WANDERING || rng.chance(0.1))) wander(state, rng, d);
  }

  // Survival floor (§6.8): a nearly-gone kind may still have a clutch hidden somewhere remote. A kind with no living
  // dragon is not yet gone for good: for some centuries a forgotten clutch can still hatch (M9 tuning: species were
  // dying out in most seeds, against §17's "all 7 survive in >= 70%"). Not in a Twilight start.
  const gone = (state.ext.dragonKindGone as Record<string, number>) ?? (state.ext.dragonKindGone = {});
  for (const spId of Object.keys(DRAGON_SPECIES) as DragonSpeciesId[]) {
    const n = (speciesCount[spId] ?? 0) + state.eggs.reduce((t, e) => t + (e.species === spId && e.heldBy < 0 ? 1 : 0), 0);
    if (n > 0) delete gone[spId];
    else if (gone[spId] === undefined) gone[spId] = state.year;
    if (n > 6 || state.ext.noHiddenClutches) continue;
    if (n === 0 && (state.ext.noHiddenClutches || state.year - gone[spId] > 400)) continue;
    if (!rng.chance(n === 0 ? 0.015 : 0.04)) continue;
    const climate = DRAGON_SPECIES[spId].climate;
    const remote = (v: (typeof world.volcanoes)[number]) => v.state === "ACTIVE" && v.heat >= 0.4 && settlementsNear(state, v.tile, 3).length === 0;
    let lairs = world.volcanoes.filter((v) => v.climate === climate && remote(v));
    // the climate has moved on (§23): any remote fire-mountain will do, the peaks first
    if (!lairs.length) lairs = world.volcanoes.filter((v) => v.climate === "PEAK" && remote(v));
    if (!lairs.length) lairs = world.volcanoes.filter(remote);
    if (!lairs.length) continue;
    const v = rng.pick(lairs);
    // a clutch, not a lone dragon: enough for the kind to find mates again when it hatches (M9 tuning)
    const n2 = rng.int(2, 3);
    for (let k = 0; k < n2; k++) {
      state.eggs.push({ id: state.nextId.egg++, species: spId, mother: -1, volcano: v.id, heldBy: -1, laid: state.year, hatchAt: state.year + rng.int(5, 15) });
    }
  }

  if (state.year % 10 === 0 || !state.ext.tileDanger) updateDanger(state);

  if (state.ext.dragonsDirty) {
    state.livingDragons = state.livingDragons.filter((id) => state.dragons[id].died < 0);
    state.ext.dragonsDirty = false;
  }
  state.ext.dragonsAlive = state.livingDragons.length;
}

function hasMate(state: SimState, d: Dragon): boolean {
  const { grid } = state.world;
  for (const id of state.livingDragons) {
    const o = state.dragons[id];
    if (o.sex !== 1 || o.died >= 0 || o.species !== d.species || age(state, o) < 120 || o.tamedAt >= 0) continue;
    if (o.lair === d.lair || (o.tile >= 0 && grid.distance(o.tile, d.tile) <= 40)) return true;
  }
  return false;
}

/** How dangerous each tile is to settle, from the dragons that hunt over it (read by colonisation). */
function updateDanger(state: SimState) {
  const { grid } = state.world;
  const danger = (state.ext.tileDanger as Float32Array) ?? (state.ext.tileDanger = new Float32Array(grid.count));
  danger.fill(0);
  for (const id of state.livingDragons) {
    const d = state.dragons[id];
    if (d.died >= 0 || d.tile < 0 || d.tamedAt >= 0 || age(state, d) < AGE.JUVENILE) continue;
    const r = huntRadius(state, d);
    for (const t of grid.within(d.tile, r)) danger[t] = Math.min(1, danger[t] + (age(state, d) < AGE.YOUNG ? 0.15 : 0.4));
  }
  for (const v of state.world.volcanoes) if (v.residents.length) for (const t of grid.within(v.tile, 1)) danger[t] = 1;
}

/** Too many adults: the weakest is driven out (§6.7). */
function lairChallenge(state: SimState, rng: Rng, vid: number) {
  const v = state.world.volcanoes[vid];
  const adults = adultsAt(state, vid);
  const might = (d: Dragon) => Math.min(age(state, d), 700) / 700 + rng.next() * 0.6 + (d.legendary ? 0.5 : 0) - d.wounds * 0.2;
  adults.sort((a, b) => might(a) - might(b));
  const loser = adults[0];
  const winner = adults[adults.length - 1];
  if (rng.chance(0.07)) {
    killDragon(state, loser, `a lair fight with ${winner.name || "a rival"}`);
    if (loser.name && age(state, loser) > AGE.ADULT) {
      emit(state, { type: "dragon_fight", imp: 3, tile: v.tile, dragons: [loser.id, winner.id], volcanoes: [vid],
        text: `${dragonLabel(state, winner)} killed ${dragonLabel(state, loser)} in a fight for ${v.name}.` });
    }
    return;
  }
  leaveLair(state, loser);
  loser.lair = WANDERING;
  if (loser.name && age(state, loser) > AGE.ADULT) {
    emit(state, { type: "dragon_displaced", imp: 2, tile: v.tile, dragons: [loser.id], volcanoes: [vid],
      text: `${dragonLabel(state, loser)} was driven from ${v.name} and flew off to find a new home.` });
  }
}

/** Nearest volcano of the right climate with room for another adult, or -1. */
function vacantLair(state: SimState, d: Dragon, range: number): number {
  const { world } = state;
  const climate = DRAGON_SPECIES[d.species].climate;
  let best = -1;
  let bestD = Infinity;
  for (const v of world.volcanoes) {
    if (v.climate !== climate || v.state === "EXTINCT" || v.id === d.lair) continue;
    const dist = d.tile >= 0 ? world.grid.distance(d.tile, v.tile) : 0;
    if (dist > range) continue;
    const empty = adultsAt(state, v.id).length;
    if (empty >= v.sizeTier) continue;
    const score = dist - (v.state === "ACTIVE" ? 4 : 0) - (empty === 0 ? 0 : 3);
    if (score < bestD) {
      bestD = score;
      best = v.id;
    }
  }
  return best;
}

function wander(state: SimState, rng: Rng, d: Dragon) {
  const { world } = state;
  const best = vacantLair(state, d, d.lair === WANDERING ? 40 : 60);
  if (best >= 0) {
    const v = world.volcanoes[best];
    leaveLair(state, d);
    d.lair = best;
    d.tile = v.tile;
    v.residents.push(d.id);
    if (d.name && age(state, d) > AGE.ADULT) {
      emit(state, { type: "dragon_settles", imp: 2, tile: v.tile, dragons: [d.id], volcanoes: [best], text: `${dragonLabel(state, d)} claimed ${v.name}.` });
    }
    return;
  }
  if (d.lair === WANDERING) {
    // no volcano to be had: a cave in the wilds, far from people (§6.7)
    const around = world.grid.within(d.tile >= 0 ? d.tile : 0, 6).filter((t) => world.tiles.land[t] && state.tileOwner[t] < 0);
    d.tile = around.length ? rng.pick(around) : d.tile;
    d.lair = NON_VOLCANIC;
  }
}

// ---- raids (§6.3) ------------------------------------------------------------------------
export function dragonRaids(state: SimState, rng: Rng): void {
  const pm = pressureMap(state);
  for (const k in pm) {
    pm[k] *= 0.85;
    if (pm[k] < 0.01) delete pm[k];
  }
  // provocation: towns crowding a caldera
  for (const v of state.world.volcanoes) {
    if (!v.residents.length) continue;
    for (const s of settlementsNear(state, v.tile, 1)) {
      if (!rng.chance(0.15)) continue;
      const cands = v.residents.map((x) => state.dragons[x]).filter((d) => d.died < 0 && age(state, d) >= AGE.JUVENILE);
      if (cands.length) raid(state, rng, rng.pick(cands), s, "provoked");
    }
  }
  for (const id of state.livingDragons) {
    const d = state.dragons[id];
    if (d.died >= 0 || d.tamedAt >= 0 || d.tile < 0) continue;
    if (age(state, d) < AGE.JUVENILE || d.hunger < 1 || state.year < d.nextRaid) continue;
    const sp = DRAGON_SPECIES[d.species];
    d.hunger = 0;
    d.nextRaid = state.year + rng.int(sp.raidEvery[0], sp.raidEvery[1]) * (d.personality === "Patient" ? 2 : 1);
    // pick the best target: vengeance first, then the richest herds and towns it does not fear
    const towns = settlementsNear(state, d.tile, huntRadius(state, d)).filter((s) => !(d.avoid[s.id] > state.year));
    if (!towns.length) continue; // wild game this time
    if (rng.chance(0.35)) continue; // most hunts take only wild game
    const grudge = towns.find((s) => d.grudge[s.id] > state.year);
    // a Curious elder sometimes only circles a town to look at it, and leaves (§28)
    if (!grudge && d.personality === "Curious" && rng.chance(0.3)) {
      const s = rng.pick(towns);
      if (settlementPop(s) > 3000 && rng.chance(0.2)) {
        emit(state, { type: "dragon_spared", imp: 2, tile: s.tile, dragons: [d.id], settlements: [s.id],
          text: `${dragonLabel(state, d)} circled low over ${s.name} for most of a day, watching, and flew away without burning anything.` });
      }
      continue;
    }
    const target = grudge ?? rng.weighted(towns, towns.map((s) => Math.sqrt(settlementPop(s)) * (d.personality === "Greedy" ? 1 + s.wealth : 1)));
    raid(state, rng, d, target, grudge ? "vengeance" : "hunger");
  }
}

export function raid(state: SimState, rng: Rng, d: Dragon, s: Settlement, why: "hunger" | "provoked" | "vengeance"): number {
  const sp = DRAGON_SPECIES[d.species];
  // a town a god has spared is passed over (§2.3)
  if (isSpared(state, s)) return 0;
  const str = stageStrength(state, d) * (why === "vengeance" ? 1.8 : 1);
  const pop = settlementPop(s);
  const juvenile = age(state, d) < AGE.YOUNG;
  // a mage kin to the dragon's breath may calm it (§21.2)
  const kin = townMagic(state, s, sp.element as ElementId);
  if (kin > 0 && rng.chance(Math.min(0.6, kin * 0.06))) {
    d.avoid[s.id] = state.year + 20;
    const mage = state.living.map((x) => state.characters[x]).find((c) => c.settlement === s.id && c.element === sp.element);
    if (mage || rng.chance(0.2)) {
      emit(state, { type: "raid_calmed", imp: d.legendary ? 3 : 2, tile: s.tile, dragons: [d.id], settlements: [s.id], chars: mage ? [mage.id] : [],
        text: `${dragonLabel(state, d)} came down on ${s.name}, and ${mage ? mage.name : "the town's mages"} walked out to meet it, speaking to it in its own fire. It turned away.` });
    }
    return 0;
  }
  // a raid on a capital, a great town, or by a named dragon is a Decisive Moment: it waits for the god (§34.3)
  const notable = why === "vengeance" || d.legendary || (!!d.name && age(state, d) >= AGE.ADULT) || state.factions[s.faction]?.capital === s.id || pop > 5000;
  if (notable && !juvenile) {
    const o = raidOdds(state, d, s, str);
    const label = cap(dragonLabel(state, d));
    const raidM = openMoment(state, {
      kind: "raid", imp: d.legendary || pop > 20000 ? 4 : 3, tile: s.tile, place: s.name,
      title: `${label} over ${s.name}`,
      stakes: `${Math.round(pop).toLocaleString()} souls${d.legendary ? `, and a legend of the skies (${d.kills.toLocaleString()} killed)` : ""}.`,
      sides: [`the people of ${s.name}`, label],
      refs: { dragons: [d.id], settlements: [s.id], factions: [s.faction] },
      outcomes: [
        { id: "slain", p: o.pKill, side: 0 },
        { id: "driven", p: Math.min(0.5, Math.max(0.05, o.pKill * 3)), side: 0 },
        { id: "burned", p: o.pBurn, side: 1 },
        { id: "feeds", p: Math.max(0.05, 1 - o.pKill - Math.max(0.05, o.pKill * 3) - o.pBurn), side: 1 },
      ],
      data: { dragon: d.id, town: s.id, why },
    });
    // a hero may walk out to meet a legend of the skies (§35.8)
    if ((d.legendary || d.kills > 200) && rng.chance(0.35)) {
      const hero = state.living.map((x) => state.characters[x])
        .filter((c) => c.settlement === s.id && c.died < 0 && c.traits[T.COURAGE] > 0.8 && state.year - c.born >= 16 && state.year - c.born < 60)
        .sort((x, y) => y.traits[T.COURAGE] - x.traits[T.COURAGE])[0];
      if (hero) openDuel(state, { kind: "character", id: hero.id }, { kind: "dragon", id: d.id }, "monster", {
        place: s.name, tile: s.tile, faction: s.faction, link: raidM, linkSide: [0, 1],
        stakes: `${hero.name}'s life, and ${s.name}.`,
      });
    }
    return 0;
  }
  return strike(state, rng, d, s, why, "");
}

function raidOdds(state: SimState, d: Dragon, s: Settlement, str: number): { pKill: number; pBurn: number } {
  const sp = DRAGON_SPECIES[d.species];
  const def = defenseOf(state, s);
  const a = age(state, d);
  const toughness = a < AGE.YOUNG ? 0.4 : a < AGE.ADULT ? 1 : a < AGE.ELDER ? 1.6 : 2.4;
  let pKill = (0.001 + def * 0.025 + (settlementPop(s) > 5000 ? 0.003 : 0)) / toughness / (d.legendary ? 2 : 1);
  if (d.species === "SUN_DRAGON") pKill *= 0.6;
  if (policyOf(state, s.faction)?.dragons === "hunt") pKill *= 1.6; // a realm sworn to hunt them (Faction Mode)
  const pBurn = a < AGE.YOUNG ? 0 : (sp.burnChance * str * 0.6) / (1 + townMagic(state, s, "FROST") * 0.3);
  return { pKill, pBurn: Math.min(0.8, pBurn) };
}

onMoment("raid", {
  valid: (state, m) => state.dragons[m.data.dragon as number]?.died < 0 && !!state.settlements[m.data.town as number]?.alive,
  resolve: (state, rng, m, outcome) => {
    strike(state, rng, state.dragons[m.data.dragon as number], state.settlements[m.data.town as number], m.data.why as "hunger", outcome);
  },
});

/** The raid itself; forced = a Moment's outcome ("" rolls as it goes). */
function strike(state: SimState, rng: Rng, d: Dragon, s: Settlement, why: "hunger" | "provoked" | "vengeance", forced: string): number {
  const sp = DRAGON_SPECIES[d.species];
  const str = stageStrength(state, d) * (why === "vengeance" ? 1.8 : 1);
  const pop = settlementPop(s);
  const juvenile = age(state, d) < AGE.YOUNG;
  const peopleShare = juvenile ? 0.15 : 1 - sp.herdBias * 0.7;
  const gate = s.buildings.includes("gw_dragon_gate") ? 0.3 : 1;
  const m = forced ? resolving() : null;
  const deaths = killPeople(s, Math.min(pop * 0.1, (pop * 0.004 + 4) * str * peopleShare * rng.range(0.4, 1.6) * gate) * (forced === "driven" ? 0.35 : forced === "burned" ? 1.4 : 1));
  d.kills += deaths;
  d.raids++;
  // a Greedy elder carries off the town's wealth to its hoard (§28)
  if (d.personality === "Greedy" && d.lair >= 0 && s.wealth > 0) {
    const take = s.wealth * 0.25;
    s.wealth -= take;
    state.world.volcanoes[d.lair].hoard += take;
  }
  s.dragonDeaths += deaths;
  state.dragonStats.raidDeaths += deaths;
  s.food = Math.max(0, s.food - 0.12 * str * (0.5 + sp.herdBias));
  const pm = pressureMap(state);
  pm[s.id] = (pm[s.id] ?? 0) + 0.2 * str;
  let burned = false;
  if (forced ? forced === "burned" : !juvenile && rng.chance((sp.burnChance * str * 0.6) / (1 + townMagic(state, s, "FROST") * 0.3))) {
    s.burned++;
    burned = true;
    burnRecords(rng, s, 0.15);
  }
  if (sp.plague && rng.chance(sp.plague)) s.plague = Math.min(0.3, s.plague + 0.04);
  if (sp.desert && rng.chance(sp.desert)) desertify(state, rng, s);

  // the town fights back
  const def = defenseOf(state, s);
  const f = state.factions[s.faction];
  const guns = !!f?.tech.known[TECH_INDEX.GUNPOWDER];
  const a = age(state, d);
  const toughness = a < AGE.YOUNG ? 0.4 : a < AGE.ADULT ? 1 : a < AGE.ELDER ? 1.6 : 2.4;
  let pKill = (0.001 + def * 0.025 + (pop > 5000 ? 0.003 : 0)) / toughness / (d.legendary ? 2 : 1);
  if (d.species === "SUN_DRAGON") pKill *= 0.6;
  let outcome = "";
  if (forced ? forced === "slain" : rng.chance(pKill)) {
    if (sp.regen && !guns && rng.chance(sp.regen)) {
      d.wounds++;
      d.avoid[s.id] = state.year + 50;
      outcome = `It was cut down, and rose again; its wounds closed as they watched.`;
    } else {
      killDragon(state, d, `slain while raiding ${s.name}`, s.faction);
      outcome = `The people of ${s.name} killed it.`;
      avenge(state, rng, d, s);
      const firstKill = first(state, "first_dragon_slain", {
        type: "dragon_slain", imp: 4, tile: s.tile, dragons: [d.id], settlements: [s.id], factions: [s.faction],
        text: `The people of ${s.name} killed ${dragonLabel(state, d)} as it raided them: the first dragon ever slain by mortal hands.`,
      });
      if (guns) first(state, "first_dragon_gun", { type: "dragon_slain", imp: 4, tile: s.tile, dragons: [d.id], settlements: [s.id],
        text: `Guns brought down ${dragonLabel(state, d)} over ${s.name}: the first dragon slain by gunpowder.` });
      if (firstKill) return deaths;
    }
  } else if (forced ? forced === "driven" : rng.chance(pKill * 3)) {
    d.wounds++;
    d.avoid[s.id] = state.year + 50;
    outcome = `It was wounded and fled, and did not come back.`;
  }
  const big = deaths >= 60 || outcome !== "";
  if (!big && !m && !rng.chance(0.08)) return deaths;
  const verb = why === "provoked" ? "came down on" : why === "vengeance" ? "took vengeance on" : "raided";
  const harm = deaths
    ? grim(state, `${deaths.toLocaleString()} were killed${burned ? " and the town burned" : ""}`, `there were ${deaths > 100 ? "heavy " : ""}losses`)
    : burned ? "the granaries burned" : "it took the herds";
  (m ? (e: EmitInput) => momentEmit(state, m, e) : (e: EmitInput) => emit(state, e))({
    type: "raid", imp: deaths >= 400 || (outcome && d.legendary) ? 4 : big ? 3 : 2, tile: s.tile, dragons: [d.id], settlements: [s.id],
    factions: [s.faction], deaths,
    text: `${cap(dragonLabel(state, d))} ${verb} ${s.name}; ${harm}.${outcome ? " " + outcome : ""}`,
  });
  return deaths;
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function avenge(state: SimState, rng: Rng, slain: Dragon, s: Settlement) {
  if (slain.lair < 0) return;
  for (const id of state.world.volcanoes[slain.lair]?.residents ?? []) {
    const k = state.dragons[id];
    if (k.died >= 0 || age(state, k) < AGE.JUVENILE) continue;
    k.grudge[s.id] = state.year + (k.personality === "Wrathful" ? 500 : 60);
    k.nextRaid = Math.min(k.nextRaid, state.year + rng.int(1, 4));
    k.hunger = Math.max(k.hunger, 1);
  }
}

function desertify(state: SimState, rng: Rng, s: Settlement) {
  const { tiles } = state.world;
  const cands = s.catchment.filter((t) => tiles.biome[t] === Biome.PLAINS || tiles.biome[t] === Biome.FOREST);
  if (!cands.length) return;
  const t = rng.pick(cands);
  tiles.biome[t] = Biome.DESERT;
  const baseK = state.ext.baseK as Float32Array | undefined;
  if (baseK) baseK[t] *= 0.25;
  const changed = (state.ext.biomeChanges as number[]) ?? (state.ext.biomeChanges = []);
  changed.push(t);
}

// ---- Burning Flights (§6.4) and the Dragon Calendar (§6.5) ----------------------------------------
/** Set by the riders system (§6.6): who leads this flight, whom it spares, whom it is aimed at. */
export interface FlightPlan {
  leader: number;
  rider: number;
  spare: Set<number>;
  targets: number[];
  weaponized: boolean;
  ruler: number;
}
type FlightLeaderFn = (state: SimState, rng: Rng, chainId: number, flyers: Dragon[]) => FlightPlan | null;
// `var` with no initializer: riders.ts may register before this module finishes loading (import cycle)
// eslint-disable-next-line no-var
var flightLeader: FlightLeaderFn | undefined;
export function setFlightLeader(fn: FlightLeaderFn): void {
  flightLeader = fn;
}
const flightTileSets = new WeakMap<object, Set<number>>();
function flightTiles(state: SimState, chainId: number): Set<number> {
  const chain = state.world.chains[chainId];
  let set = flightTileSets.get(chain);
  if (!set) {
    set = new Set(chain.flight.tiles);
    flightTileSets.set(chain, set);
  }
  return set;
}

/** Does this settlement hold a calendar that predicts this year's flight? */
function calendarWarns(state: SimState, s: Settlement, chainId: number): { ok: boolean; age: number; wrong: boolean } {
  const r = s.records.find((x) => x.kind === "CALENDAR" && x.subject === String(chainId) && x.integrity >= READABLE);
  if (!r || r.period === undefined || r.phase === undefined) return { ok: false, age: 0, wrong: false };
  const off = (((state.year - r.phase) % r.period) + r.period) % r.period;
  const ok = off <= 1 || off >= r.period - 1;
  return { ok, age: state.year - r.created, wrong: !ok };
}

export function burningFlights(state: SimState, rng: Rng): void {
  const { world } = state;
  for (const chain of world.chains) {
    if (chain.flight.nextYear > state.year) continue;
    chain.flight.nextYear = state.year + chain.flight.period + rng.int(-1, 1);
    const flyers: Dragon[] = [];
    for (const vid of chain.volcanoes) {
      for (const id of world.volcanoes[vid].residents) {
        const d = state.dragons[id];
        if (d.died < 0 && age(state, d) >= AGE.JUVENILE && d.tamedAt < 0) flyers.push(d);
      }
    }
    const recent = (state.ext.recentFlights as { chain: number; year: number; n: number }[]) ?? (state.ext.recentFlights = []);
    if (!flyers.length) continue;
    recent.push({ chain: chain.id, year: state.year, n: flyers.length });
    if (recent.length > 50) recent.shift();
    state.dragonStats.flights++;
    for (const d of flyers) d.hunger = 0;
    const power = flyers.reduce((a, d) => a + stageStrength(state, d), 0);
    const tilesSet = flightTiles(state, chain.id);
    for (const t of tilesSet) world.tiles.scorch[t] = Math.min(1, world.tiles.scorch[t] + 0.25 + power * 0.02);

    const plan = flightLeader ? flightLeader(state, rng, chain.id, flyers) : null;
    let total = 0;
    const hit: { s: Settlement; dead: number; warned: boolean; wrongCal: boolean; calAge: number }[] = [];
    const seen = new Set<number>();
    let spared = 0;
    if (plan?.weaponized) {
      // the flight is driven onto enemy cities
      for (const sid of plan.targets) {
        const s = state.settlements[sid];
        if (!s?.alive) continue;
        seen.add(sid);
        const frac = (1 - Math.exp(-power * 0.08)) * rng.range(0.35, 0.6);
        const dead = killPeople(s, settlementPop(s) * frac);
        total += dead;
        s.dragonDeaths += dead;
        s.burned++;
        s.food = 0;
        burnRecords(rng, s, 0.6);
        hit.push({ s, dead, warned: false, wrongCal: false, calAge: 0 });
        const victim = state.factions[s.faction];
        if (victim) {
          victim.relations[plan.leader] = -1;
          const hate = (state.ext.hatred as Record<string, number>) ?? (state.ext.hatred = {});
          hate[`${s.faction}:${plan.leader}`] = state.year + 800;
        }
        if (settlementPop(s) < 3) abandonSettlement(state, s, `burned by a weaponized flight`);
      }
    }
    for (const t of tilesSet) {
      for (const n of [t, ...world.grid.within(t, 1)]) {
        const sid = state.tileSettlement[n];
        if (sid < 0 || seen.has(sid)) continue;
        seen.add(sid);
        const s = state.settlements[sid];
        if (!s.alive) continue;
        const direct = tilesSet.has(s.tile);
        if (plan && plan.spare.has(s.id)) {
          spared++;
          continue; // the riders bent the flight away (§6.6)
        }
        const cal = calendarWarns(state, s, chain.id);
        const pop = settlementPop(s);
        let frac = (1 - Math.exp(-power * 0.06)) * (direct ? 0.38 : 0.12) * rng.range(0.7, 1.3);
        frac /= 1 + defenseOf(state, s) * 0.3;
        if (cal.ok) frac *= rng.range(0.1, 0.3); // evacuated to caves and cellars (§6.5)
        const dead = killPeople(s, pop * Math.min(0.85, frac));
        total += dead;
        s.dragonDeaths += dead;
        s.burned++; // F8: evacuation saves people, not buildings
        s.food = Math.max(0, s.food - 0.6);
        burnRecords(rng, s, direct ? 0.3 : 0.1);
        const pm = pressureMap(state);
        pm[s.id] = (pm[s.id] ?? 0) + 0.6;
        hit.push({ s, dead, warned: cal.ok, wrongCal: cal.wrong, calAge: cal.age });
        // the town may bring a dragon down
        // the town gets one real chance to bring a dragon down as the flight passes
        const def = defenseOf(state, s);
        if (def > 0 && rng.chance(Math.min(0.25, def * 0.04))) {
          const alive = flyers.filter((d) => d.died < 0);
          const d = alive.length ? rng.pick(alive) : null;
          if (d && !(DRAGON_SPECIES[d.species].regen && rng.chance(DRAGON_SPECIES[d.species].regen))) {
            killDragon(state, d, `brought down over ${s.name} during a Burning Flight`, s.faction);
            avenge(state, rng, d, s);
          }
        }
        if (settlementPop(s) < 3) abandonSettlement(state, s, `burned by the flight of ${world.volcanoes[chain.volcanoes[0]].name}`);
      }
    }
    // everyone in sight of the sky remembers the year (records feed the calendar)
    const witnesses = new Set<number>(seen);
    for (const t of tilesSet) for (const n of world.grid.within(t, 3)) if (state.tileSettlement[n] >= 0) witnesses.add(state.tileSettlement[n]);
    for (const sid of witnesses) {
      const s = state.settlements[sid];
      if (!s.alive) continue;
      const obs = s.flightObservations[chain.id] ?? (s.flightObservations[chain.id] = []);
      obs.push(state.year);
      if (obs.length > 12) obs.shift();
    }
    state.dragonStats.flightDeaths += total;
    for (const d of flyers) d.kills += Math.round((total * stageStrength(state, d)) / Math.max(0.1, power));

    // chronicle
    const vname = world.volcanoes[chain.volcanoes[0]].name;
    const ridge = chain.volcanoes.length > 1 ? `the ridge of ${vname}` : vname;
    hit.sort((a, b) => b.dead - a.dead);
    const lead = flyers.filter((d) => d.legendary)[0];
    const riderC = plan ? state.characters[plan.rider] : undefined;
    const leaderF = plan ? state.factions[plan.leader] : undefined;
    if (plan?.weaponized && hit.length) {
      const ruler = state.characters[plan.ruler];
      const nm = hit.map((h) => h.s.name);
      const names = nm.length > 4 ? `${nm.slice(0, 4).join(", ")} and ${nm.length - 4} more` : nm.length > 1 ? `${nm.slice(0, -1).join(", ")} and ${nm[nm.length - 1]}` : nm[0];
      const base = {
        type: "weaponized_flight", imp: total > 3000 ? 5 : total > 800 ? 4 : 3, tile: hit[0].s.tile, deaths: total, volcanoes: chain.volcanoes,
        settlements: hit.map((h) => h.s.id), factions: [plan.leader, ...new Set(hit.map((h) => h.s.faction))],
        chars: [plan.rider, plan.ruler].filter((x) => x >= 0), dragons: flyers.slice(0, 20).map((d) => d.id),
        text: `${ruler ? `${ruler.name} of ${leaderF?.name}` : leaderF?.name} turned the Burning Flight of ${ridge} on the enemy. ${riderC ? `${riderC.name} flew at its head and led` : "Riders led"} ${flyers.length} dragon${flyers.length === 1 ? "" : "s"} over ${names}. ${grim(state, `${total.toLocaleString()} burned to death; the survivors would hate the name of ${leaderF?.name} for centuries.`, `${total.toLocaleString()} died.`)}`,
      };
      if (!first(state, "first_weaponized_flight", { ...base, imp: 5, text: base.text + " It was the first time anyone had made a weapon of the dragons." })) emit(state, base);
      continue;
    }
    if (plan && leaderF) {
      const base = {
        type: "flight_led", imp: 4, tile: world.volcanoes[chain.volcanoes[0]].tile, factions: [plan.leader], chars: riderC ? [riderC.id] : [],
        volcanoes: chain.volcanoes, settlements: hit.map((h) => h.s.id), deaths: total,
        text: `${riderC ? riderC.name : "Riders"} of ${leaderF.name} flew at the head of the Burning Flight of ${ridge} and bent it away from their own towns${spared ? ` (${spared} spared)` : ""}${hit.length ? `; it burned ${hit.length} other settlement${hit.length > 1 ? "s" : ""} instead${total ? `, killing ${total.toLocaleString()}` : ""}` : ""}.`,
      };
      if (!first(state, "first_flight_led", { ...base, imp: 5, text: base.text + " No one had ever steered the dragons before." })) emit(state, { ...base, imp: total > 1500 ? 4 : 3 });
      continue;
    }
    const head = `The Burning Flight of ${ridge}: ${flyers.length} dragon${flyers.length > 1 ? "s" : ""}${lead ? `, led by ${dragonLabel(state, lead)},` : ""} flew the old circle`;
    let text: string;
    if (!hit.length) text = `${head} over empty country.`;
    else {
      const worst = hit[0];
      const saved = hit.filter((h) => h.warned);
      const caught = hit.filter((h) => h.wrongCal);
      text = `${head} and burned ${hit.length === 1 ? worst.s.name : `${hit.length} settlements`}. ` +
        (total > 0 ? grim(state, `${total.toLocaleString()} died${hit.length > 1 ? `, ${worst.dead.toLocaleString()} of them in ${worst.s.name}` : ""}; whole streets burned with their people inside.`, `${total.toLocaleString()} died.`) : "No one died.") +
        (saved.length ? ` ${saved.map((h) => h.s.name).join(", ")} had been warned by ${saved.length > 1 ? "their calendars" : `a calendar ${saved[0].calAge} years old`} and hid underground.` : "") +
        (caught.length ? ` ${caught.map((h) => h.s.name).join(", ")} trusted a calendar the mountain had made wrong, and were caught.` : "");
    }
    const firstFlight = hit.length > 0 && first(state, "first_flight_seen", {
      type: "burning_flight", imp: 5, tile: world.volcanoes[chain.volcanoes[0]].tile, deaths: total,
      volcanoes: chain.volcanoes, settlements: hit.map((h) => h.s.id), dragons: flyers.slice(0, 20).map((d) => d.id),
      text: hit.length ? `${text} The burning years of the old songs were real.` : text,
    });
    if (hit.length && !firstFlight) {
      emit(state, {
        type: "burning_flight", imp: total > 1500 || flyers.length >= 15 ? 4 : 3, tile: world.volcanoes[chain.volcanoes[0]].tile, deaths: total,
        volcanoes: chain.volcanoes, settlements: hit.map((h) => h.s.id), dragons: flyers.slice(0, 20).map((d) => d.id), text,
      });
    }
  }
}

/** A scribe with enough recorded Burning Years may find the cycle (§6.5). */
export function calendarStep(state: SimState, rng: Rng): void {
  // calendars travel between towns of a realm (looked at every 5 years, with 5 years' chance)
  const byFaction = new Map<number, Settlement[]>();
  if (state.year % 5 === 0) for (const s of state.settlements) if (s.alive) (byFaction.get(s.faction) ?? byFaction.set(s.faction, []).get(s.faction)!).push(s);
  if (state.year % 5 === 0) for (const s of state.settlements) {
    if (!s.alive) continue;
    for (const r of s.records) {
      if (r.kind !== "CALENDAR" || r.integrity < READABLE || !rng.chance(0.18)) continue;
      const peers = byFaction.get(s.faction)!;
      if (peers.length < 2) continue;
      const o = rng.pick(peers);
      if (o === s) continue;
      if (!o.records.some((x) => x.kind === "CALENDAR" && x.subject === r.subject && x.integrity >= READABLE && x.period === r.period)) {
        addRecord(state, o, { kind: "CALENDAR", subject: r.subject, period: r.period, phase: r.phase, integrity: r.integrity * 0.97 });
        if (!o.calendars.includes(Number(r.subject))) o.calendars.push(Number(r.subject));
      }
    }
  }
  const byTown = new Map<number, number[]>();
  for (const id of state.living) {
    const c = state.characters[id];
    if (c.role !== "scribe" && c.role !== "priest") continue;
    const list = byTown.get(c.settlement);
    if (list) list.push(id);
    else byTown.set(c.settlement, [id]);
  }
  for (const [sid, scribes] of byTown) {
    const s = state.settlements[sid];
    if (!s?.alive) continue;
    for (const key in s.flightObservations) {
      const obs = s.flightObservations[key];
      if (obs.length < 3) continue;
      const chainId = Number(key);
      const cur = calendarWarns(state, s, chainId);
      const hasGood = s.records.some((x) => x.kind === "CALENDAR" && x.subject === key && x.integrity >= READABLE);
      // re-derive only when the old calendar is missing, or was proven wrong
      const lastObs = obs[obs.length - 1];
      const provenWrong = hasGood && lastObs === state.year - 1 && cur.wrong;
      if (hasGood && !provenWrong) continue;
      const f = state.factions[s.faction];
      const literate = f && (f.tech.known[TECH_INDEX.WRITING] || f.tech.known[TECH_INDEX.CLAY_TABLETS] || s.pops[0]?.species === "ORC");
      for (const cid of scribes) {
        const c = state.characters[cid];
        // a Skyward Watch (§25) keeps the count and notices when the flights shift (F9)
        const p = 0.012 * c.traits[T.CURIOSITY] ** 2 * Math.min(obs.length, 8) / 3 * (literate ? 1 : 0.25) * (s.buildings.includes("gw_skyward_watch") ? 8 : 1);
        if (!rng.chance(p)) continue;
        // the scribe's estimate: the most common gap between recorded flights
        const gaps: number[] = [];
        for (let k = 1; k < obs.length; k++) gaps.push(obs[k] - obs[k - 1]);
        const recent = gaps.slice(-3);
        const period = Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
        if (period < 20) break;
        addRecord(state, s, { kind: "CALENDAR", subject: key, period, phase: lastObs });
        if (!s.calendars.includes(chainId)) s.calendars.push(chainId);
        const vname = state.world.volcanoes[state.world.chains[chainId].volcanoes[0]].name;
        const house = state.houses[c.house]?.name;
        const base = {
          type: "calendar", tile: s.tile, chars: [c.id], settlements: [s.id], factions: [s.faction], volcanoes: state.world.chains[chainId].volcanoes,
          text: `${c.name}${house ? ` of House ${house}` : ""}, ${c.role} of ${s.name}, worked out from ${obs.length} recorded burning years that the dragons of ${vname} fly every ${period} years. The next flight would come in Year ${lastObs + period}.`,
        };
        if (!first(state, "first_calendar", { ...base, imp: 5, text: base.text + " It was the first Dragon Calendar." })) {
          emit(state, { ...base, imp: provenWrong ? 3 : 4, text: provenWrong ? base.text.replace("worked out", "re-worked") + " The old calendar had failed them." : base.text });
        }
        break;
      }
    }
  }
}
