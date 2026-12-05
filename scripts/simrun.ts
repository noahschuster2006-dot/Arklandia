// Headless run: npm run simrun -- <seed> <years>
import { Simulation } from "../src/sim/sim";
import { settlementPop } from "../src/sim/util";
import { TECHS } from "../src/sim/content";

const seed = Number(process.argv[2] ?? 1);
const years = Number(process.argv[3] ?? 500);
const minImp = Number(process.argv[4] ?? 3);
const t0 = performance.now();
const mode = process.argv[5] ?? "WRECK";
const sim = new Simulation({ seed, startMode: mode });
const tInit = performance.now() - t0;
let printed = 0;
const t1 = performance.now();
for (let y = 0; y < years; y++) {
  sim.step();
  const s = sim.state;
  for (; printed < s.chronicle.length; printed++) {
    const e = s.chronicle[printed];
    if (e && e.imp >= minImp) console.log(`[Y${e.year}] (${e.imp}) ${e.text}`);
  }
  if (s.year % 100 === 0) {
    const pop = s.settlements.filter((x) => x.alive).reduce((a, x) => a + settlementPop(x), 0);
    const f = s.factions.filter((x) => x.alive);
    const techs = f.map((x) => TECHS.filter((t) => x.tech.known[t.index]).map((t) => t.id).join(","));
    const bySp: Record<string, number> = {};
    for (const t of s.settlements) if (t.alive) for (const g of t.pops) bySp[g.species + (g.variant ? "/" + g.variant : "")] = (bySp[g.species + (g.variant ? "/" + g.variant : "")] ?? 0) + g.count;
    const faiths = s.faiths.filter((x) => x.alive).length;
    console.log(`  -- Y${s.year}: ${Object.entries(bySp).map(([k, v]) => `${k} ${Math.round(v)}`).join(", ")} | faiths ${faiths} cultures ${s.cultures.length}`);
    console.log(`  -- Y${s.year}: pop ${Math.round(pop)} towns ${s.settlements.filter((x) => x.alive).length} factions ${f.length} notables ${s.living.length} dragons ${s.livingDragons.length} eggs ${s.eggs.length} hatched ${s.dragonStats.hatched} killed ${s.dragonStats.killed} houses ${s.houses.filter((h) => h.extinct < 0).length} | ${techs[0]?.slice(0, 160)}`);
  }
}
const dt = performance.now() - t1;
console.log(`init ${tInit.toFixed(0)}ms, ${years} years in ${dt.toFixed(0)}ms (${(years / (dt / 1000)).toFixed(0)} yr/s)`);
