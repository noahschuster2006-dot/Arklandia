// Culture-unique architecture (§33.2). Every culture rolls a kit from its species' options; daughter cultures
// inherit their parent's kit with a mutation or two, so related peoples look related and drift apart. The era
// sets the materials. Shapes are drawn through a Pen, on the map and on canvases alike.
import archData from "../data/architecture.json";
import { hash2, mix, type Pen, prng, shade } from "./pen";
import { DYES, jitter, shift, uniqueDigits } from "../sim/variety";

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
  /** the culture's finer style (§38.2): windows, doors, roof ridge, wall and roof finish, shutter colour */
  window: number;
  door: number;
  ridge: number;
  wallFinish: number;
  roofFinish: number;
  shutter: number;
}
export const KIT_DETAIL = { window: 7, door: 6, ridge: 5, wallFinish: 6, roofFinish: 5 };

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
    window: 0, door: 0, ridge: 0, wallFinish: 0, roofFinish: 0, shutter: 0,
  };
}
/** the finer style, dealt one-to-one per culture (no two cultures of a world share it), and colour drift */
function detailKit(k: Kit, culture: number, world: number, parent?: Kit): Kit {
  const [window, door, ridge, wallFinish, roofFinish, shutterI] = uniqueDigits(culture + 1, world, 9301, [...Object.values(KIT_DETAIL), DYES.length]);
  const r = jitter(hash2(world, culture * 31 + 7));
  const out: Kit = { ...k, window, door, ridge, wallFinish, roofFinish, shutter: DYES[shutterI] };
  // daughter cultures keep most of the parent's finer style
  if (parent) for (const key of ["window", "door", "ridge", "wallFinish", "roofFinish"] as const) if (r() < 0.6) out[key] = parent[key];
  out.roofColor = shift(k.roofColor, (r() - 0.5) * 36, (r() - 0.5) * 0.2, (r() - 0.5) * 0.14);
  out.wallColor = shift(k.wallColor, (r() - 0.5) * 24, (r() - 0.5) * 0.16, (r() - 0.5) * 0.12);
  return out;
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
    const parent = c && c.parent >= 0 && c.parent !== id ? this.kit(c.parent) : undefined;
    k = detailKit(parent ? mutate(parent, sp, seed) : rollKit(sp, seed), id, this.worldSeed, parent);
    this.kits.set(id, k);
    return k;
  }
}

// ---- buildings ---------------------------------------------------------------------------------------
const INK = 0x1c1814;

/** One building in elevation: base centre (x, y), width w, wall height h. */
export function drawBuilding(p: Pen, x: number, y: number, w: number, h: number, kit: Kit, era: number, roof = kit.roof, lineW = 0, v = 0): void {
  const m = ERA_MATERIALS[String(Math.max(1, Math.min(6, era)))] ?? ERA_MATERIALS["3"];
  // each house its own weathering and paint round the culture's colours
  const vr = jitter(v * 7919 + 1);
  const wall = v ? shift(shade(kit.wallColor, m.wall), (vr() - 0.5) * 10, (vr() - 0.5) * 0.1, (vr() - 0.5) * 0.12) : shade(kit.wallColor, m.wall);
  const rc0 = m.thatch && !["rockcut", "terrace", "mound", "treehall", "leaf"].includes(roof) ? mix(kit.roofColor, 0xb8964e, 0.55) : shade(kit.roofColor, m.roof);
  const rc = v ? shift(rc0, (vr() - 0.5) * 14, 0, (vr() - 0.5) * 0.12) : rc0;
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
  const walled = ["gable", "hip", "dome", "default", "stilts", "longhouse", "terrace"].includes(roof);
  if (walled && w > 2.5) drawFacade(p, x, y, w, h, kit, roof, wall, rc, vr, m.lights ?? false, lineW);
  // door on ordinary houses
  if (["gable", "hip", "dome", "default", "stilts"].includes(roof) && w > 3) drawDoor(p, x + (v % 3 - 1) * w * 0.18, y, w, h, kit, shade(kit.trim, 0.8));
  if (m.chimneys && ["gable", "hip", "longhouse", "terrace"].includes(roof)) p.rect(x + hw * 0.4, y - h * 1.75, w * 0.14, h * 0.6, 0x5a3a2c, st);
  if (m.lights && w > 2) p.circle(x - hw * 0.45, y - h * 0.6, Math.max(0.6, w * 0.06), 0xffe9a0);
}

/** the culture's finish on a wall and roof, and this house's windows, shutters, flowers and sign */
function drawFacade(p: Pen, x: number, y: number, w: number, h: number, kit: Kit, roof: string, wall: number, rc: number, vr: () => number, lights: boolean, lineW: number): void {
  const hw = w / 2;
  const thin = Math.max(0.4, w * 0.025);
  const top = roof === "stilts" ? y - h * 1.5 : roof === "longhouse" ? y - h * 0.7 : roof === "terrace" ? y - h * 0.6 : y - h;
  const L = x - hw * (roof === "longhouse" ? 1.3 : 1), R = x + hw * (roof === "longhouse" ? 1.3 : 1), B = roof === "stilts" ? y - h * 0.8 : y;
  const dark = shade(wall, 0.72);
  switch (kit.wallFinish) {
    case 1: // timber frame
      p.line([L, top + (B - top) * 0.5, R, top + (B - top) * 0.5], { color: 0x4a3020, width: thin * 1.4 });
      p.line([L, top, x, B], { color: 0x4a3020, width: thin });
      p.line([R, top, x, B], { color: 0x4a3020, width: thin });
      break;
    case 2: // brick courses
      for (let k = 1; k < 5; k++) p.line([L, top + ((B - top) * k) / 5, R, top + ((B - top) * k) / 5], { color: dark, width: thin * 0.7 });
      break;
    case 3: // stone blocks
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) p.rect(L + ((j + (k % 2) * 0.5) * (R - L)) / 3.2, top + ((B - top) * k) / 3 + thin, (R - L) / 3.6, (B - top) / 3.4, null, { color: dark, width: thin * 0.5 });
      break;
    case 4: // a painted band
      p.rect(L, top + (B - top) * 0.18, R - L, (B - top) * 0.1, kit.trim);
      break;
    case 5: // plaster with a dark plinth
      p.rect(L, B - (B - top) * 0.18, R - L, (B - top) * 0.18, dark);
      break;
  }
  // roof finish: shingles, thatch strokes, tile rows, slates
  if (kit.roofFinish && (roof === "gable" || roof === "hip" || roof === "default" || roof === "stilts")) {
    const ry = roof === "hip" ? h * 0.6 : roof === "stilts" ? h * 0.7 : h * 0.8;
    for (let k = 1; k < 4; k++) {
      const yy = top - (ry * k) / 4, half = hw * 1.1 * (1 - k / 4);
      if (kit.roofFinish === 2) for (let j = -2; j <= 2; j++) p.line([x + j * half * 0.4, yy, x + j * half * 0.4 + thin * 2, yy + ry / 5], { color: shade(rc, 0.7), width: thin * 0.6 });
      else p.line([x - half, yy, x + half, yy], { color: shade(rc, kit.roofFinish === 3 ? 1.25 : 0.7), width: thin * (kit.roofFinish === 4 ? 1.2 : 0.7) });
    }
  }
  // the ridge: a crest, finials, carved ends, a weathervane
  const peak = roof === "hip" ? top - h * 0.6 : roof === "stilts" ? top - h * 0.7 : roof === "dome" ? top - h * 0.7 : top - h * 0.82;
  if (kit.ridge === 1) p.circle(x, peak, Math.max(0.5, w * 0.06), kit.trim);
  if (kit.ridge === 2) p.line([x, peak, x, peak - h * 0.3], { color: kit.trim, width: thin }), p.poly([x, peak - h * 0.3, x + w * 0.12, peak - h * 0.25, x, peak - h * 0.2], kit.trim);
  if (kit.ridge === 3) p.line([x - w * 0.08, peak - h * 0.15, x, peak, x + w * 0.08, peak - h * 0.15], { color: kit.trim, width: thin * 1.2 });
  if (kit.ridge === 4) p.line([L - w * 0.06, top - thin, R + w * 0.06, top - thin], { color: kit.trim, width: thin * 1.6 });
  // windows: the culture's shape; how many and where is this house's own
  if (kit.window && w > 3) {
    const n = 1 + Math.floor(vr() * 3);
    const wy = top + (B - top) * 0.3, ws = Math.max(0.6, w * 0.11);
    const glass = lights ? 0xffe2a0 : 0x2a241e;
    for (let i = 0; i < n; i++) {
      const wx = L + ((i + 1) * (R - L)) / (n + 1);
      if (Math.abs(wx - x) < w * 0.12 && n > 1) continue;
      switch (kit.window) {
        case 1: p.rect(wx - ws / 2, wy, ws, ws, glass); break;
        case 2: p.circle(wx, wy + ws / 2, ws / 2, glass); break;
        case 3: p.rect(wx - ws / 2, wy + ws * 0.3, ws, ws * 0.8, glass); p.circle(wx, wy + ws * 0.3, ws / 2, glass); break;
        case 4: p.rect(wx - ws * 0.35, wy, ws * 0.25, ws * 1.2, glass); p.rect(wx + ws * 0.1, wy, ws * 0.25, ws * 1.2, glass); break;
        case 5: p.rect(wx - ws, wy, ws * 2, ws * 0.7, glass); break;
        default: p.poly([wx, wy - ws * 0.2, wx + ws * 0.55, wy + ws * 0.5, wx, wy + ws * 1.1, wx - ws * 0.55, wy + ws * 0.5], glass);
      }
      // shutters for some, a flower box for others
      const t = vr();
      if (t < 0.35) p.rect(wx - ws * 1.1, wy, ws * 0.4, ws, kit.shutter), p.rect(wx + ws * 0.7, wy, ws * 0.4, ws, kit.shutter);
      else if (t < 0.55) p.rect(wx - ws * 0.7, wy + ws * 1.05, ws * 1.4, ws * 0.3, 0x5a3a24), p.circle(wx - ws * 0.3, wy + ws, ws * 0.2, [0xe05a6a, 0xf0d050, 0xc070e0, 0xf4f0e8][Math.floor(vr() * 4)]);
    }
  }
  // a hanging sign on some
  if (vr() < 0.12 && w > 3) {
    p.line([R, top + (B - top) * 0.25, R + w * 0.18, top + (B - top) * 0.25], { color: 0x3a2a1a, width: thin });
    p.rect(R + w * 0.06, top + (B - top) * 0.27, w * 0.14, w * 0.1, kit.trim);
  }
  void lineW;
}
function drawDoor(p: Pen, x: number, y: number, w: number, h: number, kit: Kit, col: number): void {
  const dw = w * 0.18, dh = h * 0.5;
  switch (kit.door) {
    case 1: p.rect(x - dw / 2, y - dh * 0.8, dw, dh * 0.8, col); p.circle(x, y - dh * 0.8, dw / 2, col); break; // arched
    case 2: p.rect(x - dw * 0.7, y - dh * 0.7, dw * 1.4, dh * 0.7, col); break; // wide
    case 3: p.rect(x - dw / 2, y - dh, dw, dh, col); p.rect(x - dw * 0.7, y - dh - h * 0.06, dw * 1.4, h * 0.06, kit.trim); break; // lintel
    case 4: p.poly([x - dw / 2, y, x - dw / 2, y - dh * 0.7, x, y - dh * 1.05, x + dw / 2, y - dh * 0.7, x + dw / 2, y], col); break; // pointed
    case 5: p.rect(x - dw / 2, y - dh, dw, dh, kit.shutter); p.circle(x + dw * 0.25, y - dh * 0.45, Math.max(0.3, dw * 0.1), 0xd6ad3a); break; // painted
    default: p.rect(x - dw / 2, y - dh, dw, dh, col);
  }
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
    drawBuilding(p, x, y, w, unit * 0.75 * kit.tall, kit, era, kit.roof, lw, variety * 16 + spots.indexOf(spots.find(([a, b]) => a === x && b === y)!) + 1);
  }
  if (capital || pop > 15000) drawTower(p, rx * 0.15, S * 0.16, unit * 1.0, unit * 1.6 * kit.tall, kit, era, capital ? realm : shade(realm, 0.8), lw);
  if (walls > 0) drawWalls(p, 0, S * 0.12, rx * 1.12, ry * 1.12, kit, era, lw);
}
