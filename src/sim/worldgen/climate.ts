// Stage 3: temperature, rainfall and biomes (GAME_DESIGN.md §4.2).
import type { HexGrid } from "../hex";
import { WrappedNoise } from "../noise";
import type { Rng } from "../rng";
import { Biome, WORLD_SEA_LEVEL } from "../types";

export interface ClimateResult {
  temperature: Float32Array;
  rainfall: Float32Array;
}

/** Latitude in [0 equator, 1 pole] for a tile. */
export function latitudeOf(grid: HexGrid, i: number): number {
  return Math.abs((grid.row(i) / (grid.height - 1)) * 2 - 1);
}

export function generateClimate(
  grid: HexGrid,
  rng: Rng,
  elevation: Float32Array,
  land: Uint8Array,
  continentBias: (i: number) => number,
): ClimateResult {
  const N = grid.count;
  const noise = new WrappedNoise(rng.fork("climate-noise"), grid.unitWidth);
  const temperature = new Float32Array(N);
  const rainfall = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const lat = latitudeOf(grid, i);
    const height = land[i] ? Math.max(0, elevation[i] - WORLD_SEA_LEVEL) : 0;
    let t = 0.97 - Math.pow(lat, 1.45) * 1.02 - height * 0.42;
    t += continentBias(i) * 0.04 + noise.fbm(grid.cx[i], grid.cy[i], 0.06, 3, 0.5, 2) * 0.06;
    if (!land[i]) t = t * 0.85 + 0.08; // oceans moderate the extremes
    temperature[i] = Math.min(1, Math.max(0, t));
  }

  // Moisture carried by prevailing winds: trades (east→west) near the equator,
  // westerlies at mid-latitudes, polar easterlies near the poles.
  const W = grid.width;
  for (let r = 0; r < grid.height; r++) {
    const lat = Math.abs((r / (grid.height - 1)) * 2 - 1);
    const dir = lat < 0.33 ? -1 : lat < 0.66 ? 1 : -1;
    // Two passes around the wrapped row so moisture is settled at the start column.
    let moisture = 1;
    for (let pass = 0; pass < 2; pass++) {
      for (let s = 0; s < W; s++) {
        const c = dir > 0 ? s : W - 1 - s;
        const i = r * W + c;
        if (!land[i]) {
          moisture = Math.min(1, moisture + 0.25);
          if (pass === 1) rainfall[i] = 0.6;
          continue;
        }
        const prevC = (((c - dir) % W) + W) % W;
        const prev = r * W + prevC;
        const climb = Math.max(0, elevation[i] - (land[prev] ? elevation[prev] : WORLD_SEA_LEVEL));
        const orographic = climb * 2.5; // air forced up mountains rains out
        const rain = moisture * (0.62 + orographic * 1.4);
        moisture = Math.max(0.12, moisture - 0.022 - orographic * 0.3);
        if (pass === 1) rainfall[i] = rain;
      }
    }
  }

  // Latitude bands: wet equator (ITCZ), dry subtropics, wetter mid-latitudes, dry poles.
  for (let i = 0; i < N; i++) {
    if (!land[i]) continue;
    const lat = latitudeOf(grid, i);
    let band = 0;
    if (lat < 0.14) band = 0.3 * (1 - lat / 0.14);
    else if (lat < 0.42) band = -0.2 * Math.sin(((lat - 0.14) / 0.28) * Math.PI);
    else if (lat < 0.72) band = 0.12 * Math.sin(((lat - 0.42) / 0.3) * Math.PI);
    else band = -0.18 * ((lat - 0.72) / 0.28);
    const n = noise.fbm(grid.cx[i], grid.cy[i], 0.07, 3, 0.5, 7) * 0.16;
    rainfall[i] = Math.min(1, Math.max(0, rainfall[i] * 0.85 + band + n + 0.1));
  }
  return { temperature, rainfall };
}

export function classifyBiomes(
  grid: HexGrid,
  elevation: Float32Array,
  land: Uint8Array,
  temperature: Float32Array,
  rainfall: Float32Array,
): Uint8Array {
  const N = grid.count;
  const biome = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!land[i]) {
      biome[i] = Biome.OCEAN;
      continue;
    }
    const e = elevation[i];
    const t = temperature[i];
    const r = rainfall[i];
    let coastal = false;
    for (let k = 0; k < 6; k++) {
      const j = grid.neighbors[i * 6 + k];
      if (j >= 0 && !land[j]) coastal = true;
    }
    let b: Biome;
    if (e > 0.79) b = Biome.HIGH_MOUNTAINS;
    else if (e > 0.68) b = t < 0.16 ? Biome.TUNDRA : Biome.HILLS;
    else if (t < 0.18) b = Biome.TUNDRA;
    else if (r < 0.2 && t > 0.45) b = Biome.DESERT;
    else if (r > 0.6 && e < 0.47 && t > 0.4) b = Biome.SWAMP;
    else if (coastal && e < 0.53 && t > 0.28 && r > 0.22) b = Biome.COAST;
    else if (r > 0.6 && t > 0.3) b = Biome.DEEP_FOREST;
    else if (r > 0.4) b = Biome.FOREST;
    else b = Biome.PLAINS;
    biome[i] = b;
  }
  return biome;
}
