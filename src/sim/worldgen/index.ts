// World generation pipeline. Pure and deterministic: same params → same world.
import { HexGrid } from "../hex";
import { NameRegistry } from "../names";
import { Rng, hashSeed } from "../rng";
import { type Continent, DEFAULT_PARAMS, type World, type WorldParams } from "../types";
import { classifyBiomes, generateClimate } from "./climate";
import { generateResources } from "./resources";
import { generateRivers } from "./rivers";
import { generateTerrain } from "./terrain";
import { finalizeVolcanoes, placeVolcanoes } from "./volcanoes";

export function generateWorld(input: Partial<WorldParams> & { seed: number }): World {
  const params: WorldParams = { ...DEFAULT_PARAMS, ...input };
  const rng = new Rng(hashSeed("arklandia-world", params.seed));
  const grid = new HexGrid(params.width, params.height);
  const N = grid.count;
  const names = new NameRegistry();

  // 1. Continents, plates, elevation
  const terrain = generateTerrain(grid, rng.fork("terrain"), params.continents);
  const { elevation, land } = terrain;

  // 2. Volcanoes raise cones and island arcs
  const placed = placeVolcanoes(
    grid, rng.fork("volcanoes"), elevation, land, terrain.convergence, terrain.beltDistance, params.volcanoDensity,
  );

  // 2b. Keep the continents distinct: carve a strait wherever land of two different continents
  // (or a bridging islet) touches. Volcano cones are kept.
  // Labels are first spread over all land (so islet chains inherit the nearest continent), then
  // any land tile touching a differently-labelled tile is drowned.
  const coneTiles = new Set(placed.map((p) => p.tile));
  const label = new Int8Array(N).fill(-1);
  let frontier: number[] = [];
  for (let i = 0; i < N; i++) {
    if (land[i] && terrain.continentGuess[i] >= 0) {
      label[i] = terrain.continentGuess[i];
      frontier.push(i);
    }
  }
  while (frontier.length) {
    const next: number[] = [];
    for (const h of frontier) {
      for (let k = 0; k < 6; k++) {
        const j = grid.neighbors[h * 6 + k];
        if (j >= 0 && land[j] && label[j] < 0) {
          label[j] = label[h];
          next.push(j);
        }
      }
    }
    frontier = next;
  }
  for (let i = 0; i < N; i++) {
    if (!land[i] || coneTiles.has(i) || label[i] < 0) continue;
    for (let k = 0; k < 6; k++) {
      const j = grid.neighbors[i * 6 + k];
      if (j >= 0 && land[j] && label[j] >= 0 && label[j] !== label[i]) {
        land[i] = 0;
        elevation[i] = 0.3;
        break;
      }
    }
  }
  // Re-check: a cone may still bridge; drown the cone's non-cone neighbours of the other label.
  for (const c of coneTiles) {
    for (let k = 0; k < 6; k++) {
      const j = grid.neighbors[c * 6 + k];
      if (j >= 0 && land[j] && !coneTiles.has(j) && label[j] >= 0 && label[c] >= 0 && label[j] !== label[c]) {
        land[j] = 0;
        elevation[j] = 0.3;
      }
    }
  }

  // 3. Continent labels: connected land masses; the big ones keep their seed's id.
  const continent = new Int8Array(N).fill(-1);
  const seen = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!land[i] || seen[i]) continue;
    const comp: number[] = [];
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const h = stack.pop()!;
      comp.push(h);
      for (let k = 0; k < 6; k++) {
        const j = grid.neighbors[h * 6 + k];
        if (j >= 0 && land[j] && !seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    const votes = new Map<number, number>();
    for (const h of comp) {
      const g = terrain.continentGuess[h];
      if (g >= 0) votes.set(g, (votes.get(g) ?? 0) + 1);
    }
    let id = -2;
    let best = 0;
    for (const [g, v] of votes) if (v > best) { best = v; id = g; }
    if (comp.length < 12 && best < comp.length * 0.5) id = -2;
    for (const h of comp) continent[h] = id;
  }

  // 4. Climate and biomes
  const seedBias = terrain.seeds.map((s) => s.climateBias);
  const { temperature, rainfall } = generateClimate(grid, rng.fork("climate"), elevation, land, (i) =>
    continent[i] >= 0 ? seedBias[continent[i]] : 0,
  );
  const biome = classifyBiomes(grid, elevation, land, temperature, rainfall);

  // 5. Rivers
  const { riverFlow, downstream } = generateRivers(grid, elevation, land, rainfall, temperature);

  // 6. Volcano details, chains and flights (sets caldera biomes)
  const volcanoTile = new Int16Array(N).fill(-1);
  const { volcanoes, chains } = finalizeVolcanoes(grid, rng.fork("volcano-detail"), names, placed, {
    elevation, temperature, rainfall, biome, land, continent, volcano: volcanoTile,
  });
  for (const v of volcanoes) riverFlow[v.tile] = 0; // no rivers out of calderas

  // 7. Resources, fertility, ocean
  const res = generateResources(grid, rng.fork("resources"),
    { land, biome, elevation, temperature, rainfall, riverFlow }, volcanoes);

  // 8. Continent records
  const nameRng = rng.fork("names");
  const continents: Continent[] = terrain.seeds.map((s, id) => {
    let area = 0, sx = 0, sy = 0;
    for (let i = 0; i < N; i++) {
      if (continent[i] !== id) continue;
      area++;
      sx += grid.wrapDx(grid.cx[i] - s.x);
      sy += grid.cy[i];
    }
    return {
      id,
      name: names.continent(nameRng),
      climateBias: s.climateBias,
      centerX: area ? (((s.x + sx / area) % grid.unitWidth) + grid.unitWidth) % grid.unitWidth : s.x,
      centerY: area ? sy / area : s.y,
      area,
    };
  });

  return {
    params,
    grid,
    tiles: {
      elevation, temperature, rainfall, biome, land, continent,
      plate: terrain.plate,
      oceanDepth: res.oceanDepth,
      seaworm: res.seaworm,
      riverFlow, downstream,
      resources: res.resources,
      fertility: res.fertility,
      scorch: new Float32Array(N),
      underground: res.underground,
      volcano: volcanoTile,
    },
    continents,
    volcanoes,
    chains,
    year: 0,
  };
}
