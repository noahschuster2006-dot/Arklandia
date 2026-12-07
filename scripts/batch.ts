// The batch tuner (M9, §17, F10): plays many seeds of each start mode headless, in parallel, and reports every
// metric against that mode's balance sheet (src/data/balance.json).
//   npm run batch -- --modes WRECK,HUNDRED_OF_EACH --seeds 1-20 --years 3000 --jobs 4 [--out reports/batch.md]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import modes from "../src/data/modes.json";
import balance from "../src/data/balance.json";

type Check = { label: string; metric: string; min?: number; max?: number; notBefore?: number; happened?: boolean; allowNever?: boolean; share?: number; shareRange?: [number, number]; byYear?: number };
type Run = { mode: string; seed: number; years: number; metrics: Record<string, number> };

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith("--")) args.set(process.argv[i].slice(2), process.argv[i + 1] ?? "");
const allModes = (modes as { modes: { id: string }[] }).modes.map((m) => m.id);
const modeList = !args.get("modes") || args.get("modes") === "all" ? allModes : args.get("modes")!.split(",");
const [s0, s1] = (args.get("seeds") ?? "1-8").split("-").map(Number);
const seeds = Array.from({ length: (s1 ?? s0) - s0 + 1 }, (_, i) => s0 + i);
const years = Number(args.get("years") ?? 1000);
const jobs = Number(args.get("jobs") ?? 4);

async function main() {
  const bundle = join(tmpdir(), `ark-batch-${process.pid}.cjs`);
  await build({ entryPoints: [join(dirname(fileURLToPath(import.meta.url)), "batchRun.ts")], bundle: true, platform: "node", outfile: bundle, logLevel: "warning" });
  const queue = modeList.flatMap((mode) => seeds.map((seed) => ({ mode, seed })));
  const runs: Run[] = [];
  const total = queue.length;
  const t0 = Date.now();
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const out = await new Promise<string>((res, rej) => {
        const p = spawn(process.execPath, [bundle, job!.mode, String(job!.seed), String(years)]);
        let buf = "";
        p.stdout.on("data", (d) => (buf += d));
        p.stderr.on("data", (d) => process.stderr.write(d));
        p.on("close", (code) => (code === 0 ? res(buf) : rej(new Error(`${job!.mode} seed ${job!.seed} exited ${code}`))));
      });
      runs.push(JSON.parse(out.trim().split("\n").pop()!));
      process.stderr.write(`\r${runs.length}/${total} runs · ${((Date.now() - t0) / 1000).toFixed(0)}s   `);
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, total) }, worker));
  process.stderr.write("\n");
  const report = render(runs);
  console.log(report);
  const out = args.get("out");
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, report);
    writeFileSync(out.replace(/\.md$/, ".json"), JSON.stringify(runs, null, 1));
  }
}

function passes(c: Check, v: number): boolean {
  if (c.happened) return v >= 0;
  if (c.notBefore !== undefined) return v === -1 || v >= c.notBefore;
  if (v === -1 && !c.allowNever) return false;
  return v >= (c.min ?? -Infinity) && v <= (c.max ?? Infinity);
}

function render(runs: Run[]): string {
  const sheets = (balance as unknown as { sheets: Record<string, { checks: Check[] }> }).sheets;
  const lines: string[] = [`# Batch report: ${seeds.length} seeds × ${modeList.length} modes, ${years} years`, ""];
  for (const mode of modeList) {
    const rs = runs.filter((r) => r.mode === mode).sort((a, b) => a.seed - b.seed);
    if (!rs.length) continue;
    lines.push(`## ${mode}`, "", "| Check | Pass | Values (median, range) | Result |", "|---|---|---|---|");
    const checks = [...(sheets[mode]?.checks ?? []), ...(sheets["*"]?.checks ?? [])];
    for (const c of checks) {
      if (c.byYear !== undefined && c.byYear > years) continue;
      const keys = c.metric.endsWith("*") ? Object.keys(rs[0].metrics).filter((k) => k.startsWith(c.metric.slice(0, -1))) : [c.metric];
      const ok = rs.filter((r) => keys.every((k) => passes(c, r.metrics[k] ?? -1))).length;
      const share = ok / rs.length;
      const good = c.shareRange ? share >= c.shareRange[0] && share <= c.shareRange[1] : share >= (c.share ?? 1);
      const vals = keys.length === 1 ? rs.map((r) => r.metrics[keys[0]] ?? -1) : [];
      lines.push(`| ${c.label} | ${ok}/${rs.length} | ${vals.length ? summary(vals) : keys.join(", ")} | ${good ? "✅" : "❌"} |`);
    }
    lines.push("", `<details><summary>All metrics</summary>`, "", "| Metric | Median | Min | Max |", "|---|---|---|---|");
    for (const k of Object.keys(rs[0].metrics)) {
      const v = rs.map((r) => r.metrics[k]).sort((a, b) => a - b);
      lines.push(`| ${k} | ${fmt(v[v.length >> 1])} | ${fmt(v[0])} | ${fmt(v[v.length - 1])} |`);
    }
    lines.push("", "</details>", "");
  }
  return lines.join("\n");
}

const fmt = (n: number) => (Math.abs(n) >= 10000 ? Math.round(n).toLocaleString("en") : String(Math.round(n * 100) / 100));
function summary(v: number[]): string {
  const s = [...v].sort((a, b) => a - b);
  const never = s.filter((x) => x === -1).length;
  const real = s.filter((x) => x !== -1);
  if (!real.length) return "never";
  return `${fmt(real[real.length >> 1])} (${fmt(real[0])}–${fmt(real[real.length - 1])})${never ? `, never in ${never}` : ""}`;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
