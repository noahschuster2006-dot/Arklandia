// Volcanoes, chains and Burning Flight cycles (GAME_DESIGN.md §5, §6.4).
import type { HexGrid } from "../hex";
import type { NameRegistry } from "../names";
import type { Rng } from "../rng";
import {
  Biome,
  type Volcano,
  type VolcanoChain,
  type VolcanoClimate,
  type VolcanoState,
  WORLD_SEA_LEVEL,
} from "../types";

export interface PlacedVolcano {
  tile: number;
  sizeTier: 1 | 2 | 3 | 4;
  state: VolcanoState;
  heat: number;
  isIsland: boolean;
}

/**
 * Picks volcano sites along convergent plate boundaries (arcs and chains) plus a few hotspots,
 * then raises the terrain into cones. Mutates elevation/land.
 */
export function placeVolcanoes(
  grid: HexGrid,
  rng: Rng,
  elevation: Float32Array,
  land: Uint8Array,
  convergence: Float32Array,
  beltDistance: Uint8Array,
  density: number,
): PlacedVolcano[] {
  const N = grid.count;
  const target = Math.round((grid.count / 6000) * rng.int(88, 112) * density);
  const hotspotCount = Math.max(2, Math.round(target * 0.08));
  const beltTarget = target - hotspotCount;

  // Candidate tiles: on or next to a convergent boundary, on land or in coastal/arc waters.
  const candidates: { tile: number; score: number }[] = [];
  for (let i = 0; i < N; i++) {
    if (beltDistance[i] > 1) continue;
    let conv = convergence[i];
    for (let k = 0; k < 6; k++) {
      const j = grid.neighbors[i * 6 + k];
      if (j >= 0 && convergence[j] > conv) conv = convergence[j];
    }
    if (conv < 0.22) continue;
    const nearLand = land[i] || grid.within(i, 3).some((h) => land[h]);
    const score = conv + rng.next() * 0.5 + (land[i] ? 0.25 : nearLand ? 0 : -0.35);
    candidates.push({ tile: i, score });
  }
  candidates.sort((a, b) => b.score - a.score);

  const chosen: number[] = [];
  const tooClose = (t: number, min: number) => chosen.some((c) => grid.distance(c, t) < min);
  for (const c of candidates) {
    if (chosen.length >= beltTarget) break;
    if (grid.row(c.tile) < 2 || grid.row(c.tile) > grid.height - 3) continue;
    if (!tooClose(c.tile, 2)) chosen.push(c.tile);
  }
  // Hotspots: isolated volcanoes anywhere (mid-ocean islands, continental rifts).
  for (let tries = 0; chosen.length < beltTarget + hotspotCount && tries < 5000; tries++) {
    const t = rng.int(0, N - 1);
    const r = grid.row(t);
    if (r < 3 || r > grid.height - 4) continue;
    if (!tooClose(t, 6)) chosen.push(t);
  }

  const placed: PlacedVolcano[] = [];
  for (const tile of chosen) {
    const isIsland = !land[tile];
    const sizeTier = rng.weighted([1, 2, 3, 4] as const, [35, 35, 20, 10]);
    const state = rng.weighted<VolcanoState>(["ACTIVE", "DORMANT", "EXTINCT"], [50, 35, 15]);
    const heat = state === "ACTIVE" ? rng.range(0.5, 1) : state === "DORMANT" ? rng.range(0.1, 0.4) : 0;

    // Raise the cone; island volcanoes become land with a small shore.
    land[tile] = 1;
    const peak = Math.min(1, 0.7 + sizeTier * 0.06 + rng.range(0, 0.05));
    elevation[tile] = Math.max(elevation[tile], peak);
    for (let k = 0; k < 6; k++) {
      const j = grid.neighbors[tile * 6 + k];
      if (j < 0) continue;
      if (isIsland) {
        if (rng.chance(0.25 + sizeTier * 0.12)) {
          land[j] = 1;
          elevation[j] = Math.max(elevation[j], WORLD_SEA_LEVEL + 0.08 + rng.range(0, 0.12));
        }
      } else if (land[j]) {
        elevation[j] = Math.max(elevation[j], Math.min(0.78, peak - 0.12));
      }
    }
    placed.push({ tile, sizeTier, state, heat, isIsland });
  }
  return placed;
}

export function climateFor(
  grid: HexGrid,
  tile: number,
  temperature: Float32Array,
  rainfall: Float32Array,
  biome: Uint8Array,
  land: Uint8Array,
): VolcanoClimate {
  const around = grid.within(tile, 2);
  let ocean = 0, desert = 0, swamp = 0;
  let t = 0, r = 0;
  for (const h of around) {
    if (!land[h]) ocean++;
    if (biome[h] === Biome.DESERT) desert++;
    if (biome[h] === Biome.SWAMP) swamp++;
    t += temperature[h];
    r += rainfall[h];
  }
  t /= around.length;
  r /= around.length;
  // Climate uses the surrounding lowland temperature, not the cold summit itself.
  if (t < 0.24) return "ARCTIC";
  if (desert >= 2 || (r < 0.24 && t > 0.45)) return "DESERT";
  if (swamp >= 2 || (r > 0.68 && t > 0.45)) return "SWAMP";
  if (t > 0.66) return "TROPICAL";
  if (ocean >= 5) return "COASTAL";
  return "TEMPERATE";
}

export function finalizeVolcanoes(
  grid: HexGrid,
  rng: Rng,
  names: NameRegistry,
  placed: PlacedVolcano[],
  tiles: {
    elevation: Float32Array;
    temperature: Float32Array;
    rainfall: Float32Array;
    biome: Uint8Array;
    land: Uint8Array;
    continent: Int8Array;
    volcano: Int16Array;
  },
): { volcanoes: Volcano[]; chains: VolcanoChain[] } {
  const { temperature, rainfall, biome, land, continent, volcano, elevation } = tiles;
  const volcanoes: Volcano[] = placed.map((p, id) => ({
    id,
    name: names.volcano(rng),
    tile: p.tile,
    sizeTier: p.sizeTier,
    state: p.state,
    heat: p.heat,
    climate: climateFor(grid, p.tile, temperature, rainfall, biome, land),
    chainId: -1,
    isIsland: p.isIsland,
    residents: [],
    hoard: 0,
  }));

  // Sun Dragon peaks: at most one per continent, on its highest inland volcano (§6.2).
  const byContinent = new Map<number, Volcano[]>();
  for (const v of volcanoes) {
    const c = continent[v.tile];
    if (c < 0) continue;
    if (!byContinent.has(c)) byContinent.set(c, []);
    byContinent.get(c)!.push(v);
  }
  const reliefOf = (v: Volcano) => {
    const ring = grid.within(v.tile, 2);
    return ring.reduce((s, h) => s + (land[h] ? elevation[h] : 0), 0) / ring.length;
  };
  let peaks = 0;
  for (const list of byContinent.values()) {
    const best = list.filter((v) => !v.isIsland).sort((a, b) => reliefOf(b) - reliefOf(a))[0];
    if (best && reliefOf(best) > 0.62 && rng.chance(0.7)) {
      best.climate = "PEAK";
      if (best.sizeTier < 3) best.sizeTier = 3;
      peaks++;
    }
  }
  if (peaks === 0) {
    const best = volcanoes.filter((v) => !v.isIsland).sort((a, b) => reliefOf(b) - reliefOf(a))[0];
    if (best) {
      best.climate = "PEAK";
      if (best.sizeTier < 3) best.sizeTier = 3;
    }
  }

  // Every one of the 7 species needs at least one home: reassign the best fit if missing.
  const need: [VolcanoClimate, (v: Volcano) => number][] = [
    ["ARCTIC", (v) => -temperature[v.tile]],
    ["TROPICAL", (v) => temperature[v.tile]],
    ["DESERT", (v) => temperature[v.tile] - rainfall[v.tile] * 2],
    ["SWAMP", (v) => rainfall[v.tile] * 2 + temperature[v.tile]],
    ["COASTAL", (v) => (v.isIsland ? 2 : 0) + grid.within(v.tile, 2).filter((h) => !land[h]).length / 19],
    ["TEMPERATE", (v) => -Math.abs(temperature[v.tile] - 0.5)],
  ];
  for (const [clim, score] of need) {
    if (volcanoes.some((v) => v.climate === clim)) continue;
    const counts = new Map<VolcanoClimate, number>();
    for (const v of volcanoes) counts.set(v.climate, (counts.get(v.climate) ?? 0) + 1);
    const donor = volcanoes
      .filter((v) => v.climate !== "PEAK" && (counts.get(v.climate) ?? 0) > 1)
      .sort((a, b) => score(b) - score(a))[0];
    if (donor) donor.climate = clim;
  }

  // Calderas and slope rings.
  for (const v of volcanoes) {
    biome[v.tile] = Biome.VOLCANIC_CALDERA;
    volcano[v.tile] = v.id;
    for (let k = 0; k < 6; k++) {
      const j = grid.neighbors[v.tile * 6 + k];
      if (j >= 0 && land[j] && volcano[j] < 0) volcano[j] = v.id;
    }
  }

  // Chains: nearby volcanoes on one ridge fly together (§6.4). Grown greedily from the biggest
  // volcanoes and capped at MAX_CHAIN, so long belts split into several ridges with their own cycles.
  const MAX_CHAIN = 6;
  const assigned = new Int32Array(volcanoes.length).fill(-1);
  const order = [...volcanoes].sort((a, b) => b.sizeTier - a.sizeTier || a.id - b.id);
  const groups: number[][] = [];
  for (const seed of order) {
    if (assigned[seed.id] >= 0) continue;
    const members = [seed.id];
    assigned[seed.id] = groups.length;
    for (let m = 0; m < members.length && members.length < MAX_CHAIN; m++) {
      const from = volcanoes[members[m]].tile;
      const near = volcanoes
        .filter((v) => assigned[v.id] < 0 && grid.distance(from, v.tile) <= 3)
        .sort((a, b) => grid.distance(from, a.tile) - grid.distance(from, b.tile));
      for (const v of near) {
        if (members.length >= MAX_CHAIN) break;
        assigned[v.id] = groups.length;
        members.push(v.id);
      }
    }
    groups.push(members);
  }

  const chains: VolcanoChain[] = [];
  const flightRng = rng.fork("flights");
  for (const members of groups) {
    const id = chains.length;
    for (const m of members) volcanoes[m].chainId = id;
    const period = flightRng.int(40, 90);
    const flight = buildFlightPath(grid, flightRng, members.map((m) => volcanoes[m]));
    chains.push({ id, volcanoes: members, flight: { period, nextYear: flightRng.int(1, period), ...flight } });
  }
  return { volcanoes, chains };
}

/** A closed loop through the chain's territory, ~1.5× the normal hunting reach (§6.4). */
function buildFlightPath(grid: HexGrid, rng: Rng, members: Volcano[]): { path: number[]; tiles: number[] } {
  // Unwrapped centroid relative to the first volcano.
  const x0 = grid.cx[members[0].tile];
  const y0 = grid.cy[members[0].tile];
  let sx = 0, sy = 0, maxTier = 1, spread = 0;
  const rel = members.map((v) => {
    const dx = grid.wrapDx(grid.cx[v.tile] - x0);
    const dy = grid.cy[v.tile] - y0;
    sx += dx;
    sy += dy;
    if (v.sizeTier > maxTier) maxTier = v.sizeTier;
    return { dx, dy };
  });
  const cx = x0 + sx / members.length;
  const cy = y0 + sy / members.length;
  for (const r of rel) spread = Math.max(spread, Math.hypot(r.dx + x0 - cx, r.dy + y0 - cy));

  const reachHex = (3 + maxTier * 0.5) * 1.5; // adult radius 3 (+tier), extended 50%
  const radius = spread + reachHex * 1.6;
  const points = rng.int(6, 9);
  const start = rng.range(0, Math.PI * 2);
  const path: number[] = [];
  for (let p = 0; p < points; p++) {
    const a = start + (p / points) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const rr = radius * rng.range(0.55, 1.15);
    const y = Math.min(grid.unitHeight - 1, Math.max(1, cy + Math.sin(a) * rr * 0.85));
    path.push(cx + Math.cos(a) * rr, y);
  }
  const tiles = new Set<number>();
  const n = path.length / 2;
  for (let p = 0; p < n; p++) {
    const ax = path[p * 2], ay = path[p * 2 + 1];
    const bx = path[((p + 1) % n) * 2], by = path[((p + 1) % n) * 2 + 1];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.8);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const h = grid.fromPoint(ax + (bx - ax) * t, ay + (by - ay) * t);
      if (h >= 0) tiles.add(h);
    }
  }
  return { path, tiles: [...tiles] };
}
