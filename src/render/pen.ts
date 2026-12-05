// A tiny drawing interface with two backends, so buildings, banners and portraits are written once and drawn
// both on the WebGL map (Pixi GraphicsContext) and on 2D canvases (inspectors, Codex thumbnails).
import type { GraphicsContext } from "pixi.js";

export interface Stroke { color: number; width: number; alpha?: number }
export interface Pen {
  poly(pts: number[], fill: number | null, stroke?: Stroke, alpha?: number): void;
  rect(x: number, y: number, w: number, h: number, fill: number | null, stroke?: Stroke, alpha?: number): void;
  circle(x: number, y: number, r: number, fill: number | null, stroke?: Stroke, alpha?: number): void;
  ellipse(x: number, y: number, rx: number, ry: number, fill: number | null, stroke?: Stroke, alpha?: number): void;
  line(pts: number[], s: Stroke): void;
}

export function pixiPen(ctx: GraphicsContext): Pen {
  const finish = (fill: number | null, stroke?: Stroke, alpha = 1) => {
    if (fill !== null) ctx.fill({ color: fill, alpha });
    if (stroke) ctx.stroke({ color: stroke.color, width: stroke.width, alpha: stroke.alpha ?? 1, join: "round", cap: "round" });
  };
  return {
    poly(pts, fill, stroke, alpha) {
      ctx.poly(pts, true);
      finish(fill, stroke, alpha);
    },
    rect(x, y, w, h, fill, stroke, alpha) {
      ctx.rect(x, y, w, h);
      finish(fill, stroke, alpha);
    },
    circle(x, y, r, fill, stroke, alpha) {
      ctx.circle(x, y, r);
      finish(fill, stroke, alpha);
    },
    ellipse(x, y, rx, ry, fill, stroke, alpha) {
      ctx.ellipse(x, y, rx, ry);
      finish(fill, stroke, alpha);
    },
    line(pts, s) {
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.stroke({ color: s.color, width: s.width, alpha: s.alpha ?? 1, cap: "round", join: "round" });
    },
  };
}

export const css = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

export function canvasPen(c: CanvasRenderingContext2D): Pen {
  const finish = (fill: number | null, stroke?: Stroke, alpha = 1) => {
    if (fill !== null) {
      c.fillStyle = css(fill, alpha);
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = css(stroke.color, stroke.alpha ?? 1);
      c.lineWidth = stroke.width;
      c.lineJoin = c.lineCap = "round";
      c.stroke();
    }
  };
  return {
    poly(pts, fill, stroke, alpha) {
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.closePath();
      finish(fill, stroke, alpha);
    },
    rect(x, y, w, h, fill, stroke, alpha) {
      c.beginPath();
      c.rect(x, y, w, h);
      finish(fill, stroke, alpha);
    },
    circle(x, y, r, fill, stroke, alpha) {
      c.beginPath();
      c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
      finish(fill, stroke, alpha);
    },
    ellipse(x, y, rx, ry, fill, stroke, alpha) {
      c.beginPath();
      c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
      finish(fill, stroke, alpha);
    },
    line(pts, s) {
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.strokeStyle = css(s.color, s.alpha ?? 1);
      c.lineWidth = s.width;
      c.lineJoin = c.lineCap = "round";
      c.stroke();
    },
  };
}

/** Deterministic small PRNG for render-side variety (mulberry32). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash2 = (a: number, b: number) => (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)) >>> 0;

export function shade(c: number, k: number): number {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}
export function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
