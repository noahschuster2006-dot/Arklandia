// Culture-unique architecture (§33.2). Every culture rolls a kit from its species' options; daughter cultures
// inherit their parent's kit with a mutation or two, so related peoples look related and drift apart. The era
// sets the materials. Shapes are drawn through a Pen, on the map and on canvases alike.
import archData from "../data/architecture.json";
import { hash2, mix, type Pen, prng, shade } from "./pen";

export interface CultureLite { id: number; species: string; parent: number; name: string; archetype: string }

export interface Kit {
  roof: string;
  roofColor: number;
  wallColor: number;
  trim: number;
  tower: string;
  ornament: string;
  plan: string;
  wallStyle: string;
  /** proportions */
  tall: number;
  wide: number;
}

interface SpeciesArch { roofs: string[]; roofColors: string[]; wallColors: string[]; trims: string[]; towers: string[]; ornaments: string[]; plans: string[]; walls: string[]; mix?: string[] }
const ARCH = archData as unknown as { species: Record<string, SpeciesArch>; eras: Record<string, { name: string; roof: number; wall: number; thatch?: boolean; bastions?: boolean; chimneys?: boolean; lights?: boolean; towerBoost?: number }>; structures: { tech: string; kind: string; label: string; coastal?: boolean }[] };
export const ERA_MATERIALS = ARCH.eras;
export const STRUCTURES = ARCH.structures;

const hex = (s: string) => parseInt(s.slice(1), 16);

function speciesArch(sp: string, r: () => number): SpeciesArch {
  const a = ARCH.species[sp] ?? ARCH.species.HUMAN;
  if (a.mix) return ARCH.species[a.mix[Math.floor(r() * a.mix.length)]] ?? ARCH.species.HUMAN;
  return a;
}

function rollKit(sp: string, seed: number): Kit {
  const r = prng(seed);
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  // hybrids blend: each feature from one parent people or the other
  const A = () => speciesArch(sp, r);
  return {
    roof: pick(A().roofs),
    roofColor: hex(pick(A().roofColors)),
    wallColor: hex(pick(A().wallColors)),
    trim: hex(pick(A().trims)),
    tower: pick(A().towers),
    ornament: pick(A().ornaments),
    plan: pick(A().plans),
    wallStyle: pick(A().walls),
    tall: 0.85 + r() * 0.4,
    wide: 0.85 + r() * 0.35,
  };
}

function mutate(k: Kit, sp: string, seed: number): Kit {
  const r = prng(seed);
  const A = speciesArch(sp, r);
  const out = { ...k };
  const keys = ["roof", "roofColor", "wallColor", "trim", "tower", "ornament", "plan", "tall"] as const;
  for (let i = 0, n = 1 + Math.floor(r() * 2); i < n; i++) {
    const key = keys[Math.floor(r() * keys.length)];
    switch (key) {
      case "roof": out.roof = A.roofs[Math.floor(r() * A.roofs.length)]; break;
      case "roofColor": out.roofColor = mix(k.roofColor, hex(A.roofColors[Math.floor(r() * A.roofColors.length)]), 0.6); break;
      case "wallColor": out.wallColor = mix(k.wallColor, hex(A.wallColors[Math.floor(r() * A.wallColors.length)]), 0.6); break;
      case "trim": out.trim = hex(A.trims[Math.floor(r() * A.trims.length)]); break;
      case "tower": out.tower = A.towers[Math.floor(r() * A.towers.length)]; break;
      case "ornament": out.ornament = A.ornaments[Math.floor(r() * A.ornaments.length)]; break;
      case "plan": out.plan = A.plans[Math.floor(r() * A.plans.length)]; break;
      case "tall": out.tall = Math.max(0.7, Math.min(1.4, k.tall + (r() - 0.5) * 0.3)); break;
    }
  }
  return out;
}

/** Kits for every culture, memoised; cultures arrive from the worker as they are founded. */
export class KitBook {
  private kits = new Map<number, Kit>();
  cultures = new Map<number, CultureLite>();
  constructor(private worldSeed: number) {}
  add(cs: CultureLite[]): void {
    for (const c of cs) this.cultures.set(c.id, c);
  }
  kit(id: number): Kit {
    let k = this.kits.get(id);
    if (k) return k;
    const c = this.cultures.get(id);
    const sp = c?.species ?? "HUMAN";
    const seed = hash2(this.worldSeed, id + 1);
    k = c && c.parent >= 0 && c.parent !== id ? mutate(this.kit(c.parent), sp, seed) : rollKit(sp, seed);
    this.kits.set(id, k);
    return k;
  }
}

// ---- buildings ---------------------------------------------------------------------------------------
const INK = 0x1c1814;

/** One building in elevation: base centre (x, y), width w, wall height h. */
export function drawBuilding(p: Pen, x: number, y: number, w: number, h: number, kit: Kit, era: number, roof = kit.roof, lineW = 0): void {
  const m = ERA_MATERIALS[String(Math.max(1, Math.min(6, era)))] ?? ERA_MATERIALS["3"];
  const wall = shade(kit.wallColor, m.wall);
  const rc = m.thatch && !["rockcut", "terrace", "mound", "treehall", "leaf"].includes(roof) ? mix(kit.roofColor, 0xb8964e, 0.55) : shade(kit.roofColor, m.roof);
  const st = lineW ? { color: INK, width: lineW, alpha: 0.85 } : undefined;
  const hw = w / 2;
  switch (roof) {
    case "gable":
      p.rect(x - hw, y - h, w, h, wall, st);
      p.poly([x - hw * 1.12, y - h, x, y - h - h * 0.85, x + hw * 1.12, y - h], rc, st);
      break;
    case "hip":
      p.rect(x - hw, y - h, w, h, wall, st);
      p.poly([x - hw * 1.1, y - h, x - hw * 0.45, y - h * 1.6, x + hw * 0.45, y - h * 1.6, x + hw * 1.1, y - h], rc, st);
      break;
    case "dome":
      p.rect(x - hw, y - h, w, h, wall, st);
      p.ellipse(x, y - h, hw * 0.85, h * 0.7, rc, st);
      p.rect(x - hw, y - h, w, h * 0.15, wall);
      break;
    case "spire":
      p.rect(x - hw * 0.7, y - h * 1.4, w * 0.7, h * 1.4, wall, st);
      p.poly([x - hw * 0.85, y - h * 1.4, x, y - h * 2.9, x + hw * 0.85, y - h * 1.4], rc, st);
      break;
    case "leaf": {
      // tall elven hall, the roof a pointed leaf
      p.rect(x - hw * 0.75, y - h * 1.2, w * 0.75, h * 1.2, wall, st);
      const pts: number[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI + (i / 12) * Math.PI;
        const k = Math.sin((i / 12) * Math.PI);
        pts.push(x + Math.cos(a) * hw * 0.95, y - h * 1.2 + Math.sin(a) * h * (0.9 + k * 0.6));
      }
      pts.push(x, y - h * 1.2);
      p.poly(pts, rc, st);
      p.poly([x - hw * 0.12, y - h * 2.55, x, y - h * 2.95, x + hw * 0.12, y - h * 2.55], rc, st);
      break;
    }
    case "treehall":
      p.rect(x - hw * 0.25, y - h * 1.6, w * 0.25, h * 1.6, 0x6a4a30, st);
      p.ellipse(x, y - h * 2.1, hw * 1.25, h * 0.95, rc, st);
      p.rect(x - hw * 0.6, y - h * 0.8, w * 0.6, h * 0.8, wall, st);
      p.circle(x, y - h * 2.2, hw * 0.18, 0xf6e39a);
      break;
    case "rockcut":
      // a façade carved into the rock: a grey shoulder with a great door
      p.poly([x - hw * 1.3, y, x - hw * 0.9, y - h * 1.8, x + hw * 0.9, y - h * 1.9, x + hw * 1.3, y], rc, st);
      p.rect(x - hw * 0.5, y - h * 1.05, w * 0.5, h * 1.05, wall, st);
      p.poly([x - hw * 0.5, y - h * 1.05, x, y - h * 1.4, x + hw * 0.5, y - h * 1.05], wall, st);
      p.rect(x - hw * 0.2, y - h * 0.7, w * 0.2, h * 0.7, 0x241e19);
      p.rect(x - hw * 0.8, y - h * 1.55, w * 0.8, h * 0.08, kit.trim);
      break;
    case "terrace":
      p.rect(x - hw * 1.1, y - h * 0.6, w * 1.1, h * 0.6, wall, st);
      p.rect(x - hw * 0.8, y - h * 1.15, w * 0.8, h * 0.55, shade(wall, 1.08), st);
      p.rect(x - hw * 0.45, y - h * 1.65, w * 0.45, h * 0.5, shade(wall, 1.15), st);
      p.rect(x - hw * 1.1, y - h * 0.62, w * 1.1, h * 0.07, kit.trim);
      break;
    case "longhouse":
      p.rect(x - hw * 1.3, y - h * 0.7, w * 1.3, h * 0.7, wall, st);
      p.ellipse(x, y - h * 0.7, hw * 1.35, h * 0.6, rc, st);
      p.rect(x - hw * 1.35, y - h * 0.72, w * 1.35, h * 0.12, wall);
      p.line([x - hw * 1.3, y - h * 0.9, x - hw * 1.55, y - h * 1.45], { color: kit.trim, width: Math.max(1, w * 0.07) });
      p.line([x + hw * 1.3, y - h * 0.9, x + hw * 1.55, y - h * 1.45], { color: kit.trim, width: Math.max(1, w * 0.07) });
      break;
    case "tent":
      p.poly([x - hw * 1.05, y, x, y - h * 1.7, x + hw * 1.05, y], rc, st);
      p.poly([x - hw * 0.25, y, x, y - h * 0.8, x + hw * 0.25, y], 0x231c16);
      p.line([x - hw * 0.25, y - h * 1.95, x, y - h * 1.6, x + hw * 0.25, y - h * 1.95], { color: kit.trim, width: Math.max(1, w * 0.06) });
      break;
    case "mound":
      p.ellipse(x, y, hw * 1.15, h * 1.15, rc, st);
      p.ellipse(x, y - h * 0.15, hw * 0.32, h * 0.38, 0x1a160f);
      p.circle(x + hw * 0.6, y - h * 0.75, hw * 0.1, kit.trim);
      break;
    case "stilts":
      p.line([x - hw * 0.8, y, x - hw * 0.7, y - h * 0.8], { color: 0x4a3a28, width: Math.max(1, w * 0.07) });
      p.line([x + hw * 0.8, y, x + hw * 0.7, y - h * 0.8], { color: 0x4a3a28, width: Math.max(1, w * 0.07) });
      p.rect(x - hw * 0.85, y - h * 1.5, w * 0.85, h * 0.7, wall, st);
      p.poly([x - hw, y - h * 1.5, x + hw * 0.1, y - h * 2.2, x + hw, y - h * 1.5], rc, st);
      break;
    case "scrap": {
      // leaning stacked boxes
      let yy = y;
      for (let i = 0; i < 3; i++) {
        const ww = w * (0.9 - i * 0.18), hh = h * 0.55;
        const off = (i % 2 ? 1 : -1) * w * 0.08;
        p.rect(x - ww / 2 + off, yy - hh, ww, hh, i % 2 ? wall : rc, st);
        yy -= hh;
      }
      p.line([x, yy, x + w * 0.2, yy - h * 0.5], { color: kit.trim, width: Math.max(1, w * 0.06) });
      break;
    }
    default:
      p.rect(x - hw, y - h, w, h, wall, st);
      p.poly([x - hw * 1.1, y - h, x, y - h * 1.8, x + hw * 1.1, y - h], rc, st);
  }
  // door on ordinary houses
  if (["gable", "hip", "dome", "default", "stilts"].includes(roof) && w > 3) p.rect(x - w * 0.09, y - h * 0.5, w * 0.18, h * 0.5, shade(kit.trim, 0.8));
  if (m.chimneys && ["gable", "hip", "longhouse", "terrace"].includes(roof)) p.rect(x + hw * 0.4, y - h * 1.75, w * 0.14, h * 0.6, 0x5a3a2c, st);
  if (m.lights && w > 2) p.circle(x - hw * 0.45, y - h * 0.6, Math.max(0.6, w * 0.06), 0xffe9a0);
}

/** The landmark tower of a capital or great city. */
export function drawTower(p: Pen, x: number, y: number, w: number, h: number, kit: Kit, era: number, banner: number, lineW = 0): void {
  const m = ERA_MATERIALS[String(Math.max(1, Math.min(6, era)))] ?? ERA_MATERIALS["3"];
  const wall = shade(kit.wallColor, m.wall * 0.95);
  const rc = shade(kit.roofColor, m.roof);
  const st = lineW ? { color: INK, width: lineW, alpha: 0.85 } : undefined;
  const H = h * (1 + (m.towerBoost ?? 0) * 0.15);
  const hw = w / 2;
  switch (kit.tower) {
    case "needle":
    case "spire":
      p.rect(x - hw * 0.5, y - H, w * 0.5, H, wall, st);
      p.poly([x - hw * 0.65, y - H, x, y - H * 1.75, x + hw * 0.65, y - H], rc, st);
      break;
    case "round":
      p.rect(x - hw * 0.6, y - H, w * 0.6, H, wall, st);
      p.poly([x - hw * 0.75, y - H, x, y - H * 1.45, x + hw * 0.75, y - H], rc, st);
      break;
    case "tree":
      p.rect(x - hw * 0.3, y - H * 1.2, w * 0.3, H * 1.2, 0x6a4a30, st);
      p.ellipse(x, y - H * 1.35, hw * 1.4, H * 0.5, rc, st);
      p.circle(x, y - H * 1.35, hw * 0.2, 0xf6e39a);
      break;
    case "gate":
      p.rect(x - hw * 1.2, y - H * 0.8, w * 1.2, H * 0.8, wall, st);
      p.rect(x - hw * 0.4, y - H * 0.55, w * 0.4, H * 0.55, 0x241e19);
      p.rect(x - hw * 1.25, y - H * 0.85, w * 1.25, H * 0.1, kit.trim);
      for (let i = -1; i <= 1; i++) p.rect(x + i * hw * 0.8 - hw * 0.12, y - H * 1.0, w * 0.12, H * 0.15, wall, st);
      break;
    case "forgestack":
      p.rect(x - hw * 0.8, y - H * 0.6, w * 0.8, H * 0.6, wall, st);
      p.rect(x - hw * 0.2, y - H * 1.4, w * 0.2, H * 0.85, shade(wall, 0.7), st);
      p.circle(x, y - H * 0.3, hw * 0.2, 0xff8a3a);
      break;
    case "totem":
      p.rect(x - hw * 0.2, y - H * 1.4, w * 0.2, H * 1.4, 0x5a4030, st);
      p.circle(x, y - H * 1.25, hw * 0.35, kit.trim, st);
      p.line([x - hw * 0.35, y - H * 1.35, x - hw * 0.75, y - H * 1.7], { color: kit.trim, width: Math.max(1, w * 0.08) });
      p.line([x + hw * 0.35, y - H * 1.35, x + hw * 0.75, y - H * 1.7], { color: kit.trim, width: Math.max(1, w * 0.08) });
      break;
    case "watch":
      p.line([x - hw * 0.5, y, x - hw * 0.3, y - H], { color: 0x4a3a28, width: Math.max(1, w * 0.09) });
      p.line([x + hw * 0.5, y, x + hw * 0.3, y - H], { color: 0x4a3a28, width: Math.max(1, w * 0.09) });
      p.rect(x - hw * 0.5, y - H * 1.2, w * 0.5, H * 0.25, wall, st);
      p.poly([x - hw * 0.6, y - H * 1.2, x, y - H * 1.5, x + hw * 0.6, y - H * 1.2], rc, st);
      break;
    case "scrap":
      drawBuilding(p, x, y, w * 0.8, H * 0.55, kit, era, "scrap", lineW);
      break;
    default: // keep
      p.rect(x - hw * 0.7, y - H, w * 0.7, H, wall, st);
      for (let i = 0; i < 3; i++) p.rect(x - hw * 0.7 + i * w * 0.27, y - H - H * 0.12, w * 0.16, H * 0.12, wall, st);
  }
  // the realm's banner flies above
  const top = y - H * (kit.tower === "needle" || kit.tower === "spire" ? 1.75 : kit.tower === "tree" ? 1.8 : 1.5);
  p.line([x, top, x, top - h * 0.55], { color: INK, width: Math.max(0.8, w * 0.05) });
  p.poly([x, top - h * 0.55, x + w * 0.55, top - h * 0.45, x, top - h * 0.3], banner, lineW ? { color: INK, width: lineW * 0.7 } : undefined);
}

/** Town walls drawn as an ellipse ring in the kit's style; bastions from the gunpowder era. */
export function drawWalls(p: Pen, x: number, y: number, rx: number, ry: number, kit: Kit, era: number, lineW: number): void {
  const m = ERA_MATERIALS[String(Math.max(1, Math.min(6, era)))] ?? ERA_MATERIALS["3"];
  const style = era <= 1 && kit.wallStyle === "stone" ? "palisade" : kit.wallStyle;
  const col = style === "palisade" || style === "spikes" ? 0x6a4e34 : style === "hedge" ? 0x3f6a3a : shade(kit.wallColor, 0.8);
  p.ellipse(x, y, rx, ry, null, { color: col, width: lineW * (style === "rampart" ? 3.2 : 2.2) });
  const n = m.bastions ? 6 : 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const bx = x + Math.cos(a) * rx, by = y + Math.sin(a) * ry;
    if (m.bastions) p.poly([bx, by - lineW * 2.4, bx + lineW * 2.4, by, bx, by + lineW * 2.4, bx - lineW * 2.4, by], col, { color: INK, width: lineW * 0.4 });
    else if (style === "spikes" || style === "palisade") p.line([bx, by, bx, by - lineW * 3], { color: col, width: lineW * 0.9 });
    else p.rect(bx - lineW * 1.2, by - lineW * 2.4, lineW * 2.4, lineW * 2.4, col, { color: INK, width: lineW * 0.4 });
  }
}

/** A settlement as seen from the region map: a small cluster in its culture's style, sized by population. */
export function drawTownIcon(p: Pen, kit: Kit, era: number, pop: number, walls: number, capital: boolean, realm: number, variety: number, S: number): void {
  const r = prng(hash2(variety, 77));
  const n = Math.max(1, Math.min(7, Math.round(Math.log2(Math.max(20, pop) / 30)) + 1));
  const unit = S * 0.19;
  const lw = S * 0.025;
  const rx = S * (0.3 + n * 0.045), ry = rx * 0.5;
  // the realm's ground: a soft disc in its colour, so realms stay readable from afar
  p.ellipse(0, S * 0.12, rx * 1.2, ry * 1.2, realm, { color: shade(realm, 0.55), width: lw * 1.6, alpha: 0.9 }, 0.55);
  // houses: back row first, front row last
  const spots: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.6;
    const d = i === 0 ? 0 : 0.45 + r() * 0.45;
    spots.push([Math.cos(a) * rx * d, S * 0.12 + Math.sin(a) * ry * d]);
  }
  spots.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of spots) {
    const w = unit * kit.wide * (0.85 + r() * 0.35) * (pop > 20000 ? 1.15 : 1);
    drawBuilding(p, x, y, w, unit * 0.75 * kit.tall, kit, era, kit.roof, lw);
  }
  if (capital || pop > 15000) drawTower(p, rx * 0.15, S * 0.16, unit * 1.0, unit * 1.6 * kit.tall, kit, era, capital ? realm : shade(realm, 0.8), lw);
  if (walls > 0) drawWalls(p, 0, S * 0.12, rx * 1.12, ry * 1.12, kit, era, lw);
}
