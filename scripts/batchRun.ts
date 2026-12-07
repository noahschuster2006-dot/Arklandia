// One headless run for the batch tuner: prints its metrics as one JSON line. Usage: batchRun <mode> <seed> <years>
import { Simulation } from "../src/sim/sim";
import { RunTracker } from "../src/sim/metrics";

const [mode, seedArg, yearsArg] = process.argv.slice(2);
const seed = Number(seedArg ?? 1), years = Number(yearsArg ?? 1000);
const t0 = performance.now();
const sim = new Simulation({ seed, startMode: mode ?? "WRECK" });
const tracker = new RunTracker();
for (let y = 0; y < years; y++) {
  sim.step();
  tracker.sample(sim.state);
}
const m = tracker.result(sim.state, (performance.now() - t0) / 1000);
process.stdout.write(JSON.stringify({ mode, seed, years, metrics: m }) + "\n");
