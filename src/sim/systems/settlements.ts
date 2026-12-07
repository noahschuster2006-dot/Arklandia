// Settlements, carrying capacity, growth, famine and colonisation (§4.3, §9.1, §12.3, §20 F1).
import { EXPAND_MUL, policyOf } from "../faction";
import { goldenAge } from "../god";
import { townMagic } from "./magic";
import { mountReach } from "./mounts";
import { makeRuin } from "./ruins";
import biomeData from "../../data/biomes.json";
import { emit, fmt } from "../chronicle";
import { SPECIES, TECH_INDEX, TUNING } from "../content";
import { placeName } from "../culture";
import type { Rng } from "../rng";
import type { PopGroup, Settlement, SimState } from "../state";
import { Biome } from "../types";
import { clamp, foodMultiplier, settlementPop } from "../util";
import { groupPlagueResist, groupR } from "./peoples";

const BIOME_BASE: number[] = biomeData.biomes.map((b) => b.baseCapacity);

/** Static per-tile capacity before tech and species (cached on state.ext). */
export function baseCapacity(state: SimState): Float32Array {
  let cache = state.ext.baseK as Float32Array | undefined;
  if (cache) return cache;
  const { tiles, grid } = state.world;
  cache = new Float32Array(grid.count);
  for (let i = 0; i < grid.count; i++) {
    if (!tiles.land[i]) continue;
    let k = BIOME_BASE[tiles.biome[i]] * (0.4 + tiles.fertility[i] * 0.6);
    if (tiles.riverFlow[i] > 0) k *= 1.35;
    cache[i] = k;
  }
  state.ext.baseK = cache;
  return cache;
}

export function newSettlement(state: SimState, tile: number, faction: number, culture: number, name: string, pops: PopGroup[]): Settlement {
  const s: Settlement = {
    id: state.nextId.settlement++,
    name,
    nameHistory: [{ name, year: state.year }],
    tile,
    founded: state.year,
    faction,
    culture,
    pops,
    food: 0.5,
    wealth: 0,
    walls: 0,
    buildings: [],
    records: [],
    catchment: [],
    K: 0,
    alive: true,
    fell: -1,
    fellCause: "",
    peakPop: 0,
    burned: 0,
    dragonDeaths: 0,
    founderChar: -1,
    flightObservations: {},
    calendars: [],
    tension: 0,
    plague: 0,
    holySite: -1,
  };
  state.settlements.push(s);
  state.tileSettlement[tile] = s.id;
  state.ext.catchmentDirty = true;
  return s;
}

/** Catchment radius grows with trade and transport tech. */
function catchmentRadius(state: SimState, s: Settlement): number {
  const f = state.factions[s.faction];
  if (!f) return 1;
  if (f.tech.known[TECH_INDEX.RAIL]) return 3;
  if (f.tech.known[TECH_INDEX.COINAGE]) return 2;
  return 1;
}

/** Recompute which tiles feed which settlement (multi-source BFS, nearest wins). */
export function recomputeCatchments(state: SimState): void {
  const { grid, tiles } = state.world;
  const owner = state.tileOwner;
  owner.fill(-1);
  const dist = new Int16Array(grid.count).fill(32767);
  let frontier: number[] = [];
  const radius: number[] = [];
  for (const s of state.settlements) {
    s.catchment = [];
    if (!s.alive) continue;
    owner[s.tile] = s.id;
    dist[s.tile] = 0;
    radius[s.id] = catchmentRadius(state, s);
    frontier.push(s.tile);
  }
  for (let d = 1; frontier.length; d++) {
    const next: number[] = [];
    for (const h of frontier) {
      const sid = owner[h];
      if (d > radius[sid]) continue;
      for (let k = 0; k < 6; k++) {
        const n = grid.neighbors[h * 6 + k];
        if (n < 0 || owner[n] >= 0 || !tiles.land[n]) continue;
        owner[n] = sid;
        dist[n] = d;
        next.push(n);
      }
    }
    frontier = next;
  }
  for (let i = 0; i < grid.count; i++) if (owner[i] >= 0) state.settlements[owner[i]].catchment.push(i);
  state.ext.catchmentDirty = false;
}

/** Carrying capacity for one species in a settlement (§4.3). Underground layers add room for delvers. */
export function capacityFor(state: SimState, s: Settlement, species: PopGroup["species"]): number {
  const baseK = baseCapacity(state);
  const { tiles } = state.world;
  const sp = SPECIES[species];
  const f = state.factions[s.faction];
  const food = f ? foodMultiplier(f) : 1;
  let k = 0;
  for (const t of s.catchment) {
    k += baseK[t] * sp.biomeAffinity[tiles.biome[t]] * (1 - tiles.scorch[t] * 0.8);
    if (sp.underground && tiles.underground[t]) {
      const fungus = f?.tech.known[TECH_INDEX.FUNGUS_FARMING] ? 0.35 : 0.12;
      k += tiles.underground[t] * fungus;
    }
  }
  const coastalBonus = s.catchment.some((t) => tiles.biome[t] === Biome.COAST) && f?.tech.known[TECH_INDEX.FISHING] ? 1.1 : 1;
  const deeps = s.buildings.includes("gw_hold_deeps") ? 1.2 : 1;
  // Water and Life mages water and bless the fields (§21.2)
  const magic = 1 + Math.min(0.3, (townMagic(state, s, "WATER") + townMagic(state, s, "LIFE")) * 0.02);
  const golden = goldenAge(state, f) ? 1.1 : 1;
  return Math.max(8, k * TUNING.KBASE * food * coastalBonus * deeps * magic * golden * (sp.density ?? 1));
}

/** Yearly regional harvest factor (weather), shared by nearby settlements via noise-free hashing. */
function harvestFactor(state: SimState, rng: Rng, s: Settlement): number {
  const dark = (state.ext.darkYears as number) ?? 0;
  const regional = (state.ext.harvest as Record<number, number>)?.[state.world.tiles.continent[s.tile]] ?? 1;
  const local = 0.92 + rng.next() * 0.16;
  const ash = (state.ext.ash as Record<number, number>)?.[s.id] ?? 0;
  // Light mages lift the dark years locally (§21.2)
  const light = Math.min(0.4, townMagic(state, s, "LIGHT") * 0.08);
  return regional * local * (dark > 0 ? 0.45 + light : 1) * (ash > state.year ? 0.6 + light : 1);
}

export function rollHarvests(state: SimState, rng: Rng): void {
  const h: Record<number, number> = {};
  for (const c of state.world.continents) h[c.id] = clamp(1 + rng.normal() * 0.09, 0.65, 1.2);
  h[-2] = clamp(1 + rng.normal() * 0.09, 0.65, 1.2);
  state.ext.harvest = h;
}

export function growSettlements(state: SimState, rng: Rng): void {
  if (state.ext.catchmentDirty) recomputeCatchments(state);
  // F1 founder vigor applies to each people (culture) while it is small
  const culturePop: number[] = [];
  for (const s of state.settlements) if (s.alive) for (const g of s.pops) culturePop[g.culture] = (culturePop[g.culture] ?? 0) + g.count;
  for (const s of state.settlements) {
    if (!s.alive) continue;
    const total = settlementPop(s);
    const harvest = harvestFactor(state, rng, s);
    let worstK = Infinity;
    for (const g of s.pops) {
      const sp = SPECIES[g.species];
      const K = capacityFor(state, s, g.species) * harvest;
      if (K < worstK) worstK = K;
      // Founder vigor (F1): small peoples grow up to 3x faster, tapering by 2,000.
      // F1 founder vigor: a small people grows up to 3x faster (capped near 6.6%/yr, so it evens out small
      // groups rather than turbo-charging the fast breeders), tapering by 2,000.
      const fp = culturePop[g.culture] ?? total;
      const top = Math.max(1, Math.min(3, 0.066 / sp.r));
      const vigor = fp < 500 ? top : fp < 2000 ? top - ((top - 1) * (fp - 500)) / 1500 : 1;
      const pressure = (state.ext.dragonPressure as Record<number, number>)?.[s.id] ?? 0;
      const plagueDeaths = s.plague > 0 ? Math.min(g.count * 0.6, g.count * s.plague * (1 - groupPlagueResist(g)) * sp.plagueMul) : 0;
      const r = groupR(g) * (state.cultures[g.culture]?.rMul ?? 1) * vigor * (1 - Math.min(0.9, pressure * 0.5));
      let delta = r * g.count * (1 - total / K) - plagueDeaths;
      // Famine: above capacity, the stores run down first, then people die.
      if (total > K) {
        const deficit = (total - K) / total;
        if (s.food > deficit) {
          s.food -= deficit;
          delta = Math.max(delta, 0);
        } else {
          delta -= g.count * Math.min(0.25, deficit * 0.6);
        }
      } else {
        s.food = Math.min(1, s.food + 0.08);
      }
      g.count = Math.max(0, g.count + delta);
    }
    s.K = worstK;
    s.plague = Math.max(0, s.plague - 0.05);
    s.pops = s.pops.filter((g) => g.count >= 1);
    const now = settlementPop(s);
    if (now > s.peakPop) s.peakPop = now;
    if (now < 3) abandonSettlement(state, s, s.plague > 0 ? "plague" : "decline");
  }
}

export function abandonSettlement(state: SimState, s: Settlement, cause: string): void {
  if (!s.alive) return;
  s.alive = false;
  s.fell = state.year;
  s.fellCause = cause;
  s.pops = [];
  state.tileSettlement[s.tile] = -1;
  state.ext.catchmentDirty = true;
  makeRuin(state, s.id, cause);
  const imp = s.peakPop > 20000 ? 4 : s.peakPop > 2000 ? 3 : 2;
  emit(state, {
    type: "settlement_fell",
    imp,
    text: `${s.name} was abandoned (${cause}). At its height it held ${fmt.n(s.peakPop)} people.`,
    tile: s.tile,
    settlements: [s.id],
    factions: [s.faction],
  });
}

/** Choose a site for a new settlement within reach of `from` (§12.3 migration). */
export function findColonySite(state: SimState, rng: Rng, from: Settlement, species: PopGroup["species"], maxDist: number, allowSea: boolean): number {
  const { grid, tiles } = state.world;
  const baseK = baseCapacity(state);
  const sp = SPECIES[species];
  const pressure = state.ext.tileDanger as Float32Array | undefined;
  const seen = new Map<number, number>([[from.tile, 0]]);
  let frontier = [from.tile];
  let best = -1;
  let bestScore = 0;
  for (let d = 1; d <= maxDist && frontier.length; d++) {
    const next: number[] = [];
    for (const h of frontier) {
      for (let k = 0; k < 6; k++) {
        const n = grid.neighbors[h * 6 + k];
        if (n < 0 || seen.has(n)) continue;
        const land = tiles.land[n] === 1;
        // Coastal hops over shallow water only (Seaworms rule the deep, §10).
        if (!land && !(allowSea && tiles.oceanDepth[n] === 1)) continue;
        seen.set(n, d);
        next.push(n);
        if (!land || d < 2) continue;
        if (state.tileOwner[n] >= 0 || tiles.biome[n] === Biome.VOLCANIC_CALDERA) continue;
        let tooClose = false;
        let potential = 0;
        for (const m of grid.within(n, 1)) {
          if (state.tileSettlement[m] >= 0) tooClose = true;
          if (state.tileOwner[m] < 0 && tiles.land[m]) potential += baseK[m] * sp.biomeAffinity[tiles.biome[m]];
        }
        if (tooClose) continue;
        const danger = pressure ? pressure[n] : 0;
        const score = potential * (1 - Math.min(0.97, danger * 0.97)) * (tiles.riverFlow[n] > 0 ? 1.3 : 1) / (1 + d * 0.12) * (0.8 + rng.next() * 0.4);
        if (score > bestScore) {
          bestScore = score;
          best = n;
        }
      }
    }
    frontier = next;
  }
  return bestScore > 0.6 ? best : -1;
}

export function colonise(state: SimState, rng: Rng, onFound: (s: Settlement, from: Settlement) => void): void {
  const list = state.settlements.filter((s) => s.alive);
  for (const s of list) {
    const total = settlementPop(s);
    if (total < 40 || total < s.K * TUNING.COLONY_PRESSURE) continue;
    const pol = policyOf(state, s.faction);
    if (!rng.chance(0.22 * (pol ? EXPAND_MUL[pol.expand] : 1))) continue;
    // a town that found no free land recently does not search again for a while
    const noSite = (state.ext.noSite as Record<number, number>) ?? (state.ext.noSite = {});
    if ((noSite[s.id] ?? -1) > state.year) continue;
    const g = s.pops.reduce((a, b) => (b.count > a.count ? b : a));
    const f = state.factions[s.faction];
    const sailing = !!f?.tech.known[TECH_INDEX.SAILING];
    const site = findColonySite(state, rng, s, g.species, (sailing ? 8 : 6) + mountReach(state, f), sailing);
    if (site < 0) {
      noSite[s.id] = state.year + 10 + rng.int(0, 10);
      continue;
    }
    const share = 0.1 + rng.next() * 0.06;
    const moved: PopGroup[] = s.pops.map((p) => {
      const n = p.count * share;
      p.count -= n;
      return { ...p, count: n, traits: [...p.traits], exposure: { ...p.exposure } };
    }).filter((p) => p.count >= 1);
    const culture = state.cultures[s.culture];
    const ns = newSettlement(state, site, s.faction, s.culture, placeName(rng, culture), moved);
    onFound(ns, s);
  }
}

export { BIOME_BASE };
