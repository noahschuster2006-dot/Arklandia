import { SPECIES } from "./content";
// Variety without repeats (§38): any set of art "slots" with counts n1..nk gives n1×…×nk combinations; an affine
// permutation of that space, its constants drawn from (world, salt), hands each id its own combination. Two ids
// below the space size never share one. Used for map people, creatures, dragons, mounts, House arms, buildings…
// Pure and deterministic (no DOM, no Math.random): also safe in the sim and in Node.

export function mix32(a: number, b: number): number {
  let h = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));
const perms = new Map<string, [bigint, bigint, bigint]>();

/** the combination of `radices` that id `id` gets, unique among ids below the product, per (world, salt) */
export function uniqueDigits(id: number, world: number, salt: number, radices: readonly number[]): number[] {
  const key = `${world >>> 0}:${salt}:${radices.join(",")}`;
  let p = perms.get(key);
  if (!p) {
    const P = radices.reduce((n, r) => n * BigInt(Math.max(1, r)), 1n);
    let a = (BigInt(mix32(world, salt * 2 + 1)) * 4294967296n + BigInt(mix32(world, salt * 2 + 2))) % P;
    while (P > 2n && (a < 2n || gcd(a, P) !== 1n)) a = (a + 1n) % P;
    if (P <= 2n) a = 1n;
    const b = (BigInt(mix32(world ^ 0x5bd1e995, salt)) * 4294967296n + BigInt(mix32(world, salt + 77))) % P;
    p = [a, b, P];
    if (perms.size > 512) perms.clear();
    perms.set(key, p);
  }
  let x = (p[0] * BigInt(id >>> 0) + p[1]) % p[2];
  const out: number[] = [];
  for (const r of radices) {
    const n = BigInt(Math.max(1, r));
    out.push(Number(x % n));
    x /= n;
  }
  return out;
}

/** how many combinations a set of slots makes */
export const spaceOf = (radices: readonly number[]) => radices.reduce((n, r) => n * BigInt(Math.max(1, r)), 1n);

/** a small seeded generator for continuous jitter (shade, size) where uniqueness is already given by the digits */
export function jitter(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- colour ----
export function hsl(h: number, s: number, l: number): number {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return (Math.round((r + m) * 255) << 16) | (Math.round((g + m) * 255) << 8) | Math.round((b + m) * 255);
}
export function toHsl(c: number): [number, number, number] {
  const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
/** a colour moved around its own hue, saturation and lightness */
export function shift(c: number, dh: number, ds: number, dl: number): number {
  const [h, s, l] = toHsl(c);
  return hsl(h + dh, Math.max(0, Math.min(1, s + ds)), Math.max(0.03, Math.min(0.97, l + dl)));
}
/** n evenly spread steps between colour stops: a palette of any size from a few anchors */
export function ramp(stops: number[], n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / Math.max(1, n - 1)) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    const f = t - k;
    const a = stops[k], b = stops[k + 1] ?? a;
    const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - f) + ((b >> sh) & 255) * f);
    out.push((ch(16) << 16) | (ch(8) << 8) | ch(0));
  }
  return out;
}
/** natural hair: 48 shades from black through browns, auburn, reds and blonds to white, plus dyes */
export const HAIR_PALETTE: number[] = [
  ...ramp([0x0e0b0a, 0x2a1a10, 0x4a2c18, 0x6e4424, 0x8c5a30, 0xa8743c, 0xc89a58, 0xe0c27c, 0xf0dca8], 30),
  ...ramp([0x5a1a0c, 0x8a2e14, 0xb04820, 0xc8642c], 8),
  ...ramp([0x3a3a3c, 0x7a7a7c, 0xb8b8b8, 0xeeeae2], 6),
  ...ramp([0x2a3a6a, 0x5a2a6a, 0x2a5a4a, 0x8a2a3a], 4),
];
/** skin tones: a long ramp per people (any count), with warm, neutral and olive undertones */
export const SKIN_ANCHORS: Record<string, number[]> = {
  HUMAN: [0xf6dcc4, 0xeac4a0, 0xd8a47c, 0xc08660, 0x9c6440, 0x7a4a2c, 0x5a3420, 0x3e2418],
  ELF: [0xfaeee0, 0xf2dcc4, 0xe4c8a8, 0xd0b490, 0xb89c7c, 0x9a8068],
  DWARF: [0xf0c8a4, 0xdca684, 0xc48a64, 0xa86c48, 0x8a5434, 0x6a4028],
  ORC: [0x86a456, 0x6f8f4a, 0x5e7d42, 0x7a8a52, 0x56704a, 0x6a7a60, 0x4a5a3a, 0x8a8a5a],
  GOBLIN: [0xb4b860, 0x9aa64a, 0x8a9a3e, 0xa8a85a, 0x7f8f44, 0x6a7a3a, 0xa09a4a],
  HALF_ELF: [0xf4e0c8, 0xe4c0a0, 0xcca07c, 0xb08260, 0x8c6446, 0x6a4a34],
  ORC_MAN: [0xc8b08a, 0xb7a07c, 0x9a8a68, 0x8a7a5a, 0xa0906a, 0x7a6a4a],
};
export const SKIN_STEPS = 32;
const poolSkin: Record<string, number[]> = {};
/** a pool people's skin anchors from species.json look.skin (§39) */
function anchorsOf(species: string): number[] {
  if (SKIN_ANCHORS[species]) return SKIN_ANCHORS[species];
  if (!poolSkin[species]) {
    const hex = SPECIES[species]?.look?.skin ?? [];
    poolSkin[species] = hex.length ? hex.map((h) => parseInt(h.replace("#", ""), 16)) : SKIN_ANCHORS.HUMAN;
    if (poolSkin[species].length === 1) poolSkin[species].push(shift(poolSkin[species][0], 0, 0, -0.08));
  }
  return poolSkin[species];
}
export function skinTone(species: string, step: number, undertone: number): number {
  const base = ramp(anchorsOf(species), SKIN_STEPS)[Math.max(0, Math.min(SKIN_STEPS - 1, step))];
  return undertone === 0 ? base : undertone === 1 ? shift(base, 6, -0.04, 0) : undertone === 2 ? shift(base, 18, -0.06, -0.01) : shift(base, -8, 0.04, 0.01);
}
/** cloth dyes: 64 colours across the wheel at a few strengths, plus undyed naturals */
export const DYES: number[] = [
  ...Array.from({ length: 16 }, (_, i) => hsl(i * 22.5, 0.55, 0.42)),
  ...Array.from({ length: 16 }, (_, i) => hsl(i * 22.5 + 11, 0.4, 0.3)),
  ...Array.from({ length: 16 }, (_, i) => hsl(i * 22.5 + 5, 0.3, 0.58)),
  ...ramp([0xe8dcc4, 0xb8a080, 0x8a7458, 0x5a4a38, 0x3a3028, 0x6a6a64, 0x9a9890, 0xd8d4cc], 16),
];
