import { SPECIES, TECHS, TECH_INDEX } from "./content";
import type { Faction, PopGroup, Settlement, SimState, Traits } from "./state";

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

export function settlementPop(s: Settlement): number {
  let n = 0;
  for (const p of s.pops) n += p.count;
  return n;
}

export function dominantPop(s: Settlement): PopGroup | undefined {
  let best: PopGroup | undefined;
  for (const p of s.pops) if (!best || p.count > best.count) best = p;
  return best;
}

export function meanTraits(groups: PopGroup[]): Traits {
  const out = [0, 0, 0, 0, 0, 0, 0, 0];
  let total = 0;
  for (const g of groups) {
    for (let i = 0; i < 8; i++) out[i] += g.traits[i] * g.count;
    total += g.count;
  }
  if (!total) return [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
  return out.map((v) => v / total);
}

export function knows(f: Faction, techId: string): boolean {
  return f.tech.known[TECH_INDEX[techId]] === 1;
}

export function factionSettlements(state: SimState, f: Faction): Settlement[] {
  const out: Settlement[] = [];
  for (const s of state.settlements) if (s.alive && s.faction === f.id) out.push(s);
  return out;
}

/** Product of (1 + food) over practised techs (§9.1 carrying capacity multiplier). */
export function foodMultiplier(f: Faction): number {
  let m = 1;
  for (const t of TECHS) if (t.food && f.tech.known[t.index]) m *= 1 + t.food;
  return m;
}

export function techSum(f: Faction, key: "research" | "military" | "defense" | "dragonDefense" | "seaworm" | "archive"): number {
  let s = 0;
  for (const t of TECHS) if (f.tech.known[t.index] && t[key]) s += t[key]!;
  return s;
}

export function maxEra(f: Faction): number {
  let e = 1;
  for (const t of TECHS) if (f.tech.known[t.index] && t.era > e) e = t.era;
  return e;
}

export function speciesOf(s: Settlement) {
  const d = dominantPop(s);
  return d ? SPECIES[d.species] : SPECIES.HUMAN;
}

export function randomTraitsAround(rng: { normal(): number }, mean: Traits, spread: number): Traits {
  return mean.map((m) => clamp01(m + rng.normal() * spread));
}

/** Poisson sample (small lambda via inversion, large via normal approximation). */
export function poisson(rng: { next(): number; normal(): number }, lambda: number): number {
  if (lambda <= 0) return 0;
  if (lambda > 30) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * rng.normal()));
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > L);
  return k - 1;
}
