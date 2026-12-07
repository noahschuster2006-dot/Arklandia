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
const BIOME_STANDARD = BIOME_COLORS.map((c) => [...c] as RGB);
/** A colour-blind-safe biome set (A7): separated by lightness and along the blue–orange axis, not red–green. */
const BIOME_CVD = ["#1f3f66", "#eadcae", "#d8ad55", "#3d8a78", "#1d4f5a", "#a7825a", "#8c8c9c", "#3a2a2a", "#e3e9f0", "#f3d27a", "#5c6a92"].map(hex);
export let paletteMode: "standard" | "cvd" = "standard";
/** Switch the map palettes; the arrays are changed in place so every user sees the new colours. */
export function setPaletteMode(m: "standard" | "cvd"): void {
  paletteMode = m;
  const src = m === "cvd" ? BIOME_CVD : BIOME_STANDARD;
  src.forEach((c, i) => (BIOME_COLORS[i] = [...c] as RGB));
}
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

import { CATEGORICAL } from "../sim/palette-shared";
export { CATEGORICAL };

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
      return ramp(paletteMode === "cvd" ? RELIEF_CVD : RELIEF_STOPS, (t.elevation[i] - 0.35) / 0.65);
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
/** relief for colour-blind players (A7): one dark-to-light ramp along blue–tan, readable by lightness alone */
const RELIEF_CVD: [number, string][] = [
  [0, "#2f4b6e"], [0.25, "#5f7a8c"], [0.5, "#a59a80"], [0.75, "#cdbb94"], [1, "#f7f5ef"],
];
export const TEMP_STOPS: [number, string][] = [
  [0, "#3b4cc0"], [0.25, "#8db0fe"], [0.5, "#f2f0ea"], [0.75, "#f4a582"], [1, "#b2182b"],
];
export const RAIN_STOPS: [number, string][] = [
  [0, "#a6611a"], [0.25, "#dfc27d"], [0.5, "#f2f0ea"], [0.75, "#80cdc1"], [1, "#018571"],
];

export const UI_ACCENT = "#e8a33d";
