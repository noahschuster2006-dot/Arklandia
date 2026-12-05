// World data model (GAME_DESIGN.md §4, §5, §16). Tiles are stored as struct-of-arrays for speed.
import type { HexGrid } from "./hex";

export enum Biome {
  OCEAN = 0,
  COAST,
  PLAINS,
  FOREST,
  DEEP_FOREST,
  HILLS,
  HIGH_MOUNTAINS,
  VOLCANIC_CALDERA,
  TUNDRA,
  DESERT,
  SWAMP,
}
export const BIOME_COUNT = 11;

/** Bit flags in Tiles.resources. */
export enum Resource {
  TIMBER = 1 << 0,
  ARABLE = 1 << 1,
  PASTURE = 1 << 2,
  FISH = 1 << 3,
  COPPER_TIN = 1 << 4,
  IRON = 1 << 5,
  COAL = 1 << 6,
  SULFUR = 1 << 7,
  GOLD_MITHRIL = 1 << 8,
  OBSIDIAN = 1 << 9,
  CLAY = 1 << 10,
}
export const RESOURCE_LIST: readonly Resource[] = [
  Resource.TIMBER, Resource.ARABLE, Resource.PASTURE, Resource.FISH, Resource.COPPER_TIN, Resource.IRON,
  Resource.COAL, Resource.SULFUR, Resource.GOLD_MITHRIL, Resource.OBSIDIAN, Resource.CLAY,
];

export enum OceanDepth {
  LAND = 0,
  SHALLOW = 1,
  OPEN = 2,
  ABYSSAL = 3,
}

export type VolcanoState = "EXTINCT" | "DORMANT" | "ACTIVE" | "ERUPTING";
export type VolcanoClimate = "TROPICAL" | "ARCTIC" | "PEAK" | "TEMPERATE" | "COASTAL" | "DESERT" | "SWAMP";

export interface Tiles {
  /** 0..1; sea level is WORLD_SEA_LEVEL. */
  elevation: Float32Array;
  temperature: Float32Array;
  rainfall: Float32Array;
  biome: Uint8Array;
  land: Uint8Array;
  /** Continent id, -1 for ocean, -2 for small islands not part of a continent. */
  continent: Int8Array;
  plate: Uint8Array;
  oceanDepth: Uint8Array;
  /** 0..1 Seaworm density on ocean tiles (§10). */
  seaworm: Float32Array;
  /** Accumulated river flow (0 = no river). */
  riverFlow: Float32Array;
  /** Downstream tile for drainage, -1 for ocean/outlets. */
  downstream: Int32Array;
  resources: Uint16Array;
  /** 0..2 */
  fertility: Float32Array;
  /** 0..1, dragon-fire damage (decays over time). */
  scorch: Float32Array;
  /** Underground depth layers 0..3. */
  underground: Uint8Array;
  /** Volcano id for caldera + slope ring, -1 otherwise. */
  volcano: Int16Array;
}

export interface Continent {
  id: number;
  name: string;
  /** Climate bias: -1 polar ... +1 equatorial (§4.1). */
  climateBias: number;
  centerX: number;
  centerY: number;
  area: number;
}

export interface FlightCycle {
  /** Years between Burning Flights (40–90, §6.4). */
  period: number;
  /** Year of the next Burning Flight. */
  nextYear: number;
  /** Closed loop of points in map units (x may exceed the wrap; render handles it). */
  path: number[];
  /** Tiles the flight passes over. */
  tiles: number[];
}

export interface VolcanoChain {
  id: number;
  volcanoes: number[];
  flight: FlightCycle;
}

export interface Volcano {
  id: number;
  name: string;
  tile: number;
  sizeTier: 1 | 2 | 3 | 4;
  state: VolcanoState;
  heat: number;
  climate: VolcanoClimate;
  chainId: number;
  isIsland: boolean;
  residents: number[];
  hoard: number;
}

export interface WorldParams {
  seed: number;
  width: number;
  height: number;
  continents: number;
  /** Multiplier on the volcano target (1 = default 80–120 on the default map). */
  volcanoDensity: number;
}

export interface World {
  params: WorldParams;
  grid: HexGrid;
  tiles: Tiles;
  continents: Continent[];
  volcanoes: Volcano[];
  chains: VolcanoChain[];
  year: number;
}

export const WORLD_SEA_LEVEL = 0.35;

export const DEFAULT_PARAMS: Omit<WorldParams, "seed"> = {
  width: 80,
  height: 75,
  continents: 6,
  volcanoDensity: 1,
};
