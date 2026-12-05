// Stage 1: continents, tectonic plates, elevation, land/ocean (GAME_DESIGN.md §4.1).
import type { HexGrid } from "../hex";
import { WrappedNoise } from "../noise";
import type { Rng } from "../rng";
import { WORLD_SEA_LEVEL } from "../types";

export interface ContinentSeed {
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** -1 polar … +1 equatorial */
  climateBias: number;
}

export interface TerrainResult {
  seeds: ContinentSeed[];
  elevation: Float32Array;
  land: Uint8Array;
  /** argmax continent per tile (for land), -1 for ocean */
  continentGuess: Int8Array;
  plate: Uint8Array;
  /** 0..1 convergence on plate boundaries (mountain/volcano belts) */
  convergence: Float32Array;
  /** BFS steps to the nearest convergent boundary */
  beltDistance: Uint8Array;
}

/** Places continent centres far enough apart that they stay separate landmasses. */
function placeContinents(grid: HexGrid, rng: Rng, count: number): ContinentSeed[] {
  const W = grid.unitWidth;
  const H = grid.unitHeight;
  // Doc §4.1: one polar, one equatorial, the rest mixed.
  const latitudes: number[] = [];
  for (let i = 0; i < count; i++) {
    if (i === 0) latitudes.push(rng.chance(0.5) ? rng.range(0.08, 0.14) : rng.range(0.86, 0.92));
    else if (i === 1) latitudes.push(rng.range(0.44, 0.56));
    else latitudes.push(rng.range(0.2, 0.8));
  }
  // Scale continent size so ~30% of the map is land regardless of map size.
  const targetArea = (grid.count * 0.3) / count; // in hexes
  const baseRadiusHex = Math.sqrt(targetArea / 3.1);

  for (let attempt = 0; attempt < 400; attempt++) {
    const shrink = 1 - Math.floor(attempt / 100) * 0.08;
    const seeds: ContinentSeed[] = [];
    let ok = true;
    for (let i = 0; i < count && ok; i++) {
      let placed = false;
      for (let t = 0; t < 200 && !placed; t++) {
        const rHex = baseRadiusHex * rng.range(0.75, 1.25) * shrink;
        const aspect = rng.range(0.7, 1.45);
        const rx = rHex * 1.732 * Math.sqrt(aspect);
        const ry = (rHex * 1.5) / Math.sqrt(aspect);
        const lat = i < 2 || t < 20 ? latitudes[i] : rng.range(0.15, 0.85);
        const y = Math.min(H - ry * 0.5, Math.max(ry * 0.5, lat * H));
        const x = rng.range(0, W);
        let clear = true;
        for (const s of seeds) {
          const dx = grid.wrapDx(x - s.x);
          const dy = y - s.y;
          const d = Math.hypot(dx, dy);
          // Required gap: both radii (roughly) plus an ocean channel.
          const need = (Math.max(rx, ry) + Math.max(s.rx, s.ry)) * 0.92 + 4;
          if (d < need) {
            clear = false;
            break;
          }
        }
        if (clear) {
          const latNorm = Math.abs(y / H - 0.5) * 2; // 0 equator … 1 pole
          seeds.push({ x, y, rx, ry, climateBias: 1 - latNorm * 2 });
          placed = true;
        }
      }
      if (!placed) ok = false;
    }
    if (ok) return seeds;
  }
  throw new Error("Could not place continents; map too small for the continent count");
}

export function generateTerrain(grid: HexGrid, rng: Rng, continentCount: number): TerrainResult {
  const N = grid.count;
  const noise = new WrappedNoise(rng.fork("terrain-noise"), grid.unitWidth);
  const warp = new WrappedNoise(rng.fork("terrain-warp"), grid.unitWidth);
  const seeds = placeContinents(grid, rng.fork("continents"), continentCount);

  // --- continent fields ---------------------------------------------------
  const landness = new Float32Array(N);
  const continentGuess = new Int8Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    const x = grid.cx[i];
    const y = grid.cy[i];
    let best = -Infinity;
    let second = -Infinity;
    let bestId = -1;
    for (let c = 0; c < seeds.length; c++) {
      const s = seeds[c];
      const dx = grid.wrapDx(x - s.x) / s.rx;
      const dy = (y - s.y) / s.ry;
      let d = Math.sqrt(dx * dx + dy * dy);
      d += warp.fbm(x, y, 0.045, 3, 0.55, c * 3.3) * 0.55; // irregular outlines
      const v = 1 - d;
      if (v > best) {
        second = best;
        best = v;
        bestId = c;
      } else if (v > second) second = v;
    }
    let L = best + noise.fbm(x, y, 0.11, 4, 0.5, 1) * 0.22;
    // Carve straits where two continents would touch, so they stay distinct.
    if (best - second < 0.12) L = Math.min(L, -0.15);
    landness[i] = L;
    continentGuess[i] = bestId;
  }

  // --- plates ---------------------------------------------------------------
  const plateCount = rng.int(12, 16);
  const plateRng = rng.fork("plates");
  const plates = Array.from({ length: plateCount }, () => {
    const a = plateRng.range(0, Math.PI * 2);
    const speed = plateRng.range(0.3, 1);
    return {
      x: plateRng.range(0, grid.unitWidth),
      y: plateRng.range(0, grid.unitHeight),
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
    };
  });
  const plate = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const x = grid.cx[i];
    const y = grid.cy[i];
    const wx = warp.fbm(x, y, 0.06, 2, 0.5, 40) * 9;
    const wy = warp.fbm(x, y, 0.06, 2, 0.5, 80) * 9;
    let best = Infinity;
    let id = 0;
    for (let p = 0; p < plates.length; p++) {
      const dx = grid.wrapDx(x + wx - plates[p].x);
      const dy = y + wy - plates[p].y;
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        id = p;
      }
    }
    plate[i] = id;
  }

  const convergence = new Float32Array(N);
  const beltSources: number[] = [];
  for (let i = 0; i < N; i++) {
    let maxConv = 0;
    for (let k = 0; k < 6; k++) {
      const j = grid.neighbors[i * 6 + k];
      if (j < 0 || plate[j] === plate[i]) continue;
      const a = plates[plate[i]];
      const b = plates[plate[j]];
      const dx = grid.wrapDx(grid.cx[j] - grid.cx[i]);
      const dy = grid.cy[j] - grid.cy[i];
      const len = Math.hypot(dx, dy);
      const conv = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / len; // >0: plates collide
      if (conv > maxConv) maxConv = conv;
    }
    convergence[i] = Math.min(1, maxConv / 1.4);
    if (convergence[i] > 0.22) beltSources.push(i);
  }
  const beltDistance = grid.bfsDistance(beltSources, () => true, 6);

  // --- elevation --------------------------------------------------------------
  // Spread the uplift a few hexes from the collision line.
  const uplift = new Float32Array(N);
  for (const s of beltSources) {
    for (const h of grid.within(s, 3)) {
      const d = grid.distance(s, h);
      const u = convergence[s] * (1 - d / 4);
      if (u > uplift[h]) uplift[h] = u;
    }
  }

  const elevation = new Float32Array(N);
  const land = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const x = grid.cx[i];
    const y = grid.cy[i];
    const L = landness[i];
    if (L > 0) {
      land[i] = 1;
      const interior = Math.min(1, L * 1.6);
      const rolling = noise.fbm(x, y, 0.08, 4, 0.5, 5) * 0.5 + 0.5;
      const ridges = noise.ridged(x, y, 0.07, 3, 9);
      let e = WORLD_SEA_LEVEL + 0.04 + interior * 0.14 + rolling * 0.14 + ridges * 0.05;
      e += uplift[i] * 0.38 * (0.6 + 0.7 * ridges);
      elevation[i] = Math.min(1, e);
    } else {
      // Small islands from high-frequency noise, more likely on mountain belts (island arcs).
      const isle = noise.fbm(x, y, 0.22, 3, 0.5, 21);
      if (L > -0.45 && isle > 0.5 - uplift[i] * 0.25) {
        land[i] = 1;
        elevation[i] = WORLD_SEA_LEVEL + 0.05 + (isle - 0.4) * 0.3 + uplift[i] * 0.3;
        continentGuess[i] = -2;
      } else {
        const depth = Math.min(1, -L);
        elevation[i] = Math.max(0, WORLD_SEA_LEVEL - 0.03 - depth * 0.3 + noise.fbm(x, y, 0.05, 2, 0.5, 33) * 0.03);
        continentGuess[i] = -1;
      }
    }
  }

  return { seeds, elevation, land, continentGuess, plate, convergence, beltDistance };
}
