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

export const GLYPHS = ["crown", "skull", "book", "swords", "egg", "anvil", "star", "scroll", "sun", "coil", "chain", "flag", "dove", "eye", "cross", "hammer", "heart", "tower", "leaf"] as const;
export type Glyph = (typeof GLYPHS)[number];

/** A light ink glyph on a dark disc, legible at any zoom. */
function glyph(name: Glyph): Draw {
  return (c, r) => {
    radial(c, r, [[0, "rgba(16,14,12,0.92)"], [0.78, "rgba(16,14,12,0.85)"], [1, "rgba(16,14,12,0)"]]);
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
    }
  };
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
