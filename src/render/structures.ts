// Tech structures in the city view (§33.2): every known art has a building you can see, in the culture's
// colours; a lost art leaves a cold ruin.
import type { Kit } from "./architecture";
import { drawBuilding, drawTower } from "./architecture";
import { type Pen, shade } from "./pen";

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
