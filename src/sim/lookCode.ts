// The look code (§36.4): every character's cosmetic look as one combination of catalog slots, given by a one-to-one
// map from their id. The map is an affine permutation of [0, P) with P the product of the slots' counts, its constants
// drawn from the world's seed; a permutation never sends two ids to one number, and a number's mixed-radix digits are
// its combination, so no two people of a world share a look. Another world shuffles the catalog differently.
// Culture armour (helm, body, pauldrons, crown, metal) is chosen per culture of the world.
import looks from "../data/looks.json";
import { uniqueDigits } from "./variety";

export const LOOK_SLOTS = looks.slots as Record<string, string[]>;
export const SLOT_ORDER = ["hairStyle", "faceHair", "ornament", "eyes", "nose", "mouth", "brows", "earwear", "marking", "jewelry", "hairTint", "eyeColour"] as const;
export type Slot = (typeof SLOT_ORDER)[number];
export type Look = Record<Slot, number>;
export const ARMOUR = looks.armour as unknown as { helm: string[]; body: string[]; pauldron: string[]; crown: string[]; metal: string[]; metalColours: string[] };
export const LOOK_DATA = looks;

/** How many distinct looks the catalog can make (faceHair and ornament are one slot each, by sex). */
export const LOOK_SPACE: bigint = SLOT_ORDER.reduce((n, k) => n * BigInt(LOOK_SLOTS[k].length), 1n);
export const lookCount = (): string => LOOK_SPACE.toLocaleString("en-US");

function mix32(a: number, b: number): number {
  let h = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));

const perms = new Map<number, [bigint, bigint]>();
function permFor(world: number): [bigint, bigint] {
  let p = perms.get(world);
  if (p) return p;
  let a = (BigInt(mix32(world, 1)) * 4294967296n + BigInt(mix32(world, 2))) % LOOK_SPACE;
  while (a < 2n || gcd(a, LOOK_SPACE) !== 1n) a = (a + 1n) % LOOK_SPACE;
  const b = (BigInt(mix32(world, 3)) * 4294967296n + BigInt(mix32(world, 4))) % LOOK_SPACE;
  p = [a, b];
  perms.set(world, p);
  return p;
}

/** The look of character `id` in world `world`: distinct ids (below LOOK_SPACE) always get distinct looks. */
export function lookOf(id: number, world: number): Look {
  const [a, b] = permFor(world >>> 0);
  let x = (a * BigInt(id >>> 0) + b) % LOOK_SPACE;
  const out = {} as Look;
  for (const k of SLOT_ORDER) {
    const n = BigInt(LOOK_SLOTS[k].length);
    out[k] = Number(x % n);
    x /= n;
  }
  return out;
}

/** "braids, a forked beard, a brow sigil and a torc" */
export function lookLine(l: Look, sex: number, beard: boolean): string {
  const bits: string[] = [];
  const S = LOOK_SLOTS;
  const tint = S.hairTint[l.hairTint] ? S.hairTint[l.hairTint] + " " : "";
  const st = S.hairStyle[l.hairStyle];
  bits.push(st === "shaved" || st === "tonsure" ? `a ${st === "shaved" ? "shaved head" : `${tint}tonsure`}` : /s$/.test(st) || st === "twin buns" ? `${tint}hair in ${st}` : `${tint}${st} hair`.replace("tail hair", "hair in a tail").replace("warrior's queue hair", "hair in a warrior's queue").replace("crest hair", "hair in a crest").replace("coiled crown hair", "hair in a coiled crown"));
  if (beard && l.faceHair > 0) bits.push(S.faceHair[l.faceHair]);
  else if (sex === 0 && l.ornament > 0) bits.push(`a ${S.ornament[l.ornament]} in the hair`.replace("a beads", "beads").replace("a hairpins", "hairpins"));
  bits.push(`${S.eyes[l.eyes]} ${S.eyeColour[l.eyeColour]} eyes`);
  if (l.marking > 0) bits.push(S.marking[l.marking]);
  if (l.jewelry > 0) bits.push(S.jewelry[l.jewelry]);
  return bits.slice(0, -1).join(", ") + (bits.length > 1 ? " and " : "") + bits[bits.length - 1];
}

export interface CultureGear { helm: number; body: number; pauldron: number; crown: number; metal: number; plume: number; detail: number }
/** A culture's armoury look: its helm, harness, pauldrons, crown, finish and favoured metal (metal also rises with the
 *  era). Handed out one-to-one, so no two cultures of a world share a whole set (§38.1). */
export function cultureGear(culture: number, world: number, era: number): CultureGear {
  const A = ARMOUR;
  const [helm, body, pauldron, crown, detail, mi] = uniqueDigits(Math.max(0, culture + 1), world, 9201, [A.helm.length, A.body.length, A.pauldron.length, A.crown.length, 4, 5]);
  // early eras work bronze and iron; later ones steel, blackened or gilded
  const metals = era <= 1 ? [0, 0, 1, 0, 1] : era <= 2 ? [0, 1, 1, 4, 0] : era <= 3 ? [1, 2, 3, 4, 1] : [2, 2, 3, 4, 5];
  return { helm, body, pauldron, crown, detail, metal: metals[mi], plume: mix32(mix32(world >>> 0, culture + 7919), 6) };
}
