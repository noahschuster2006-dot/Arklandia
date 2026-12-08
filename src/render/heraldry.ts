// Procedural heraldry (§33.3): every realm and House gets its own banner. Field, division and charge come from
// a seed; the charges a people favours come from its species. Drawn through the Pen, so the same arms show on
// the map, in the city view, on armies and on portraits.
import { type Pen, shade } from "./pen";
import { uniqueDigits } from "../sim/variety";
import { SPECIES } from "../sim/content";

// Tinctures: the classic colours and metals, and the rarer stains (§38.2)
const TINCTURES = [0xb3261e, 0x1f4e9a, 0x1f7a3c, 0x5b2a86, 0x1b1b1b, 0xc8a13a, 0xe8e4d8, 0x8a4a20, 0x2a7f86, 0xd2691e, 0xc85a7a, 0x6aa0d8, 0x7a1830, 0x5a5a62, 0x3a5a20, 0xe0b060];
const METALS = [0xc8a13a, 0xe8e4d8];
const FAVOURED: Record<string, string[]> = {
  HUMAN: ["star", "tower", "crown", "sun", "ship", "wheat", "lion"],
  ELF: ["tree", "star", "crescent", "leaf", "swan"],
  DWARF: ["anvil", "hammer", "mountain", "crown", "axe"],
  ORC: ["skull", "axe", "fist", "tusk", "flame"],
  GOBLIN: ["skull", "flame", "eye", "moon", "rat"],
  HALF_ELF: ["leaf", "star", "tower", "crescent"],
  ORC_MAN: ["axe", "tower", "fist", "flame"],
};
/** every charge that can be borne: 44 */
export const CHARGES = ["star", "tower", "crown", "sun", "ship", "wheat", "lion", "tree", "crescent", "leaf", "swan", "anvil", "hammer", "mountain", "axe", "skull", "fist", "tusk", "flame", "eye", "moon", "rat",
  "key", "bell", "rose", "cross", "cup", "sword", "spear", "bow", "bee", "hand", "heart", "wheel", "gate", "fish", "horn", "boar", "wolf", "eagle", "horse", "feather", "book", "serpent"];
export const DIVISIONS = ["plain", "pale", "fess", "bend", "quarterly", "chevron", "saltire", "bordure", "bend sinister", "per pale", "per fess", "chief", "base", "cross", "pall", "pile", "gyronny", "paly", "barry", "bendy", "chequy", "lozengy"];
export const HERALDRY_SPACE = { field: TINCTURES.length, second: TINCTURES.length, division: DIVISIONS.length, charge: CHARGES.length, count: 3, tint: 4, chief: 3, border: 3 };

export interface Arms { field: number; second: number; charge: string; chargeColor: number; division: string; dragon: boolean; count: number; chief: number; border: number; third: number }

let WORLD = 0;
/** heraldry is dealt out anew for each world (call when a world is made) */
export function setHeraldryWorld(seed: number): void {
  WORLD = seed >>> 0;
}

/** Arms for a House (seed = its id) or anything else; unique per seed within a world (§38.2). */
export function armsFor(seed: number, species: string, primary?: number, riderLine = false): Arms {
  const [fi, si, di, ci, count, tint, chief, border] = uniqueDigits(Math.abs(seed), WORLD, 4441, Object.values(HERALDRY_SPACE));
  const field = primary ?? TINCTURES[fi];
  let second = TINCTURES[si];
  if (second === field) second = field === 0xe8e4d8 ? 0x1b1b1b : 0xe8e4d8;
  const third = TINCTURES[(si + 5) % TINCTURES.length];
  // a people bears its favourites more often: half the charges are drawn from them
  const fav = FAVOURED[species] ?? SPECIES[species]?.charges?.filter((c) => CHARGES.includes(c)) ?? FAVOURED.HUMAN;
  const charge = riderLine ? "dragon" : ci % 2 === 0 ? fav[(ci >> 1) % fav.length] : CHARGES[ci];
  const metal = METALS[tint % 2];
  const chargeColor = tint === 3 ? (third === field ? second : third) : tint === 2 ? (field === 0x1b1b1b ? 0xe8e4d8 : 0x1b1b1b) : metal === field ? 0x1b1b1b : metal;
  return { field, second, division: DIVISIONS[di], charge, chargeColor, dragon: riderLine, count: count + 1, chief, border, third };
}
/** a realm's arms: their own seed space, apart from the Houses' */
export const realmArms = (faction: number, species: string, color?: number) => armsFor(1_000_000 + faction, species, color, false);

/** A shield of arms centred at (x, y), width w. */
export function drawShield(p: Pen, x: number, y: number, w: number, a: Arms): void {
  const h = w * 1.18;
  const top = y - h / 2;
  const shield: number[] = [];
  shield.push(x - w / 2, top, x + w / 2, top);
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const sx = x + w / 2 - t * w / 2;
    const sy = top + h * 0.55 + Math.sin(t * Math.PI / 2) * h * 0.45;
    shield.push(sx, sy);
  }
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    shield.push(x - t * w / 2, top + h * 0.55 + Math.cos(t * Math.PI / 2) * h * 0.45);
  }
  p.poly(shield, a.field);
  const L = x - w / 2, R = x + w / 2, B = top + h;
  const sec = a.second, bar = { color: sec, width: w * 0.14 };
  switch (a.division) {
    case "pale": p.rect(x - w * 0.12, top, w * 0.24, h * 0.95, sec); break;
    case "fess": p.rect(L, top + h * 0.36, w, h * 0.2, sec); break;
    case "bend": p.line([L, top, R, top + h * 0.85], bar); break;
    case "bend sinister": p.line([R, top, L, top + h * 0.85], bar); break;
    case "per pale": p.poly([x, top, R, top, R, top + h * 0.55, x, B], sec); break;
    case "per fess": p.poly([L, top + h * 0.45, R, top + h * 0.45, R, top + h * 0.55, x + w * 0.42, top + h * 0.8, x, B, x - w * 0.42, top + h * 0.8, L, top + h * 0.55], sec); break;
    case "quarterly": p.rect(x, top, w / 2, h * 0.45, sec); p.poly([L, top + h * 0.45, x, top + h * 0.45, x, B, x - w * 0.42, top + h * 0.8, L, top + h * 0.55], sec); break;
    case "chevron": p.poly([L, top + h * 0.75, x, top + h * 0.3, R, top + h * 0.75, R, top + h * 0.9, x, top + h * 0.48, L, top + h * 0.9], sec); break;
    case "saltire": p.line([L, top, R, top + h * 0.85], bar); p.line([R, top, L, top + h * 0.85], bar); break;
    case "cross": p.rect(x - w * 0.08, top, w * 0.16, h * 0.97, sec); p.rect(L, top + h * 0.34, w, h * 0.14, sec); break;
    case "pall": p.line([L, top, x, top + h * 0.42], bar); p.line([R, top, x, top + h * 0.42], bar); p.line([x, top + h * 0.42, x, B], bar); break;
    case "pile": p.poly([L + w * 0.15, top, R - w * 0.15, top, x, top + h * 0.85], sec); break;
    case "chief": p.rect(L, top, w, h * 0.26, sec); break;
    case "base": p.poly([L, top + h * 0.72, R, top + h * 0.72, x + w * 0.3, top + h * 0.92, x, B, x - w * 0.3, top + h * 0.92], sec); break;
    case "gyronny": for (let i = 0; i < 8; i += 2) { const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2, r = w; p.poly([x, top + h * 0.45, x + Math.cos(a0) * r, top + h * 0.45 + Math.sin(a0) * r, x + Math.cos(a1) * r, top + h * 0.45 + Math.sin(a1) * r], sec, undefined, 0.95); } p.poly(shield, null, { color: a.field, width: w * 0.02 }); break;
    case "paly": for (let i = 1; i < 6; i += 2) p.rect(L + (i * w) / 6, top, w / 6, h * 0.9, sec); break;
    case "barry": for (let i = 1; i < 6; i += 2) p.rect(L, top + (i * h) / 7, w, h / 7, sec); break;
    case "bendy": for (let i = -2; i < 3; i += 2) p.line([L + i * w * 0.2, top, R + i * w * 0.2, top + h * 0.85], { color: sec, width: w * 0.09 }); break;
    case "chequy": for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) p.rect(L + (i * w) / 4, top + (j * h) / 5, w / 4, h / 5, sec); break;
    case "lozengy": for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const cx = L + (i + 0.5) * (w / 4), cy = top + (j + 0.5) * (h / 5); p.poly([cx, cy - h / 10, cx + w / 8, cy, cx, cy + h / 10, cx - w / 8, cy], sec); } break;
    case "bordure": p.poly(shield, null, { color: sec, width: w * 0.1 }); break;
  }
  // a chief across the top, sometimes bearing small charges
  if (a.chief > 0 && a.division !== "chief") {
    p.rect(L, top, w, h * 0.2, a.third);
    if (a.chief === 2) for (const k of [-0.28, 0, 0.28]) drawCharge(p, x + k * w, top + h * 0.1, w * 0.13, "star", a.chargeColor);
  }
  // the charge, alone or in twos and threes
  const cy0 = top + h * (a.chief > 0 ? 0.52 : 0.45);
  if (a.count === 1) drawCharge(p, x, cy0, w * 0.42, a.charge, a.chargeColor);
  else if (a.count === 2) for (const k of [-0.2, 0.2]) drawCharge(p, x + k * w, cy0, w * 0.26, a.charge, a.chargeColor);
  else for (const [dx, dy] of [[-0.2, -0.08], [0.2, -0.08], [0, 0.18]]) drawCharge(p, x + dx * w, cy0 + dy * h, w * 0.22, a.charge, a.chargeColor);
  if (a.border === 2) for (let i = 0; i < 12; i++) { const t = i / 12; p.circle(L + w * 0.06 + t * w * 0.88, top + w * 0.05, w * 0.025, a.chargeColor); }
  p.poly(shield, null, { color: a.border === 1 ? a.chargeColor : shade(a.field, 0.4), width: Math.max(0.8, w * (a.border === 1 ? 0.07 : 0.04)) });
}

/** A hanging banner (for armies, towers, the city view). */
export function drawBannerFlag(p: Pen, x: number, y: number, w: number, a: Arms): void {
  const h = w * 1.5;
  p.line([x - w * 0.6, y, x + w * 0.6, y], { color: 0x3a2a1c, width: Math.max(1, w * 0.06) });
  p.poly([x - w / 2, y, x + w / 2, y, x + w / 2, y + h, x, y + h * 0.82, x - w / 2, y + h], a.field);
  if (a.division !== "plain") p.poly([x, y, x + w / 2, y, x + w / 2, y + h, x, y + h * 0.82], a.second, undefined, 0.85);
  drawCharge(p, x, y + h * 0.42, w * 0.45, a.charge, a.chargeColor);
}

export function drawCharge(p: Pen, x: number, y: number, s: number, charge: string, c: number): void {
  const u = s / 2;
  switch (charge) {
    case "star": {
      const pts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? u * 0.42 : u;
        pts.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      p.poly(pts, c);
      break;
    }
    case "tower": p.rect(x - u * 0.45, y - u * 0.6, u * 0.9, u * 1.4, c); for (let i = 0; i < 3; i++) p.rect(x - u * 0.5 + i * u * 0.38, y - u * 0.85, u * 0.24, u * 0.3, c); break;
    case "crown": p.poly([x - u, y + u * 0.5, x - u, y - u * 0.4, x - u * 0.5, y + u * 0.05, x, y - u * 0.7, x + u * 0.5, y + u * 0.05, x + u, y - u * 0.4, x + u, y + u * 0.5], c); break;
    case "sun": p.circle(x, y, u * 0.5, c); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.line([x + Math.cos(a) * u * 0.62, y + Math.sin(a) * u * 0.62, x + Math.cos(a) * u, y + Math.sin(a) * u], { color: c, width: u * 0.14 }); } break;
    case "ship": p.poly([x - u, y + u * 0.2, x + u, y + u * 0.2, x + u * 0.6, y + u * 0.6, x - u * 0.6, y + u * 0.6], c); p.poly([x, y - u, x + u * 0.6, y + u * 0.1, x, y + u * 0.1], c); break;
    case "wheat": for (let i = -1; i <= 1; i++) { p.line([x + i * u * 0.35, y + u, x + i * u * 0.2, y - u * 0.4], { color: c, width: u * 0.12 }); p.ellipse(x + i * u * 0.2, y - u * 0.55, u * 0.14, u * 0.35, c); } break;
    case "lion": p.ellipse(x, y + u * 0.15, u * 0.7, u * 0.45, c); p.circle(x + u * 0.55, y - u * 0.35, u * 0.38, c); p.line([x - u * 0.6, y, x - u, y - u * 0.6], { color: c, width: u * 0.14 }); break;
    case "tree": p.rect(x - u * 0.12, y, u * 0.24, u, c); p.circle(x, y - u * 0.25, u * 0.7, c); break;
    case "crescent": p.circle(x, y, u * 0.8, c); break;
    case "leaf": p.poly([x, y - u, x + u * 0.6, y, x, y + u, x - u * 0.6, y], c); break;
    case "swan": p.ellipse(x, y + u * 0.3, u * 0.75, u * 0.38, c); p.line([x + u * 0.5, y + u * 0.1, x + u * 0.55, y - u * 0.7, x + u * 0.9, y - u * 0.6], { color: c, width: u * 0.16 }); break;
    case "anvil": p.poly([x - u, y - u * 0.35, x + u * 0.9, y - u * 0.35, x + u * 0.5, y, x + u * 0.25, y, x + u * 0.4, y + u * 0.6, x - u * 0.4, y + u * 0.6, x - u * 0.25, y, x - u * 0.55, y - u * 0.05], c); break;
    case "hammer": p.rect(x - u * 0.7, y - u * 0.8, u * 1.4, u * 0.5, c); p.rect(x - u * 0.12, y - u * 0.3, u * 0.24, u * 1.2, c); break;
    case "mountain": p.poly([x - u, y + u * 0.7, x - u * 0.2, y - u * 0.8, x + u * 0.25, y - u * 0.1, x + u * 0.5, y - u * 0.45, x + u, y + u * 0.7], c); break;
    case "axe": p.line([x - u * 0.5, y + u, x + u * 0.3, y - u], { color: c, width: u * 0.16 }); p.poly([x + u * 0.1, y - u * 0.6, x + u * 0.95, y - u * 0.9, x + u * 0.8, y + u * 0.1], c); break;
    case "skull": p.circle(x, y - u * 0.15, u * 0.65, c); p.rect(x - u * 0.35, y + u * 0.3, u * 0.7, u * 0.4, c); break;
    case "fist": p.rect(x - u * 0.6, y - u * 0.5, u * 1.2, u * 0.9, c); p.rect(x - u * 0.35, y + u * 0.4, u * 0.7, u * 0.6, c); break;
    case "tusk": p.poly([x - u * 0.6, y + u, x - u * 0.2, y - u * 0.9, x, y + u], c); p.poly([x + u * 0.6, y + u, x + u * 0.2, y - u * 0.9, x, y + u], c); break;
    case "flame": p.poly([x, y - u, x + u * 0.6, y + u * 0.1, x + u * 0.35, y + u * 0.9, x - u * 0.35, y + u * 0.9, x - u * 0.6, y + u * 0.1], c); break;
    case "eye": p.ellipse(x, y, u, u * 0.5, c); p.circle(x, y, u * 0.3, 0x111111); break;
    case "moon": p.circle(x, y, u * 0.75, c); break;
    case "rat": p.ellipse(x, y, u * 0.7, u * 0.4, c); p.circle(x + u * 0.65, y - u * 0.15, u * 0.28, c); p.line([x - u * 0.6, y, x - u, y + u * 0.6], { color: c, width: u * 0.1 }); break;
    case "dragon":
      p.poly([x + u, y - u * 0.1, x + u * 0.5, y - u * 0.15, x + u * 0.1, y - u, x - u * 0.35, y - u * 0.85, x - u * 0.15, y - u * 0.1, x - u, y + u * 0.2, x - u * 0.15, y + u * 0.15, x - u * 0.35, y + u * 0.9, x + u * 0.1, y + u, x + u * 0.5, y + u * 0.15, x + u, y + u * 0.05], c);
      break;
    case "key": p.circle(x, y - u * 0.55, u * 0.35, c); p.rect(x - u * 0.08, y - u * 0.3, u * 0.16, u * 1.2, c); p.rect(x, y + u * 0.55, u * 0.35, u * 0.14, c); p.rect(x, y + u * 0.75, u * 0.25, u * 0.14, c); break;
    case "bell": p.poly([x - u * 0.2, y - u * 0.8, x + u * 0.2, y - u * 0.8, x + u * 0.7, y + u * 0.5, x - u * 0.7, y + u * 0.5], c); p.circle(x, y + u * 0.65, u * 0.15, c); break;
    case "rose": for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; p.circle(x + Math.cos(a) * u * 0.45, y + Math.sin(a) * u * 0.45, u * 0.35, c); } p.circle(x, y, u * 0.25, shade(c, 0.6)); break;
    case "cross": p.rect(x - u * 0.15, y - u, u * 0.3, u * 2, c); p.rect(x - u * 0.75, y - u * 0.4, u * 1.5, u * 0.3, c); break;
    case "cup": p.poly([x - u * 0.6, y - u * 0.7, x + u * 0.6, y - u * 0.7, x + u * 0.3, y, x - u * 0.3, y], c); p.rect(x - u * 0.08, y, u * 0.16, u * 0.6, c); p.rect(x - u * 0.4, y + u * 0.6, u * 0.8, u * 0.15, c); break;
    case "sword": p.poly([x, y - u, x + u * 0.12, y + u * 0.4, x - u * 0.12, y + u * 0.4], c); p.rect(x - u * 0.45, y + u * 0.4, u * 0.9, u * 0.12, c); p.rect(x - u * 0.07, y + u * 0.52, u * 0.14, u * 0.45, c); break;
    case "spear": p.line([x, y + u, x, y - u * 0.4], { color: c, width: u * 0.12 }); p.poly([x, y - u, x + u * 0.22, y - u * 0.4, x - u * 0.22, y - u * 0.4], c); break;
    case "bow": p.line([x - u * 0.2, y - u, x + u * 0.5, y, x - u * 0.2, y + u], { color: c, width: u * 0.14 }); p.line([x - u * 0.2, y - u, x - u * 0.2, y + u], { color: c, width: u * 0.05 }); break;
    case "bee": p.ellipse(x, y, u * 0.45, u * 0.65, c); p.ellipse(x - u * 0.55, y - u * 0.3, u * 0.35, u * 0.22, c, undefined, 0.7); p.ellipse(x + u * 0.55, y - u * 0.3, u * 0.35, u * 0.22, c, undefined, 0.7); break;
    case "hand": p.rect(x - u * 0.45, y - u * 0.1, u * 0.9, u * 0.9, c); for (let i = 0; i < 4; i++) p.rect(x - u * 0.45 + i * u * 0.24, y - u * 0.8, u * 0.18, u * 0.75, c); break;
    case "heart": p.circle(x - u * 0.35, y - u * 0.25, u * 0.42, c); p.circle(x + u * 0.35, y - u * 0.25, u * 0.42, c); p.poly([x - u * 0.76, y - u * 0.1, x + u * 0.76, y - u * 0.1, x, y + u * 0.85], c); break;
    case "wheel": p.circle(x, y, u * 0.85, null, { color: c, width: u * 0.16 }); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; p.line([x - Math.cos(a) * u * 0.8, y - Math.sin(a) * u * 0.8, x + Math.cos(a) * u * 0.8, y + Math.sin(a) * u * 0.8], { color: c, width: u * 0.1 }); } break;
    case "gate": p.rect(x - u * 0.8, y - u * 0.6, u * 1.6, u * 1.5, c); p.rect(x - u * 0.3, y + u * 0.1, u * 0.6, u * 0.8, 0x111111); for (let i = 0; i < 4; i++) p.rect(x - u * 0.8 + i * u * 0.46, y - u * 0.85, u * 0.26, u * 0.3, c); break;
    case "fish": p.ellipse(x - u * 0.1, y, u * 0.7, u * 0.35, c); p.poly([x + u * 0.5, y, x + u, y - u * 0.4, x + u, y + u * 0.4], c); break;
    case "horn": p.poly([x - u, y - u * 0.3, x - u * 0.7, y - u * 0.55, x + u * 0.8, y + u * 0.2, x + u * 0.9, y + u * 0.6, x + u * 0.5, y + u * 0.5], c); break;
    case "boar": p.ellipse(x, y + u * 0.1, u * 0.75, u * 0.45, c); p.poly([x + u * 0.6, y - u * 0.2, x + u, y + u * 0.1, x + u * 0.6, y + u * 0.35], c); p.poly([x - u * 0.6, y - u * 0.3, x + u * 0.4, y - u * 0.6, x + u * 0.3, y - u * 0.2], c); break;
    case "wolf": p.ellipse(x, y + u * 0.2, u * 0.6, u * 0.55, c); p.poly([x - u * 0.5, y - u * 0.1, x - u * 0.35, y - u, x - u * 0.05, y - u * 0.3], c); p.poly([x + u * 0.5, y - u * 0.1, x + u * 0.35, y - u, x + u * 0.05, y - u * 0.3], c); p.poly([x - u * 0.25, y + u * 0.6, x + u * 0.25, y + u * 0.6, x, y + u], c); break;
    case "eagle": p.ellipse(x, y, u * 0.28, u * 0.6, c); p.poly([x, y - u * 0.2, x - u, y - u * 0.7, x - u * 0.8, y + u * 0.1], c); p.poly([x, y - u * 0.2, x + u, y - u * 0.7, x + u * 0.8, y + u * 0.1], c); p.circle(x, y - u * 0.7, u * 0.22, c); break;
    case "horse": p.ellipse(x - u * 0.1, y + u * 0.2, u * 0.65, u * 0.35, c); p.poly([x + u * 0.35, y, x + u * 0.6, y - u * 0.9, x + u * 0.95, y - u * 0.7, x + u * 0.6, y + u * 0.1], c); for (const k of [-0.55, -0.25, 0.1, 0.35]) p.rect(x + k * u, y + u * 0.4, u * 0.1, u * 0.55, c); break;
    case "feather": p.ellipse(x, y, u * 0.28, u * 0.95, c); p.line([x, y + u, x, y - u * 0.6], { color: shade(c, 0.6), width: u * 0.06 }); break;
    case "book": p.rect(x - u * 0.8, y - u * 0.55, u * 0.75, u * 1.1, c); p.rect(x + u * 0.05, y - u * 0.55, u * 0.75, u * 1.1, c); break;
    case "serpent": p.line([x - u * 0.8, y + u * 0.6, x - u * 0.3, y + u * 0.1, x + u * 0.2, y + u * 0.5, x + u * 0.6, y - u * 0.1, x + u * 0.3, y - u * 0.6], { color: c, width: u * 0.22 }); p.circle(x + u * 0.3, y - u * 0.7, u * 0.2, c); break;
    default: p.circle(x, y, u * 0.6, c);
  }
}
