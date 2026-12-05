// Colour palettes for map modes (§14.1: clean, restrained, colour-blind-safe where it carries meaning).
import biomeData from "../data/biomes.json";
import dragonData from "../data/dragons.json";
import { Biome, OceanDepth, type VolcanoClimate, type World } from "../sim/types";

export type MapMode = "biome" | "relief" | "temperature" | "rainfall" | "continents" | "dragons";

export type RGB = [number, number, number];

export function hex(c: string): RGB {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function toHexNum(c: RGB): number {
  return (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
}
export function mix(a: RGB, b: RGB, t: number): RGB {
  t = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function ramp(stops: [number, string][], v: number): RGB {
  v = Math.max(0, Math.min(1, v));
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [a, ca] = stops[i - 1];
      const [b, cb] = stops[i];
      return mix(hex(ca), hex(cb), (v - a) / (b - a));
    }
  }
  return hex(stops[stops.length - 1][1]);
}

export const BIOME_COLORS: RGB[] = biomeData.biomes.map((b) => hex(b.color));
export const BIOME_NAMES: string[] = biomeData.biomes.map((b) => b.name);

export const OCEAN_COLORS: Record<number, RGB> = {
  [OceanDepth.SHALLOW]: hex("#3e6f8c"),
  [OceanDepth.OPEN]: hex("#2a4c69"),
  [OceanDepth.ABYSSAL]: hex("#1e3650"),
};

export interface DragonSpeciesInfo {
  id: string;
  name: string;
  climate: VolcanoClimate;
  color: string;
  element: string;
}
export const DRAGON_SPECIES = dragonData.species as DragonSpeciesInfo[];
export const SPECIES_BY_CLIMATE = new Map(DRAGON_SPECIES.map((s) => [s.climate, s]));

/** Okabe–Ito based categorical palette (colour-blind safe). */
export const CATEGORICAL = ["#E69F00", "#56B4E9", "#009E73", "#F0E442", "#0072B2", "#D55E00", "#CC79A7", "#9AA0A6"];

const SNOW = hex("#eef1f3");
const DRY = hex("#d3c48e");
const GREY = hex("#8a8f94");

/** Per-tile colour for a map mode; ocean tiles return their water colour. */
export function tileColor(world: World, i: number, mode: MapMode): RGB {
  const t = world.tiles;
  const land = t.land[i] === 1;
  const temp = t.temperature[i];
  const rain = t.rainfall[i];
  if (!land) {
    const base = OCEAN_COLORS[t.oceanDepth[i]] ?? OCEAN_COLORS[OceanDepth.OPEN];
    if (mode === "temperature") return mix(base, ramp(TEMP_STOPS, temp), 0.35);
    if (temp < 0.12) return mix(base, hex("#9fb8c8"), 0.45); // polar sea ice tint
    return base;
  }
  switch (mode) {
    case "biome":
    case "dragons": {
      const b = t.biome[i] as Biome;
      let c = BIOME_COLORS[b];
      if (b === Biome.PLAINS || b === Biome.COAST) c = mix(c, DRY, (0.45 - rain) * 1.6);
      if (b === Biome.FOREST || b === Biome.DEEP_FOREST) c = mix(c, hex("#3f5f4c"), (0.45 - temp) * 1.2);
      if (b === Biome.HIGH_MOUNTAINS) c = mix(c, SNOW, (0.42 - temp) * 3);
      if (b === Biome.TUNDRA) c = mix(c, SNOW, (0.12 - temp) * 5);
      if (b === Biome.HILLS) c = mix(c, hex("#7f9a5c"), (rain - 0.4) * 1.2);
      return mode === "dragons" ? mix(c, GREY, 0.62) : c;
    }
    case "relief":
      return ramp(RELIEF_STOPS, (t.elevation[i] - 0.35) / 0.65);
    case "temperature":
      return ramp(TEMP_STOPS, temp);
    case "rainfall":
      return ramp(RAIN_STOPS, rain);
    case "continents": {
      const c = t.continent[i];
      return c >= 0 ? hex(CATEGORICAL[c % CATEGORICAL.length]) : hex("#9AA0A6");
    }
  }
}

export const RELIEF_STOPS: [number, string][] = [
  [0, "#6c9a5b"], [0.2, "#a9b878"], [0.4, "#d4c48f"], [0.6, "#b49a76"], [0.8, "#8a786a"], [1, "#f4f4f2"],
];
export const TEMP_STOPS: [number, string][] = [
  [0, "#3b4cc0"], [0.25, "#8db0fe"], [0.5, "#f2f0ea"], [0.75, "#f4a582"], [1, "#b2182b"],
];
export const RAIN_STOPS: [number, string][] = [
  [0, "#a6611a"], [0.25, "#dfc27d"], [0.5, "#f2f0ea"], [0.75, "#80cdc1"], [1, "#018571"],
];

export const UI_ACCENT = "#e8a33d";
