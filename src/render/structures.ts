// Tech structures in the city view (§33.2): every known art has a building you can see, in the culture's
// colours; a lost art leaves a cold ruin.
import type { Kit } from "./architecture";
import { drawBuilding, drawTower } from "./architecture";
import { hash2, type Pen, shade } from "./pen";
import { DYES, shift, uniqueDigits } from "../sim/variety";

const INK = 0x1c1814;

/** Draw one structure with its base centre at (x, y); u is the base unit (a house is about 1u wide). */
export function drawStructure(p: Pen, kind: string, x: number, y: number, u: number, kit: Kit, era: number, ruined: boolean, faith: number): void {
  const lw = u * 0.04;
  const st = { color: INK, width: lw, alpha: 0.85 };
  const stone = ruined ? 0x6e6a66 : shade(kit.wallColor, 0.9);
  const roof = ruined ? 0x4a4642 : kit.roofColor;
  const metal = 0x5a5f66;
  if (ruined) {
    // a broken shell: walls without a roof, rubble in front
    p.poly([x - u * 0.6, y, x - u * 0.6, y - u * 0.55, x - u * 0.3, y - u * 0.75, x - u * 0.1, y - u * 0.4, x + u * 0.2, y - u * 0.6, x + u * 0.6, y - u * 0.3, x + u * 0.6, y], stone, st);
    p.rect(x - u * 0.2, y - u * 0.35, u * 0.2, u * 0.35, 0x2a2622);
    for (let i = 0; i < 4; i++) p.circle(x - u * 0.5 + i * u * 0.3, y + u * 0.05, u * 0.08, 0x5a5652);
    return;
  }
  switch (kind) {
    case "smithy":
    case "forge":
    case "foundry":
    case "bigforge":
      drawBuilding(p, x, y, u * 1.1, u * 0.6, kit, era, "gable", lw);
      p.rect(x + u * 0.25, y - u * (kind === "bigforge" ? 1.5 : 1.15), u * 0.18, u * 0.6, 0x4a3a30, st);
      p.rect(x - u * 0.45, y - u * 0.35, u * 0.3, u * 0.25, 0xff8a3a);
      p.circle(x - u * 0.3, y - u * 0.23, u * 0.05, 0xffe0a0);
      if (kind === "bigforge") p.rect(x - u * 0.05, y - u * 1.35, u * 0.14, u * 0.5, 0x4a3a30, st);
      break;
    case "greatforge":
      p.poly([x - u * 1.2, y, x - u * 0.9, y - u * 1.1, x + u * 0.9, y - u * 1.1, x + u * 1.2, y], 0x4a4440, st);
      for (let i = -1; i <= 1; i++) p.rect(x + i * u * 0.5 - u * 0.1, y - u * 1.9, u * 0.2, u * 0.85, 0x3a3430, st);
      p.ellipse(x, y - u * 0.45, u * 0.45, u * 0.3, 0xff6a1a);
      p.ellipse(x, y - u * 0.45, u * 0.25, u * 0.15, 0xffd27a);
      break;
    case "library":
    case "scriptorium":
    case "university":
    case "press": {
      const w = kind === "university" ? 1.8 : kind === "library" ? 1.4 : 1.0;
      p.rect(x - u * w / 2, y - u * 0.75, u * w, u * 0.75, stone, st);
      const cols = kind === "press" ? 0 : Math.round(w * 4);
      for (let i = 0; i < cols; i++) p.rect(x - u * w / 2 + (i + 0.3) * (u * w / cols), y - u * 0.7, u * 0.06, u * 0.65, shade(stone, 1.15));
      p.poly([x - u * w * 0.55, y - u * 0.75, x, y - u * 1.15, x + u * w * 0.55, y - u * 0.75], roof, st);
      if (kind === "university") drawTower(p, x + u * 0.6, y - u * 0.2, u * 0.4, u * 0.9, kit, era, kit.trim, lw);
      if (kind === "press") p.rect(x + u * 0.2, y - u * 1.2, u * 0.12, u * 0.5, 0x4a3a30, st);
      break;
    }
    case "temple":
      p.rect(x - u * 0.8, y - u * 0.9, u * 1.6, u * 0.9, stone, st);
      p.ellipse(x, y - u * 0.9, u * 0.62, u * 0.55, faith, st);
      p.rect(x - u * 0.8, y - u * 0.92, u * 1.6, u * 0.1, stone);
      p.circle(x, y - u * 1.55, u * 0.1, 0xf1c75b);
      p.rect(x - u * 0.15, y - u * 0.5, u * 0.3, u * 0.5, 0x2a2420);
      break;
    case "market":
      for (let i = -1; i <= 1; i++) {
        p.rect(x + i * u * 0.55 - u * 0.22, y - u * 0.3, u * 0.44, u * 0.3, shade(kit.trim, 1.2), st);
        p.poly([x + i * u * 0.55 - u * 0.28, y - u * 0.3, x + i * u * 0.55, y - u * 0.55, x + i * u * 0.55 + u * 0.28, y - u * 0.3], [0xb3261e, 0xe8e4d8, 0x1f4e9a][i + 1], st);
      }
      break;
    case "stables":
      drawBuilding(p, x, y, u * 1.4, u * 0.45, kit, era, "gable", lw);
      p.line([x - u * 0.9, y, x + u * 0.9, y], { color: 0x6a4e34, width: lw * 2 });
      break;
    case "mine":
      p.poly([x - u * 0.7, y, x - u * 0.4, y - u * 0.8, x + u * 0.4, y - u * 0.8, x + u * 0.7, y], 0x6b6560, st);
      p.ellipse(x, y - u * 0.2, u * 0.25, u * 0.3, 0x1a1612);
      p.line([x - u * 0.35, y - u * 0.55, x, y - u * 1.2, x + u * 0.35, y - u * 0.55], { color: 0x5a4030, width: lw * 2 });
      break;
    case "caverns":
      p.ellipse(x, y - u * 0.15, u * 0.6, u * 0.4, 0x4a4440, st);
      for (let i = 0; i < 4; i++) p.circle(x - u * 0.3 + i * u * 0.2, y - u * 0.2, u * 0.06, 0xc9a2ff);
      break;
    case "ballista":
    case "harpoons":
      drawTower(p, x, y, u * 0.55, u * 0.9, kit, era, kit.trim, lw);
      p.line([x - u * 0.2, y - u * 1.25, x + u * 0.55, y - u * 1.45], { color: 0x4a3a28, width: lw * 2.5 });
      break;
    case "engines":
      p.line([x - u * 0.5, y, x + u * 0.1, y - u * 0.9], { color: 0x6a4e34, width: lw * 3 });
      p.rect(x - u * 0.6, y - u * 0.15, u * 1.0, u * 0.15, 0x6a4e34, st);
      p.circle(x - u * 0.4, y, u * 0.1, 0x3a2a1c);
      p.circle(x + u * 0.2, y, u * 0.1, 0x3a2a1c);
      break;
    case "powderhouse":
      p.rect(x - u * 0.35, y - u * 0.5, u * 0.7, u * 0.5, 0x7a6e62, st);
      p.ellipse(x, y - u * 0.5, u * 0.35, u * 0.2, 0x5a524a, st);
      p.circle(x, y - u * 0.25, u * 0.06, 0xb3261e);
      break;
    case "bastion":
      p.poly([x - u * 0.9, y, x - u * 0.6, y - u * 0.55, x + u * 0.6, y - u * 0.55, x + u * 0.9, y], stone, st);
      for (let i = -1; i <= 1; i += 2) p.rect(x + i * u * 0.3 - u * 0.25, y - u * 0.72, u * 0.5, u * 0.08, metal);
      break;
    case "armoury":
      drawBuilding(p, x, y, u * 1.0, u * 0.6, kit, era, "hip", lw);
      p.circle(x, y - u * 0.35, u * 0.12, metal);
      break;
    case "kiln":
      p.ellipse(x, y - u * 0.25, u * 0.35, u * 0.3, 0xa0683a, st);
      p.rect(x - u * 0.08, y - u * 0.85, u * 0.16, u * 0.35, 0x8a5a2e, st);
      break;
    case "firecircle":
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; p.circle(x + Math.cos(a) * u * 0.4, y - u * 0.1 + Math.sin(a) * u * 0.18, u * 0.07, 0x7a6e62); }
      p.circle(x, y - u * 0.12, u * 0.12, 0xff8a3a);
      break;
    case "stonework":
      p.rect(x - u * 0.5, y - u * 0.25, u * 1.0, u * 0.25, stone, st);
      p.rect(x - u * 0.3, y - u * 0.45, u * 0.6, u * 0.2, shade(stone, 1.1), st);
      break;
    case "mill":
    case "smelter":
    case "dynamo":
    case "powerhouse": {
      p.rect(x - u * 0.9, y - u * 0.8, u * 1.8, u * 0.8, kind === "smelter" ? 0x6a3a2a : 0x8a4a34, st);
      for (let i = 0; i < 4; i++) p.rect(x - u * 0.75 + i * u * 0.42, y - u * 0.6, u * 0.18, u * 0.22, kind === "powerhouse" || kind === "dynamo" ? 0xffe9a0 : 0x2a2420);
      const stacks = kind === "smelter" ? 3 : 2;
      for (let i = 0; i < stacks; i++) p.rect(x - u * 0.6 + i * u * 0.6, y - u * 1.9, u * 0.18, u * 1.1, 0x5a3a2c, st);
      if (kind === "powerhouse" || kind === "dynamo") p.line([x + u * 0.9, y - u * 0.7, x + u * 1.5, y - u * 1.3], { color: 0x8fc7ff, width: lw * 2 });
      break;
    }
    case "station":
      p.rect(x - u * 1.0, y - u * 0.7, u * 2.0, u * 0.7, stone, st);
      p.ellipse(x, y - u * 0.7, u * 0.9, u * 0.35, roof, st);
      p.rect(x - u * 1.0, y - u * 0.72, u * 2.0, u * 0.08, stone);
      p.line([x - u * 2.2, y + u * 0.15, x + u * 2.2, y + u * 0.15], { color: 0x3a3430, width: lw * 2 });
      p.line([x - u * 2.2, y + u * 0.28, x + u * 2.2, y + u * 0.28], { color: 0x3a3430, width: lw * 2 });
      break;
    case "telegraph":
      for (let i = 0; i < 3; i++) p.line([x - u + i * u, y, x - u + i * u, y - u * 1.0], { color: 0x5a4030, width: lw * 1.5 });
      p.line([x - u, y - u * 0.9, x, y - u * 0.85, x + u, y - u * 0.9], { color: 0x2a2420, width: lw });
      break;
    case "lamps":
      for (let i = 0; i < 3; i++) {
        p.line([x - u * 0.8 + i * u * 0.8, y, x - u * 0.8 + i * u * 0.8, y - u * 0.7], { color: 0x2a2a2a, width: lw * 1.5 });
        p.circle(x - u * 0.8 + i * u * 0.8, y - u * 0.75, u * 0.07, 0xffe9a0);
      }
      break;
    case "arccannon":
      p.rect(x - u * 0.4, y - u * 0.4, u * 0.8, u * 0.4, metal, st);
      p.line([x, y - u * 0.4, x + u * 0.5, y - u * 1.0], { color: metal, width: lw * 4 });
      p.circle(x + u * 0.5, y - u * 1.0, u * 0.1, 0x8fc7ff);
      break;
    case "airmast":
      p.line([x, y, x, y - u * 2.2], { color: 0x5a4a3a, width: lw * 3 });
      p.ellipse(x + u * 0.8, y - u * 2.2, u * 0.8, u * 0.28, 0xd8cfb8, st);
      p.rect(x + u * 0.6, y - u * 1.95, u * 0.35, u * 0.12, 0x5a4030);
      break;
    case "fields":
    case "pens":
      break; // drawn as ground features
    default:
      drawBuilding(p, x, y, u * 0.9, u * 0.55, kit, era, kit.roof, lw);
  }
}

/** Waterside structures stand on the shore line. */
export function drawWaterside(p: Pen, kind: string, x: number, y: number, u: number, kit: Kit, era: number, ruined: boolean): void {
  const lw = u * 0.04;
  const st = { color: INK, width: lw, alpha: 0.85 };
  const wood = ruined ? 0x4a4642 : 0x6a4e34;
  switch (kind) {
    case "jetty":
      p.rect(x - u * 0.12, y, u * 0.24, u * 1.0, wood, st);
      break;
    case "harbour":
      p.rect(x - u * 1.2, y, u * 2.4, u * 0.18, wood, st);
      for (let i = -1; i <= 1; i++) p.rect(x + i * u * 0.8 - u * 0.08, y, u * 0.16, u * 0.8, wood, st);
      break;
    case "shipyard":
    case "drydock":
      p.rect(x - u * 0.9, y - u * 0.05, u * 1.8, u * 0.75, kind === "drydock" ? 0x5a5f66 : 0x6a4e34, st);
      p.poly([x - u * 0.6, y + u * 0.35, x + u * 0.6, y + u * 0.35, x + u * 0.4, y + u * 0.6, x - u * 0.4, y + u * 0.6], kind === "drydock" ? 0x3a3f46 : 0x8a6a46, st);
      for (let i = -1; i <= 1; i++) p.line([x + i * u * 0.5, y - u * 0.05, x + i * u * 0.5, y - u * 0.9], { color: wood, width: lw * 1.5 });
      break;
    case "lighthouse":
      p.poly([x - u * 0.25, y, x - u * 0.15, y - u * 1.6, x + u * 0.15, y - u * 1.6, x + u * 0.25, y], 0xe8e4d8, st);
      for (let i = 1; i <= 3; i++) p.rect(x - u * 0.22 + i * u * 0.015, y - u * 0.4 * i, u * 0.44 - i * u * 0.03, u * 0.12, 0xb3261e);
      p.circle(x, y - u * 1.7, u * 0.14, 0xffe9a0);
      break;
    case "harpoons":
      p.rect(x - u * 0.3, y - u * 0.3, u * 0.6, u * 0.3, 0x5a5f66, st);
      p.line([x, y - u * 0.3, x + u * 0.6, y - u * 0.8], { color: 0x3a3f46, width: lw * 3 });
      break;
    default:
      drawStructure(p, kind, x, y, u, kit, era, ruined, 0xf1c75b);
  }
}

/** Great Works in the city view (§25). Big, distinct landmarks; `progress` < 1 shows them half-built. */
/** the radices of a Great Work's own dress (§38.3): stone drift, plinth, guardians, banners and their dye, gilding, lights, overgrowth */
export const WORK_SLOTS = [12, 6, 7, 6, DYES.length, 5, 5, 4];
export function drawGreatWork(p: Pen, id: string, x: number, y: number, u: number, kit: Kit, era: number, progress: number, ruined: boolean, v = 0): void {
  const [drift, plinth, guard, banner, dye, gild, lights, growth] = uniqueDigits(v, hash2(id.length, id.charCodeAt(3) ?? 0), 9401, WORK_SLOTS);
  const stone = ruined ? 0x8a8478 : shift(shade(kit.wallColor, 1.05), (drift % 4 - 1.5) * 8, 0, (Math.floor(drift / 4) - 1) * 0.06);
  const dark = 0x2a241e;
  const st = { color: dark, width: u * 0.05 };
  const k = Math.max(0.15, Math.min(1, progress));
  const H = (h: number) => h * k; // built up to this height so far
  p.ellipse(x, y + u * 0.1, u * 2, u * 0.45, 0x000000, undefined, 0.18);
  // a plinth or steps it stands on
  if (plinth && id !== "gw_great_canal" && id !== "gw_sea_wall") {
    const pw = u * (1.6 + plinth * 0.15);
    if (plinth % 2) for (let i = 0; i < 2; i++) p.rect(x - pw - u * 0.3 * (1 - i), y - u * 0.12 * (i + 1), (pw + u * 0.3 * (1 - i)) * 2, u * 0.12, shade(stone, 0.9 - i * 0.05), { color: dark, width: u * 0.02 });
    else p.rect(x - pw, y - u * 0.15, pw * 2, u * 0.15, shade(stone, 0.85), { color: dark, width: u * 0.02 });
  }
  switch (id) {
    case "gw_great_library": {
      p.rect(x - u * 1.8, y - H(u * 1.6), u * 3.6, H(u * 1.6), stone, st);
      for (let i = 0; i < 7; i++) p.rect(x - u * 1.6 + i * u * 0.52, y - H(u * 1.5), u * 0.16, H(u * 1.4), shade(stone, 1.15), { color: dark, width: u * 0.02 });
      if (k >= 1) p.poly([x - u * 2, y - u * 1.6, x, y - u * 2.5, x + u * 2, y - u * 1.6], shade(kit.roofColor, 0.95), st);
      if (k >= 1) p.circle(x, y - u * 2, u * 0.25, 0xf1d98a, { color: dark, width: u * 0.03 });
      break;
    }
    case "gw_dragon_gate": {
      p.rect(x - u * 2.2, y - H(u * 2.6), u * 1.3, H(u * 2.6), stone, st);
      p.rect(x + u * 0.9, y - H(u * 2.6), u * 1.3, H(u * 2.6), stone, st);
      if (k >= 1) {
        p.rect(x - u * 0.9, y - u * 2.6, u * 1.8, u * 0.7, stone, st);
        p.poly([x - u * 0.9, y, x - u * 0.9, y - u * 1.5, x, y - u * 1.9, x + u * 0.9, y - u * 1.5, x + u * 0.9, y], 0x1b1712);
        for (let i = 0; i < 4; i++) p.line([x - u * 0.7 + i * u * 0.46, y - u * 1.7, x - u * 0.7 + i * u * 0.46, y - u * 0.2], { color: 0x6a6a6a, width: u * 0.07 });
        // the dragon skulls that crown it
        for (const sx of [-1.55, 1.55]) p.poly([x + sx * u - u * 0.35, y - u * 2.7, x + sx * u + u * 0.35, y - u * 2.7, x + sx * u + u * 0.5, y - u * 3.1, x + sx * u, y - u * 3.0, x + sx * u - u * 0.5, y - u * 3.1], 0xe8e0cc, { color: dark, width: u * 0.03 });
      }
      break;
    }
    case "gw_sea_wall": {
      p.rect(x - u * 4, y - H(u * 0.9), u * 8, H(u * 0.9), stone, st);
      for (let i = 0; i < 9; i++) p.rect(x - u * 3.9 + i * u * 0.95, y - H(u * 1.1), u * 0.5, H(u * 0.2), stone, { color: dark, width: u * 0.02 });
      break;
    }
    case "gw_forge_temple": {
      p.rect(x - u * 1.5, y - H(u * 1.8), u * 3, H(u * 1.8), shade(stone, 0.8), st);
      p.poly([x - u * 1.7, y - H(u * 1.8), x, y - H(u * 3.0), x + u * 1.7, y - H(u * 1.8)], 0x5a3a2a, st);
      p.rect(x - u * 0.5, y - u * 0.9, u * 1, u * 0.9, ruined ? 0x2a2520 : 0xff8a3a, st);
      p.rect(x + u * 0.9, y - H(u * 3.4), u * 0.35, H(u * 1.8), 0x3a3430, st);
      break;
    }
    case "gw_colossus": {
      p.rect(x - u * 0.8, y - H(u * 0.8), u * 1.6, H(u * 0.8), stone, st);
      if (k > 0.4) {
        const c = ruined ? 0x8a8478 : era >= 2 ? 0xb87a3a : stone;
        p.poly([x - u * 0.35, y - u * 0.8, x - u * 0.45, y - H(u * 3.6), x + u * 0.45, y - H(u * 3.6), x + u * 0.35, y - u * 0.8], c, st);
        if (k >= 1 && !ruined) {
          p.circle(x, y - u * 3.95, u * 0.38, c, st);
          p.line([x + u * 0.45, y - u * 3.3, x + u * 1.1, y - u * 4.4], { color: c, width: u * 0.22 });
          p.circle(x + u * 1.15, y - u * 4.55, u * 0.2, 0xffd36a);
        }
      }
      break;
    }
    case "gw_great_canal": {
      p.rect(x - u * 4, y - u * 0.3, u * 8 * k, u * 0.6, 0x2f6488, { color: stone, width: u * 0.15 });
      if (k >= 1) for (const bx of [-2, 1.5]) p.poly([x + bx * u - u * 0.6, y + u * 0.3, x + bx * u - u * 0.4, y - u * 0.5, x + bx * u + u * 0.4, y - u * 0.5, x + bx * u + u * 0.6, y + u * 0.3], stone, st);
      break;
    }
    case "gw_hold_deeps": {
      p.poly([x - u * 2.4, y, x - u * 1.4, y - u * 2.2, x + u * 1.4, y - u * 2.2, x + u * 2.4, y], 0x7a7468, st);
      p.poly([x - u * 0.9, y, x - u * 0.9, y - H(u * 1.5), x, y - H(u * 1.9), x + u * 0.9, y - H(u * 1.5), x + u * 0.9, y], stone, st);
      p.poly([x - u * 0.55, y, x - u * 0.55, y - H(u * 1.1), x, y - H(u * 1.4), x + u * 0.55, y - H(u * 1.1), x + u * 0.55, y], 0x15110d);
      if (!ruined) p.circle(x, y - u * 0.5, u * 0.18, 0xffb060, undefined, 0.8);
      break;
    }
    case "gw_skyward_watch": {
      p.poly([x - u * 0.8, y, x - u * 0.5, y - H(u * 3.4), x + u * 0.5, y - H(u * 3.4), x + u * 0.8, y], stone, st);
      if (k >= 1) {
        p.ellipse(x, y - u * 3.5, u * 0.8, u * 0.35, shade(stone, 0.9), st);
        p.line([x, y - u * 3.6, x + u * 0.9, y - u * 4.3], { color: 0xb8913a, width: u * 0.14 });
        p.circle(x - u * 0.2, y - u * 3.9, u * 0.12, 0xf1d98a);
      }
      break;
    }
    case "gw_ossuary": {
      p.rect(x - u * 1.6, y - H(u * 1.2), u * 3.2, H(u * 1.2), shade(stone, 0.85), st);
      if (k >= 1) {
        // a dragon's ribs arch over the doors
        for (let i = 0; i < 6; i++) {
          const rx = x - u * 1.4 + i * u * 0.56;
          p.line([rx, y - u * 1.2, rx + u * 0.2, y - u * 2.2, rx + u * 0.5, y - u * 2.5], { color: 0xece4d0, width: u * 0.1 });
        }
        p.line([x - u * 1.6, y - u * 2.4, x + u * 1.8, y - u * 2.5], { color: 0xece4d0, width: u * 0.14 });
        p.poly([x + u * 1.8, y - u * 2.6, x + u * 2.6, y - u * 2.35, x + u * 1.8, y - u * 2.2], 0xece4d0, { color: dark, width: u * 0.03 });
      }
      break;
    }
    case "gw_academy": {
      // a domed hall of learning with a spire that glows with the elements taught there
      p.rect(x - u * 1.9, y - H(u * 1.4), u * 3.8, H(u * 1.4), stone, st);
      for (let i = 0; i < 5; i++) p.rect(x - u * 1.6 + i * u * 0.75, y - H(u * 1.1), u * 0.3, H(u * 0.6), 0x2a3550, { color: dark, width: u * 0.02 });
      if (k >= 1) {
        p.ellipse(x, y - u * 1.4, u * 1.2, u * 0.9, shade(kit.roofColor, 1.1), st);
        p.rect(x - u * 0.12, y - u * 3.2, u * 0.24, u * 1.0, stone, st);
        if (!ruined) {
          p.circle(x, y - u * 3.4, u * 0.55, 0x9fb8ff, undefined, 0.25);
          p.circle(x, y - u * 3.4, u * 0.22, 0xe8f0ff, { color: dark, width: u * 0.03 });
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2;
            p.circle(x + Math.cos(a) * u * 0.5, y - u * 3.4 + Math.sin(a) * u * 0.2, u * 0.08, [0xff7a3c, 0xa9dcff, 0x6fd27a, 0xfff1a0][i]);
          }
        }
      }
      break;
    }
    default:
      p.rect(x - u, y - H(u * 2), u * 2, H(u * 2), stone, st);
  }
  if (k >= 1 && id !== "gw_great_canal") workDress(p, x, y, u, stone, dark, ruined, guard, banner, DYES[dye], gild, lights, growth, id === "gw_sea_wall" ? 3.6 : 1.9);
  if (k < 1 && !ruined) {
    // scaffolding and cranes over the unfinished part
    const top = y - u * 3 * k - u * 0.6;
    for (let i = -2; i <= 2; i++) p.line([x + i * u * 0.8, y, x + i * u * 0.8, top], { color: 0x8a6a46, width: u * 0.06 });
    for (let j = 1; j <= 3; j++) p.line([x - u * 1.6, y - ((y - top) * j) / 3.2, x + u * 1.6, y - ((y - top) * j) / 3.2], { color: 0x8a6a46, width: u * 0.04 });
    p.line([x + u * 1.6, y, x + u * 1.6, top - u * 1.2, x - u * 0.4, top - u * 1.2], { color: 0x6a4e34, width: u * 0.08 });
    p.line([x - u * 0.2, top - u * 1.2, x - u * 0.2, top - u * 0.3], { color: 0x3a2a1c, width: u * 0.02 });
  }
  if (ruined) p.poly([x - u * 1.5, y, x - u * 1.2, y - u * 0.4, x - u * 0.6, y - u * 0.25, x, y - u * 0.5, x + u * 0.8, y - u * 0.3, x + u * 1.4, y], 0x6a645a, { color: dark, width: u * 0.03 });
}

/** the guardians, banners, gilding, lights and growth that make each Great Work its own */
function workDress(p: Pen, x: number, y: number, u: number, stone: number, dark: number, ruined: boolean, guard: number, banner: number, dye: number, gild: number, lights: number, growth: number, half: number): void {
  const st = { color: dark, width: u * 0.03 };
  const gx = half * u + u * 0.35;
  for (const s of [-1, 1]) {
    const cx = x + s * gx;
    switch (guard) {
      case 1: p.rect(cx - u * 0.12, y - u * 0.9, u * 0.24, u * 0.9, stone, st); p.circle(cx, y - u * 1.0, u * 0.16, stone, st); break; // obelisk-men
      case 2: p.poly([cx - u * 0.12, y, cx, y - u * 1.3, cx + u * 0.12, y], stone, st); break; // obelisks
      case 3: p.rect(cx - u * 0.2, y - u * 0.4, u * 0.4, u * 0.4, stone, st); p.ellipse(cx, y - u * 0.6, u * 0.25, u * 0.2, shade(stone, 1.1), st); p.circle(cx + s * u * 0.18, y - u * 0.72, u * 0.1, shade(stone, 1.1)); break; // lions
      case 4: p.rect(cx - u * 0.06, y - u * 1.1, u * 0.12, u * 1.1, 0x4a3a2a); p.poly([cx, y - u * 1.1, cx + s * u * 0.25, y - u * 1.35, cx, y - u * 1.6], shade(stone, 1.2), st); break; // dragon-wing posts
      case 5: p.circle(cx, y - u * 0.3, u * 0.3, shade(stone, 0.95), st); break; // standing stones
      case 6: p.rect(cx - u * 0.1, y - u * 0.8, u * 0.2, u * 0.8, stone, st); p.ellipse(cx, y - u * 0.85, u * 0.2, u * 0.08, ruined ? 0x3a3530 : 0xff9a3a); break; // fire columns
    }
  }
  if (!ruined && banner) {
    const n = banner <= 2 ? 2 : banner <= 4 ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const bx = x + (i - (n - 1) / 2) * u * 0.8, by = y - u * (1.2 + (banner % 2) * 0.4);
      if (banner === 5) p.line([bx, by - u * 0.6, bx, by + u * 0.3], { color: 0x3a2a1a, width: u * 0.04 }), p.poly([bx, by - u * 0.6, bx + u * 0.4, by - u * 0.5, bx, by - u * 0.4], dye);
      else p.poly([bx - u * 0.15, by, bx + u * 0.15, by, bx + u * 0.15, by + u * 0.55, bx, by + u * 0.45, bx - u * 0.15, by + u * 0.55], dye, { color: shade(dye, 0.6), width: u * 0.02 });
    }
  }
  if (gild && !ruined) p.line([x - half * u * 0.9, y - u * (0.25 + gild * 0.1), x + half * u * 0.9, y - u * (0.25 + gild * 0.1)], { color: [0, 0xd6ad3a, 0xc8ccd4, 0xc07a4a, 0x7ad0c0][gild], width: u * 0.06, alpha: 0.9 });
  if (lights && !ruined) for (let i = 0; i < lights + 1; i++) p.circle(x + (i - lights / 2) * u * 0.6, y - u * 0.05, u * 0.07, [0xffd36a, 0x9fd8ff, 0xff8a5a, 0xc8a0ff, 0xb0ff9a][lights - 1], undefined, 0.9);
  if (growth || ruined) {
    const g = ruined ? 0x5a6a3a : [0, 0x3f7a3a, 0x6a8a3a, 0x8a5a7a][growth];
    for (let i = 0; i < (ruined ? 6 : growth * 2); i++) {
      const vx = x + (((i * 37) % 11) / 10 - 0.5) * half * u * 1.6;
      p.line([vx, y, vx + u * 0.05, y - u * (0.4 + (i % 3) * 0.3)], { color: g, width: u * 0.07, alpha: 0.85 });
      p.circle(vx + u * 0.05, y - u * (0.4 + (i % 3) * 0.3), u * 0.09, shade(g, 1.2));
    }
  }
}
