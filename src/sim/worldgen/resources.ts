// Stage 5: resources, fertility, underground layers, ocean depth and Seaworms (§4.2, §10).
import type { HexGrid } from "../hex";
import { WrappedNoise } from "../noise";
import type { Rng } from "../rng";
import { Biome, OceanDepth, Resource, type Volcano } from "../types";

export function generateResources(
  grid: HexGrid,
  rng: Rng,
  t: {
    land: Uint8Array;
    biome: Uint8Array;
    elevation: Float32Array;
    temperature: Float32Array;
    rainfall: Float32Array;
    riverFlow: Float32Array;
  },
  volcanoes: Volcano[],
) {
  const N = grid.count;
  const { land, biome, temperature, rainfall, riverFlow } = t;
  const noise = new WrappedNoise(rng.fork("ore-noise"), grid.unitWidth);
  const resources = new Uint16Array(N);
  const fertility = new Float32Array(N);
  const underground = new Uint8Array(N);
  const oceanDepth = new Uint8Array(N);
  const seaworm = new Float32Array(N);

  // Distance to volcanoes: sulfur and volcanic soil.
  const volcDist = grid.bfsDistance(volcanoes.map((v) => v.tile), () => true, 6);
  const extinctOrDormant = new Set(volcanoes.filter((v) => v.state !== "ACTIVE").map((v) => v.tile));
  const softVolcDist = grid.bfsDistance(extinctOrDormant, () => true, 4);

  // Distance from land over water: ocean depth classes.
  const landTiles: number[] = [];
  for (let i = 0; i < N; i++) if (land[i]) landTiles.push(i);
  const seaDist = grid.bfsDistance(landTiles, (i) => !land[i], 40);

  for (let i = 0; i < N; i++) {
    const x = grid.cx[i], y = grid.cy[i];
    if (!land[i]) {
      const d = seaDist[i];
      oceanDepth[i] = d <= 2 ? OceanDepth.SHALLOW : d <= 6 ? OceanDepth.OPEN : OceanDepth.ABYSSAL;
      const base = oceanDepth[i] === OceanDepth.SHALLOW ? 0.03 : oceanDepth[i] === OceanDepth.OPEN ? 0.38 : 0.75;
      seaworm[i] = Math.min(1, Math.max(0, base + noise.fbm(x, y, 0.05, 2, 0.5, 60) * 0.2));
      // Fish on shallow shelves.
      if (oceanDepth[i] === OceanDepth.SHALLOW) resources[i] |= Resource.FISH;
      continue;
    }
    const b = biome[i] as Biome;
    let r = 0;
    const ore = noise.fbm(x, y, 0.18, 2, 0.5, 11) * 0.5 + 0.5;
    const ore2 = noise.fbm(x, y, 0.2, 2, 0.5, 17) * 0.5 + 0.5;
    const ore3 = noise.fbm(x, y, 0.16, 2, 0.5, 23) * 0.5 + 0.5;
    const roll = rng.next();

    if (b === Biome.FOREST || b === Biome.DEEP_FOREST) r |= Resource.TIMBER;
    if (b === Biome.SWAMP && roll < 0.5) r |= Resource.TIMBER;
    const wetEnough = rainfall[i] > 0.28 && temperature[i] > 0.28;
    if ((b === Biome.PLAINS || b === Biome.COAST) && wetEnough) r |= Resource.ARABLE;
    if (riverFlow[i] > 0 && b !== Biome.HIGH_MOUNTAINS && b !== Biome.DESERT && temperature[i] > 0.25) r |= Resource.ARABLE;
    if (b === Biome.PLAINS || b === Biome.HILLS || (b === Biome.TUNDRA && roll < 0.4)) r |= Resource.PASTURE;
    if (b === Biome.COAST || riverFlow[i] > 6) r |= Resource.FISH;
    if (riverFlow[i] > 0 || b === Biome.SWAMP) r |= Resource.CLAY;

    const rugged = b === Biome.HILLS || b === Biome.HIGH_MOUNTAINS;
    if (rugged && ore > 0.62) r |= Resource.COPPER_TIN;
    if (rugged && ore2 > 0.6) r |= Resource.IRON;
    if (!rugged && b !== Biome.DESERT && ore2 > 0.8) r |= Resource.IRON; // bog iron
    if ((b === Biome.HILLS || b === Biome.FOREST || b === Biome.PLAINS) && ore3 > 0.72) r |= Resource.COAL;
    if (b === Biome.HIGH_MOUNTAINS && ore3 < 0.22) r |= Resource.GOLD_MITHRIL;
    if (volcDist[i] <= 2 && roll < 0.55 + (volcDist[i] === 0 ? 0.45 : 0)) r |= Resource.SULFUR;
    if (b === Biome.VOLCANIC_CALDERA || (volcDist[i] === 1 && roll < 0.3)) r |= Resource.OBSIDIAN;
    resources[i] = r;

    // Fertility 0..2
    let f = 0;
    switch (b) {
      case Biome.PLAINS: f = 1; break;
      case Biome.COAST: f = 1.05; break;
      case Biome.FOREST: f = 0.8; break;
      case Biome.DEEP_FOREST: f = 0.6; break;
      case Biome.HILLS: f = 0.7; break;
      case Biome.HIGH_MOUNTAINS: f = 0.15; break;
      case Biome.VOLCANIC_CALDERA: f = 0.05; break;
      case Biome.TUNDRA: f = 0.2; break;
      case Biome.DESERT: f = 0.12; break;
      case Biome.SWAMP: f = 0.5; break;
    }
    f *= 0.6 + Math.min(1, rainfall[i]) * 0.6;
    if (riverFlow[i] > 0) f += 0.3;
    if (softVolcDist[i] >= 1 && softVolcDist[i] <= 3) f += 0.25; // old ash soils
    fertility[i] = Math.min(2, Math.max(0, f));

    underground[i] =
      b === Biome.HIGH_MOUNTAINS ? (ore > 0.5 ? 3 : 2) : b === Biome.VOLCANIC_CALDERA ? 2 : b === Biome.HILLS ? 1 : 0;
  }
  return { resources, fertility, underground, oceanDepth, seaworm };
}
