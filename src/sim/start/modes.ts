// Start modes (§3.1, §3.4), driven by src/data/modes.json. Every mode but the Wreck is a list of "spawns":
// peoples placed on the map at a given era, as one realm or many, with Houses, libraries and riders.
import modesData from "../../data/modes.json";
import { emit } from "../chronicle";
import { CLASSIC_PEOPLES, POOL_PEOPLES, SPECIES, TECHS } from "../content";
import { createCulture, factionName, placeName } from "../culture";
import { hashSeed, Rng } from "../rng";
import type { Culture, Faction, PopGroup, Settlement, SimState, SpeciesId } from "../state";
import { T } from "../state";
import type { Simulation } from "../sim";
import { newCharacter, newHouse } from "../systems/characters";
import { AGE, newDragon, SPECIES_BY_CLIMATE, supervolcano } from "../systems/dragons";
import { newFaction } from "../systems/factions";
import { nativeFaith, newFaith } from "../systems/faith";
import { addRecord } from "../systems/knowledge";
import { bond } from "../systems/riders";
import { baseCapacity, newSettlement, recomputeCatchments } from "../systems/settlements";
import { Biome } from "../types";
import { clamp01 } from "../util";

export type Placement = "best" | "own_continent" | "cradle" | "forest" | "mountain" | "near_volcano" | "everywhere";

export interface SpawnSpec {
  species: SpeciesId | "*";
  groups: number;
  count: number;
  era: number;
  placement: Placement;
  realm: "one" | "each";
  houses: number;
  riders?: number;
  bloodlines?: number;
  libraries?: boolean;
  rMul?: number;
  mixed?: Partial<Record<SpeciesId, number>>;
}

export interface ModeDef {
  id: string;
  group: string;
  name: string;
  blurb: string;
  wreck?: boolean;
  natives?: boolean;
  defaults?: { dragonAbundance?: number; seawormDensity?: number };
  peoples?: SpawnSpec[];
  eruptions?: number;
  fillVolcanoes?: boolean;
  dragonCap?: number;
  fall?: boolean;
  /** the mode's own era speed (F10), multiplied by the setup's Era pace */
  eraPace?: number;
  longNight?: number;
}

export const MODES: ModeDef[] = (modesData as unknown as { modes: ModeDef[] }).modes;
export const MODE_INDEX: Record<string, ModeDef> = Object.fromEntries(MODES.map((m) => [m.id, m]));

/** The peoples a mode or the setup screen has switched on (default: the classic peoples plus a few drawn from the pool, §39). */
export function enabledPeoples(state: SimState): SpeciesId[] {
  const chosen = state.setup.nativeRaces;
  // a chosen list that names any possible people (§39) is exact; one of classic peoples only still draws the pool
  const list = !chosen ? worldPeoples(state.setup.seed, state.setup.extraPeoples)
    : chosen.some((s) => SPECIES[s]?.pool) ? chosen
    : [...chosen, ...worldPeoples(state.setup.seed, state.setup.extraPeoples).filter((s) => SPECIES[s]?.pool)];
  return list.filter((s) => SPECIES[s] && !SPECIES[s].hybrid);
}
/** The classic peoples and the ones this seed draws from the 100 possible peoples. Its own seeded stream, so it never moves history's dice. */
export function worldPeoples(seed: number, extra = 4): SpeciesId[] {
  const pool = [...POOL_PEOPLES];
  new Rng(hashSeed("peoples", seed)).shuffle(pool);
  return [...CLASSIC_PEOPLES, ...pool.slice(0, Math.max(0, Math.min(pool.length, extra)))];
}

const FOREST = new Set<number>([Biome.FOREST, Biome.DEEP_FOREST]);
const MOUNTAIN = new Set<number>([Biome.HILLS, Biome.HIGH_MOUNTAINS]);

interface Ctx {
  state: SimState;
  rng: Rng;
  baseK: Float32Array;
  placed: number[];
  claimed: Map<SpeciesId, number>;
  taken: Set<number>;
  cradle: number;
  volcDist: Uint8Array;
  flight: Uint8Array;
  everywhere: number;
}

/** Tiles under an active Burning Flight path (no people would settle there knowingly). */
export function flightTiles(state: SimState): Uint8Array {
  const out = new Uint8Array(state.world.grid.count);
  for (const c of state.world.chains) {
    if (c.volcanoes.some((v) => state.world.volcanoes[v].state !== "EXTINCT")) for (const t of c.flight.tiles) out[t] = 1;
  }
  return out;
}

function pickContinent(ctx: Ctx, sp: SpeciesId, spec: SpawnSpec): number {
  const { state, rng } = ctx;
  const conts = state.world.continents.filter((c) => c.area > 40);
  if (spec.placement === "cradle") {
    if (ctx.cradle < 0) {
      const big = conts.filter((c) => c.area > 150);
      ctx.cradle = rng.weighted(big.length ? big : conts, (big.length ? big : conts).map((c) => c.area)).id;
    }
    return ctx.cradle;
  }
  if (spec.placement === "own_continent") {
    const had = ctx.claimed.get(sp);
    if (had !== undefined) return had;
    const free = conts.filter((c) => !ctx.taken.has(c.id) && c.id !== ctx.cradle);
    const pool = free.length ? free : conts;
    const c = rng.weighted(pool, pool.map((x) => x.area)).id;
    ctx.claimed.set(sp, c);
    ctx.taken.add(c);
    return c;
  }
  if (spec.placement === "everywhere") {
    const sorted = [...conts].sort((a, b) => b.area - a.area);
    return sorted[ctx.everywhere++ % sorted.length].id;
  }
  return -1;
}

function siteFor(ctx: Ctx, sp: SpeciesId, spec: SpawnSpec, continent: number): number {
  const { state, rng, baseK } = ctx;
  const { tiles, grid } = state.world;
  const def = SPECIES[sp];
  const spacing = spec.placement === "cradle" ? 5 : 6;
  for (const strict of [true, false]) {
    let best = -1;
    let bestScore = 0;
    for (let tries = 0; tries < 700; tries++) {
      const t = rng.int(0, grid.count - 1);
      if (!tiles.land[t] || tiles.biome[t] === Biome.VOLCANIC_CALDERA || state.tileSettlement[t] >= 0) continue;
      if (continent >= 0 && tiles.continent[t] !== continent) continue;
      if (ctx.placed.some((p) => grid.distance(p, t) < (strict ? spacing : 3))) continue;
      const b = tiles.biome[t];
      const nearV = spec.placement === "near_volcano";
      if (strict && (ctx.flight[t] || (!nearV && ctx.volcDist[t] < 3))) continue;
      if (strict) {
        if (spec.placement === "forest" && !FOREST.has(b)) continue;
        if (spec.placement === "mountain" && !MOUNTAIN.has(b)) continue;
        if (spec.placement === "near_volcano" && (ctx.volcDist[t] < 1 || ctx.volcDist[t] > 3)) continue;
      }
      let sc = 0.01;
      for (const h of grid.within(t, 1)) sc += baseK[h] * def.biomeAffinity[tiles.biome[h]] + (def.underground ? tiles.underground[h] * 0.3 : 0);
      if (ctx.flight[t]) sc *= 0.3;
      sc *= 0.8 + rng.next() * 0.4;
      if (sc > bestScore) {
        bestScore = sc;
        best = t;
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

function group(rng: Rng, sp: SpeciesId, culture: number, count: number): PopGroup {
  const def = SPECIES[sp];
  return { species: sp, variant: "", culture, count, traits: def.traits.map((t) => clamp01(t + rng.normal() * 0.04)), layer: def.underground ? 1 : 0, exposure: {} };
}

/** Noble Houses for a town: heads, spouses and children, as in the Wreck. Returns the heads. */
function seedHouses(state: SimState, rng: Rng, town: Settlement, f: Faction, culture: Culture, n: number): number[] {
  const heads: number[] = [];
  const def = SPECIES[culture.species];
  const t = () => def.traits.map((m) => clamp01(m + rng.normal() * def.traitSpread));
  const L = (def.lifespan[0] + def.lifespan[1]) / 2;
  for (let h = 0; h < n; h++) {
    const house = newHouse(state, rng, culture.id, -1, town.id, true);
    const head = newCharacter(state, rng, {
      house: house.id, species: culture.species, culture: culture.id, born: state.year - rng.int(def.maturity + 4, Math.round(L * 0.6)),
      settlement: town.id, faction: f.id, traits: t(),
    });
    head.role = "steward";
    house.founder = head.id;
    head.spouse = -2;
    heads.push(head.id);
    for (let k = rng.int(0, 3); k > 0; k--) {
      const child = newCharacter(state, rng, {
        house: house.id, species: culture.species, culture: culture.id, born: state.year - rng.int(0, def.maturity + 10),
        settlement: town.id, faction: f.id, traits: t(), father: head.sex === 1 ? head.id : -1, mother: head.sex === 0 ? head.id : -1,
      });
      head.children.push(child.id);
    }
  }
  return heads;
}

const lead = (st: SimState, id: number) => st.characters[id].traits[T.LEADERSHIP] + st.characters[id].traits[T.PIETY] * 0.3;

function giveEra(rng: Rng, f: Faction, era: number) {
  for (const t of TECHS) {
    if (t.era > era) continue;
    f.tech.known[t.index] = f.tech.everKnown[t.index] = 1;
    if (t.res.length) f.tech.toolStock[t.index] = rng.int(30, 70);
  }
}

const GOV_BY_SIZE = (pop: number, era: number) => (pop > 4000 && era >= 3 ? "Kingdom" : pop > 600 ? "Chiefdom" : "Camp");

function nearestActiveVolcano(state: SimState, tile: number): number {
  let best = -1;
  let bd = Infinity;
  for (const v of state.world.volcanoes) {
    if (v.state === "EXTINCT" || !DRAGON_SPECIES_BY(v.climate)) continue;
    const d = state.world.grid.distance(tile, v.tile);
    if (d < bd) {
      bd = d;
      best = v.id;
    }
  }
  return best;
}
const DRAGON_SPECIES_BY = (climate: string) => (SPECIES_BY_CLIMATE[climate] ? { id: SPECIES_BY_CLIMATE[climate] } : undefined);

/** Riders for the realm: bonded adult dragons of the nearest fire mountain's kind. */
function seedRiders(state: SimState, rng: Rng, town: Settlement, f: Faction, heads: number[], riders: number, bloodlines: number) {
  const lines = heads.slice(0, Math.max(1, bloodlines));
  for (const h of lines) state.houses[state.characters[h].house].isBloodline = true;
  const vid = nearestActiveVolcano(state, town.tile);
  const kind = vid >= 0 ? DRAGON_SPECIES_BY(state.world.volcanoes[vid].climate) : undefined;
  if (!kind) return;
  // riders come from the bloodline Houses: their heads first, then their grown children
  const cands: number[] = [];
  for (const h of lines) {
    const head = state.characters[h];
    cands.push(h, ...head.children.filter((c) => state.year - state.characters[c].born >= SPECIES[head.species].maturity));
  }
  for (let k = 0; k < riders && k < cands.length; k++) {
    const c = state.characters[cands[k % cands.length]];
    const d = newDragon(state, rng, kind.id, -1, state.year - rng.int(20, 90));
    d.tile = town.tile;
    d.tamedAt = town.id;
    d.name ||= rng.pick(["Pride", "Ember", "Vigil", "Cinder", "Oath", "Valour", "Morrow", "Brand", "Tempest", "Dusk"]);
    bond(state, c, d);
  }
  addRecord(state, town, { kind: "CODEX", subject: "FORGE_HATCHING", integrity: 1 });
  void f;
}

/** Spawn every people a mode lists. */
export function spawnPeoples(state: SimState, rng: Rng, mode: ModeDef): void {
  const { grid } = state.world;
  const volcTiles = state.world.volcanoes.filter((v) => v.state !== "EXTINCT").map((v) => v.tile);
  const ctx: Ctx = {
    state, rng, baseK: baseCapacity(state), placed: [], claimed: new Map(), taken: new Set(), cradle: -1,
    volcDist: grid.bfsDistance(volcTiles, () => true, 6), flight: flightTiles(state), everywhere: 0,
  };
  const peoples = enabledPeoples(state);
  // The Fall: one fallen empire, one creed for every survivor
  const fallFaith = { id: -1 };
  const founderCultures: number[] = [];
  for (const spec of mode.peoples ?? []) {
    const species = spec.species === "*" ? peoples : peoples.includes(spec.species) || mode.fall ? [spec.species] : [];
    for (const sp of species) {
      const shared = new Map<string, Culture>();
      const cultureFor = (s: SpeciesId, cont: number, biome: number) => {
        const key = spec.realm === "one" || mode.fall ? s : `${s}:${cont}`;
        let c = shared.get(key);
        if (!c) {
          c = createCulture(state, rng, s, undefined, -1, biome);
          if (spec.rMul) c.rMul = spec.rMul;
          shared.set(key, c);
        }
        return c;
      };
      let realm: Faction | null = null;
      let realmHeads: number[] = [];
      for (let g = 0; g < spec.groups; g++) {
        const cont = pickContinent(ctx, sp, spec);
        const tile = siteFor(ctx, sp, spec, cont);
        if (tile < 0) continue;
        ctx.placed.push(tile);
        const culture = cultureFor(sp, state.world.tiles.continent[tile], state.world.tiles.biome[tile]);
        const count = Math.round(spec.count * (0.85 + rng.next() * 0.3));
        const pops = [group(rng, sp, culture.id, count)];
        for (const [m, share] of Object.entries(spec.mixed ?? {}) as [SpeciesId, number][]) {
          if (!SPECIES[m] || (!peoples.includes(m) && !mode.fall)) continue;
          const mc = cultureFor(m, state.world.tiles.continent[tile], state.world.tiles.biome[tile]);
          mc.faith = culture.faith;
          pops.push(group(rng, m, mc.id, Math.round(count * share)));
        }
        const town = newSettlement(state, tile, realm?.id ?? -1, culture.id, placeName(rng, culture), pops);
        town.food = 0.8;
        const total = pops.reduce((a, p) => a + p.count, 0);
        let f: Faction;
        const isNew = !realm;
        if (realm) {
          f = realm;
          town.faction = f.id;
        } else {
          const tribe = spec.era <= 1 && total < 200;
          f = newFaction(state, rng, town, { name: factionName(rng, culture, town.name, tribe), government: GOV_BY_SIZE(total * (spec.realm === "one" ? spec.groups : 1), spec.era) });
          giveEra(rng, f, spec.era);
          if (spec.realm === "one") realm = f;
        }
        // faith: the Fall's imperial creed, else the culture's own
        if (mode.fall) {
          if (fallFaith.id < 0) fallFaith.id = newFaith(state, { name: "the Imperial Creed", culture: culture.id, holySite: town.id, dragonStance: "INDIFFERENT" }).id;
          culture.faith = fallFaith.id;
          for (const p of pops) state.cultures[p.culture].faith = fallFaith.id;
        } else if (culture.faith < 0) {
          nativeFaith(state, rng, culture, town.id, ctx.volcDist[tile] <= 4);
        }
        for (const p of pops) if (state.cultures[p.culture].faith < 0) state.cultures[p.culture].faith = culture.faith;
        f.faith = culture.faith;
        // books: every tech of their era and the next (the next only partly understood)
        if (spec.libraries) {
          for (const t of TECHS) {
            if (t.era > spec.era + 1) continue;
            if (t.era === spec.era + 1 && !rng.chance(0.5)) continue;
            addRecord(state, town, { kind: "TECH", subject: t.id, integrity: t.era <= spec.era ? 0.8 + rng.next() * 0.2 : 0.5 + rng.next() * 0.3 });
          }
          addRecord(state, town, { kind: "HISTORY", subject: mode.fall ? "the_empire" : `elder-${culture.id}`, integrity: 1 });
        }
        recomputeCatchments(state);
        const heads = seedHouses(state, rng, town, f, culture, spec.houses);
        if (isNew) {
          realmHeads = heads;
          const ruler = state.characters[[...heads].sort((a, b) => lead(state, b) - lead(state, a))[0]];
          if (ruler) {
            ruler.role = "ruler";
            ruler.titles.push(spec.era <= 1 ? rng.pick(["Chieftain", "Elder", "Speaker"]) : f.government === "Kingdom" ? "King" : "Lord");
            f.ruler = ruler.id;
            f.rulingHouse = ruler.house;
            f.dynasties.push({ house: ruler.house, from: state.year });
          }
          if (spec.riders) seedRiders(state, rng, town, f, realmHeads, spec.riders, spec.bloodlines ?? 1);
        }
        founderCultures.push(culture.id);
      }
    }
  }
  recomputeCatchments(state);
  state.ext.founderCultures = [...new Set(founderCultures)];
}

// ---- after the dragons exist ------------------------------------------------------------------------
export function afterInit(sim: Simulation, mode: ModeDef): void {
  // research speed for the whole run (F10): the setup's Era pace times the mode's own
  sim.state.ext.eraPace = (sim.state.setup.eraPace ?? 1) * (mode.eraPace ?? 1);
  const state = sim.state;
  const rng = sim.rng("mode");
  if (mode.eruptions) state.ext.eruptionMul = mode.eruptions;
  if (mode.fillVolcanoes) {
    for (const v of state.world.volcanoes) {
      if (v.state === "EXTINCT") continue;
      const kind = DRAGON_SPECIES_BY(v.climate);
      if (!kind) continue;
      const want = v.sizeTier + 1;
      for (let k = v.residents.length; k < want; k++) newDragon(state, rng, kind.id, v.id, state.year - rng.int(AGE.YOUNG, 500));
      if (v.state === "DORMANT") v.state = "ACTIVE";
    }
    state.ext.dragonsAlive = state.livingDragons.length;
  }
  if (mode.dragonCap) {
    // no hidden clutches in a twilight: when a kind is gone, it is gone (§17 Twilight sheet)
    state.ext.noHiddenClutches = true;
    // the last dragons: keep the oldest, the rest died before history began
    const keep = new Set([...state.livingDragons].sort((a, b) => state.dragons[a].born - state.dragons[b].born).slice(0, mode.dragonCap));
    for (const id of state.livingDragons) {
      if (keep.has(id)) continue;
      const d = state.dragons[id];
      d.died = 0;
      d.deathCause = "before history began";
      if (d.lair >= 0) state.world.volcanoes[d.lair].residents = state.world.volcanoes[d.lair].residents.filter((x) => x !== id);
    }
    state.livingDragons = state.livingDragons.filter((id) => keep.has(id));
    state.eggs = state.eggs.filter((e) => keep.has(e.mother));
    state.ext.dragonsAlive = state.livingDragons.length;
    state.ext.dragonsDirty = true;
    emit(state, { type: "opening", imp: 5, tile: -1, text: `Year 1. Only ${state.livingDragons.length} dragons were left in the world, most of them very old. The peoples had books, iron and ambition, and gunpowder was not far off.` });
  }
  if (mode.longNight) {
    const active = state.world.volcanoes.filter((v) => v.state !== "EXTINCT");
    const biggest = active.sort((a, b) => b.sizeTier - a.sizeTier)[0];
    if (biggest) supervolcano(state, rng, biggest.id);
    state.ext.darkYears = mode.longNight;
    // half as many as they should be
    for (const s of state.settlements) for (const g of s.pops) g.count = Math.max(10, Math.round(g.count * 0.5));
  }
  if (mode.fall) {
    const towns = state.settlements.filter((s) => s.alive);
    for (const s of towns) if (rng.chance(0.4)) s.plague = 0.15 + rng.next() * 0.2;
    const empire = `${rng.pick(["Empire", "Dominion", "Concord", "Imperium"])} of ${placeName(rng, state.cultures[towns[0]?.culture ?? 0])}`;
    state.ext.fallenEmpire = empire;
    emit(state, {
      type: "opening", imp: 5, tile: towns[0]?.tile ?? -1, settlements: towns.slice(0, 4).map((s) => s.id),
      text: `Year 1. The ${empire}, which had ruled every shore of the world, fell in a single season to plague and civil war. ${towns.length} of its cities survived, each alone now, each with libraries it could no longer use.`,
    });
  }
  if (mode.id !== "WRECK" && !mode.fall && !mode.dragonCap && state.settlements.length) {
    const n = state.settlements.length;
    emit(state, { type: "opening", imp: 4, tile: -1, text: `Year 1. ${mode.name}: ${n} settlement${n === 1 ? "" : "s"} of ${new Set(state.settlements.flatMap((s) => s.pops.map((p) => p.species))).size} peoples stood in an unwritten world.` });
  }
  if (!state.settlements.length) emit(state, { type: "opening", imp: 4, tile: -1, text: "Year 1. The land was empty of peoples. Only the fire mountains and their dragons waited." });
}
