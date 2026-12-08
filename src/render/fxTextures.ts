// Procedural sprite textures for the animation layer (§33.7). Drawn once on 2D canvases, white or
// greyscale where they are meant to be tinted.
import { Texture } from "pixi.js";

type Draw = (c: CanvasRenderingContext2D, s: number) => void;

function make(size: number, draw: Draw): Texture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const c = cv.getContext("2d")!;
  c.translate(size / 2, size / 2);
  draw(c, size / 2);
  return Texture.from(cv);
}

const radial = (c: CanvasRenderingContext2D, r: number, stops: [number, string][]) => {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [k, col] of stops) g.addColorStop(k, col);
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
};

function star(c: CanvasRenderingContext2D, r: number, n: number, inner: number) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
}

export const GLYPHS = ["crown", "skull", "book", "swords", "egg", "anvil", "star", "scroll", "sun", "coil", "chain", "flag", "dove", "eye", "cross", "hammer", "heart", "tower", "leaf",
  "bones", "grave", "circlet", "throne", "comet", "moon", "flame", "wave", "shield", "bow", "key", "ship", "wheat", "coin", "mountain", "wing", "fang", "rune", "hand", "bell", "gate"] as const;
export type Glyph = (typeof GLYPHS)[number];
/** kin of each glyph an event may show instead (§38.8): the same meaning, drawn another way */
export const GLYPH_KIN: Record<string, Glyph[]> = {
  skull: ["bones", "grave"], crown: ["circlet", "throne"], star: ["comet", "moon"], sun: ["flame"], eye: ["rune"], book: ["key", "scroll"],
  swords: ["shield", "bow"], heart: ["hand"], flag: ["bell"], scroll: ["rune", "book"], leaf: ["wheat"], chain: ["gate"], hammer: ["mountain", "anvil"],
  dove: ["wing"], coil: ["wave", "fang"], tower: ["gate"], egg: ["wing"], anvil: ["coin", "hammer"], cross: ["bell"],
};
/** the frames a glyph sits in, and the ways its ink is laid */
export const GLYPH_FRAMES = 6, GLYPH_INKS = 4;

function framePath(c: CanvasRenderingContext2D, r: number, f: number): void {
  c.beginPath();
  switch (f) {
    case 1: c.moveTo(-r * 0.8, -r * 0.85); c.lineTo(r * 0.8, -r * 0.85); c.lineTo(r * 0.8, -r * 0.1); c.quadraticCurveTo(r * 0.7, r * 0.6, 0, r * 0.95); c.quadraticCurveTo(-r * 0.7, r * 0.6, -r * 0.8, -r * 0.1); break; // shield
    case 2: c.moveTo(0, -r * 0.97); c.lineTo(r * 0.97, 0); c.lineTo(0, r * 0.97); c.lineTo(-r * 0.97, 0); break; // lozenge
    case 3: for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; c.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); } break; // hexagon
    case 4: c.rect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56); break; // tablet
    case 5: for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, rr = k % 2 ? r * 0.82 : r * 0.95; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } break; // seal
    default: c.arc(0, 0, r * 0.9, 0, Math.PI * 2);
  }
  c.closePath();
}

/** A light ink glyph on a dark ground, legible at any zoom. */
function glyph(name: Glyph, frame = 0, ink = 0): Draw {
  return (c, r) => {
    if (frame === 0) radial(c, r, [[0, "rgba(16,14,12,0.92)"], [0.78, "rgba(16,14,12,0.85)"], [1, "rgba(16,14,12,0)"]]);
    else { framePath(c, r, frame); c.fillStyle = "rgba(16,14,12,0.9)"; c.fill(); }
    // the ink's border
    if (ink) {
      c.save();
      framePath(c, r * 0.9, frame);
      c.strokeStyle = ink === 1 ? "#f1d98a" : "#fff";
      c.lineWidth = r * (ink === 2 ? 0.04 : 0.06);
      if (ink === 3) c.setLineDash([r * 0.08, r * 0.08]);
      c.stroke();
      if (ink === 2) { framePath(c, r * 0.78, frame); c.stroke(); }
      c.restore();
    }
    c.strokeStyle = "#fff";
    c.fillStyle = "#fff";
    c.lineWidth = r * 0.1;
    c.lineJoin = c.lineCap = "round";
    const u = r * 0.5;
    c.beginPath();
    switch (name) {
      case "crown":
        c.moveTo(-u, u * 0.5); c.lineTo(-u, -u * 0.4); c.lineTo(-u * 0.5, u * 0.05); c.lineTo(0, -u * 0.7); c.lineTo(u * 0.5, u * 0.05); c.lineTo(u, -u * 0.4); c.lineTo(u, u * 0.5); c.closePath(); c.fill();
        break;
      case "skull":
        c.arc(0, -u * 0.15, u * 0.7, 0, Math.PI * 2); c.fill();
        c.fillRect(-u * 0.4, u * 0.3, u * 0.8, u * 0.45);
        c.fillStyle = "#111"; c.beginPath(); c.arc(-u * 0.28, -u * 0.15, u * 0.17, 0, 7); c.arc(u * 0.28, -u * 0.15, u * 0.17, 0, 7); c.fill();
        break;
      case "book":
        c.moveTo(0, -u * 0.5); c.quadraticCurveTo(-u * 0.5, -u * 0.8, -u, -u * 0.55); c.lineTo(-u, u * 0.6); c.quadraticCurveTo(-u * 0.5, u * 0.35, 0, u * 0.65);
        c.quadraticCurveTo(u * 0.5, u * 0.35, u, u * 0.6); c.lineTo(u, -u * 0.55); c.quadraticCurveTo(u * 0.5, -u * 0.8, 0, -u * 0.5); c.closePath(); c.stroke();
        c.beginPath(); c.moveTo(0, -u * 0.5); c.lineTo(0, u * 0.65); c.stroke();
        break;
      case "swords":
        c.moveTo(-u, -u); c.lineTo(u, u); c.moveTo(u, -u); c.lineTo(-u, u); c.stroke();
        c.beginPath(); c.moveTo(-u * 0.95, u * 0.45); c.lineTo(-u * 0.45, u * 0.95); c.moveTo(u * 0.95, u * 0.45); c.lineTo(u * 0.45, u * 0.95); c.stroke();
        break;
      case "egg":
        c.ellipse(0, u * 0.1, u * 0.62, u * 0.85, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = "#111"; c.beginPath(); c.moveTo(-u * 0.5, 0); c.lineTo(-u * 0.15, -u * 0.25); c.lineTo(u * 0.15, u * 0.05); c.lineTo(u * 0.5, -u * 0.2); c.stroke();
        break;
      case "anvil":
        c.moveTo(-u, -u * 0.35); c.lineTo(u * 0.9, -u * 0.35); c.lineTo(u * 0.5, 0); c.lineTo(u * 0.25, 0); c.lineTo(u * 0.4, u * 0.6); c.lineTo(-u * 0.4, u * 0.6); c.lineTo(-u * 0.25, 0); c.lineTo(-u * 0.55, -u * 0.05); c.closePath(); c.fill();
        break;
      case "star":
        star(c, u, 5, 0.45); c.fill();
        break;
      case "scroll":
        c.rect(-u * 0.7, -u * 0.6, u * 1.4, u * 1.2); c.stroke();
        c.beginPath(); for (let i = -1; i <= 1; i++) { c.moveTo(-u * 0.4, i * u * 0.3); c.lineTo(u * 0.4, i * u * 0.3); } c.stroke();
        break;
      case "sun":
        c.arc(0, 0, u * 0.4, 0, 7); c.fill();
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; c.moveTo(Math.cos(a) * u * 0.6, Math.sin(a) * u * 0.6); c.lineTo(Math.cos(a) * u, Math.sin(a) * u); }
        c.stroke();
        break;
      case "coil":
        c.moveTo(-u, u * 0.4); c.bezierCurveTo(-u * 0.6, -u, -u * 0.1, -u, 0, 0); c.bezierCurveTo(u * 0.1, u, u * 0.6, u, u, -u * 0.4); c.stroke();
        break;
      case "chain":
        c.ellipse(-u * 0.4, 0, u * 0.45, u * 0.28, 0, 0, 7); c.stroke(); c.beginPath(); c.ellipse(u * 0.45, u * 0.12, u * 0.45, u * 0.28, 0.4, 0, 5); c.stroke();
        break;
      case "flag":
        c.moveTo(-u * 0.6, u); c.lineTo(-u * 0.6, -u); c.stroke(); c.beginPath(); c.moveTo(-u * 0.6, -u); c.quadraticCurveTo(0, -u * 0.6, u * 0.8, -u * 0.8); c.lineTo(u * 0.8, 0); c.quadraticCurveTo(0, u * 0.2, -u * 0.6, -u * 0.1); c.fill();
        break;
      case "dove":
        c.moveTo(-u, 0); c.quadraticCurveTo(-u * 0.2, -u * 1.1, u * 0.2, -u * 0.1); c.quadraticCurveTo(u * 0.6, -u * 0.9, u, -u * 0.4); c.quadraticCurveTo(u * 0.5, u * 0.5, -u * 0.2, u * 0.4); c.closePath(); c.fill();
        break;
      case "eye":
        c.moveTo(-u, 0); c.quadraticCurveTo(0, -u * 0.9, u, 0); c.quadraticCurveTo(0, u * 0.9, -u, 0); c.stroke(); c.beginPath(); c.arc(0, 0, u * 0.3, 0, 7); c.fill();
        break;
      case "cross":
        c.moveTo(0, -u); c.lineTo(0, u); c.moveTo(-u * 0.6, -u * 0.3); c.lineTo(u * 0.6, -u * 0.3); c.stroke();
        break;
      case "hammer":
        c.fillRect(-u * 0.7, -u * 0.8, u * 1.4, u * 0.5); c.fillRect(-u * 0.12, -u * 0.3, u * 0.24, u * 1.2);
        break;
      case "heart":
        c.moveTo(0, u * 0.8); c.bezierCurveTo(-u * 1.3, -u * 0.1, -u * 0.5, -u * 1.1, 0, -u * 0.35); c.bezierCurveTo(u * 0.5, -u * 1.1, u * 1.3, -u * 0.1, 0, u * 0.8); c.fill();
        break;
      case "tower":
        c.moveTo(-u * 0.5, u); c.lineTo(-u * 0.4, -u * 0.5); c.lineTo(-u * 0.6, -u * 0.5); c.lineTo(-u * 0.6, -u); c.lineTo(u * 0.6, -u); c.lineTo(u * 0.6, -u * 0.5); c.lineTo(u * 0.4, -u * 0.5); c.lineTo(u * 0.5, u); c.closePath(); c.fill();
        break;
      case "leaf":
        c.moveTo(-u, u); c.quadraticCurveTo(-u, -u, u, -u); c.quadraticCurveTo(u, u, -u, u); c.fill();
        break;
      case "bones":
        c.moveTo(-u * 0.8, -u * 0.8); c.lineTo(u * 0.8, u * 0.8); c.moveTo(u * 0.8, -u * 0.8); c.lineTo(-u * 0.8, u * 0.8); c.stroke();
        for (const [bx, by] of [[-0.85, -0.85], [0.85, 0.85], [0.85, -0.85], [-0.85, 0.85]]) { c.beginPath(); c.arc(bx * u, by * u, u * 0.18, 0, 7); c.fill(); }
        break;
      case "grave":
        c.moveTo(-u * 0.55, u * 0.8); c.lineTo(-u * 0.55, -u * 0.3); c.arc(0, -u * 0.3, u * 0.55, Math.PI, 0); c.lineTo(u * 0.55, u * 0.8); c.closePath(); c.fill();
        c.fillRect(-u * 0.9, u * 0.75, u * 1.8, u * 0.15);
        break;
      case "circlet":
        c.ellipse(0, u * 0.1, u * 0.85, u * 0.4, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(0, -u * 0.6); c.lineTo(u * 0.2, -u * 0.3); c.lineTo(0, -u * 0.1); c.lineTo(-u * 0.2, -u * 0.3); c.fill();
        break;
      case "throne":
        c.fillRect(-u * 0.5, -u, u * 0.25, u * 1.9); c.fillRect(-u * 0.5, 0, u, u * 0.25); c.fillRect(u * 0.3, 0, u * 0.2, u * 0.9); c.fillRect(-u * 0.5, -u * 1.05, u * 0.25, u * 0.1);
        break;
      case "comet":
        c.arc(u * 0.45, -u * 0.45, u * 0.3, 0, 7); c.fill(); c.beginPath(); c.moveTo(u * 0.25, -u * 0.25); c.lineTo(-u, u); c.moveTo(u * 0.45, -u * 0.15); c.lineTo(-u * 0.5, u); c.moveTo(u * 0.15, -u * 0.45); c.lineTo(-u, u * 0.5); c.stroke();
        break;
      case "moon":
        c.arc(0, 0, u * 0.8, Math.PI * 0.3, Math.PI * 1.7); c.arc(u * 0.35, 0, u * 0.6, Math.PI * 1.55, Math.PI * 0.45, true); c.fill();
        break;
      case "flame":
        c.moveTo(0, -u); c.bezierCurveTo(u * 0.8, -u * 0.2, u * 0.7, u * 0.8, 0, u * 0.85); c.bezierCurveTo(-u * 0.7, u * 0.8, -u * 0.8, -u * 0.1, -u * 0.2, -u * 0.4); c.quadraticCurveTo(-u * 0.1, 0, 0, -u); c.fill();
        break;
      case "wave":
        for (let k = -1; k <= 1; k++) { c.moveTo(-u, k * u * 0.5); c.quadraticCurveTo(-u * 0.5, k * u * 0.5 - u * 0.4, 0, k * u * 0.5); c.quadraticCurveTo(u * 0.5, k * u * 0.5 + u * 0.4, u, k * u * 0.5); }
        c.stroke();
        break;
      case "shield":
        c.moveTo(-u * 0.75, -u * 0.8); c.lineTo(u * 0.75, -u * 0.8); c.lineTo(u * 0.75, 0); c.quadraticCurveTo(u * 0.6, u * 0.7, 0, u); c.quadraticCurveTo(-u * 0.6, u * 0.7, -u * 0.75, 0); c.closePath(); c.fill();
        break;
      case "bow":
        c.arc(-u * 0.6, 0, u * 1.1, -Math.PI * 0.35, Math.PI * 0.35); c.stroke(); c.beginPath(); c.moveTo(u * 0.4, -u * 0.95); c.lineTo(u * 0.4, u * 0.95); c.moveTo(-u, 0); c.lineTo(u * 0.9, 0); c.stroke();
        break;
      case "key":
        c.arc(-u * 0.5, 0, u * 0.35, 0, 7); c.stroke(); c.beginPath(); c.moveTo(-u * 0.15, 0); c.lineTo(u, 0); c.moveTo(u * 0.7, 0); c.lineTo(u * 0.7, u * 0.35); c.moveTo(u * 0.95, 0); c.lineTo(u * 0.95, u * 0.3); c.stroke();
        break;
      case "ship":
        c.moveTo(-u, u * 0.3); c.lineTo(u, u * 0.3); c.lineTo(u * 0.6, u * 0.8); c.lineTo(-u * 0.6, u * 0.8); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(0, -u); c.quadraticCurveTo(u * 0.8, -u * 0.3, 0, u * 0.2); c.closePath(); c.fill();
        break;
      case "wheat":
        c.moveTo(0, u); c.lineTo(0, -u); c.stroke();
        for (let k = 0; k < 4; k++) { const y = -u * 0.8 + k * u * 0.35; c.beginPath(); c.ellipse(-u * 0.2, y, u * 0.12, u * 0.22, -0.6, 0, 7); c.ellipse(u * 0.2, y, u * 0.12, u * 0.22, 0.6, 0, 7); c.fill(); }
        break;
      case "coin":
        c.arc(0, 0, u * 0.8, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, u * 0.55, 0, 7); c.fill(); c.fillStyle = "#111"; c.fillRect(-u * 0.08, -u * 0.35, u * 0.16, u * 0.7);
        break;
      case "mountain":
        c.moveTo(-u, u * 0.7); c.lineTo(-u * 0.3, -u * 0.6); c.lineTo(0, -u * 0.1); c.lineTo(u * 0.35, -u * 0.8); c.lineTo(u, u * 0.7); c.closePath(); c.fill();
        break;
      case "wing":
        c.moveTo(-u, u * 0.6); c.quadraticCurveTo(-u * 0.6, -u, u, -u * 0.9); c.lineTo(u * 0.6, -u * 0.45); c.lineTo(u * 0.85, -u * 0.35); c.lineTo(u * 0.3, 0); c.lineTo(u * 0.55, u * 0.15); c.lineTo(-u * 0.2, u * 0.4); c.closePath(); c.fill();
        break;
      case "fang":
        c.moveTo(-u * 0.6, -u * 0.8); c.quadraticCurveTo(-u * 0.1, u * 0.2, u * 0.1, u); c.quadraticCurveTo(u * 0.4, 0, u * 0.6, -u * 0.8); c.closePath(); c.fill();
        break;
      case "rune":
        c.moveTo(0, -u); c.lineTo(0, u); c.moveTo(0, -u * 0.5); c.lineTo(u * 0.6, -u); c.moveTo(0, 0); c.lineTo(-u * 0.6, -u * 0.5); c.moveTo(0, u * 0.3); c.lineTo(u * 0.6, u * 0.8); c.stroke();
        break;
      case "hand":
        c.fillRect(-u * 0.5, -u * 0.1, u * 1.0, u * 0.9);
        for (let k = 0; k < 4; k++) c.fillRect(-u * 0.5 + k * u * 0.26, -u * 0.85, u * 0.2, u * 0.8);
        c.fillRect(u * 0.5, u * 0.05, u * 0.4, u * 0.2);
        break;
      case "bell":
        c.moveTo(-u * 0.8, u * 0.55); c.quadraticCurveTo(-u * 0.55, u * 0.3, -u * 0.55, -u * 0.2); c.quadraticCurveTo(-u * 0.5, -u * 0.85, 0, -u * 0.85); c.quadraticCurveTo(u * 0.5, -u * 0.85, u * 0.55, -u * 0.2); c.quadraticCurveTo(u * 0.55, u * 0.3, u * 0.8, u * 0.55); c.closePath(); c.fill();
        c.beginPath(); c.arc(0, u * 0.75, u * 0.17, 0, 7); c.fill();
        break;
      case "gate":
        c.moveTo(-u * 0.9, u); c.lineTo(-u * 0.9, -u * 0.2); c.arc(0, -u * 0.2, u * 0.9, Math.PI, 0); c.lineTo(u * 0.9, u); c.stroke();
        c.beginPath(); for (let k = -1; k <= 1; k++) { c.moveTo(k * u * 0.4, -u * 0.6); c.lineTo(k * u * 0.4, u); } c.moveTo(-u * 0.9, u * 0.2); c.lineTo(u * 0.9, u * 0.2); c.stroke();
        break;
    }
  };
}

// ---- vehicles and banners: many builds, drawn on demand (§38.6) ---------------------------------------
export const SHIP_SLOTS = [8, 5, 5, 12, 3, 6];
export const WAGON_SLOTS = [12, 6, 4, 4, 3];
export const BANNER_SLOTS = [8, 5, 6];
const WOOD = ["#3a2a1c", "#4a3422", "#2e2620", "#5a3a24", "#3a3028", "#6a4a2e", "#2a2a2e", "#4a2a20"];
const CLOTH = ["#f2ead8", "#e9dcc0", "#d8c8a0", "#c84a3a", "#3a5a9a", "#2e6a4a", "#8a3a6a", "#d8a03a", "#5a5a5a", "#a05a2a", "#f0f0f0", "#2a3a5a"];

/** a ship of the given build: hull colour, hull shape, sail shape, sail colour, masts, fittings */
export function shipTexture(d: number[]): Texture {
  const [hullC, hull, sail, sailC, masts, extra] = d;
  return make(48, (c, r) => {
    const wood = WOOD[hullC], cloth = CLOTH[sailC];
    c.fillStyle = wood;
    c.beginPath();
    switch (hull) {
      case 1: c.moveTo(-r * 0.9, -r * 0.05); c.quadraticCurveTo(-r * 0.6, r * 0.45, 0, r * 0.45); c.quadraticCurveTo(r * 0.6, r * 0.45, r * 0.9, -r * 0.05); c.lineTo(r * 0.7, r * 0.15); c.lineTo(-r * 0.7, r * 0.15); break; // longship
      case 2: c.moveTo(-r * 0.85, r * 0.15); c.lineTo(r * 0.85, r * 0.05); c.lineTo(r * 0.6, r * 0.38); c.lineTo(-r * 0.7, r * 0.38); break; // galley
      case 3: c.moveTo(-r * 0.8, -r * 0.1); c.lineTo(r * 0.8, -r * 0.05); c.lineTo(r * 0.55, r * 0.45); c.lineTo(-r * 0.55, r * 0.45); break; // junk
      case 4: c.moveTo(-r * 0.8, -r * 0.05); c.lineTo(-r * 0.6, r * 0.1); c.lineTo(r * 0.85, r * 0.1); c.lineTo(r * 0.5, r * 0.45); c.lineTo(-r * 0.6, r * 0.45); break; // caravel with a high stern
      default: c.moveTo(-r * 0.8, r * 0.1); c.lineTo(r * 0.8, r * 0.1); c.lineTo(r * 0.5, r * 0.45); c.lineTo(-r * 0.6, r * 0.45); // cog
    }
    c.closePath(); c.fill();
    c.fillStyle = "rgba(255,255,255,0.15)"; c.fillRect(-r * 0.7, r * 0.12, r * 1.4, r * 0.06);
    const xs = masts === 0 ? [-0.05] : masts === 1 ? [-0.3, 0.25] : [-0.45, -0.05, 0.35];
    for (const [k, mx] of xs.entries()) {
      const X = mx * r, hgt = (k === Math.floor(xs.length / 2) ? 0.9 : 0.7) * r, sw = r * (0.45 - xs.length * 0.06);
      c.fillStyle = cloth;
      c.beginPath();
      switch (sail) {
        case 1: c.moveTo(X, -hgt); c.lineTo(X + sw * 1.1, r * 0.05); c.lineTo(X, r * 0.05); break; // lateen
        case 2: c.rect(X - sw * 0.5, -hgt, sw, hgt + r * 0.02); break; // junk / square
        case 3: c.moveTo(X, -hgt); c.quadraticCurveTo(X + sw * 1.2, -hgt * 0.4, X, r * 0.05); break; // bellied
        case 4: c.moveTo(X - sw * 0.5, -hgt); c.lineTo(X + sw * 0.5, -hgt); c.quadraticCurveTo(X + sw * 0.8, -hgt * 0.4, X + sw * 0.5, -r * 0.05); c.lineTo(X - sw * 0.5, -r * 0.05); break; // square rig
        default: c.moveTo(X, -hgt); c.quadraticCurveTo(X + sw * 1.1, -hgt * 0.45, X, r * 0.05);
      }
      c.closePath(); c.fill();
      if (sail === 2) { c.strokeStyle = "rgba(0,0,0,0.3)"; c.lineWidth = r * 0.03; c.beginPath(); for (let b = 1; b < 4; b++) { c.moveTo(X - sw * 0.5, -hgt + (hgt * b) / 4); c.lineTo(X + sw * 0.5, -hgt + (hgt * b) / 4); } c.stroke(); }
      if (sailC % 3 === 0 && sail !== 2) { c.fillStyle = "rgba(160,30,30,0.6)"; c.fillRect(X, -hgt * 0.55, sw * 0.6, hgt * 0.12); }
      c.strokeStyle = wood; c.lineWidth = r * 0.07; c.beginPath(); c.moveTo(X, -hgt - r * 0.05); c.lineTo(X, r * 0.12); c.stroke();
    }
    c.lineWidth = r * 0.05;
    switch (extra) {
      case 1: c.strokeStyle = wood; c.beginPath(); for (let o = -3; o <= 3; o++) { c.moveTo(o * r * 0.18, r * 0.3); c.lineTo(o * r * 0.18 - r * 0.08, r * 0.6); } c.stroke(); break; // oars
      case 2: for (let o = -3; o <= 3; o++) { c.fillStyle = CLOTH[(o + 9 + sailC) % CLOTH.length]; c.beginPath(); c.arc(o * r * 0.18, r * 0.2, r * 0.08, 0, 7); c.fill(); } break; // shields
      case 3: c.fillStyle = "#c84a3a"; c.beginPath(); c.moveTo(xs[0] * r, -r * 0.95); c.lineTo(xs[0] * r - r * 0.3, -r * 0.88); c.lineTo(xs[0] * r, -r * 0.8); c.fill(); break; // pennant
      case 4: c.fillStyle = wood; c.beginPath(); c.moveTo(r * 0.8, r * 0.1); c.quadraticCurveTo(r * 1.0, -r * 0.2, r * 0.85, -r * 0.35); c.lineTo(r * 0.75, r * 0.05); c.fill(); break; // figurehead
      case 5: c.fillStyle = "#ffd36a"; c.beginPath(); c.arc(-r * 0.7, -r * 0.05, r * 0.07, 0, 7); c.fill(); break; // stern lantern
    }
  });
}

/** a wagon of the given build: cover colour, body colour, wheels, load, draught beast */
export function wagonTexture(d: number[]): Texture {
  const [coverC, bodyC, wheel, load, beast] = d;
  return make(32, (c, r) => {
    const body = WOOD[bodyC];
    c.save(); c.translate(beast ? -r * 0.18 : 0, 0); c.scale(beast ? 0.75 : 1, beast ? 0.75 : 1);
    c.fillStyle = body; c.fillRect(-r * 0.75, -r * 0.15, r * 1.5, r * 0.35);
    switch (load) {
      case 1: c.fillStyle = "#8a6a46"; for (let k = 0; k < 3; k++) c.fillRect(-r * 0.65 + k * r * 0.45, -r * 0.5, r * 0.38, r * 0.35); break; // crates
      case 2: c.fillStyle = "#7a5232"; for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(-r * 0.45 + k * r * 0.45, -r * 0.35, r * 0.18, r * 0.22, 0, 0, 7); c.fill(); } break; // barrels
      case 3: c.strokeStyle = body; c.lineWidth = r * 0.07; c.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 0.55); c.beginPath(); for (let k = 1; k < 5; k++) { c.moveTo(-r * 0.7 + k * r * 0.28, -r * 0.7); c.lineTo(-r * 0.7 + k * r * 0.28, -r * 0.15); } c.stroke(); break; // cage
      default: c.fillStyle = CLOTH[coverC]; c.beginPath(); c.ellipse(0, -r * 0.15, r * 0.7, r * 0.45, 0, Math.PI, 0); c.fill(); // canvas cover
        c.strokeStyle = "rgba(0,0,0,0.25)"; c.lineWidth = r * 0.04; c.beginPath(); for (let k = -1; k <= 1; k++) { c.moveTo(k * r * 0.35, -r * 0.15); c.lineTo(k * r * 0.3, -r * 0.55); } c.stroke();
    }
    c.fillStyle = "#2a2018"; c.strokeStyle = "#c8b890"; c.lineWidth = r * 0.04;
    const wr = wheel === 3 ? 0.3 : 0.22;
    for (const wx of [-0.45, 0.45]) {
      c.beginPath(); c.arc(wx * r, r * 0.4, r * wr, 0, 7); c.fill();
      if (wheel === 1 || wheel === 3) { c.beginPath(); for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI; c.moveTo(wx * r - Math.cos(a) * r * wr * 0.8, r * 0.4 - Math.sin(a) * r * wr * 0.8); c.lineTo(wx * r + Math.cos(a) * r * wr * 0.8, r * 0.4 + Math.sin(a) * r * wr * 0.8); } c.stroke(); }
      if (wheel === 2) { c.fillStyle = "#6a4a2e"; c.beginPath(); c.arc(wx * r, r * 0.4, r * wr * 0.4, 0, 7); c.fill(); c.fillStyle = "#2a2018"; }
    }
    c.restore();
    if (beast) {
      // an ox or a horse in the traces
      c.fillStyle = beast === 1 ? "#6a5a4a" : "#5a3a24";
      c.beginPath(); c.ellipse(r * 0.62, r * 0.12, r * 0.28, r * 0.16, 0, 0, 7); c.fill();
      c.beginPath(); c.ellipse(r * 0.9, beast === 1 ? r * 0.08 : -r * 0.05, r * 0.11, r * 0.09, 0, 0, 7); c.fill();
      c.fillRect(r * 0.45, r * 0.2, r * 0.06, r * 0.25); c.fillRect(r * 0.72, r * 0.2, r * 0.06, r * 0.25);
      if (beast === 1) { c.strokeStyle = "#e8e0cc"; c.lineWidth = r * 0.04; c.beginPath(); c.moveTo(r * 0.86, r * 0.0); c.lineTo(r * 0.8, -r * 0.1); c.stroke(); }
    }
  });
}

/** a war banner of the given cut, finial and device, white so a realm's colour can tint it */
export function bannerTexture(d: number[]): Texture {
  const [cut, fin, dev] = d;
  return make(32, (c, r) => {
    c.fillStyle = "#fff";
    c.fillRect(-r * 0.06, -r, r * 0.12, r * 2);
    c.beginPath();
    switch (cut) {
      case 1: c.moveTo(0, -r); c.lineTo(r * 0.9, -r * 0.55); c.lineTo(0, -r * 0.1); break; // pennant
      case 2: c.rect(0, -r, r * 0.8, r * 0.8); break; // square
      case 3: c.moveTo(0, -r); c.lineTo(r * 0.75, -r); c.lineTo(r * 0.75, -r * 0.3); c.lineTo(r * 0.37, -r * 0.05); c.lineTo(0, -r * 0.3); break; // gonfalon
      case 4: c.moveTo(0, -r); c.lineTo(r * 0.95, -r * 0.85); c.lineTo(r * 0.6, -r * 0.6); c.lineTo(r * 0.95, -r * 0.45); c.lineTo(r * 0.6, -r * 0.3); c.lineTo(r * 0.95, -r * 0.15); c.lineTo(0, -r * 0.1); break; // triple tail
      case 5: c.arc(r * 0.4, -r * 0.55, r * 0.4, 0, 7); break; // disc standard
      case 6: c.moveTo(0, -r); c.quadraticCurveTo(r * 0.6, -r * 1.1, r * 0.95, -r * 0.7); c.quadraticCurveTo(r * 0.5, -r * 0.6, 0, -r * 0.55); break; // streamer
      case 7: c.rect(-r * 0.55, -r * 0.95, r * 1.1, r * 0.08); c.rect(-r * 0.45, -r * 0.87, r * 0.9, r * 0.85); break; // hanging banner
      default: c.moveTo(0, -r); c.lineTo(r * 0.9, -r * 0.75); c.lineTo(r * 0.55, -r * 0.45); c.lineTo(r * 0.9, -r * 0.15); c.lineTo(0, -r * 0.1); // swallowtail
    }
    c.closePath(); c.fill();
    // the device, in grey so it reads under the tint
    c.fillStyle = "rgba(90,90,90,0.75)";
    const cx = cut === 7 ? 0 : r * 0.38, cy = -r * 0.55;
    switch (dev) {
      case 1: c.fillRect(cx - r * 0.3, cy - r * 0.05, r * 0.6, r * 0.1); break;
      case 2: c.beginPath(); c.arc(cx, cy, r * 0.14, 0, 7); c.fill(); break;
      case 3: c.fillRect(cx - r * 0.05, cy - r * 0.25, r * 0.1, r * 0.5); c.fillRect(cx - r * 0.2, cy - r * 0.05, r * 0.4, r * 0.1); break;
      case 4: c.beginPath(); c.moveTo(cx, cy - r * 0.2); c.lineTo(cx + r * 0.17, cy + r * 0.12); c.lineTo(cx - r * 0.17, cy + r * 0.12); c.fill(); break;
      case 5: c.fillRect(cx - r * 0.3, cy - r * 0.3, r * 0.3, r * 0.3); break;
    }
    c.fillStyle = "#fff";
    switch (fin) {
      case 1: c.beginPath(); c.moveTo(0, -r * 1.15); c.lineTo(r * 0.1, -r); c.lineTo(-r * 0.1, -r); c.fill(); break;
      case 2: c.beginPath(); c.arc(0, -r * 1.02, r * 0.1, 0, 7); c.fill(); break;
      case 3: c.fillRect(-r * 0.2, -r * 1.0, r * 0.4, r * 0.06); break;
      case 4: c.beginPath(); c.arc(0, -r * 1.05, r * 0.13, Math.PI, 0); c.fill(); break;
    }
  });
}

export function buildFxTextures(): Record<string, Texture> {
  const t: Record<string, Texture> = {
    glow: make(64, (c, r) => radial(c, r, [[0, "rgba(255,255,255,1)"], [0.3, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]])),
    puff: make(64, (c, r) => {
      for (let i = 0; i < 5; i++) {
        c.save();
        c.translate(Math.cos(i * 1.3) * r * 0.25, Math.sin(i * 2.1) * r * 0.2);
        radial(c, r * 0.65, [[0, "rgba(255,255,255,0.55)"], [1, "rgba(255,255,255,0)"]]);
        c.restore();
      }
    }),
    flame: make(64, (c, r) => {
      const g = c.createRadialGradient(0, r * 0.3, 0, 0, r * 0.1, r * 0.9);
      g.addColorStop(0, "rgba(255,250,210,1)");
      g.addColorStop(0.35, "rgba(255,170,40,0.95)");
      g.addColorStop(0.75, "rgba(220,60,20,0.6)");
      g.addColorStop(1, "rgba(160,20,10,0)");
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -r * 0.95);
      c.bezierCurveTo(r * 0.55, -r * 0.3, r * 0.7, r * 0.35, 0, r * 0.8);
      c.bezierCurveTo(-r * 0.7, r * 0.35, -r * 0.55, -r * 0.3, 0, -r * 0.95);
      c.fill();
    }),
    spark: make(16, (c, r) => radial(c, r, [[0, "rgba(255,255,255,1)"], [0.4, "rgba(255,255,255,0.8)"], [1, "rgba(255,255,255,0)"]])),
    ring: make(128, (c, r) => {
      c.strokeStyle = "rgba(255,255,255,0.95)";
      c.lineWidth = r * 0.07;
      c.beginPath();
      c.arc(0, 0, r * 0.9, 0, Math.PI * 2);
      c.stroke();
    }),
    dragon: make(64, (c, r) => {
      // a silhouette facing right, wings spread; tinted by species colour
      c.fillStyle = "#fff";
      c.beginPath();
      c.moveTo(r * 0.95, -r * 0.05);
      c.lineTo(r * 0.55, -r * 0.12);
      c.quadraticCurveTo(r * 0.1, -r * 0.95, -r * 0.35, -r * 0.85);
      c.quadraticCurveTo(-r * 0.05, -r * 0.35, -r * 0.2, -r * 0.1);
      c.lineTo(-r * 0.95, r * 0.15);
      c.lineTo(-r * 0.2, r * 0.12);
      c.quadraticCurveTo(-r * 0.05, r * 0.35, -r * 0.35, r * 0.85);
      c.quadraticCurveTo(r * 0.1, r * 0.95, r * 0.55, r * 0.12);
      c.lineTo(r * 0.95, r * 0.05);
      c.closePath();
      c.fill();
    }),
    ship: make(48, (c, r) => {
      c.fillStyle = "#3a2a1c";
      c.beginPath();
      c.moveTo(-r * 0.8, r * 0.1); c.lineTo(r * 0.8, r * 0.1); c.lineTo(r * 0.5, r * 0.45); c.lineTo(-r * 0.6, r * 0.45); c.closePath(); c.fill();
      c.fillStyle = "#f2ead8";
      c.beginPath(); c.moveTo(-r * 0.05, -r * 0.85); c.quadraticCurveTo(r * 0.55, -r * 0.4, -r * 0.05, r * 0.05); c.closePath(); c.fill();
      c.strokeStyle = "#3a2a1c"; c.lineWidth = r * 0.08; c.beginPath(); c.moveTo(-r * 0.05, -r * 0.9); c.lineTo(-r * 0.05, r * 0.12); c.stroke();
    }),
    person: make(16, (c, r) => {
      c.fillStyle = "#fff";
      c.beginPath(); c.arc(0, -r * 0.55, r * 0.3, 0, 7); c.fill();
      c.beginPath(); c.moveTo(-r * 0.35, r); c.lineTo(-r * 0.25, -r * 0.2); c.lineTo(r * 0.25, -r * 0.2); c.lineTo(r * 0.35, r); c.closePath(); c.fill();
    }),
    wagon: make(24, (c, r) => {
      c.fillStyle = "#e9dcc0"; c.beginPath(); c.ellipse(0, -r * 0.15, r * 0.7, r * 0.45, 0, Math.PI, 0); c.fill();
      c.fillStyle = "#4a3422"; c.fillRect(-r * 0.75, -r * 0.15, r * 1.5, r * 0.35);
      c.beginPath(); c.arc(-r * 0.45, r * 0.4, r * 0.22, 0, 7); c.arc(r * 0.45, r * 0.4, r * 0.22, 0, 7); c.fill();
    }),
    banner: make(32, (c, r) => {
      c.fillStyle = "#fff";
      c.fillRect(-r * 0.06, -r, r * 0.12, r * 2);
      c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.9, -r * 0.75); c.lineTo(r * 0.55, -r * 0.45); c.lineTo(r * 0.9, -r * 0.15); c.lineTo(0, -r * 0.1); c.closePath(); c.fill();
    }),
    cloud: make(128, (c, r) => {
      for (let i = 0; i < 9; i++) {
        c.save();
        c.translate(Math.cos(i * 2.4) * r * 0.45, Math.sin(i * 1.7) * r * 0.18);
        radial(c, r * (0.35 + (i % 3) * 0.08), [[0, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]]);
        c.restore();
      }
    }),
    flake: make(8, (c, r) => radial(c, r, [[0, "rgba(255,255,255,0.9)"], [1, "rgba(255,255,255,0)"]])),
  };
  for (const g of GLYPHS) t[`g_${g}`] = make(64, glyph(g));
  return t;
}
/** a glyph in one of its frames and inks, drawn on demand (§38.8) */
export function glyphTexture(name: string, frame: number, ink: number): Texture {
  return make(64, glyph((GLYPHS as readonly string[]).includes(name) ? (name as Glyph) : "star", frame, ink));
}
