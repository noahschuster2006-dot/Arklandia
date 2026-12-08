// Checks the look code (§36.4): no two characters of a world share a look. Usage: npm run looks -- [count] [seed]
import { LOOK_SPACE, lookCount, lookOf, SLOT_ORDER } from "../src/sim/lookCode";

const n = Number(process.argv[2] ?? 500000), seed = Number(process.argv[3] ?? 7);
const seen = new Set<string>();
let dup = 0;
for (let id = 0; id < n; id++) {
  const l = lookOf(id, seed);
  const k = SLOT_ORDER.map((s) => l[s]).join(".");
  if (seen.has(k)) dup++;
  seen.add(k);
}
console.log(`catalog: ${lookCount()} looks (${LOOK_SPACE} combinations)`);
console.log(`${n.toLocaleString()} characters in world ${seed}: ${dup} shared looks`);
const other = SLOT_ORDER.filter((s) => lookOf(1, seed)[s] !== lookOf(1, seed + 1)[s]).length;
console.log(`character #1 differs in ${other}/${SLOT_ORDER.length} slots between worlds ${seed} and ${seed + 1}`);
if (dup) process.exit(1);
