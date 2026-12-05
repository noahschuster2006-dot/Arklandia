// Climate over millennia (§23). A slow global temperature curve wanders between ice ages and warm ages,
// with dips after great eruptions. Every few decades the world is re-read against it: tundra and desert
// advance and retreat, forests shift, the sea rises over low coasts (drowning towns that have no Sea Wall)
// or falls to open land bridges between shores, and volcanoes change climate, so dragons follow.
import climateData from "../../data/climate.json";
import { emit } from "../chronicle";
import type { Rng } from "../rng";
import type { SimState } from "../state";
import { Biome, OceanDepth, WORLD_SEA_LEVEL } from "../types";
import type { VolcanoClimate } from "../types";
import { classifyBiomes } from "../worldgen/climate";
import { climateFor } from "../worldgen/volcanoes";
import biomeData from "../../data/biomes.json";
import { abandonSettlement } from "./settlements";

export const CLIMATE = climateData;
const BIOME_BASE: number[] = biomeData.biomes.map((b) => b.baseCapacity);

export interface ClimateState {
  /** global temperature anomaly (0 = the world as generated) */
  anom: number;
  target: number;
  /** year the curve turns toward a new target */
  turn: number;
  /** sea level shift (elevation units) */
  sea: number;
  /** bumped when tiles change, so the map redraws */
  ver: number;
  /** the age the world is in, if it is a marked one */
  age: string;
  ageSince: number;
  /** tiles the sea took, and the land they were */
  flooded: Record<number, number>;
  /** shallows that rose as land bridges */
  bridges: number[];
  /** the anomaly every 50 years, for the graph */
  history: [number, number][];
}

export function climateOf(state: SimState): ClimateState {
  return ((state.ext.climate as ClimateState) ??= {
    anom: 0, target: 0, turn: 0, sea: 0, ver: 0, age: "", ageSince: 0, flooded: {}, bridges: [], history: [],
  });
}

/** The biomes as generated, kept so the climate can return to them. */
function biome0(state: SimState): Uint8Array {
  return ((state.ext.biome0 as Uint8Array) ??= state.world.tiles.biome.slice());
}

/** Effective anomaly this year: the curve plus any volcanic winter. */
export function effectiveAnomaly(state: SimState): number {
  const c = climateOf(state);
  return c.anom - (((state.ext.darkYears as number) ?? 0) > 0 ? CLIMATE.volcanicWinter : 0);
}

export function climateStep(state: SimState, rng: Rng): void {
  const c = climateOf(state);
  biome0(state);
  if (state.year % CLIMATE.step === 0) {
    if (state.year >= c.turn) {
      // a new half-cycle: wander toward another point of the curve
      c.target = rng.range(-CLIMATE.amp, CLIMATE.amp);
      c.turn = state.year + rng.int(CLIMATE.cycle[0] / 2, CLIMATE.cycle[1] / 2);
    }
    const left = Math.max(CLIMATE.step, c.turn - state.year);
    c.anom += ((c.target - c.anom) * CLIMATE.step) / left + rng.range(-CLIMATE.noise, CLIMATE.noise);
    c.anom = Math.max(-CLIMATE.amp * 1.2, Math.min(CLIMATE.amp * 1.2, c.anom));
  }
  if (state.year % CLIMATE.reclassify !== 0 || state.year === 0) return;
  c.history.push([state.year, Math.round(c.anom * 1000) / 1000]);
  if (c.history.length > 400) c.history.shift();
  markAge(state, rng, c);
  const changed = reread(state, rng, c);
  if (changed) {
    c.ver++;
    state.ext.catchmentDirty = true;
  }
  shiftVolcanoClimates(state, c);
}

function markAge(state: SimState, rng: Rng, c: ClimateState): void {
  const cold = c.anom < -CLIMATE.amp * 0.6, warm = c.anom > CLIMATE.amp * 0.6;
  const want = cold ? "cold" : warm ? "warm" : "";
  const was = c.age ? (CLIMATE.names.cold.includes(c.age) ? "cold" : "warm") : "";
  if (want === was) return;
  // leave an age only once well back toward the middle
  if (!want && Math.abs(c.anom) > CLIMATE.amp * 0.35) return;
  if (want) {
    c.age = rng.pick(CLIMATE.names[want as "cold" | "warm"]);
    c.ageSince = state.year;
    emit(state, {
      type: want === "cold" ? "ice_age" : "warm_age", imp: 4, tile: -1,
      text: want === "cold"
        ? `The winters lengthened, year on year, until no one living remembered a mild one. Later ages called it the ${c.age}: ice crept down from the north and the sea drew back from the shore.`
        : `The summers grew long and hot, generation after generation. Later ages called it the ${c.age}: the ice withdrew, the deserts spread and the sea came up over the low shores.`,
    });
  } else {
    emit(state, {
      type: "climate_age_end", imp: 3, tile: -1,
      text: `The ${c.age} ended after ${state.year - c.ageSince} years; the seasons came back to what the old songs described.`,
    });
    c.age = "";
  }
}

/** Re-read biomes, coasts and shallows against the current climate. Returns true if any tile changed. */
function reread(state: SimState, rng: Rng, c: ClimateState): boolean {
  const { grid, tiles } = state.world;
  const N = grid.count;
  const b0 = biome0(state);
  const baseK = state.ext.baseK as Float32Array | undefined;
  const anom = c.anom;
  const temp = new Float32Array(N);
  for (let i = 0; i < N; i++) temp[i] = tiles.temperature[i] + anom;
  // compare against the generated climate so only real shifts move a tile away from its first biome
  const atZero = classifyBiomes(grid, tiles.elevation, tiles.land, tiles.temperature, tiles.rainfall);
  const now = classifyBiomes(grid, tiles.elevation, tiles.land, temp, tiles.rainfall);
  let changed = false;
  const counts: Record<string, number> = {};
  const setBiome = (i: number, b: number) => {
    const old = tiles.biome[i];
    if (old === b) return;
    tiles.biome[i] = b;
    if (baseK && BIOME_BASE[old] > 0) baseK[i] *= BIOME_BASE[b] / BIOME_BASE[old];
    counts[`${old}>${b}`] = (counts[`${old}>${b}`] ?? 0) + 1;
    changed = true;
  };
  for (let i = 0; i < N; i++) {
    if (!tiles.land[i] || tiles.volcano[i] >= 0 || c.flooded[i] !== undefined) continue;
    let want = atZero[i] !== now[i] ? now[i] : b0[i];
    if (c.bridges.includes(i)) want = now[i];
    // deserts made by dragons or drought are slow to green again
    if (tiles.biome[i] === Biome.DESERT && want !== Biome.DESERT && rng.chance(CLIMATE.desertMemory)) continue;
    setBiome(i, want);
  }

  // the sea
  c.sea = anom * CLIMATE.seaPerDegree;
  const S = WORLD_SEA_LEVEL;
  const touches = (i: number, landWanted: number) => {
    for (let k = 0; k < 6; k++) {
      const n = grid.neighbors[i * 6 + k];
      if (n >= 0 && tiles.land[n] === landWanted) return true;
    }
    return false;
  };
  const shielded = (i: number) => {
    for (const t of grid.within(i, 2)) {
      const s = state.settlements[state.tileSettlement[t]];
      if (s?.alive && s.buildings.includes("gw_sea_wall")) return s;
    }
    return undefined;
  };
  const drowned: string[] = [];
  let where = -1;
  let floods = 0, bridges = 0, regained = 0;
  // flood: one ring of low coast per re-reading
  if (c.sea > 0) {
    const level = S + CLIMATE.floodBase + c.sea;
    const toFlood: number[] = [];
    for (let i = 0; i < N; i++) if (tiles.land[i] && tiles.volcano[i] < 0 && tiles.elevation[i] < level && touches(i, 0)) toFlood.push(i);
    for (const i of toFlood) {
      const wall = shielded(i);
      if (wall) continue;
      const sid = state.tileSettlement[i];
      const s = sid >= 0 ? state.settlements[sid] : undefined;
      if (s?.alive) {
        drowned.push(s.name);
        where = s.tile;
        abandonSettlement(state, s, "drowned by the rising sea");
      }
      c.flooded[i] = tiles.biome[i];
      tiles.land[i] = 0;
      tiles.biome[i] = Biome.OCEAN;
      tiles.oceanDepth[i] = OceanDepth.SHALLOW;
      if (baseK) baseK[i] = 0;
      floods++;
    }
  }
  // the sea falls back: drowned coasts and bridges
  for (const key of Object.keys(c.flooded)) {
    const i = Number(key);
    if (tiles.elevation[i] >= S + CLIMATE.floodBase + Math.max(0, c.sea)) {
      tiles.land[i] = 1;
      tiles.biome[i] = c.flooded[i];
      tiles.oceanDepth[i] = OceanDepth.LAND;
      if (baseK) baseK[i] = landK(state, i);
      delete c.flooded[i];
      regained++;
    }
  }
  const bridgeLevel = S + CLIMATE.bridgeBase + Math.min(0, c.sea);
  c.bridges = c.bridges.filter((i) => {
    if (tiles.elevation[i] > bridgeLevel || state.tileSettlement[i] >= 0) return true;
    tiles.land[i] = 0;
    tiles.biome[i] = Biome.OCEAN;
    tiles.oceanDepth[i] = OceanDepth.SHALLOW;
    if (baseK) baseK[i] = 0;
    floods++;
    return false;
  });
  // land bridges: one ring of shallows rises per re-reading
  if (c.sea < 0) {
    const rise: number[] = [];
    for (let i = 0; i < N; i++) if (!tiles.land[i] && c.flooded[i] === undefined && tiles.elevation[i] > bridgeLevel && touches(i, 1)) rise.push(i);
    for (const i of rise) {
      tiles.land[i] = 1;
      tiles.oceanDepth[i] = OceanDepth.LAND;
      tiles.biome[i] = temp[i] < 0.18 ? Biome.TUNDRA : Biome.PLAINS;
      // a bridge joins the land it grew from
      for (let k = 0; k < 6; k++) {
        const n = grid.neighbors[i * 6 + k];
        if (n >= 0 && tiles.land[n] && tiles.continent[n] >= 0) {
          tiles.continent[i] = tiles.continent[n];
          break;
        }
      }
      if (baseK) baseK[i] = landK(state, i);
      c.bridges.push(i);
      bridges++;
    }
  }
  if (floods || regained || bridges) changed = true;
  if (drowned.length) {
    emit(state, {
      type: "sea_rose", imp: drowned.length > 1 ? 4 : 3, tile: where,
      text: `The sea rose over the low shores${drowned.length ? `, and ${drowned.length === 1 ? drowned[0] : `${drowned.slice(0, -1).join(", ")} and ${drowned[drowned.length - 1]}`} went under the water` : ""}.`,
    });
  }
  if (bridges >= 6) {
    emit(state, { type: "land_bridge", imp: 3, tile: c.bridges[c.bridges.length - 1] ?? -1, text: `The sea drew back so far that ${bridges} stretches of shallows lay dry; herds and peoples could walk where boats had been needed.` });
  }
  return changed;
}

function landK(state: SimState, i: number): number {
  const { tiles } = state.world;
  return BIOME_BASE[tiles.biome[i]] * (0.4 + Math.max(0.5, tiles.fertility[i]) * 0.6);
}

/** Volcano climate zones follow the temperature: Frost Drakes push south in ice ages and so on. */
function shiftVolcanoClimates(state: SimState, c: ClimateState): void {
  const { grid, tiles, volcanoes } = state.world;
  const temp = new Float32Array(grid.count);
  for (let i = 0; i < grid.count; i++) temp[i] = tiles.temperature[i] + c.anom;
  if (!state.ext.volcClimate0) state.ext.volcClimate0 = volcanoes.map((v) => v.climate);
  const first0 = state.ext.volcClimate0 as VolcanoClimate[];
  const shifts: string[] = [];
  let first = -1;
  for (const v of volcanoes) {
    if (first0[v.id] === "PEAK") continue;
    // only a real shift moves a volcano away from the climate it was born with
    const atZero = climateFor(grid, v.tile, tiles.temperature, tiles.rainfall, tiles.biome, tiles.land);
    const now = climateFor(grid, v.tile, temp, tiles.rainfall, tiles.biome, tiles.land);
    const next: VolcanoClimate = now !== atZero ? now : first0[v.id];
    if (next === v.climate) continue;
    shifts.push(`${v.name} (${v.climate.toLowerCase()} to ${next.toLowerCase()})`);
    v.climate = next;
    if (first < 0) first = v.tile;
  }
  if (shifts.length >= 3) {
    emit(state, {
      type: "volcano_climate", imp: 3, tile: first,
      text: `The climate around ${shifts.length} fire-mountains changed, among them ${shifts.slice(0, 3).join(", ")}. Dragons bred for the old air began to fail there.`,
    });
  }
}
