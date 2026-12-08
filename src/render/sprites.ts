// Live-map sprites (§38.1): every little person, creature, dragon and mount on the map is drawn from its own
// combination of parts, handed out by `uniqueDigits` so that no two in a world are drawn alike. Pixel art at
// 12×18 (people), up to 18×14 (creatures), 26×16 (dragons), 18×14 (mounts), always crisp ("nearest").
import { DYES, HAIR_PALETTE, SKIN_STEPS, hsl, jitter, shift, skinTone, toHsl, uniqueDigits } from "../sim/variety";
import { cultureGear, ARMOUR, lookOf } from "../sim/lookCode";
import { SPECIES, featuresOf } from "../sim/content";
import { raceHair } from "./raceFeatures";

const css = (n: number) => "#" + (n >>> 0 & 0xffffff).toString(16).padStart(6, "0");
const dk = (n: number, k = 0.65) => ((((n >> 16) & 255) * k) << 16) | ((((n >> 8) & 255) * k) << 8) | ((n & 255) * k);
const lt = (n: number, k = 0.35) => {
  const ch = (s: number) => Math.min(255, Math.round(((n >> s) & 255) + (255 - ((n >> s) & 255)) * k));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
type Ctx = CanvasRenderingContext2D;
const P = (c: Ctx, col: number | string, x: number, y: number, w = 1, h = 1) => {
  c.fillStyle = typeof col === "number" ? css(col) : col;
  c.fillRect(x, y, w, h);
};
export function makeCanvas(w: number, h: number, draw: (c: Ctx) => void): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  c.imageSmoothingEnabled = false;
  draw(c);
  return cv;
}

// ---- people ------------------------------------------------------------------------------------------------
export type Role = "villager" | "worker" | "soldier" | "ruler" | "hero" | "mage" | "rider" | "general";
export const PERSON_SLOTS = { skin: SKIN_STEPS, undertone: 4, hair: HAIR_PALETTE.length, hairStyle: 10, beard: 4, build: 3, outfit: 8, dye1: DYES.length, dye2: DYES.length, pattern: 8, head: 10, carry: 8 } as const;
const PERSON_RADICES = Object.values(PERSON_SLOTS);
export interface PersonSpec {
  species: string;
  role: Role;
  /** realm colour: soldiers' tabards and shields, rulers' mantles */
  realm: number;
  era: number;
  culture: number;
  world: number;
  sex: number;
  d: number[];
  /** a real character: hair from their portrait look */
  charId?: number;
  mount?: string;
}
const BEARDED = new Set(["HUMAN", "DWARF", "ORC_MAN", "HALF_ELF", "ORC"]);

/** the parts of person `id` (unique among ids of the same `salt` in a world) */
export function personSpec(id: number, salt: number, species: string, role: Role, realm: number, era: number, culture: number, world: number, charId?: number): PersonSpec {
  const d = uniqueDigits(id, world, salt, PERSON_RADICES);
  return { species, role, realm, era, culture, world, sex: (d[0] + d[5] + d[7]) % 2, d, charId };
}

export function drawPerson(c: Ctx, s: PersonSpec, frame: number, ox = 0, oy = 0): void {
  const [skinStep, under, hairI, hairStyle, beardI, build, outfit, d1, d2, pattern, headI, carryI] = s.d;
  const sp = s.species;
  const skin = skinTone(sp, skinStep, under);
  let hair = HAIR_PALETTE[hairI];
  let style = hairStyle;
  if (s.charId !== undefined) {
    const L = lookOf(s.charId, s.world);
    style = L.hairStyle % 10;
    hair = HAIR_PALETTE[(L.hairTint * 4 + hairI) % HAIR_PALETTE.length];
  }
  if (sp === "ORC" || sp === "GOBLIN") hair = dk(hair, 0.6);
  const feats = featuresOf(sp);
  const rh = raceHair(sp, hair, (hairI % 16) / 16);
  hair = rh.hair;
  let cloth = DYES[d1], cloth2 = DYES[d2];
  const soldierly = s.role === "soldier" || s.role === "general" || s.role === "hero";
  if (soldierly) cloth = s.realm;
  if (s.role === "ruler") cloth2 = s.realm;
  const gear = cultureGear(s.culture, s.world, s.era);
  const metal = parseInt(ARMOUR.metalColours[gear.metal].slice(1), 16);
  const X = (x: number) => ox + x, Y = (y: number) => oy + y;
  const p = (col: number | string, x: number, y: number, w = 1, h = 1) => P(c, col, X(x), Y(y), w, h);
  // body width by build
  const bw = build === 0 ? 4 : build === 1 ? 5 : 6;
  const bx = 6 - Math.ceil(bw / 2);
  // cloak behind
  if (outfit === 7 || s.role === "ruler") p(dk(s.role === "ruler" ? s.realm : cloth2, 0.8), bx - 1, 7, bw + 2, 8);
  if (feats.size) poolBack(p, feats, skin, hair, bx, bw, frame);
  // legs, walking
  const legCol = outfit === 1 || outfit === 2 ? cloth : dk(DYES[(d2 + 17) % DYES.length], 0.55);
  if (frame) p(legCol, 5, 13, 1, 4), p(legCol, 7, 13, 1, 3);
  else p(legCol, 5, 13, 1, 3), p(legCol, 7, 13, 1, 4);
  p(0x2a1e16, frame ? 5 : 7, 16, 1, 1);
  if (feats.size) poolLegs(p, feats, skin, hair, frame);
  // body
  p(cloth, bx, 7, bw, 6);
  if (outfit === 1) p(cloth, bx, 13, bw, 3); // robe to the feet
  if (outfit === 2) p(cloth, bx - 1, 11, bw + 2, 4); // a flared skirt
  if (outfit === 3) p(cloth2, bx, 7, 1, 5), p(cloth2, bx + bw - 1, 7, 1, 5); // vest over a shirt
  if (outfit === 4) p(dk(cloth), bx, 12, bw, 1), p(cloth, bx, 13, bw, 1); // a coat
  if (outfit === 5) p(0xd8ccb0, bx + 1, 9, bw - 2, 5); // an apron
  if (outfit === 6 || soldierly) p(soldierly ? metal : cloth2, bx, 7, bw, 2), p(cloth, bx + 1, 8, bw - 2, 5); // tabard over mail
  // pattern
  switch (pattern) {
    case 1: p(0x3a2618, bx, 10, bw, 1); p(0xc8a040, 6, 10); break;
    case 2: p(cloth2, bx, 9, bw, 1); p(cloth2, bx, 11, bw, 1); break;
    case 3: p(cloth2, 6, 7, 1, 6); break;
    case 4: for (let i = 0; i < 5; i++) p(cloth2, bx + Math.min(bw - 1, i), 7 + i); break;
    case 5: p(cloth2, bx, 12, bw, 1); break;
    case 6: for (let y = 7; y < 13; y++) for (let x = bx; x < bx + bw; x++) if ((x + y) % 2) p(dk(cloth, 0.8), x, y); break;
    case 7: p(cloth2, bx + 1, 10, 2, 2); break;
  }
  if (s.role === "ruler") p(0xd6ad3a, bx, 7, bw, 1);
  // arms (sleeves or skin)
  const sleeve = outfit === 0 || outfit === 2 ? skin : outfit === 3 ? cloth2 : cloth;
  p(sleeve, bx - 1, 8 + (frame ? 1 : 0), 1, 3);
  p(sleeve, bx + bw, 8 + (frame ? 0 : 1), 1, 3);
  p(skin, bx - 1, 11 + (frame ? 1 : 0));
  p(skin, bx + bw, 11 + (frame ? 0 : 1));
  // head
  p(skin, 4, 2, 4, 5);
  if (sp === "ELF" || sp === "HALF_ELF") p(skin, 3, 3), p(skin, 8, 3), sp === "ELF" && (p(skin, 2, 2), p(skin, 9, 2));
  if (sp === "GOBLIN") p(skin, 2, 3, 2, 1), p(skin, 8, 3, 2, 1);
  if (sp === "ORC" || sp === "ORC_MAN") p(0xefe6cf, 4, 6), p(0xefe6cf, 7, 6);
  const eye = sp === "GOBLIN" ? 0xd0a020 : sp === "ORC" ? 0x8a2a1a : 0x1a1410;
  p(eye, 5, 4);
  p(eye, 7, 4);
  // hair by style
  const h = hair;
  if (!rh.bald) switch (style) {
    case 0: p(h, 4, 1, 4, 2); break;
    case 1: p(dk(skin, 0.9), 4, 2, 4, 1); break;
    case 2: p(h, 4, 1, 4, 2); p(h, 3, 2, 1, 5); p(h, 8, 2, 1, 5); break;
    case 3: p(h, 4, 1, 4, 2); p(h, 8, 3, 1, 3); p(h, 9, 5, 1, 2); break;
    case 4: p(h, 4, 1, 4, 2); p(h, 5, 0, 2, 1); break;
    case 5: p(h, 4, 1, 4, 2); p(h, 3, 3, 1, 4); p(h, 8, 3, 1, 4); p(cloth2, 3, 7); p(cloth2, 8, 7); break;
    case 6: p(h, 5, 0, 2, 2); break;
    case 7: p(h, 3, 1, 6, 2); p(h, 3, 3, 1, 2); p(h, 8, 3, 1, 2); break;
    case 8: p(h, 3, 1, 6, 2); p(h, 3, 0); p(h, 5, 0); p(h, 7, 0); break;
    default: p(h, 3, 1, 6, 2); p(h, 2, 2); p(h, 9, 2); p(h, 3, 3, 1, 3); p(h, 8, 3, 1, 3);
  }
  // beard
  const br = SPECIES[sp]?.look?.beard;
  const beard = (br ? br === "all" || (br === "male" && s.sex === 1) : BEARDED.has(sp) && (s.sex === 1 || sp === "DWARF")) ? (sp === "DWARF" ? Math.max(1, beardI) : beardI) : 0;
  if (beard === 1) p(h, 4, 6, 4, 1);
  if (beard === 2) p(h, 4, 5, 4, 3);
  if (beard === 3) p(h, 4, 5, 4, 2), p(h, 5, 7, 1, 2), p(h, 6, 7, 1, 2);
  // headwear: the role decides some, the person the rest
  let head = headI;
  if (s.role === "ruler") head = 7;
  else if (s.role === "soldier" || s.role === "general") head = 6;
  else if (s.role === "mage") head = headI % 2 ? 1 : 9;
  else if (head === 6 || head === 7) head = 0;
  switch (head) {
    case 1: p(cloth2, 3, 1, 6, 2); p(cloth2, 3, 3, 1, 4); p(cloth2, 8, 3, 1, 4); break;
    case 2: p(cloth2, 4, 0, 4, 2); break;
    case 3: p(dk(cloth2, 0.8), 2, 2, 8, 1); p(dk(cloth2, 0.8), 4, 0, 4, 2); break;
    case 4: p(cloth2, 4, 2, 4, 1); break;
    case 5: p(cloth2, 3, 1, 6, 2); p(cloth2, 8, 3, 2, 1); break;
    case 6: {
      // the culture's helm, with this soldier's crest
      p(metal, 3, 1, 6, 2);
      p(lt(metal), 4, 1, 2, 1);
      const hs = gear.helm;
      if (hs === 1 || hs === 0) p(dk(metal), 6, 3, 1, 2);
      if (hs === 2) p(metal, 2, 3, 8, 1);
      if (hs === 3) p(0xe6dcc0, 2, 0), p(0xe6dcc0, 9, 0);
      if (hs === 4 || hs === 5 || hs === 9) p(DYES[(d2 + gear.plume) % DYES.length], 5, 0, 3, 1), hs === 5 && p(DYES[(d2 + gear.plume) % DYES.length], 8, 1);
      if (hs === 6) p(dk(metal), 4, 3, 4, 1);
      if (hs === 7) p(metal, 5, 0, 2, 1);
      if (hs === 8) p(0xf0ece4, 2, 1), p(0xf0ece4, 9, 1);
      break;
    }
    case 7: p(0xd6ad3a, 4, 0, 4, 2); p(0xf0d070, 4, 0); p(0xf0d070, 7, 0); p(DYES[d2 % 16], 5, 1, 2, 1); break;
    case 8: p(cloth2, 4, 0, 4, 2); p(lt(DYES[(d1 + 7) % DYES.length]), 8, 0, 1, 2); break;
    case 9: p(cloth2, 3, 0, 6, 3); p(lt(cloth2), 4, 0, 4, 1); break;
  }
  if (feats.size) poolHead(p, feats, skin, hair, eye, bx, bw, frame);
  // what they carry
  const wood = 0x7a5a3a, steel = s.era >= 3 ? 0xc8ccd2 : s.era >= 2 ? 0x9a9aa0 : 0xb07a3a;
  const R = bx + bw + 1, Lx = bx - 2;
  if (s.role === "worker") {
    switch (carryI) {
      case 0: p(wood, R, 4, 1, 9); p(steel, R - 1, 4, 2, 1); break; // hoe
      case 1: p(wood, R, 6, 1, 7); p(steel, R + 0, 5, 2, 2); break; // axe
      case 2: p(wood, R, 7, 1, 6); p(0x6a6a6a, R - 1, 6, 3, 2); break; // hammer
      case 3: p(wood, R, 5, 1, 8); p(steel, R - 1, 5, 3, 1); p(steel, R - 1, 6); p(steel, R + 1, 6); break; // pick
      case 4: p(wood, R, 3, 1, 10); p(steel, R - 2, 3, 3, 1); break; // scythe
      case 5: p(wood, R, 2, 1, 10); p(0xe0e0e0, R + 1, 3, 1, 6); break; // rod
      case 6: p(0x8a6a4a, R - 1, 10, 3, 3); p(0x5a8ac8, R - 1, 10, 3, 1); break; // bucket
      default: p(0xc8a868, Lx, 8, 2, 4); p(0x8a6a3a, Lx, 8, 2, 1); // sack
    }
  } else if (s.role === "villager") {
    switch (carryI) {
      case 1: p(0xa07a40, R - 1, 10, 3, 2); p(0xd0b070, R - 1, 10, 3, 1); break; // basket
      case 2: p(wood, R, 3, 1, 12); break; // staff
      case 3: p(DYES[(d1 + 31) % DYES.length], Lx, 7, 2, 3); break; // bundle
      case 4: p(0xa0603a, R, 10, 2, 3); break; // jug
      case 5: p(0xffd27a, R, 9, 1, 1); p(0x5a4a3a, R, 10, 1, 2); break; // lantern
      case 6: p(0xe86a8a, R, 9); p(0x5a8a3a, R, 10, 1, 2); break; // flower
      case 7: p(0xf4f0e0, R, 9, 2, 2); break; // scroll
    }
  } else if (soldierly) {
    const w = s.era >= 5 && carryI % 4 === 0 ? 6 : carryI % 6;
    switch (w) {
      case 0: p(wood, R, 0, 1, 14); p(steel, R, 0, 1, 2); break; // spear
      case 1: p(steel, R, 4, 1, 6); p(0xc8a040, R - 1, 10, 3, 1); break; // sword
      case 2: p(wood, R, 5, 1, 8); p(steel, R, 4, 2, 3); break; // axe
      case 3: p(wood, R + 1, 3, 1, 10); p(wood, R, 2); p(wood, R, 13); p(0xe0e0e0, R, 3, 1, 10); break; // bow
      case 4: p(wood, R, 6, 1, 7); p(steel, R - 1, 4, 3, 3); break; // mace
      case 5: p(wood, R, 0, 1, 14); p(steel, R - 1, 1, 2, 3); break; // halberd
      default: p(0x3a3a40, R, 2, 1, 11); p(wood, R, 10, 1, 4); // musket
    }
    if (s.role !== "hero" && (carryI & 1) === 0) {
      // the shield in the realm's colour, its shape by the culture
      const sh = (gear.pauldron + gear.body) % 3;
      if (sh === 0) p(s.realm, Lx, 8, 3, 4), p(lt(s.realm), Lx + 1, 9, 1, 2);
      else if (sh === 1) p(s.realm, Lx, 7, 3, 5), p(dk(s.realm), Lx + 1, 11), p(metal, Lx + 1, 9);
      else p(s.realm, Lx, 8, 3, 3), p(metal, Lx + 1, 9);
    }
  } else if (s.role === "mage") {
    p(wood, R, 2, 1, 13);
    p(DYES[(d1 + 5) % 16], R - 1, 1, 3, 2);
  } else if (s.role === "ruler") {
    p(0xd6ad3a, R, 5, 1, 7);
    p(DYES[d2 % 16], R, 4);
  }
}

// ---- mounts ------------------------------------------------------------------------------------------------
export const MOUNT_SLOTS = { coat: 16, marking: 7, mane: 8, size: 3, barding: 4 } as const;
const MOUNT_BASE: Record<string, number[]> = {
  HORSE: [0x2a1c14, 0x5a3820, 0x8a5a30, 0xa0703f, 0xc09a68, 0xe8dcc8, 0x7a7a7c, 0x3a3a3a],
  WAR_WOLF: [0x3a3634, 0x6f6a66, 0x9a948c, 0xd8d0c4, 0x5a4a3a, 0x8a7458],
  GREAT_ELK: [0x5a3a20, 0x8a5a32, 0xa87a4a, 0xc8a070],
  CAVE_LIZARD: [0x3a5a3a, 0x5b7a4a, 0x7a8a5a, 0x4a4a5a, 0x6a5a7a, 0x8a6a3a],
  MOUNTAIN_RAM: [0xe8e0d0, 0xb8a88a, 0x8a7a60, 0x5a4a3a],
  MAMMOTH: [0x4a3428, 0x7a5c48, 0x9a7a60, 0x6a5a50],
};
export interface MountSpec { kind: string; d: number[]; realm: number }
export const mountSpec = (id: number, world: number, kind: string, realm: number): MountSpec => ({ kind, realm, d: uniqueDigits(id, world, 7101, Object.values(MOUNT_SLOTS)) });
export function drawMount(c: Ctx, m: MountSpec, frame: number, ox = 0, oy = 0): void {
  const [coatI, mark, maneI, size, bard] = m.d;
  const base = MOUNT_BASE[m.kind] ?? MOUNT_BASE.HORSE;
  const coat = shift(base[coatI % base.length], ((coatI * 7) % 11) - 5, 0, (((coatI * 13) % 9) - 4) * 0.015);
  const mane = maneI < 4 ? dk(coat, 0.45) : HAIR_PALETTE[(maneI * 11) % HAIR_PALETTE.length];
  const p = (col: number, x: number, y: number, w = 1, h = 1) => P(c, col, ox + x, oy + y, w, h);
  const big = m.kind === "MAMMOTH" ? 2 : size === 2 ? 1 : 0;
  const legs = (x: number[], y: number, len: number) => x.forEach((lx, i) => p(dk(coat, 0.75), lx, y, 1, len + ((i + frame) % 2)));
  switch (m.kind) {
    case "WAR_WOLF":
      p(coat, 3, 5, 9, 3); p(coat, 11, 3, 3, 3); p(coat, 13, 4, 2, 1); p(0x1a1410, 12, 4); p(coat, 11, 2); p(coat, 13, 2); p(coat, 1, 5, 2, 1); p(coat, 0, 4);
      legs([4, 6, 9, 11], 8, 3);
      if (mark) p(lt(coat, 0.5), 4 + (mark % 4), 7, 4, 1);
      break;
    case "GREAT_ELK":
      p(coat, 3, 5, 9, 4); p(coat, 11, 2, 2, 4); p(coat, 12, 1, 3, 2); p(0x1a1410, 13, 1);
      p(0xd8c8a0, 11, 0, 1, 1); p(0xd8c8a0, 10, -1 + 1, 1, 1); p(0xd8c8a0, 14, 0); p(0xd8c8a0, 15, -1 + 1);
      legs([4, 6, 9, 11], 9, 4);
      break;
    case "CAVE_LIZARD":
      p(coat, 2, 7, 11, 3); p(coat, 12, 6, 4, 2); p(0xffd060, 14, 6); p(coat, 0, 8, 2, 1);
      legs([3, 5, 9, 11], 10, 2);
      if (mark) for (let i = 0; i < 4; i++) p(lt(coat, 0.4), 3 + i * 3, 7);
      break;
    case "MOUNTAIN_RAM":
      p(coat, 3, 5, 9, 4); p(lt(coat, 0.3), 4, 5, 7, 1); p(dk(coat, 0.6), 11, 3, 3, 3); p(0x1a1410, 13, 4);
      p(0xc8b890, 10, 2, 2, 2); p(0xc8b890, 9, 4);
      legs([4, 6, 9, 11], 9, 3);
      break;
    case "MAMMOTH":
      p(coat, 2, 3, 12, 7); p(coat, 12, 2, 4, 5); p(dk(coat, 0.8), 15, 6, 1, 5); p(0xf0e8d0, 13, 7, 3, 1); p(0x1a1410, 13, 4);
      legs([3, 6, 9, 12], 10, 3);
      break;
    default: // horse
      p(coat, 3, 5, 9, 4); p(coat, 11, 3, 2, 3); p(coat, 12, 2, 3, 2); p(0x1a1410, 13, 2);
      p(mane, 10, 2, 1, 4); p(mane, 1, 5, 2, 3);
      legs([4, 6, 9, 11], 9, 4);
      if (mark === 1) p(0xf4f0e8, 14, 3); // blaze
      if (mark === 2) [4, 6, 9, 11].forEach((x) => p(0xf4f0e8, x, 12)); // socks
      if (mark === 3) p(0xf4f0e8, 5, 5, 3, 3); // pinto
      if (mark === 4) for (let i = 0; i < 5; i++) p(lt(coat, 0.3), 3 + ((i * 3) % 9), 5 + (i % 3)); // dapple
  }
  if (m.kind !== "MAMMOTH" && mark >= 5) p(lt(coat, 0.25), 4, 8, 7, 1);
  // the realm's barding or saddle cloth
  if (bard === 1) p(m.realm, 5, 5 - big, 4, 3);
  if (bard === 2) p(m.realm, 4, 5 - big, 7, 4), p(lt(m.realm), 4, 8 - big, 7, 1);
  if (bard === 3) p(0x9aa0a6, 4, 5 - big, 7, 3), p(m.realm, 6, 5 - big, 3, 2);
}

// ---- creatures -----------------------------------------------------------------------------------------------
export const CREATURE_SLOTS = { hue: 24, shade: 5, pattern: 7, horns: 6, tail: 4, extra: 7, eye: 6, bulk: 3, legs: 3 } as const;
const EYES = [0xffdf6a, 0xff5a3a, 0x8affff, 0xd88aff, 0xa0ff8a, 0xffffff];
export interface CreatureSpec { plan: string; d: number[]; base: number; legendary: boolean }
export function creatureSpec(id: number, world: number, plan: string, arch: string, danger: number, legendary: boolean): CreatureSpec {
  // the kind sets the hue family, the individual its place in it
  let h = 0;
  for (let i = 0; i < arch.length; i++) h = (h * 31 + arch.charCodeAt(i)) >>> 0;
  const r = jitter(h);
  const hue = r() * 360, sat = 0.2 + r() * 0.45, li = 0.25 + r() * 0.3 - danger * 0.08;
  const d = uniqueDigits(id, world, 7202, Object.values(CREATURE_SLOTS));
  return { plan, d, base: hsl(hue + (d[0] - 12) * 3, sat, li), legendary };
}
export function creatureSize(plan: string): [number, number] {
  return plan === "colossal" ? [16, 20] : plan === "serpent" || plan === "drake" ? [20, 12] : plan === "biped" ? [12, 16] : [18, 13];
}
export function drawCreature(c: Ctx, s: CreatureSpec, frame: number): void {
  const [, shade, pattern, horns, tail, extra, eyeI, bulk, legLen] = s.d;
  const k = shift(s.base, 0, 0, (shade - 2) * 0.05);
  const d = dk(k, 0.55), l = lt(k, 0.35);
  const accent = s.legendary ? 0xd8a030 : hsl(toHsl(k)[0] + 150, 0.5, 0.55);
  const eye = EYES[eyeI];
  const p = (col: number, x: number, y: number, w = 1, h = 1) => P(c, col, x, y, w, h);
  const B = bulk; // 0 lean, 1 plain, 2 heavy
  const LL = 2 + legLen;
  const leg = (x: number, y: number, i: number) => p(d, x, y, 1, LL + ((i + frame) % 2 ? 0 : -1));
  let head: [number, number] = [0, 0];
  let body: [number, number, number, number] = [0, 0, 0, 0];
  switch (s.plan) {
    case "avian": {
      body = [6, 5, 5, 3 + (B > 1 ? 1 : 0)];
      p(k, ...body);
      const wy = frame ? 1 : 3;
      p(d, 0, wy, 6, 2); p(d, 11, wy, 6, 2); p(l, 1, wy, 4, 1);
      p(k, 10, 3, 3, 3); head = [12, 4]; p(0xd6ad3a, 13, 5, 2, 1);
      leg(7, 8 + B, 0); leg(9, 8 + B, 1);
      break;
    }
    case "serpent": {
      for (let i = 0; i < 17; i++) p(i % 4 < 2 ? k : d, i, 5 + Math.round(Math.sin(i * 0.7 + frame) * 2), 2, 2 + (B > 1 ? 1 : 0));
      head = [18, 5]; p(k, 17, 4, 3, 3);
      body = [4, 4, 12, 3];
      break;
    }
    case "biped": {
      body = [3, 4, 6, 6 + B];
      p(k, ...body); p(k, 4, 0, 4, 4); head = [6, 1];
      p(d, 2, 5, 1, 4); p(d, 9, 5, 1, 4);
      leg(4, 10 + B, 0); leg(7, 10 + B, 1);
      break;
    }
    case "colossal": {
      body = [3, 5, 10, 9 + B];
      p(k, ...body); p(k, 5, 1, 6, 4); head = [7, 2];
      p(d, 1, 6, 2, 8); p(d, 13, 6, 2, 8);
      leg(4, 14 + B, 0); p(d, 5, 14 + B, 2, 3); leg(10, 14 + B, 1); p(d, 9, 14 + B, 2, 3);
      break;
    }
    case "insectile": {
      body = [3, 4, 8, 4];
      p(k, ...body); p(d, 10, 4, 3, 3); head = [12, 5];
      for (let i = 0; i < 3; i++) p(d, 4 + i * 2, 8, 1, 2 + ((i + frame) % 2)), p(d, 4 + i * 2, 2, 1, 2);
      p(d, 13, 2); p(d, 14, 1);
      break;
    }
    case "many_limbed": {
      body = [5, 3, 6, 5 + B];
      p(k, ...body); head = [7, 5];
      for (let i = 0; i < 4; i++) p(d, i * 4 + 1, 8 + B + ((i + frame) % 2), 2, 1), p(d, i * 4 + 2, 9 + B, 1, LL);
      break;
    }
    case "aquatic": {
      body = [2, 4, 12, 4 + B];
      p(k, ...body); p(d, 14, 3, 3, 6); p(d, 6, 2, 4, 2); head = [3, 5];
      p(l, 3, 7 + B, 10, 1);
      break;
    }
    case "amorphous": {
      body = [3, 3, 10, 8];
      p(k, 4, 2, 8, 9); p(k, 3, 5, 10, 6); p(d, 5, 10, 7, 2); head = [7, 5];
      if (frame) p(k, 2, 9, 1, 2), p(k, 13, 8, 1, 2);
      break;
    }
    case "drake": {
      body = [6, 5, 8, 3 + B];
      p(k, ...body); p(d, 2, frame ? 0 : 2, 6, 4); p(d, 13, frame ? 0 : 2, 5, 4);
      p(k, 13, 4, 4, 2); head = [16, 4]; p(k, 1, 6, 5, 1);
      leg(8, 8 + B, 0); leg(12, 8 + B, 1);
      break;
    }
    default: {
      // four-legged
      body = [3, 4, 10, 4 + B];
      p(k, ...body); p(k, 12, 2, 4, 4); head = [14, 3];
      leg(4, 8 + B, 0); leg(6, 8 + B, 1); leg(10, 8 + B, 1); leg(12, 8 + B, 0);
    }
  }
  const [bx, by, bw, bh] = body;
  // markings
  switch (pattern) {
    case 1: for (let x = bx + 1; x < bx + bw; x += 2) p(d, x, by, 1, bh); break; // stripes
    case 2: for (let i = 0; i < 5; i++) p(l, bx + ((i * 3) % Math.max(1, bw)), by + (i % Math.max(1, bh))); break; // spots
    case 3: p(l, bx, by + bh - 1, bw, 1); break; // pale belly
    case 4: p(accent, bx, by, bw, 1); break; // a crest of colour
    case 5: for (let x = bx; x < bx + bw; x += 3) p(accent, x, by + 1); break; // bright scales
    case 6: p(d, bx, by, Math.ceil(bw / 2), bh); break; // two-toned
  }
  // horns, tail, extra
  const [hx, hy] = head;
  if (horns === 1) p(0xe6dcc0, hx - 1, hy - 2, 1, 2);
  if (horns === 2) p(0xe6dcc0, hx - 1, hy - 2), p(0xe6dcc0, hx + 1, hy - 2);
  if (horns === 3) p(0xe6dcc0, hx, hy - 3, 1, 3);
  if (horns === 4) p(d, hx - 1, hy - 1, 3, 1), p(d, hx - 2, hy - 2);
  if (horns === 5) p(accent, hx, hy - 2);
  if (s.plan !== "serpent" && s.plan !== "aquatic" && s.plan !== "amorphous") {
    if (tail === 1) p(k, bx - 2, by, 2, 1);
    if (tail === 2) p(k, bx - 3, by + 1, 3, 1), p(accent, bx - 4, by);
    if (tail === 3) p(d, bx - 2, by - 1, 1, 3);
  }
  if (extra === 1) for (let x = bx + 1; x < bx + bw; x += 2) p(accent, x, by - 1); // spines
  if (extra === 2) p(lt(k, 0.5), hx - 2, hy, 2, 3); // a mane
  if (extra === 3) p(lt(accent, 0.4), bx + 1, by - 2, bw - 2, 1); // a halo of light
  if (extra === 4) p(d, bx + 2, by - 2, 3, 2); // small wings
  if (extra === 5) p(0x8a8a90, bx, by, 2, 2), p(0x8a8a90, bx + bw - 2, by, 2, 2); // armoured plates
  if (extra === 6) p(0xd8d0c0, hx, hy + 2, 1, 2); // tusks
  p(eye, hx, hy);
  if (s.legendary) p(0xffd060, hx, hy - 1);
}

// ---- dragons -----------------------------------------------------------------------------------------------
export const DRAGON_SLOTS = { shade: 9, wing: 6, horns: 6, spines: 5, tailTip: 5, belly: 6, pattern: 6, eye: 6, neck: 3, body: 3 } as const;
export interface DragonSpec { d: number[]; col: number }
export const dragonSpec = (id: number, world: number, col: number): DragonSpec => ({ col, d: uniqueDigits(id, world, 7303, Object.values(DRAGON_SLOTS)) });
export function drawDragon(c: Ctx, s: DragonSpec, frame: number): void {
  const [shade, wing, horns, spines, tailTip, bellyI, pattern, eyeI, neck, bodyL] = s.d;
  const k = shift(s.col, (shade - 4) * 5, 0, (shade % 3 - 1) * 0.06);
  const d = dk(k, 0.6), l = lt(k, 0.4);
  const belly = [l, 0xe8d8b0, 0xd8a060, dk(k, 0.8), 0xc8c0b0, lt(k, 0.65)][bellyI];
  const eye = EYES[eyeI];
  const p = (col: number, x: number, y: number, w = 1, h = 1) => P(c, col, x, y, w, h);
  const bx = 6, bw = 8 + bodyL, by = 7;
  // tail
  p(k, 1, by + 1, bx - 1, 1);
  p(k, 0, by + 2, 2, 1);
  if (tailTip === 1) p(d, 0, by + 1, 1, 3);
  if (tailTip === 2) p(l, 0, by + 2), p(d, 0, by + 3);
  if (tailTip === 3) p(d, 0, by, 2, 1), p(d, 0, by + 3, 2, 1);
  if (tailTip === 4) p(eye, 0, by + 2);
  // body and belly
  p(k, bx, by, bw, 3);
  p(belly, bx + 1, by + 2, bw - 2, 1);
  // neck and head
  const nx = bx + bw, ny = by - neck;
  p(k, nx, ny + 1, 2, neck + 1);
  p(k, nx + 1, ny - 1, 4, 2);
  p(k, nx + 4, ny, 1, 1);
  p(eye, nx + 3, ny - 1);
  if (horns === 1) p(0xe6dcc0, nx + 1, ny - 2);
  if (horns === 2) p(0xe6dcc0, nx + 1, ny - 3, 1, 2);
  if (horns === 3) p(0xe6dcc0, nx, ny - 2), p(0xe6dcc0, nx + 2, ny - 2);
  if (horns === 4) p(d, nx, ny - 2, 2, 1);
  if (horns === 5) p(0xe6dcc0, nx - 1, ny - 1), p(0xe6dcc0, nx - 2, ny - 2);
  // markings
  if (pattern === 1) for (let x = bx + 1; x < bx + bw; x += 2) p(d, x, by, 1, 2);
  if (pattern === 2) for (let x = bx + 1; x < bx + bw; x += 3) p(l, x, by + 1);
  if (pattern === 3) p(d, bx, by, bw, 1);
  if (pattern === 4) p(l, bx, by, Math.floor(bw / 2), 1);
  if (pattern === 5) p(eye, bx + 2, by + 1), p(eye, bx + bw - 3, by + 1);
  if (spines) for (let x = bx + (spines % 2); x < bx + bw; x += spines > 2 ? 2 : 3) p(spines === 4 ? l : d, x, by - 1);
  // wings, two frames
  const wc = dk(k, 0.75), wm = lt(wc, 0.25);
  const wx = bx + 1, ww = 6 + (wing % 3);
  // the membrane: each column's top edge follows the wing's shape
  const top = (i: number): number => {
    switch (wing) {
      case 0: return Math.round(i * 0.45) + (i % 3 === 0 ? 0 : 1); // bat, scalloped
      case 1: return Math.round(i * 0.35) + (i % 2) * 2; // ragged
      case 2: return Math.round((ww - i) * 0.7); // swept back
      case 3: return Math.abs(i - ww / 2) | 0; // feathered
      case 4: return Math.round(Math.abs(i - ww / 2) * 0.9) + 1; // narrow
      default: return 1 + (i === 0 || i === ww - 1 ? 1 : 0); // broad
    }
  };
  for (let i = 0; i < ww; i++) {
    const t = Math.max(0, Math.min(by - 1, top(i)));
    if (frame) {
      p(wing === 3 && i % 2 ? wm : wc, wx + i, t, 1, by - t);
      p(d, wx + i, t);
    } else {
      const len = Math.max(1, Math.round((by - t) * 0.55));
      p(wing === 3 && i % 2 ? wm : wc, wx + i, by + 3, 1, len);
      p(d, wx + i, by + 2 + len);
    }
  }
  if (frame) for (let i = 0; i < ww; i += 2) p(wm, wx + i, Math.max(0, top(i)) + 1, 1, Math.max(1, by - top(i) - 2));
  // legs
  p(d, bx + 1, by + 3, 1, 2);
  p(d, bx + bw - 2, by + 3, 1, 2);
}
export const DRAGON_W = 28, DRAGON_H = 16;

// ---- the possible peoples' marks on a map sprite (§39) ------------------------------------------------------------
type Pix = (col: number | string, x: number, y: number, w?: number, h?: number) => void;
/** Behind and below the body: wings, a tail, a horse's or a serpent's body. */
function poolBack(p: Pix, f: ReadonlySet<string>, skin: number, hair: number, bx: number, bw: number, frame: number): void {
  if (f.has("wings")) {
    const w = f.has("feathers") || f.has("beak") ? dk(hair, 0.9) : f.has("antennae") ? 0xd8c8a0 : dk(skin, 0.7);
    const up = frame ? 0 : 1;
    p(w, bx - 2, 6 + up, 2, 4), p(w, bx - 3, 5 + up, 1, 3);
    p(w, bx + bw, 6 + up, 2, 4), p(w, bx + bw + 2, 5 + up, 1, 3);
  }
  if (f.has("tail") || f.has("cowtail") || f.has("smoketail")) p(f.has("smoketail") ? 0xa8a4b8 : dk(skin, 0.8), bx + bw, 12, 1, 3), p(f.has("smoketail") ? 0xa8a4b8 : dk(skin, 0.8), bx + bw + 1, 14 + frame, 1, 1);
}
/** Over the legs: a horse's body for centaur-kin, a coil for serpent-kin, hooves for goat-legged folk. */
function poolLegs(p: Pix, f: ReadonlySet<string>, skin: number, hair: number, frame: number): void {
  if (f.has("horsebody")) {
    const hide = dk(hair, 0.85);
    p(hide, 1, 12, 10, 3);
    p(hide, 0, 11 + frame, 1, 3); // tail
    p(dk(hide, 0.8), 2, 15, 1, 2 + frame), p(dk(hide, 0.8), 4, 15, 1, 3 - frame), p(dk(hide, 0.8), 8, 15, 1, 2 + frame), p(dk(hide, 0.8), 10, 15, 1, 3 - frame);
  } else if (f.has("serpentbody")) {
    p(0, 4, 13, 4, 5);
    p(skin, 4, 13, 4, 2), p(skin, 3 + frame, 15, 5, 1), p(skin, 5 - frame, 16, 5, 1), p(lt(skin), 5, 13, 2, 2);
  } else if (f.has("goatlegs")) p(dk(hair, 0.7), 5, 13, 1, 3), p(dk(hair, 0.7), 7, 13, 1, 3), p(0x2a1e16, 5, 16), p(0x2a1e16, 7, 16);
}
/** The head: ears, horns, snout or beak, odd eyes, living hair, a cap or halo. Drawn over the headwear. */
function poolHead(p: Pix, f: ReadonlySet<string>, skin: number, hair: number, eye: number, bx: number, bw: number, frame: number): void {
  const horn = 0xe0d4b8, fur = f.has("fur") ? dk(skin, 0.9) : skin;
  if (f.has("catears") || f.has("foxears") || f.has("wolfears") || f.has("batears") || f.has("jackalears")) {
    p(fur, 4, 1), p(fur, 7, 1);
    p(fur, 4, 0), p(fur, 7, 0);
    if (f.has("jackalears") || f.has("batears")) p(fur, 3, 0), p(fur, 8, 0);
    p(0xd89890, 4, 1), p(0xd89890, 7, 1);
  }
  if (f.has("longears")) p(fur, 4, -2, 1, 4), p(fur, 7, -2, 1, 4), p(0xd89890, 4, -1, 1, 2), p(0xd89890, 7, -1, 1, 2);
  if (f.has("deerears")) p(fur, 2, 3, 2, 1), p(fur, 8, 3, 2, 1);
  if (f.has("fins")) p(lt(skin), 3, 3, 1, 2), p(lt(skin), 8, 3, 1, 2), p(lt(skin), 2, 2), p(lt(skin), 9, 2);
  if (f.has("bullhorns")) p(horn, 2, 2), p(horn, 9, 2), p(horn, 2, 1), p(horn, 9, 1), p(horn, 3, 2), p(horn, 8, 2);
  if (f.has("horns")) p(horn, 4, 0), p(horn, 7, 0), p(horn, 4, -1), p(horn, 7, -1);
  if (f.has("smallhorns")) p(horn, 4, 1), p(horn, 7, 1);
  if (f.has("ramhorns")) p(horn, 3, 2, 1, 3), p(horn, 8, 2, 1, 3), p(horn, 2, 3), p(horn, 9, 3);
  if (f.has("antlers")) p(0xb89a70, 3, 0, 1, 2), p(0xb89a70, 8, 0, 1, 2), p(0xb89a70, 2, -1), p(0xb89a70, 4, -1), p(0xb89a70, 7, -1), p(0xb89a70, 9, -1);
  if (f.has("antennae")) p(dk(skin, 0.5), 5, 0), p(dk(skin, 0.5), 6, 0), p(dk(skin, 0.5), 4, -1), p(dk(skin, 0.5), 7, -1);
  if (f.has("nosehorn")) p(horn, 6, 4), p(horn, 6, 3);
  if (f.has("cap")) p(0xb83a2a, 3, 0, 6, 2), p(0xb83a2a, 2, 1, 8, 1), p(0xf4eee0, 4, 0), p(0xf4eee0, 7, 1);
  if (f.has("petals")) p(0xe85a8a, 3, 1), p(0xe85a8a, 8, 1), p(0xe85a8a, 4, 0), p(0xe85a8a, 7, 0), p(0xe85a8a, 5, 0, 2, 1);
  if (f.has("flower")) p(0xf0d040, 7, 1), p(0xe85a8a, 8, 1);
  if (f.has("quills") || f.has("spines")) p(f.has("quills") ? 0xeae2d2 : dk(skin), 3, 0), p(f.has("quills") ? 0xeae2d2 : dk(skin), 5, -1), p(f.has("quills") ? 0xeae2d2 : dk(skin), 7, -1), p(f.has("quills") ? 0xeae2d2 : dk(skin), 9, 0);
  if (f.has("snakehair")) p(0x4a7a3a, 3, 1), p(0x4a7a3a, 5, 0), p(0x6a8a3a, 7, 0), p(0x4a7a3a, 8, 1), p(0x4a7a3a, 2, 2);
  if (f.has("flamehair")) p(0xff7a1a, 4, 0, 4, 2), p(0xffd04a, 5, -1 + frame), p(0xffd04a, 7, -frame);
  if (f.has("mane")) p(hair, 3, 1, 6, 1), p(hair, 3, 2, 1, 5), p(hair, 8, 2, 1, 5), p(hair, 2, 3, 1, 3), p(hair, 9, 3, 1, 3);
  if (f.has("halo")) p(0xffe08a, 4, -1, 4, 1);
  if (f.has("hood")) p(dk(skin, 0.8), 2, 2, 1, 5), p(dk(skin, 0.8), 9, 2, 1, 5);
  if (f.has("dishhead")) p(0x78b4dc, 4, 1, 4, 1);
  // the face
  if (f.has("stripes")) p(dk(skin, 0.45), 4, 3), p(dk(skin, 0.45), 7, 5);
  if (f.has("spots")) p(dk(skin, 0.6), 4, 5), p(dk(skin, 0.6), 7, 3);
  if (f.has("glow") || f.has("starspeckle")) p(0xfff4c0, 4, 2);
  if (f.has("cyclops") || f.has("blankface")) p(skin, 5, 4), p(skin, 7, 4), !f.has("blankface") && p(eye, 6, 4);
  if (f.has("manyeyes")) p(eye, 5, 3), p(eye, 7, 3);
  if (f.has("bigeyes")) p(0xf4efe6, 5, 3), p(0xf4efe6, 7, 3);
  if (f.has("mask")) p(dk(skin, 0.4), 4, 4, 4, 1), p(eye, 5, 4), p(eye, 7, 4);
  if (f.has("snout")) p(lt(skin, 0.2), 5, 5, 2, 2), p(0x1a1410, 5, 5, 2, 1);
  if (f.has("beak")) p(0xd8a030, 5, 5, 2, 1), p(0xd8a030, 6, 6), p(0xb07a20, 6, 7);
  if (f.has("trunk")) p(skin, 6, 5, 1, 4), p(skin, 7, 8);
  if (f.has("tusks")) p(0xefe6cf, 4, 6), p(0xefe6cf, 7, 6), p(0xefe6cf, 4, 7), p(0xefe6cf, 7, 7);
  if (f.has("fangs")) p(0xf6f0e4, 5, 6), p(0xf6f0e4, 6, 6);
  if (f.has("mandibles")) p(dk(skin, 0.45), 4, 6), p(dk(skin, 0.45), 7, 6), p(dk(skin, 0.45), 5, 7), p(dk(skin, 0.45), 6, 7);
  if (f.has("tentacles")) p(dk(skin, 0.85), 4, 7, 1, 2), p(dk(skin, 0.85), 6, 7, 1, 2 + frame), p(dk(skin, 0.85), 8, 7, 1, 2);
  if (f.has("whiskers")) p(0xeae2d2, 3, 5), p(0xeae2d2, 8, 5);
  if (f.has("gills")) p(dk(skin, 0.6), 4, 6), p(dk(skin, 0.6), 7, 6);
  if (f.has("veil")) p("rgba(230,226,240,0.6)", 4, 5, 4, 2);
  if (f.has("fourarms")) p(skin, bx - 2, 10 - frame, 1, 2), p(skin, bx + bw + 1, 9 + frame, 1, 2);
  if (f.has("shell")) p(dk(skin, 0.7), bx, 7, bw, 1);
  if (f.has("crystals")) p(0xc8e6ff, 4, 1), p(0xc8e6ff, 7, 2);
}
