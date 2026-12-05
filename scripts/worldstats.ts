// Headless world-generation report: checks worlds against GAME_DESIGN.md targets.
// Usage: npm run worldstats -- [seed] [count]
import { generateWorld } from "../src/sim/worldgen";
import { Biome, type VolcanoClimate } from "../src/sim/types";

const firstSeed = Number(process.argv[2] ?? 1);
const count = Number(process.argv[3] ?? 10);
const biomeNames = Object.keys(Biome).filter((k) => isNaN(Number(k)));
const CLIMATES: VolcanoClimate[] = ["TROPICAL", "ARCTIC", "PEAK", "TEMPERATE", "COASTAL", "DESERT", "SWAMP"];

let failures = 0;
const biomeTotals = new Array(biomeNames.length).fill(0);
let landTotal = 0;
for (let s = firstSeed; s < firstSeed + count; s++) {
  const t0 = performance.now();
  const w = generateWorld({ seed: s });
  const ms = performance.now() - t0;
  const { tiles, grid } = w;
  let land = 0, rivers = 0;
  for (let i = 0; i < grid.count; i++) {
    if (tiles.land[i]) { land++; biomeTotals[tiles.biome[i]]++; }
    if (tiles.riverFlow[i] > 0) rivers++;
  }
  landTotal += land;
  // Distinct big landmasses
  const big = w.continents.filter((c) => c.area >= 60).length;
  const climateCounts = CLIMATES.map((c) => w.volcanoes.filter((v) => v.climate === c).length);
  const missing = CLIMATES.filter((_, i) => climateCounts[i] === 0);
  const chainSizes = w.chains.map((c) => c.volcanoes.length).sort((a, b) => b - a);
  const problems: string[] = [];
  if (big !== w.params.continents) problems.push(`continents=${big}`);
  if (w.volcanoes.length < 80 || w.volcanoes.length > 120) problems.push(`volcanoes=${w.volcanoes.length}`);
  if (missing.length) problems.push(`missing climates ${missing.join(",")}`);
  if (problems.length) failures++;
  console.log(
    `seed ${s}: ${ms.toFixed(0)}ms land ${((land / grid.count) * 100).toFixed(1)}% ` +
      `continents ${w.continents.map((c) => `${c.name}(${c.area})`).join(" ")} | ` +
      `volcanoes ${w.volcanoes.length} chains ${w.chains.length} (max ${chainSizes[0]}) rivers ${rivers} | ` +
      `climates ${CLIMATES.map((c, i) => `${c[0]}${c[1]}:${climateCounts[i]}`).join(" ")}` +
      (problems.length ? `  <-- ${problems.join("; ")}` : ""),
  );
}
console.log("\nLand biome mix (all seeds):");
biomeNames.forEach((n, i) => {
  if (i === Biome.OCEAN) return;
  console.log(`  ${n.padEnd(17)} ${((biomeTotals[i] / landTotal) * 100).toFixed(1)}%`);
});
console.log(`\n${count - failures}/${count} worlds meet the targets`);
