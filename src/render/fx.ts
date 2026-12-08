// The animation layer (§33.7): everything that happens is shown happening. Event recipes come from
// src/data/animations.json; the ambient world (smoke, clouds, ships, caravans, dragons over their lairs,
// glinting seas, ash in the dark years) runs continuously. Cosmetic only: nothing here feeds the sim.
import { Container, Graphics, Sprite, type Texture } from "pixi.js";
import animData from "../data/animations.json";
import type { ChronicleEntry } from "../sim/state";
import { Biome, type World } from "../sim/types";
import { BANNER_SLOTS, GLYPH_FRAMES, GLYPH_INKS, GLYPH_KIN, glyphTexture, SHIP_SLOTS, WAGON_SLOTS, bannerTexture, buildFxTextures, shipTexture, wagonTexture } from "./fxTextures";
import { uniqueDigits } from "../sim/variety";

export interface FxPrim {
  p: string;
  at?: string;
  from?: string;
  to?: string;
  dur?: number;
  n?: number;
  color?: string;
  a?: string;
  b?: string;
  size?: number;
  glyph?: string;
  sprite?: string;
  delay?: number;
  dark?: boolean;
  sink?: boolean;
  back?: boolean;
  fall?: boolean;
  circle?: boolean;
  trail?: string;
  radius?: number;
  kind?: string;
  crack?: boolean;
  siege?: boolean;
}
/** One of the 10 ways an event can play (§35.7): faster or slower, denser or sparser, larger, warmer or colder, an
 * echo of its first stroke, or a framing flourish before it. A recipe may override any of them. */
interface Variant { name?: string; speed?: number; delayMul?: number; delayAdd?: number; density?: number; size?: number; hue?: number; echo?: number; frame?: string }
interface Recipe { cat: string; min?: number; fx: FxPrim[]; variants?: (Variant | null)[] }
const RECIPES = (animData as unknown as { recipes: Record<string, Recipe> }).recipes;
const VARIANTS = (animData as unknown as { variants: Variant[] }).variants ?? [{}];
interface Axes { tempo: number[]; scale: number[]; hue: number[]; density: number[]; echo: number[]; frame: (string | null)[] }
const AXES = (animData as unknown as { axes?: Axes }).axes;
/** the event's own step on every axis, layered over its mood (§38.7) */
function axesOf(e: { id: number; type: string }, v: Variant): Variant {
  if (!AXES) return v;
  let h = Math.imul(e.id ^ 0x5bd1e995, 0x27d4eb2d) ^ e.type.length * 0x9e3779b1;
  const pick = <T>(a: T[]): T => {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return a[((h >>> 0) % a.length)];
  };
  const tempo = pick(AXES.tempo), scale = pick(AXES.scale), hue = pick(AXES.hue), dens = pick(AXES.density), echo = pick(AXES.echo), frame = pick(AXES.frame);
  return {
    ...v,
    speed: (v.speed ?? 1) * tempo,
    size: (v.size ?? 1) * scale,
    hue: (v.hue ?? 0) + hue,
    density: (v.density ?? 1) * dens,
    echo: v.echo ?? (echo || undefined),
    frame: v.frame ?? frame ?? undefined,
  };
}
/** which variant an event plays: a hash of its id, so the same event always looks the same */
export function variantOf(e: { id: number; type: string }): number {
  let h = 2166136261 ^ e.id;
  for (let i = 0; i < e.type.length; i++) h = Math.imul(h ^ e.type.charCodeAt(i), 16777619);
  return ((h >>> 0) % VARIANTS.length);
}
function hueShift(c: number, deg: number): number {
  if (!deg) return c;
  const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return c;
  const s2 = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h / 6 + deg / 360 + 1) % 1;
  const q = l < 0.5 ? l * (1 + s2) : l + s2 - l * s2, p = 2 * l - q;
  const f = (t: number) => {
    t = (t + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return (Math.round(f(h + 1 / 3) * 255) << 16) | (Math.round(f(h) * 255) << 8) | Math.round(f(h - 1 / 3) * 255);
}
export const FX_CATEGORIES = ["ambient", "war", "dragons", "disasters", "society", "knowledge", "faith", "sea"] as const;

/** What the animation layer needs to know about the living world (sent from main.ts each frame). */
export interface FxWorld {
  towns: { id: number; tile: number; pop: number; faction: number; coastal: boolean; plague: boolean; era: number }[];
  volcanoes: { tile: number; n: number; heat: number; state: string; color: number }[];
  darkYears: number;
  /** global temperature anomaly (§23): snow over cold country thickens in ice ages, heat shimmers over deserts in warm ones */
  climate: number;
  realmColor: (faction: number) => number;
  faithColor: (faction: number) => number;
  capitalTile: (faction: number) => number;
  townTile: (id: number) => number;
  /** where the god's champions stand (§2.5): a golden glow rises over them */
  champions?: number[];
}

interface P {
  s: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ay: number;
  drag: number;
  life: number;
  age: number;
  a0: number;
  a1: number;
  sc0: number;
  sc1: number;
  spin: number;
  fadeIn: number;
  flicker: number;
  /** optional path (k in 0..1) → world px */
  path?: (k: number) => [number, number];
  face?: boolean;
  trail?: string;
  trailEvery?: number;
  trailT?: number;
  tint?: number;
  onEnd?: () => void;
}

interface Orbiter { s: Sprite; vol: number; k: number; r: number; speed: number; phase: number; bob: number }
interface Cloud { s: Sprite; sh: Sprite; x: number; y: number; v: number; scale: number }

const hex = (s: string) => parseInt(s.replace("#", ""), 16);

export class FxLayer {
  root = new Container();
  private under = new Container();
  tex!: Record<string, Texture>;
  private pool: Sprite[] = [];
  private ps: P[] = [];
  private pending: { at: number; run: () => void }[] = [];
  private orbiters: Orbiter[] = [];
  private clouds: Cloud[] = [];
  private shade = new Graphics();
  private world!: World;
  private S = 16;
  private widthPx = 0;
  private heightPx = 0;
  private t = 0;
  private recent = new Map<string, number>();
  private fw: FxWorld | null = null;
  private ambientT = 0;
  /** years per second actually being simulated: decides how much detail plays */
  rate = 0;
  reduced = false;
  enabled: Record<string, boolean> = Object.fromEntries(FX_CATEGORIES.map((c) => [c, true]));
  budget = 3500;
  view = { x0: 0, y0: 0, x1: 0, y1: 0, zoom: 1, camX: 0 };

  init(): void {
    this.tex = buildFxTextures();
    this.root.sortableChildren = true;
  }

  /** Separate container for things drawn under the town icons (cloud shadows). */
  get underlay(): Container {
    return this.under;
  }
  get overlayShade(): Graphics {
    return this.shade;
  }

  setWorld(world: World, S: number, widthPx: number, heightPx: number): void {
    this.world = world;
    this.S = S;
    this.widthPx = widthPx;
    this.heightPx = heightPx;
    for (const p of this.ps) this.release(p.s);
    this.ps = [];
    this.pending = [];
    for (const o of this.orbiters) o.s.destroy();
    this.orbiters = [];
    for (const c of this.clouds) {
      c.s.destroy();
      c.sh.destroy();
    }
    this.clouds = [];
    this.makeClouds();
  }

  /** the live layer shows each dragon itself (§37), so the volcano's circling sprites stand down */
  orbitersOn = false;
  /** a blow struck at the front (§37): a few sparks and dust */
  clash(x: number, y: number): void {
    if (!this.enabled.war) return;
    for (let i = 0; i < 3; i++)
      this.spawn("spark", { x: x + (Math.random() - 0.5) * this.S * 0.2, y, vx: (Math.random() - 0.5) * this.S * 1.2, vy: -this.S * (0.3 + Math.random() * 0.6), ay: this.S * 2, life: 0.45, sc0: 0.16, sc1: 0.05, a0: 1, a1: 0, tint: 0xffe0a0 });
    if (Math.random() < 0.3) this.spawn("puff", { x, y: y + this.S * 0.15, vy: -this.S * 0.15, life: 0.9, sc0: 0.12, sc1: 0.3, a0: 0.35, a1: 0, tint: 0xb8a888 });
  }

  setLiving(fw: FxWorld): void {
    this.fw = fw;
    this.syncOrbiters();
  }

  // ---- sprite pool ---------------------------------------------------------------------------------
  /** a ship, wagon or banner build, drawn on first use and kept (§38.6) */
  private vehicle(kind: "ship" | "wagon" | "banner", id: number): string {
    const slots = kind === "ship" ? SHIP_SLOTS : kind === "wagon" ? WAGON_SLOTS : BANNER_SLOTS;
    const d = uniqueDigits(id + 1, this.world?.params.seed ?? 0, kind === "ship" ? 9601 : kind === "wagon" ? 9602 : 9603, slots);
    const key = `${kind}:${d.join(".")}`;
    if (!this.tex[key]) this.tex[key] = kind === "ship" ? shipTexture(d) : kind === "wagon" ? wagonTexture(d) : bannerTexture(d);
    return key;
  }
  private acquire(tex: string): Sprite {
    const s = this.pool.pop() ?? new Sprite();
    s.texture = this.tex[tex] ?? this.tex.glow;
    s.anchor.set(0.5);
    s.visible = true;
    s.alpha = 0;
    s.rotation = 0;
    s.tint = 0xffffff;
    s.blendMode = "normal";
    this.root.addChild(s);
    return s;
  }
  private release(s: Sprite) {
    s.visible = false;
    s.removeFromParent();
    if (this.pool.length < 4000) this.pool.push(s);
    else s.destroy();
  }

  private spawn(tex: string, o: Partial<P> & { x: number; y: number }): P | null {
    if (this.ps.length >= this.budget) return null;
    const s = this.acquire(tex);
    const p: P = {
      s, vx: 0, vy: 0, ay: 0, drag: 0, life: 1, age: 0, a0: 1, a1: 0, sc0: 1, sc1: 1, spin: 0, fadeIn: 0.1, flicker: 0, ...o,
    };
    const v = this.variant;
    if (v) {
      const sp = v.speed ?? 1, sz = v.size ?? 1;
      if (sp !== 1) {
        p.life /= sp;
        p.vx *= sp;
        p.vy *= sp;
      }
      if (sz !== 1) {
        p.sc0 *= sz;
        p.sc1 *= sz;
      }
      if (v.hue && p.tint !== undefined) p.tint = hueShift(p.tint, v.hue);
    }
    if (p.tint !== undefined) s.tint = p.tint;
    this.ps.push(p);
    return p;
  }

  // ---- geometry ------------------------------------------------------------------------------------
  private xy(tile: number): [number, number] {
    const g = this.world.grid;
    return [g.cx[tile] * this.S, g.cy[tile] * this.S];
  }
  /** unwrap b's x so it lies within half a world of a's */
  private near(ax: number, bx: number): number {
    const w = this.widthPx;
    while (bx - ax > w / 2) bx -= w;
    while (ax - bx > w / 2) bx += w;
    return bx;
  }
  /** World-scale weather across the whole view: snow in an ice age, heat shimmer in a warm one (§23). */
  private weather(q: FxPrim, k: number): void {
    const v = this.view, S = this.S;
    const dur = q.dur ?? 6;
    const snow = (q.kind ?? "snow") === "snow";
    const count = Math.round(dur * (snow ? 40 : 14) * Math.max(0.35, k));
    for (let i = 0; i < count; i++) {
      this.pending.push({ at: this.t + Math.random() * dur, run: () => {
        const x = v.x0 + Math.random() * (v.x1 - v.x0);
        const y = v.y0 + Math.random() * (v.y1 - v.y0);
        if (snow) this.spawn("flake", { x, y: y - S, vx: S * (0.2 + Math.random() * 0.3), vy: S * (0.6 + Math.random() * 0.4), life: 3.5, sc0: 0.9, sc1: 0.9, a0: 0.85, a1: 0, tint: 0xeef6ff, fadeIn: 0.3 });
        else this.spawn("glow", { x, y, vy: -S * 0.25, life: 3, sc0: 0.6, sc1: 1.6, a0: 0.22, a1: 0, tint: q.color ? hex(q.color) : 0xffb060, fadeIn: 0.5 });
      } });
    }
  }

  private onScreen(x: number, y: number, pad = 60): boolean {
    const v = this.view;
    const xx = this.near(v.camX, x);
    return xx > v.x0 - pad && xx < v.x1 + pad && y > v.y0 - pad && y < v.y1 + pad;
  }

  // ---- events --------------------------------------------------------------------------------------
  /** Play the animation for a chronicle entry. */
  play(e: ChronicleEntry): void {
    const r = RECIPES[e.type];
    if (!r || !this.fw || !this.world) return;
    if (!this.enabled[r.cat]) return;
    // speed-aware detail: at high speed only the more important events animate
    const minImp = this.rate <= 8 ? 1 : this.rate <= 30 ? 2 : this.rate <= 120 ? 3 : 4;
    if (e.imp < Math.min(minImp, r.min ?? 99) && e.imp < minImp) return;
    const tile = this.placeTile(e, "tile");
    // merge repeats: the same kind of event at the same place within a moment intensifies, not stacks
    const key = `${e.type}:${tile}`;
    const last = this.recent.get(key) ?? -1;
    if (this.t - last < 1.2) return;
    this.recent.set(key, this.t);
    if (this.recent.size > 400) this.recent.clear();
    if (tile >= 0 && !this.onScreen(...this.xy(tile), 300) && e.imp < 5) return;
    // zoomed out, a whole world of events plays at once: show fewer, larger strokes
    const scale = (this.reduced ? 0.35 : 1) * Math.max(0.3, Math.min(1, this.view.zoom));
    // one of 10 variants (§35.7); reduced motion keeps the plain one
    const vi = this.reduced ? 0 : variantOf(e);
    const base: Variant = { ...VARIANTS[vi], ...(r.variants?.[vi] ?? {}) };
    const v: Variant = this.reduced ? base : axesOf(e, base);
    const fx = [...r.fx];
    if (v.frame) fx.unshift({ p: v.frame, at: r.fx[0]?.at ?? "tile", color: r.fx.find((x) => x.color)?.color, size: 3, n: 12 });
    if (v.echo && r.fx[0]) fx.push({ ...r.fx[0], delay: (r.fx[0].delay ?? 0) + v.echo });
    for (const [i, prim] of fx.entries()) {
      const run = () => {
        this.variant = v;
        try {
          this.prim(prim, e, scale * (v.density ?? 1));
        } finally {
          this.variant = null;
        }
      };
      const shifted = v.frame && i > 0 ? (v.delayAdd ?? 0.35) : 0;
      const delay = (prim.delay ?? 0) * (v.delayMul ?? 1) + shifted;
      if (delay > 0) this.pending.push({ at: this.t + delay, run });
      else run();
    }
  }
  /** the variant of the event being drawn (read by spawn) */
  private variant: Variant | null = null;

  private placeTile(e: ChronicleEntry, place: string | undefined): number {
    const fw = this.fw!;
    switch (place ?? "tile") {
      case "tile":
        return e.tile >= 0 ? e.tile : e.settlements?.length ? fw.townTile(e.settlements[0]) : e.factions?.length ? fw.capitalTile(e.factions[0]) : -1;
      case "town0":
        return e.settlements?.length ? fw.townTile(e.settlements[0]) : e.tile;
      case "town1":
        return e.settlements && e.settlements.length > 1 ? fw.townTile(e.settlements[1]) : e.tile;
      case "capital0":
        return e.factions?.length ? fw.capitalTile(e.factions[0]) : e.tile;
      case "capital1":
        return e.factions && e.factions.length > 1 ? fw.capitalTile(e.factions[1]) : e.tile;
      case "volcano": {
        if (e.volcanoes?.length) return this.world.volcanoes[e.volcanoes[0]].tile;
        const t = e.tile;
        if (t < 0) return -1;
        let best = -1;
        let bd = Infinity;
        for (const v of this.world.volcanoes) {
          if (v.state === "EXTINCT") continue;
          const d = this.world.grid.distance(t, v.tile);
          if (d < bd) {
            bd = d;
            best = v.tile;
          }
        }
        return best;
      }
      case "sea": {
        const t = e.tile;
        for (const n of this.world.grid.within(t, 4)) if (!this.world.tiles.land[n] && this.world.grid.distance(t, n) >= 3) return n;
        return t;
      }
    }
    return e.tile;
  }

  private color(c: string | undefined, e: ChronicleEntry, fallback = 0xffffff): number {
    if (!c) return fallback;
    if (c.startsWith("#")) return hex(c);
    const fw = this.fw!;
    const f = e.factions ?? [];
    if (c === "realm0") return f[0] !== undefined ? fw.realmColor(f[0]) : fallback;
    if (c === "realm1") return f[1] !== undefined ? fw.realmColor(f[1]) : f[0] !== undefined ? fw.realmColor(f[0]) : fallback;
    if (c === "faith0") return f[0] !== undefined ? fw.faithColor(f[0]) : 0xf1c75b;
    if (c === "faith1") return f[1] !== undefined ? fw.faithColor(f[1]) : 0xf1c75b;
    return fallback;
  }

  private prim(q: FxPrim, e: ChronicleEntry, k: number): void {
    const S = this.S;
    if (q.p === "weather") return this.weather(q, k);
    const tile = this.placeTile(e, q.at ?? "tile");
    if (tile < 0) return;
    const [x, y] = this.xy(tile);
    const col = this.color(q.color, e);
    const n = (m: number) => Math.max(1, Math.round(m * k));
    switch (q.p) {
      case "fire": {
        const dur = q.dur ?? 3;
        for (let i = 0; i < n((q.n ?? 4) * dur * 1.6); i++) {
          const d = Math.random() * dur;
          this.pending.push({ at: this.t + d, run: () => {
            const ox = (Math.random() - 0.5) * S * 1.1, oy = (Math.random() - 0.5) * S * 0.7;
            this.spawn("flame", { x: x + ox, y: y + oy, vy: -S * (0.4 + Math.random() * 0.4), life: 0.6 + Math.random() * 0.5, sc0: 0.18 + Math.random() * 0.1, sc1: 0.05, a0: 0.95, a1: 0, flicker: 1, fadeIn: 0.05 });
            if (Math.random() < 0.5) this.spawn("puff", { x: x + ox, y: y + oy - S * 0.3, vy: -S * 0.5, vx: S * 0.15, life: 2 + Math.random(), sc0: 0.15, sc1: 0.55, a0: 0.5, a1: 0, tint: 0x2a2522, fadeIn: 0.2 });
            if (Math.random() < 0.4) this.spawn("spark", { x: x + ox, y: y + oy, vx: (Math.random() - 0.5) * S, vy: -S * (1 + Math.random()), ay: S * 1.2, life: 0.8, sc0: 0.35, sc1: 0.1, tint: 0xffb347 });
          } });
        }
        this.spawn("glow", { x, y, life: dur, sc0: 0.9, sc1: 0.6, a0: 0.55, a1: 0, tint: 0xff6a1a, flicker: 0.5 });
        break;
      }
      case "smoke": {
        const dur = q.dur ?? 3;
        for (let i = 0; i < n(dur * 5); i++) {
          this.pending.push({ at: this.t + Math.random() * dur, run: () => {
            this.spawn("puff", { x: x + (Math.random() - 0.5) * S * 0.6, y: y - S * 0.2, vy: -S * 0.45, vx: S * 0.22, life: 3 + Math.random() * 2, sc0: 0.2, sc1: 0.9, a0: q.dark ? 0.55 : 0.35, a1: 0, tint: q.dark ? 0x1d1a18 : 0x8a8580, fadeIn: 0.25 });
          } });
        }
        break;
      }
      case "ring": {
        const p = this.spawn("ring", { x, y, life: 1.8, sc0: 0.05, sc1: ((q.size ?? 2) * S) / 64, a0: 0.9, a1: 0, tint: col, fadeIn: 0.05 });
        if (p && q.crack) {
          // a second ring tearing away to one side: a split
          this.spawn("ring", { x, y, vx: S * 0.9, life: 1.8, sc0: 0.05, sc1: ((q.size ?? 2) * S * 0.8) / 64, a0: 0.8, a1: 0, tint: 0xffffff, fadeIn: 0.05 });
        }
        break;
      }
      case "shockwave": {
        for (let i = 0; i < 3; i++) this.pending.push({ at: this.t + i * 0.35, run: () => this.spawn("ring", { x, y, life: 3.2, sc0: 0.1, sc1: (S * 14) / 64, a0: 0.9, a1: 0, tint: col, fadeIn: 0.02 }) });
        this.spawn("glow", { x, y, life: 2.5, sc0: 1, sc1: 6, a0: 0.9, a1: 0, tint: 0xfff1d0, fadeIn: 0.02 });
        break;
      }
      case "flare":
        this.spawn("glow", { x, y, life: 1.6, sc0: 0.3, sc1: 2.2, a0: 0.95, a1: 0, tint: col, fadeIn: 0.05 });
        break;
      case "glyph": {
        // the event's own glyph: the named one or one of its kin, in a frame and ink of its own
        const base = q.glyph ?? "star", kin = [base, ...(GLYPH_KIN[base] ?? [])];
        let gh = Math.imul(e.id ^ 0x7f4a7c15, 0x9e3779b1);
        const roll = (m: number) => ((gh = Math.imul(gh ^ (gh >>> 13), 0x85ebca6b)) >>> 0) % m;
        const name = kin[roll(kin.length)], frame = roll(GLYPH_FRAMES), ink = roll(GLYPH_INKS);
        const gkey = `g_${name}_${frame}_${ink}`;
        if (!this.tex[gkey]) this.tex[gkey] = glyphTexture(name, frame, ink);
        const s = this.spawn(gkey, { x, y: y - S * 0.6, vy: -S * 0.35, life: 3.2, sc0: 0.2, sc1: 0.26, a0: 1, a1: 0, fadeIn: 0.12, tint: col });
        if (s) s.s.zIndex = 10;
        break;
      }
      case "sparkle":
        for (let i = 0; i < n(q.n ?? 10); i++) {
          const a = Math.random() * Math.PI * 2, sp = S * (0.5 + Math.random() * 1.2);
          this.spawn("spark", { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - S * 0.4, drag: 1.8, life: 1 + Math.random() * 0.8, sc0: 0.5, sc1: 0.1, tint: col, flicker: 0.6 });
        }
        break;
      case "flee":
        // reaction: townsfolk run from the town, and (if back) come home once it is over
        for (let i = 0; i < n(q.n ?? 10); i++) {
          const a = Math.random() * Math.PI * 2, d = S * (1.2 + Math.random() * 1.3);
          const tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d;
          const p = this.spawn("person", { x, y, life: q.back ? 5 : 2.6, sc0: 0.42, sc1: 0.42, a0: 1, a1: q.back ? 1 : 0, tint: 0xf2ead8, fadeIn: 0.05,
            path: q.back ? (k) => {
              const m = k < 0.4 ? k / 0.4 : k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
              const ease = m * m * (3 - 2 * m);
              return [x + (tx - x) * ease, y + (ty - y) * ease + Math.abs(Math.sin(k * 40)) * -S * 0.05];
            } : (k) => [x + (tx - x) * Math.sqrt(k), y + (ty - y) * Math.sqrt(k) + Math.abs(Math.sin(k * 30)) * -S * 0.05] });
          if (p && q.back) p.a1 = 0.0;
        }
        break;
      case "crowd": {
        // reaction: people gather; they cheer (jump), mourn (bow and darken), kneel (sink) or riot (mill about)
        const kind = q.kind ?? "cheer";
        for (let i = 0; i < n(q.n ?? 10); i++) {
          const a = (i / (q.n ?? 10)) * Math.PI * 2 + Math.random() * 0.4;
          const d = S * (0.55 + Math.random() * 0.35);
          const sx = x + Math.cos(a) * S * 1.6, sy = y + Math.sin(a) * S * 1.6;
          const ex = x + Math.cos(a) * d, ey = y + Math.sin(a) * d;
          const ph = Math.random() * 6;
          this.spawn("person", { x: sx, y: sy, life: 4.2, sc0: 0.42, sc1: kind === "kneel" ? 0.3 : 0.42, a0: 1, a1: 0, tint: kind === "mourn" ? 0x6b6660 : col, fadeIn: 0.1,
            path: (k) => {
              const m = Math.min(1, k / 0.35);
              const px = sx + (ex - sx) * m, py = sy + (ey - sy) * m;
              const hop = kind === "cheer" && k > 0.35 ? -Math.abs(Math.sin(k * 26 + ph)) * S * 0.18
                : kind === "riot" ? Math.sin(k * 30 + ph) * S * 0.12 : 0;
              return [px + (kind === "riot" ? Math.cos(k * 17 + ph) * S * 0.15 : 0), py + hop];
            } });
        }
        break;
      }
      case "column": {
        const from = this.placeTile(e, q.from ?? "town0"), to = this.placeTile(e, q.to ?? "tile");
        if (from < 0 || to < 0) break;
        const [fx, fy] = this.xy(from);
        let [tx, ty] = this.xy(to);
        tx = this.near(fx, tx);
        if (from === to) {
          tx = fx + S * 2;
          ty = fy + S;
        }
        const dur = 2.4 + Math.hypot(tx - fx, ty - fy) / (S * 6);
        for (let i = 0; i < n(q.n ?? 10); i++) {
          const off = (Math.random() - 0.5) * S * 0.25;
          this.pending.push({ at: this.t + i * 0.12, run: () => this.spawn(i % 4 === 0 ? this.vehicle("wagon", (from * 31 + i) % 4096) : "person", { x: fx, y: fy, life: dur, sc0: i % 4 === 0 ? 0.42 : 0.38, sc1: 0.38, a0: 1, a1: 1, tint: i % 4 === 0 ? 0xffffff : 0xe9dcc0, fadeIn: 0.1,
            path: (k) => [fx + (tx - fx) * k + off, fy + (ty - fy) * k + off + Math.sin(k * 50) * S * 0.02], onEnd: undefined }) });
        }
        break;
      }
      case "mover": {
        const from = this.placeTile(e, q.from ?? "tile"), to = this.placeTile(e, q.to ?? "tile");
        if (from < 0 || to < 0) break;
        const [fx, fy] = this.xy(from);
        let [tx, ty] = this.xy(to);
        tx = this.near(fx, tx);
        const sprite = q.sprite ?? "dragon";
        const count = n(q.n ?? 1);
        const dur = q.dur ?? 2;
        for (let i = 0; i < count; i++) {
          const jx = (Math.random() - 0.5) * S * 0.8 * (count > 1 ? 1 : 0), jy = (Math.random() - 0.5) * S * 0.8 * (count > 1 ? 1 : 0);
          const ph = Math.random() * 6;
          let path: (k: number) => [number, number];
          if (q.circle) path = (k) => [fx + Math.cos(k * 9 + ph) * S * (1 + i * 0.25), fy - S * 0.8 + Math.sin(k * 9 + ph) * S * 0.6];
          else if (q.fall) path = (k) => [fx + k * S * 1.2, fy - S * 1.5 + k * k * S * 1.8];
          else if (q.back) path = (k) => {
            const m = k < 0.5 ? k * 2 : 2 - k * 2;
            return [fx + (tx - fx) * m, fy + (ty - fy) * m];
          };
          else path = (k) => {
            // a gentle arc in the air (dragons), straight on water (ships)
            const lift = sprite === "dragon" ? -Math.sin(k * Math.PI) * S * 1.2 : 0;
            return [fx + jx + (tx - fx) * k, fy + jy + (ty - fy) * k + lift];
          };
          const scale = sprite === "dragon" ? 0.26 : sprite === "ship" ? 0.36 : 0.4;
          this.pending.push({ at: this.t + i * 0.18, run: () => {
            const p = this.spawn(sprite === "ship" || sprite === "wagon" ? this.vehicle(sprite, (from * 13 + i) % 4096) : sprite, { x: fx, y: fy, life: dur * (q.back ? 2 : 1), sc0: scale, sc1: q.sink ? scale * 0.3 : scale, a0: 1, a1: q.sink || q.fall ? 0 : 0.9,
              tint: sprite === "ship" || sprite === "wagon" ? 0xffffff : this.color(q.color, e, 0xffb36b), fadeIn: 0.1, path, face: sprite !== "person",
              trail: q.trail, trailEvery: 0.05, trailT: 0 });
            if (p && sprite === "dragon") p.s.zIndex = 5;
          } });
        }
        break;
      }
      case "clash": {
        // two banners close on each other; dust, sparks and (for sieges) engine fire
        const ca = this.color(q.a ?? "realm0", e, 0xd04040), cb = this.color(q.b ?? "realm1", e, 0x4060d0);
        for (const side of [-1, 1]) {
          for (let i = 0; i < n(3); i++) {
            const oy = (i - 1) * S * 0.35;
            this.spawn(this.vehicle("banner", (side < 0 ? ca : cb) % 997), { x: x + side * S * 1.6, y: y + oy, life: 3, sc0: 0.35, sc1: 0.35, a0: 1, a1: 0, tint: side < 0 ? ca : cb, fadeIn: 0.1,
              path: (k) => [x + side * S * (1.6 - Math.min(1, k * 2.2) * 1.25) + Math.sin(k * 40 + i) * S * 0.04, y + oy] });
          }
        }
        for (let i = 0; i < n(18); i++) {
          this.pending.push({ at: this.t + 0.6 + Math.random() * 2, run: () => {
            this.spawn("puff", { x: x + (Math.random() - 0.5) * S, y: y + (Math.random() - 0.5) * S * 0.6, vy: -S * 0.2, vx: (Math.random() - 0.5) * S * 0.4, life: 1.5, sc0: 0.15, sc1: 0.45, a0: 0.45, a1: 0, tint: 0xb9a888 });
            if (Math.random() < 0.6) this.spawn("spark", { x: x + (Math.random() - 0.5) * S * 0.5, y: y + (Math.random() - 0.5) * S * 0.5, life: 0.25, sc0: 0.5, sc1: 0.2, tint: 0xffffff });
            if (q.siege && Math.random() < 0.3) this.spawn("glow", { x: x + (Math.random() - 0.5) * S * 2, y: y - S * 0.2, life: 0.4, sc0: 0.3, sc1: 0.6, a0: 0.9, a1: 0, tint: 0xffa040 });
          } });
        }
        break;
      }
      case "lava": {
        const dur = q.dur ?? 4;
        this.spawn("glow", { x, y, life: dur, sc0: 1.2, sc1: 0.8, a0: 0.9, a1: 0, tint: 0xff4a10, flicker: 0.4 });
        for (let i = 0; i < n(dur * 22); i++) {
          this.pending.push({ at: this.t + Math.random() * dur, run: () => {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
            const sp = S * (1.5 + Math.random() * 2.5);
            this.spawn("spark", { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: S * 4, life: 1.2, sc0: 0.7, sc1: 0.3, tint: Math.random() < 0.5 ? 0xff5a1a : 0xffc04a });
          } });
        }
        break;
      }
      case "ash": {
        const dur = q.dur ?? 6, R = (q.radius ?? 3) * S;
        for (let i = 0; i < n(dur * 10 * Math.max(1, (q.radius ?? 3) / 3)); i++) {
          this.pending.push({ at: this.t + Math.random() * dur, run: () => {
            const a = Math.random() * Math.PI * 2;
            const sp = R / 4;
            this.spawn("puff", { x, y: y - S * 0.5, vx: Math.cos(a) * sp + S * 0.3, vy: Math.sin(a) * sp * 0.6 - S * 0.2, drag: 0.2, life: 4, sc0: 0.3, sc1: 1.6 + R / (S * 4), a0: 0.45, a1: 0, tint: 0x5b5652, fadeIn: 0.3 });
          } });
        }
        break;
      }
      case "miasma": {
        const dur = q.dur ?? 5;
        for (let i = 0; i < n(dur * 4); i++) {
          this.pending.push({ at: this.t + Math.random() * dur, run: () => this.spawn("puff", { x: x + (Math.random() - 0.5) * S * 1.4, y: y + (Math.random() - 0.5) * S, vx: S * 0.1, vy: -S * 0.08, life: 3, sc0: 0.3, sc1: 0.8, a0: 0.4, a1: 0, tint: 0x7c9a3a, fadeIn: 0.3 }) });
        }
        break;
      }
    }
  }

  /** A Burning Flight: a swarm of dragons along the flight path (§6.4). */
  flight(tiles: number[], dragons: number, color: number): void {
    if (!this.enabled.dragons || !tiles.length || !this.world) return;
    const pts = tiles.map((t) => this.xy(t));
    if (!pts.some(([x, y]) => this.onScreen(x, y, 150))) return;
    for (let i = 1; i < pts.length; i++) pts[i][0] = this.near(pts[i - 1][0], pts[i][0]);
    const n = Math.max(2, Math.min(this.reduced ? 3 : 10, Math.round((dragons / 2) * Math.max(0.3, Math.min(1, this.view.zoom)))));
    const dur = Math.min(9, 2.5 + pts.length * 0.12);
    const at = (k: number): [number, number] => {
      const f = k * (pts.length - 1);
      const i = Math.min(pts.length - 2, Math.floor(f));
      const u = f - i;
      if (pts.length < 2) return pts[0];
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u];
    };
    for (let j = 0; j < n; j++) {
      const ox = (Math.random() - 0.5) * this.S * 0.9, oy = (Math.random() - 0.5) * this.S * 0.9;
      this.pending.push({ at: this.t + j * 0.1, run: () => {
        const p = this.spawn("dragon", { x: pts[0][0], y: pts[0][1], life: dur, sc0: 0.22, sc1: 0.22, a0: 1, a1: 1, tint: color, fadeIn: 0.15, face: true, trail: j % 3 === 0 ? "flame" : undefined, trailEvery: 0.08, trailT: 0,
          path: (k) => {
            const [x, y] = at(k);
            return [x + ox + Math.sin(k * 30 + j) * this.S * 0.15, y + oy - this.S * 0.5];
          } });
        if (p) p.s.zIndex = 5;
      } });
    }
  }

  // ---- ambient world -------------------------------------------------------------------------------
  private makeClouds(): void {
    const n = Math.round((this.widthPx * this.heightPx) / (this.S * this.S * 260));
    for (let i = 0; i < n; i++) {
      const sh = new Sprite(this.tex.cloud);
      sh.anchor.set(0.5);
      sh.tint = 0x000000;
      sh.alpha = 0.07;
      const s = new Sprite(this.tex.cloud);
      s.anchor.set(0.5);
      s.alpha = 0.16;
      const scale = (this.S * (2.5 + Math.random() * 3.5)) / 64;
      s.scale.set(scale * 1.6, scale);
      sh.scale.set(scale * 1.6, scale);
      this.under.addChild(sh);
      this.root.addChild(s);
      this.clouds.push({ s, sh, x: Math.random() * this.widthPx, y: Math.random() * this.heightPx, v: this.S * (0.15 + Math.random() * 0.2), scale });
    }
  }

  private syncOrbiters(): void {
    if (!this.fw || !this.world) return;
    const want = new Map<number, number>();
    this.fw.volcanoes.forEach((v, id) => {
      if (this.orbitersOn && v.n > 0 && v.state !== "EXTINCT") want.set(id, Math.min(3, v.n));
    });
    const keep: Orbiter[] = [];
    const have = new Map<number, number>();
    for (const o of this.orbiters) {
      const w = want.get(o.vol) ?? 0;
      const h = have.get(o.vol) ?? 0;
      if (h < w) {
        keep.push(o);
        have.set(o.vol, h + 1);
      } else o.s.destroy();
    }
    for (const [vol, w] of want) {
      for (let k = have.get(vol) ?? 0; k < w; k++) {
        const s = new Sprite(this.tex.dragon);
        s.anchor.set(0.5);
        s.tint = this.fw.volcanoes[vol].color;
        s.zIndex = 4;
        this.root.addChild(s);
        keep.push({ s, vol, k, r: this.S * (0.9 + Math.random() * 0.9), speed: 0.35 + Math.random() * 0.4, phase: Math.random() * 6.28, bob: Math.random() * 6 });
      }
    }
    this.orbiters = keep;
  }

  private ambient(dt: number): void {
    const fw = this.fw;
    if (!fw || !this.enabled.ambient) return;
    this.ambientT += dt;
    const S = this.S;
    const z = this.view.zoom;
    const detail = this.reduced ? 0.25 : 1;
    // the god's champions shine, so the player can find them on the map
    for (const tile of fw.champions ?? []) {
      const [x, y] = this.xy(tile);
      if (!this.onScreen(x, y) || Math.random() > 3 * dt * detail) continue;
      this.spawn("spark", { x: x + (Math.random() - 0.5) * S * 0.5, y: y - S * 0.2, vy: -S * 0.5, life: 1.6, sc0: 0.35, sc1: 0.1, a0: 0.95, a1: 0, tint: 0xffe28a, fadeIn: 0.2, flicker: 0.6 });
    }
    // hearth and forge smoke from towns on screen
    for (const t of fw.towns) {
      const [x, y] = this.xy(t.tile);
      if (!this.onScreen(x, y)) continue;
      const rate = (0.15 + Math.log10(Math.max(10, t.pop)) * 0.25) * detail * (z > 0.8 ? 1 : 0.4);
      if (Math.random() < rate * dt) {
        const industrial = t.era >= 5;
        this.spawn("puff", { x: x + (Math.random() - 0.5) * S * 0.4, y: y - S * 0.25, vx: S * 0.18, vy: -S * 0.3, life: 3 + Math.random() * 2, sc0: 0.08, sc1: industrial ? 0.5 : 0.32, a0: industrial ? 0.4 : 0.22, a1: 0, tint: industrial ? 0x3b3836 : 0xc9c3ba, fadeIn: 0.3 });
      }
      if (t.plague && Math.random() < 0.8 * dt * detail) this.spawn("puff", { x: x + (Math.random() - 0.5) * S, y, vy: -S * 0.08, life: 3, sc0: 0.25, sc1: 0.6, a0: 0.3, a1: 0, tint: 0x7c9a3a, fadeIn: 0.3 });
    }
    // volcanoes: smoke and glowing sparks when hot
    for (const v of fw.volcanoes) {
      if (v.state === "EXTINCT") continue;
      const [x, y] = this.xy(v.tile);
      if (!this.onScreen(x, y)) continue;
      const hot = v.state === "ERUPTING" ? 1 : v.heat;
      if (Math.random() < (0.2 + hot * 2) * dt * detail) this.spawn("puff", { x, y: y - S * 0.3, vx: S * 0.25, vy: -S * 0.5, life: 4, sc0: 0.15, sc1: 0.7 + hot, a0: 0.3 + hot * 0.2, a1: 0, tint: hot > 0.6 ? 0x3a3330 : 0x8d8781, fadeIn: 0.3 });
      if (hot > 0.5 && Math.random() < hot * 6 * dt * detail) this.spawn("spark", { x, y: y - S * 0.2, vx: (Math.random() - 0.5) * S, vy: -S * (1 + Math.random() * 2), ay: S * 3, life: 0.9, sc0: 0.45, sc1: 0.2, tint: 0xff7a2a });
    }
    // ships between ports of one realm, caravans between neighbouring towns
    if (Math.random() < 0.8 * dt * detail && fw.towns.length > 1) {
      const a = fw.towns[Math.floor(Math.random() * fw.towns.length)];
      const [ax, ay] = this.xy(a.tile);
      if (this.onScreen(ax, ay, 200)) {
        const mates = fw.towns.filter((b) => b !== a && b.faction === a.faction && this.world.grid.distance(a.tile, b.tile) <= (a.coastal ? 14 : 6));
        const b = mates[Math.floor(Math.random() * mates.length)];
        if (b) {
          const sea = a.coastal && b.coastal && this.world.grid.distance(a.tile, b.tile) > 3;
          let [bx, by] = this.xy(b.tile);
          bx = this.near(ax, bx);
          const off = sea ? this.seaOffset(a.tile) : [0, 0];
          const dur = Math.hypot(bx - ax, by - ay) / (S * (sea ? 1.6 : 0.9));
          // each realm sails and drives its own builds: eight ships and eight wagons a realm
          this.spawn(this.vehicle(sea ? "ship" : "wagon", a.faction * 8 + Math.floor(Math.random() * 8)), { x: ax, y: ay, life: Math.max(2, dur), sc0: sea ? 0.42 : 0.36, sc1: sea ? 0.42 : 0.36, a0: 1, a1: 1, fadeIn: 0.1, face: sea,
            trail: sea ? "wake" : undefined, trailEvery: 0.25, trailT: 0,
            path: (k) => {
              const bow = sea ? Math.sin(k * Math.PI) : 0;
              return [ax + (bx - ax) * k + off[0] * bow, ay + (by - ay) * k + off[1] * bow];
            } });
        }
      }
    }
    // glints on the sea, and ash falling in the dark years
    if (z > 0.7) {
      for (let i = 0; i < 6 * dt * 10 * detail; i++) {
        const x = this.view.x0 + Math.random() * (this.view.x1 - this.view.x0);
        const y = this.view.y0 + Math.random() * (this.view.y1 - this.view.y0);
        const tile = this.world.grid.fromPoint(x / S, y / S);
        if (tile >= 0 && !this.world.tiles.land[tile]) this.spawn("spark", { x, y, life: 0.9, sc0: 0.25, sc1: 0.05, a0: 0.5, a1: 0, tint: 0xd8f0ff, fadeIn: 0.4 });
      }
    }
    // weather over the land: snow over tundra and peaks, heat shimmer over deserts, both following the climate
    const wx = this.world;
    if (wx) {
      const cold = 1 + Math.max(0, -fw.climate) * 60, warm = 1 + Math.max(0, fw.climate) * 60;
      for (let i = 0; i < 14 * dt * detail * Math.max(cold, warm); i++) {
        const x = this.view.x0 + Math.random() * (this.view.x1 - this.view.x0);
        const y = this.view.y0 + Math.random() * (this.view.y1 - this.view.y0);
        const t = wx.grid.fromPoint(x / S, y / S);
        if (t < 0 || !wx.tiles.land[t]) continue;
        const b = wx.tiles.biome[t];
        if ((b === Biome.TUNDRA || b === Biome.HIGH_MOUNTAINS) && Math.random() < cold / (cold + warm) * 1.4) {
          this.spawn("flake", { x, y, vx: S * 0.15, vy: S * 0.35, life: 3, sc0: 0.5 / z, sc1: 0.5 / z, a0: 0.8, a1: 0, tint: 0xf4f8ff, fadeIn: 0.3 });
        } else if (b === Biome.DESERT && Math.random() < warm / (cold + warm) * 1.4) {
          this.spawn("glow", { x, y, vy: -S * 0.2, life: 2.4, sc0: 0.3, sc1: 0.9, a0: 0.18, a1: 0, tint: 0xffc070, fadeIn: 0.5 });
        }
      }
    }
    if (fw.darkYears > 0) {
      for (let i = 0; i < 40 * dt * detail; i++) {
        const x = this.view.x0 + Math.random() * (this.view.x1 - this.view.x0);
        const y = this.view.y0 + Math.random() * (this.view.y1 - this.view.y0) * 0.3;
        this.spawn("flake", { x, y, vx: S * 0.3, vy: S * 0.6, life: 6, sc0: 0.6 / z, sc1: 0.6 / z, a0: 0.55, a1: 0, tint: 0x9a948c, fadeIn: 0.2 });
      }
    }
  }

  /** a bulge out to sea for a coastal route (so ships keep off the land, mostly) */
  private seaOffset(tile: number): [number, number] {
    const g = this.world.grid;
    let sx = 0, sy = 0;
    for (const n of g.within(tile, 2)) {
      if (!this.world.tiles.land[n]) {
        sx += g.cx[n] - g.cx[tile];
        sy += g.cy[n] - g.cy[tile];
      }
    }
    const l = Math.hypot(sx, sy) || 1;
    return [(sx / l) * this.S * 2, (sy / l) * this.S * 2];
  }

  // ---- per frame -----------------------------------------------------------------------------------
  stats(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const p of this.ps) {
      const k = Object.keys(this.tex).find((n) => this.tex[n] === p.s.texture) ?? "?";
      out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  }

  update(t: number): void {
    const dt = Math.min(0.1, Math.max(0, t - this.t));
    this.t = t;
    if (!this.world) return;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (this.pending[i].at <= t) {
        const p = this.pending[i];
        this.pending.splice(i, 1);
        if (this.ps.length < this.budget) p.run();
      }
    }
    if (this.pending.length > 3000) this.pending.splice(0, this.pending.length - 3000);
    this.ambient(dt);
    const camX = this.view.camX;
    // keep moving figures and glyphs readable: they shrink a little as you zoom in
    const zc = Math.max(0.45, Math.min(1.1, 1.7 / this.view.zoom));
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i];
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        p.onEnd?.();
        this.release(p.s);
        this.ps[i] = this.ps[this.ps.length - 1];
        this.ps.pop();
        continue;
      }
      let px: number, py: number;
      if (p.path) {
        const [nx, ny] = p.path(k);
        if (p.face) {
          const dx = this.near(p.x, nx) - p.x;
          if (Math.abs(dx) > 0.01) p.s.scale.x = Math.abs(p.s.scale.x) * (dx < 0 ? -1 : 1);
        }
        p.x = nx;
        p.y = ny;
        px = nx;
        py = ny;
      } else {
        p.vy += p.ay * dt;
        if (p.drag) {
          const f = Math.max(0, 1 - p.drag * dt);
          p.vx *= f;
          p.vy *= f;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        px = p.x;
        py = p.y;
      }
      if (p.trail && (p.trailT = (p.trailT ?? 0) + dt) >= (p.trailEvery ?? 0.1)) {
        p.trailT = 0;
        if (p.trail === "flame") this.spawn("flame", { x: px, y: py + this.S * 0.1, vy: this.S * 0.3, life: 0.5, sc0: 0.14, sc1: 0.03, a0: 0.9, a1: 0, flicker: 1 });
        else if (p.trail === "wake") this.spawn("spark", { x: px, y: py + this.S * 0.15, life: 1.4, sc0: 0.4, sc1: 0.9, a0: 0.35, a1: 0, tint: 0xe8f4ff });
      }
      const s = p.s;
      s.x = this.near(camX, px);
      s.y = py;
      const sc = (p.sc0 + (p.sc1 - p.sc0) * k) * (p.path || p.s.texture !== this.tex.puff ? zc : 1);
      const sign = s.scale.x < 0 ? -1 : 1;
      s.scale.set(sc * sign, sc);
      let a = p.a0 + (p.a1 - p.a0) * k;
      if (p.age < p.fadeIn) a *= p.age / p.fadeIn;
      if (p.flicker) a *= 1 - p.flicker * 0.35 * Math.random();
      s.alpha = Math.max(0, a);
      if (p.spin) s.rotation += p.spin * dt;
    }
    // dragons circling their lairs (visible from region zoom)
    const showOrb = this.view.zoom > 0.75 && this.enabled.ambient;
    for (const o of this.orbiters) {
      const v = this.fw?.volcanoes[o.vol];
      if (!v || !showOrb) {
        o.s.visible = false;
        continue;
      }
      const [vx, vy] = this.xy(v.tile);
      const a = t * o.speed * (this.reduced ? 0.3 : 1) + o.phase + o.k * 2.1;
      const x = vx + Math.cos(a) * o.r;
      const y = vy - this.S * 0.6 + Math.sin(a) * o.r * 0.5 + Math.sin(t * 2 + o.bob) * this.S * 0.06;
      o.s.visible = this.onScreen(x, y);
      o.s.x = this.near(camX, x);
      o.s.y = y;
      const dir = -Math.sin(a) < 0 ? -1 : 1;
      o.s.scale.set(0.17 * dir, 0.17 * (0.85 + 0.15 * Math.abs(Math.sin(t * 6 + o.bob))));
    }
    // clouds drift east with their shadows
    for (const c of this.clouds) {
      c.x = (c.x + c.v * dt * (this.reduced ? 0.3 : 1)) % this.widthPx;
      const x = this.near(camX, c.x);
      c.s.x = x;
      c.s.y = c.y;
      c.sh.x = x + this.S * 1.2;
      c.sh.y = c.y + this.S * 1.6;
      const show = this.enabled.ambient;
      c.s.visible = c.sh.visible = show;
      // fade clouds when zoomed in so they do not hide detail
      const za = Math.max(0, Math.min(1, 1.8 - this.view.zoom));
      c.s.alpha = 0.16 * za;
      c.sh.alpha = 0.07 * za;
    }
  }
}
