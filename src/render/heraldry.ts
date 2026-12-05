// Procedural heraldry (§33.3): every realm and House gets its own banner. Field, division and charge come from
// a seed; the charges a people favours come from its species. Drawn through the Pen, so the same arms show on
// the map, in the city view, on armies and on portraits.
import { hash2, type Pen, prng, shade } from "./pen";

const TINCTURES = [0xb3261e, 0x1f4e9a, 0x1f7a3c, 0x5b2a86, 0x1b1b1b, 0xc8a13a, 0xe8e4d8, 0x8a4a20, 0x2a7f86];
const CHARGES: Record<string, string[]> = {
  HUMAN: ["star", "tower", "crown", "sun", "ship", "wheat", "lion"],
  ELF: ["tree", "star", "crescent", "leaf", "swan"],
  DWARF: ["anvil", "hammer", "mountain", "crown", "axe"],
  ORC: ["skull", "axe", "fist", "tusk", "flame"],
  GOBLIN: ["skull", "flame", "eye", "moon", "rat"],
  HALF_ELF: ["leaf", "star", "tower", "crescent"],
  ORC_MAN: ["axe", "tower", "fist", "flame"],
};
const DIVISIONS = ["plain", "pale", "fess", "bend", "quarterly", "chevron", "saltire", "bordure"];

export interface Arms { field: number; second: number; charge: string; chargeColor: number; division: string; dragon: boolean }

export function armsFor(seed: number, species: string, primary?: number, riderLine = false): Arms {
  const r = prng(hash2(seed, 4441));
  const field = primary ?? TINCTURES[Math.floor(r() * TINCTURES.length)];
  let second = TINCTURES[Math.floor(r() * TINCTURES.length)];
  if (second === field) second = field === 0xe8e4d8 ? 0x1b1b1b : 0xe8e4d8;
  const metal = r() < 0.5 ? 0xc8a13a : 0xe8e4d8;
  const charges = CHARGES[species] ?? CHARGES.HUMAN;
  return {
    field, second, division: DIVISIONS[Math.floor(r() * DIVISIONS.length)],
    // rider bloodlines bear a dragon
    charge: riderLine ? "dragon" : charges[Math.floor(r() * charges.length)],
    chargeColor: metal === field ? 0x1b1b1b : metal, dragon: riderLine,
  };
}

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
  switch (a.division) {
    case "pale": p.poly([x, top, R, top, R, top + h * 0.55, x, B], a.second); break;
    case "fess": p.poly([L, top + h * 0.45, R, top + h * 0.45, R, top + h * 0.55, x + w * 0.42, top + h * 0.8, x, B, x - w * 0.42, top + h * 0.8, L, top + h * 0.55], a.second); break;
    case "bend": p.poly([L, top, L + w * 0.3, top, R, top + h * 0.75, R, top + h * 0.95], a.second); break;
    case "quarterly": p.rect(x, top, w / 2, h * 0.45, a.second); p.poly([L, top + h * 0.45, x, top + h * 0.45, x, B, x - w * 0.42, top + h * 0.8, L, top + h * 0.55], a.second); break;
    case "chevron": p.poly([L, top + h * 0.75, x, top + h * 0.3, R, top + h * 0.75, R, top + h * 0.9, x, top + h * 0.48, L, top + h * 0.9], a.second); break;
    case "saltire": p.line([L, top, R, top + h * 0.85], { color: a.second, width: w * 0.14 }); p.line([R, top, L, top + h * 0.85], { color: a.second, width: w * 0.14 }); break;
    case "bordure": p.poly(shield, null, { color: a.second, width: w * 0.1 }); break;
  }
  drawCharge(p, x, top + h * 0.45, w * 0.42, a.charge, a.chargeColor);
  p.poly(shield, null, { color: shade(a.field, 0.4), width: Math.max(0.8, w * 0.04) });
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
    default: p.circle(x, y, u * 0.6, c);
  }
}
