// Event scenes (A2, §33.6): a short painted scene for the biggest moments: a town burning, a city falling, the
// mountain waking, a crown passing, a faith breaking, an egg hatching, armies meeting, a wonder rising, a dragon
// falling, war in heaven. Each scene is a skyline (seeded by the place) under a sky that fits, with its own motion,
// the Chronicle's words, and a skip button. Cosmetic: canvas 2D, deterministic per event, reduced-motion aware.
import { uniqueDigits } from "../sim/variety";
import data from "../data/scenes.json";
import type { ChronicleEntry } from "../sim/state";
import { esc } from "./entityInspector";

const KINDS = data.kinds as Record<string, string>;
const BY_TYPE = data.byType as Record<string, string>;
const BY_CAT = data.byCategory as Record<string, string>;

/** the scene an event would play ("" for none) */
export function sceneKindOf(e: { type: string }, cat?: string): string {
  return BY_TYPE[e.type] ?? (cat ? BY_CAT[cat] ?? "" : "");
}

export interface SceneContext {
  realmColor(id: number): number;
  faithColor(id: number): number;
  placeName(e: ChronicleEntry): string;
}

const hash = (a: number, b: number) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
};
const css = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;

type C = CanvasRenderingContext2D;
interface Frame { c: C; W: number; H: number; k: number; t: number; seed: number; e: ChronicleEntry; c0: number; c1: number }

const SKIES: Record<string, [string, string, string]> = {
  burning: ["#1a0a08", "#6a1d0c", "#d8571c"], sack: ["#140f12", "#3a2226", "#7a3a2a"], eruption: ["#120706", "#4a1206", "#ff6a1a"],
  coronation: ["#1b1a2e", "#5a4a6e", "#f0c070"], schism: ["#10121c", "#2c2a48", "#8a7ac0"], hatching: ["#140c08", "#3a1d10", "#ffb040"],
  plague: ["#0e120c", "#26321e", "#6d8a4a"], battle: ["#16120e", "#3e3024", "#a07850"], wonder: ["#1c1a2a", "#4a5a8a", "#ffd98a"],
  dragonfall: ["#100c10", "#3a2a30", "#c06040"], dragon: ["#0e1018", "#2a3048", "#d08050"], mourning: ["#0c0c10", "#1e1e28", "#5a5a70"],
  heaven: ["#0a0c1e", "#2a2c6a", "#e8d0ff"], founding: ["#18160e", "#5a5030", "#ffe0a0"], sea: ["#0a1018", "#1a3048", "#5a8ab0"],
  temple: ["#14101c", "#3a2a4a", "#f1c75b"], discovery: ["#0e1218", "#2a3a4a", "#9fd8ff"], creature: ["#0c120e", "#23302a", "#9ab070"],
  ice: ["#0e1218", "#4a5a6a", "#e8f4ff"], omen: ["#0c0a14", "#2a2040", "#c0a0ff"],
};

export class EventScene {
  readonly el: HTMLElement;
  private cv: HTMLCanvasElement;
  private queue: { e: ChronicleEntry; kind: string }[] = [];
  private cur: { e: ChronicleEntry; kind: string; c0: number; c1: number } | null = null;
  private t0 = 0;
  private raf = 0;
  private len = 6000;
  reduced = false;
  ctx: SceneContext | null = null;

  constructor() {
    this.el = document.createElement("div");
    this.el.id = "scene";
    this.el.className = "hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "A great moment");
    this.cv = document.createElement("canvas");
    this.el.appendChild(this.cv);
    const ui = document.createElement("div");
    ui.className = "scene-ui";
    this.el.appendChild(ui);
    document.body.appendChild(this.el);
    this.el.addEventListener("click", () => this.finish());
    document.addEventListener("keydown", (ev) => {
      if (this.cur && (ev.key === "Escape" || ev.key === " ")) {
        ev.preventDefault();
        this.finish();
      }
    });
  }

  get playing(): boolean {
    return !!this.cur;
  }

  /** Queue a scene for an event (at most a few wait; the rest are dropped). */
  play(e: ChronicleEntry, kind = sceneKindOf(e)): void {
    if (!kind || !KINDS[kind]) return;
    if (this.cur?.e.id === e.id || this.queue.some((q) => q.e.id === e.id)) return;
    if (this.queue.length >= 2) return;
    this.queue.push({ e, kind });
    if (!this.cur) this.next();
  }

  private next(): void {
    const q = this.queue.shift();
    if (!q) return;
    const f = q.e.factions ?? [];
    const c0 = f[0] !== undefined && this.ctx ? this.ctx.realmColor(f[0]) : 0xe8c264;
    const c1 = f[1] !== undefined && this.ctx ? this.ctx.realmColor(f[1]) : 0xd9675f;
    this.cur = { ...q, c0, c1 };
    this.t0 = performance.now();
    this.len = this.reduced ? 2200 : 6500;
    this.el.classList.remove("hidden");
    const place = this.ctx?.placeName(q.e) ?? "";
    this.el.querySelector(".scene-ui")!.innerHTML =
      `<div class="scene-head"><div class="scene-kind">${esc(KINDS[q.kind])} · Year ${q.e.year}${place ? ` · ${esc(place)}` : ""}</div></div>` +
      `<div class="scene-text">${esc(q.e.text)}</div><button class="scene-skip" title="Skip (Esc)">Skip ▸</button>`;
    cancelAnimationFrame(this.raf);
    const loop = () => {
      this.draw();
      if (this.cur) this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  private finish(): void {
    cancelAnimationFrame(this.raf);
    this.cur = null;
    this.el.classList.add("hidden");
    this.next();
  }

  private draw(): void {
    const s = this.cur;
    if (!s) return;
    const now = performance.now();
    const t = (now - this.t0) / 1000;
    const k = this.reduced ? 1 : Math.min(1, (now - this.t0) / this.len);
    const W = this.el.clientWidth, Hh = this.el.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.cv.width !== Math.round(W * dpr) || this.cv.height !== Math.round(Hh * dpr)) {
      this.cv.width = Math.round(W * dpr);
      this.cv.height = Math.round(Hh * dpr);
    }
    const c = this.cv.getContext("2d")!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const seed = (s.e.settlements?.[0] ?? s.e.tile ?? s.e.id) | 0;
    const F: Frame = { c, W, H: Hh, k, t, seed, e: s.e, c0: s.c0, c1: s.c1 };
    sky(F, SKIES[s.kind] ?? SKIES.omen);
    (PAINT[s.kind] ?? PAINT.omen)(F);
    // vignette
    const v = c.createRadialGradient(W / 2, Hh / 2, Math.min(W, Hh) * 0.3, W / 2, Hh / 2, Math.max(W, Hh) * 0.75);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,0.65)");
    c.fillStyle = v;
    c.fillRect(0, 0, W, Hh);
    if (k > 0.25) this.el.querySelector(".scene-text")?.classList.add("shown");
    if (now - this.t0 > this.len + (this.reduced ? 2500 : 3000)) this.finish();
  }
}

// ---- shared pieces --------------------------------------------------------------------------------------
function sky(F: Frame, [top, mid, low]: [string, string, string]) {
  const { c, W, H } = F;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(0.55, mid);
  g.addColorStop(0.8, low);
  g.addColorStop(1, "#050404");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // stars, faint
  for (let i = 0; i < 50; i++) {
    c.fillStyle = `rgba(255,255,240,${0.08 + hash(F.seed, i) * 0.25})`;
    c.fillRect(hash(i, 1) * W, hash(i, 2) * H * 0.45, 1.5, 1.5);
  }
}
const groundY = (F: Frame) => F.H * 0.74;
function ground(F: Frame, col = "#0b0907") {
  F.c.fillStyle = col;
  F.c.fillRect(0, groundY(F), F.W, F.H);
}
/** a town's skyline, seeded by its id: houses, towers, a temple dome, walls */
function skyline(F: Frame, col = "#0d0a09", broken = 0, x0 = 0.15, x1 = 0.85): { x: number; y: number }[] {
  const { c, W } = F;
  const gy = groundY(F);
  const roofs: { x: number; y: number }[] = [];
  c.fillStyle = col;
  let x = W * x0;
  let i = 0;
  while (x < W * x1) {
    const r = hash(F.seed, i++);
    const w = 18 + r * 40;
    const tower = hash(F.seed, i + 99) < 0.15;
    let h = tower ? 90 + r * 90 : 30 + r * 50;
    if (broken && hash(F.seed, i + 7) < broken) h *= 0.45;
    c.fillRect(x, gy - h, w, h);
    if (!tower && hash(F.seed, i + 3) < 0.6) {
      c.beginPath();
      c.moveTo(x - 3, gy - h);
      c.lineTo(x + w / 2, gy - h - 14 - r * 10);
      c.lineTo(x + w + 3, gy - h);
      c.fill();
    } else if (tower) {
      c.fillRect(x - 3, gy - h - 6, w + 6, 6);
    }
    roofs.push({ x: x + w / 2, y: gy - h });
    x += w + 2 + hash(F.seed, i + 50) * 8;
  }
  // walls
  c.fillRect(W * x0 - 20, gy - 22, W * (x1 - x0) + 40, 22);
  return roofs;
}
function fireAt(F: Frame, x: number, y: number, size: number, n = 6) {
  const { c, t } = F;
  for (let j = 0; j < n; j++) {
    const ph = (t * (1.2 + hash(x | 0, j) * 0.8) + hash(j, x | 0)) % 1;
    const fx = x + (hash(j, 5) - 0.5) * size * 1.2 + Math.sin(t * 6 + j) * 3;
    const fy = y - ph * size * 2.2;
    const r = size * (1 - ph) * 0.6 + 2;
    c.fillStyle = `rgba(255,${120 + Math.floor((1 - ph) * 110)},40,${0.8 * (1 - ph)})`;
    c.beginPath();
    c.arc(fx, fy, r, 0, Math.PI * 2);
    c.fill();
  }
}
function smoke(F: Frame, x: number, y: number, n = 8, col = "40,32,30") {
  const { c, t } = F;
  for (let j = 0; j < n; j++) {
    const ph = (t * 0.18 + j / n) % 1;
    c.fillStyle = `rgba(${col},${0.35 * (1 - ph)})`;
    c.beginPath();
    c.arc(x + ph * 60 + Math.sin(t + j) * 6, y - ph * F.H * 0.45, 10 + ph * 50, 0, Math.PI * 2);
    c.fill();
  }
}
/** a crowd of silhouettes (§38.1): each figure its own build, height, garb, headgear, burden and stance */
const CROWD_RADICES = [5, 7, 6, 11, 11, 5, 4];
function crowd(F: Frame, x0: number, x1: number, col: string, kneel = 0, flee = 0) {
  const { c, t } = F;
  const gy = groundY(F);
  const n = 30 + Math.floor(hash(F.seed, 77) * 30);
  const rim = SKIES[sceneKindOf(F.e)]?.[2] ?? "#806040";
  for (let i = 0; i < n; i++) {
    const [build, tall, garb, headI, holdI, stance, hueI] = uniqueDigits(i, F.seed >>> 0, 9001, CROWD_RADICES);
    const r = hash(F.seed + 11, i);
    let x = x0 + r * (x1 - x0);
    if (flee) x += (hash(i, 9) < 0.5 ? -1 : 1) * flee * F.k * 260 * (0.5 + r);
    const child = stance === 3 && !kneel;
    const h = (12 + tall * 1.6) * (child ? 0.6 : 1) * (1 - kneel * 0.45);
    const w = 3.5 + build * 0.8;
    const bob = Math.sin(t * 5 + i) * (flee ? 1.5 : 0.3);
    const top = gy + 6 - h + bob;
    c.fillStyle = col;
    // body by garb: robe, tunic and legs, dress, cloak, armoured shoulders, ragged
    if (garb === 0) c.fillRect(x, top, w, h);
    else if (garb === 1) {
      c.fillRect(x, top, w, h * 0.62);
      c.fillRect(x + 0.5, top + h * 0.6, 1.3, h * 0.4);
      c.fillRect(x + w - 1.8, top + h * 0.6, 1.3, h * 0.4);
    } else if (garb === 2) {
      c.beginPath();
      c.moveTo(x + 1, top);
      c.lineTo(x + w - 1, top);
      c.lineTo(x + w + 2, top + h);
      c.lineTo(x - 2, top + h);
      c.fill();
    } else if (garb === 3) {
      c.beginPath();
      c.moveTo(x - 1, top + 1);
      c.lineTo(x + w + 1, top + 1);
      c.lineTo(x + w + 3 + (flee ? 3 : 0), top + h);
      c.lineTo(x - 2, top + h);
      c.fill();
    } else if (garb === 4) {
      c.fillRect(x, top, w, h);
      c.fillRect(x - 1.5, top, w + 3, 3);
    } else {
      c.fillRect(x, top, w, h * 0.85);
      for (let k = 0; k < 3; k++) c.fillRect(x + k * (w / 3), top + h * 0.85, w / 4, h * 0.15);
    }
    // head and headgear
    const hx = x + w / 2, hy = top - 2.5;
    const hr = child ? 2.6 : 3.2 + (build % 2) * 0.4;
    c.beginPath();
    c.arc(hx, hy, hr, 0, Math.PI * 2);
    c.fill();
    switch (headI) {
      case 1: c.beginPath(); c.moveTo(hx - hr - 1, hy + 2); c.lineTo(hx, hy - hr - 4); c.lineTo(hx + hr + 1, hy + 2); c.fill(); break; // hood
      case 2: c.fillRect(hx - hr - 3, hy - 1, hr * 2 + 6, 1.5); c.fillRect(hx - hr + 1, hy - hr - 2, hr * 2 - 2, 3); break; // wide hat
      case 3: c.fillRect(hx - 0.7, hy - hr - 5, 1.4, 4); break; // helm spike
      case 4: c.beginPath(); c.arc(hx - 3, hy - 3, 1.8, 0, 7); c.arc(hx + 3, hy - 3, 1.8, 0, 7); c.fill(); break; // buns or horns
      case 5: c.beginPath(); c.moveTo(hx - 3, hy - 2); c.lineTo(hx - 1, hy - 7); c.lineTo(hx + 1, hy - 3); c.lineTo(hx + 3, hy - 7); c.lineTo(hx + 4, hy - 2); c.fill(); break; // crown
      case 6: c.fillRect(hx - hr, hy - hr - 1, hr * 2, 2); c.beginPath(); c.ellipse(hx + 2, hy - hr - 3, 1, 4, 0.5, 0, 7); c.fill(); break; // feather
      case 7: c.fillRect(hx + hr - 1, hy - 1, 2, h * 0.5); break; // long hair
      case 8: c.beginPath(); c.ellipse(hx, hy - hr, hr + 1.5, hr * 0.7, 0, Math.PI, 0); c.fill(); break; // turban
      case 9: c.beginPath(); c.moveTo(hx - hr, hy - 1); c.lineTo(hx, hy - hr - 6); c.lineTo(hx + hr, hy - 1); c.fill(); break; // pointed cap
      case 10: c.fillRect(hx - hr - 1, hy - hr - 1, hr * 2 + 2, 2.5); break; // brimmed helm
    }
    // what they hold: spear, banner, torch, staff, child, basket, pitchfork, sword, book, lantern
    const ax = x + w + 0.5, arm = stance === 1 && !kneel ? -h * 0.4 : 0;
    c.fillRect(ax - 1, top + 2 + Math.min(0, arm), 1.5, 4 - Math.min(0, arm) * 0.6);
    switch (holdI) {
      case 1: c.fillRect(ax, top - 12 + arm, 1, h + 10); break;
      case 2: c.fillRect(ax, top - 16 + arm, 1, h + 14); c.fillStyle = shade(F, F.c0); c.fillRect(ax + 1, top - 16 + arm, 7, 5); c.fillStyle = col; break;
      case 3: {
        c.fillRect(ax, top - 4 + arm, 1, 8);
        const fl = 2 + Math.sin(t * 12 + i) * 0.8;
        c.fillStyle = "rgba(255,170,60,0.9)";
        c.beginPath(); c.arc(ax + 0.5, top - 5 + arm, fl, 0, 7); c.fill();
        c.fillStyle = col;
        break;
      }
      case 4: c.fillRect(ax, top - 6, 1.2, h + 6); break;
      case 5: c.beginPath(); c.arc(x - 1, top + 4, 2.2, 0, 7); c.fill(); c.fillRect(x - 2.5, top + 5, 3, 5); break;
      case 6: c.fillRect(ax, top + h * 0.4, 4, 3); break;
      case 7: c.fillRect(ax, top - 9 + arm, 1, h + 6); c.fillRect(ax - 1.5, top - 9 + arm, 4, 1); break;
      case 8: c.fillRect(ax, top - 5 + arm, 1, 8); c.fillRect(ax - 2, top - 2 + arm, 5, 1); break;
      case 9: c.fillRect(ax, top + 3, 3, 2.5); break;
      case 10: c.fillRect(ax, top + 4, 1, 3); c.fillStyle = "rgba(255,210,120,0.8)"; c.fillRect(ax - 1, top + 7, 3, 3); c.fillStyle = col; break;
    }
    // a thin rim of the sky's light on one side, its strength by the figure
    c.fillStyle = rim;
    c.globalAlpha = 0.12 + hueI * 0.05;
    c.fillRect(x + w - 1, top, 1, h * 0.8);
    c.globalAlpha = 1;
  }
}
const shade = (_F: Frame, c0: number) => `#${(c0 >>> 0 & 0xffffff).toString(16).padStart(6, "0")}`;
function dragonShape(F: Frame, x: number, y: number, s: number, col: string, flap: number, dir = 1) {
  const { c } = F;
  c.save();
  c.translate(x, y);
  c.scale(dir * s, s);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(-60, 0);
  c.quadraticCurveTo(-20, -6, 30, -4);
  c.lineTo(48, -10);
  c.lineTo(52, -4);
  c.lineTo(34, 4);
  c.quadraticCurveTo(-10, 10, -60, 0);
  c.fill();
  const wy = -38 * flap;
  c.beginPath();
  c.moveTo(-14, -2);
  c.quadraticCurveTo(-30, wy - 10, -48, wy);
  c.quadraticCurveTo(-26, wy * 0.4, 4, -2);
  c.fill();
  c.beginPath();
  c.moveTo(-4, -2);
  c.quadraticCurveTo(10, wy - 16, 0, wy - 6);
  c.quadraticCurveTo(14, wy * 0.4, 14, -2);
  c.fill();
  c.restore();
}
function rays(F: Frame, x: number, y: number, col: string, a = 0.25) {
  const { c, t } = F;
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + t * 0.15;
    c.strokeStyle = `rgba(${col},${a * (0.5 + 0.5 * Math.sin(t * 2 + i))})`;
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(ang) * F.W, y + Math.sin(ang) * F.W);
    c.stroke();
  }
}
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

// ---- the scenes ----------------------------------------------------------------------------------------
const PAINT: Record<string, (F: Frame) => void> = {
  burning(F) {
    ground(F);
    const roofs = skyline(F, "#0c0807", F.k * 0.4);
    roofs.forEach((r, i) => {
      if (hash(F.seed, i + 200) < 0.2 + F.k * 0.7) {
        fireAt(F, r.x, r.y, 14 + hash(i, 3) * 12);
        if (i % 3 === 0) smoke(F, r.x, r.y, 5);
      }
    });
    if (F.e.dragons?.length) dragonShape(F, F.W * (1.1 - ease(F.k * 1.3) * 1.3), F.H * 0.25, 1.4, "#1a0c08", Math.sin(F.t * 7), -1);
    crowd(F, F.W * 0.2, F.W * 0.8, "#120a08", 0, 1);
  },
  sack(F) {
    ground(F);
    const roofs = skyline(F, "#0e0a0a", ease(F.k * 1.5) * 0.6);
    roofs.forEach((r, i) => i % 4 === 0 && smoke(F, r.x, r.y, 4));
    // the attacker's banners advance
    for (let i = 0; i < 9; i++) {
      const x = F.W * (0.02 + i * 0.03) + ease(F.k) * F.W * 0.35;
      const y = groundY(F) + 30 + (i % 3) * 14;
      F.c.fillStyle = "#0a0808";
      F.c.fillRect(x, y - 70, 3, 70);
      F.c.fillStyle = css(F.c0, 0.9);
      F.c.fillRect(x + 3, y - 70 + Math.sin(F.t * 4 + i) * 2, 22, 14);
    }
    crowd(F, F.W * 0.4, F.W * 0.9, "#140c0c", 0, 0.7);
  },
  eruption(F) {
    const { c, W, H, t, k } = F;
    const gy = groundY(F);
    c.fillStyle = "#0e0806";
    c.beginPath();
    c.moveTo(W * 0.15, gy);
    c.lineTo(W * 0.44, H * 0.3);
    c.lineTo(W * 0.56, H * 0.3);
    c.lineTo(W * 0.85, gy);
    c.fill();
    ground(F);
    const p = ease(k * 1.4);
    for (let i = 0; i < 120 * p; i++) {
      const ph = (t * 0.6 + hash(i, 1)) % 1;
      const ang = -Math.PI / 2 + (hash(i, 2) - 0.5) * 1.4;
      const v = 160 + hash(i, 3) * 260;
      const x = W / 2 + Math.cos(ang) * v * ph;
      const y = H * 0.3 + Math.sin(ang) * v * ph + 300 * ph * ph;
      c.fillStyle = `rgba(255,${90 + Math.floor(hash(i, 4) * 120)},30,${1 - ph})`;
      c.fillRect(x, y, 4, 4);
    }
    smoke(F, W / 2, H * 0.3, 12, "60,50,48");
    c.fillStyle = `rgba(255,120,40,${0.25 * p})`;
    c.fillRect(0, 0, W, H);
    skyline(F, "#090605", 0, 0.02, 0.22);
  },
  coronation(F) {
    const { c, W, H, k } = F;
    ground(F, "#120e0a");
    rays(F, W / 2, H * 0.3, "255,220,140", 0.12 * ease(k * 2));
    // the hall: two pillars and a throne
    c.fillStyle = "#0e0b09";
    c.fillRect(W * 0.3, H * 0.2, 26, groundY(F) - H * 0.2);
    c.fillRect(W * 0.7 - 26, H * 0.2, 26, groundY(F) - H * 0.2);
    c.fillRect(W / 2 - 36, groundY(F) - 120, 72, 120);
    c.fillRect(W / 2 - 46, groundY(F) - 140, 92, 22);
    // the crown descends
    const cy = H * 0.15 + ease(k * 1.3) * (groundY(F) - 170 - H * 0.15);
    c.fillStyle = "#f1c75b";
    c.beginPath();
    c.moveTo(W / 2 - 26, cy + 18);
    c.lineTo(W / 2 - 26, cy);
    c.lineTo(W / 2 - 13, cy + 10);
    c.lineTo(W / 2, cy - 6);
    c.lineTo(W / 2 + 13, cy + 10);
    c.lineTo(W / 2 + 26, cy);
    c.lineTo(W / 2 + 26, cy + 18);
    c.fill();
    crowd(F, W * 0.1, W * 0.28, "#0c0908", ease(k * 2));
    crowd(F, W * 0.72, W * 0.9, "#0c0908", ease(k * 2));
  },
  schism(F) {
    const { c, W, H, k } = F;
    ground(F);
    const gap = ease(k * 1.3) * 70;
    const cols = [css(F.c0, 0.16), css(F.c1, 0.16)];
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * gap, 0);
      c.beginPath();
      c.rect(side < 0 ? 0 : W / 2, 0, W / 2, H);
      c.clip();
      rays(F, W / 2 + side * 60, H * 0.35, side < 0 ? "255,220,150" : "180,170,255", 0.08);
      c.fillStyle = "#0d0b10";
      c.fillRect(W / 2 - 110, groundY(F) - 140, 220, 140);
      c.beginPath();
      c.arc(W / 2, groundY(F) - 140, 80, Math.PI, 0);
      c.fill();
      c.fillRect(W / 2 - 4, groundY(F) - 260, 8, 50);
      c.fillStyle = cols[side < 0 ? 0 : 1];
      c.fillRect(side < 0 ? 0 : W / 2, 0, W / 2, H);
      c.restore();
    }
    // the crack
    c.strokeStyle = `rgba(255,240,220,${0.8 * (1 - k)})`;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(W / 2, groundY(F) - 270);
    for (let y = groundY(F) - 270; y < groundY(F); y += 20) c.lineTo(W / 2 + (hash(y, 1) - 0.5) * 20, y);
    c.stroke();
  },
  hatching(F) {
    const { c, W, H, k, t } = F;
    ground(F, "#0e0805");
    const x = W / 2, y = groundY(F) - 60;
    const glow = c.createRadialGradient(x, y, 10, x, y, 220);
    glow.addColorStop(0, `rgba(255,180,80,${0.5 + 0.2 * Math.sin(t * 4)})`);
    glow.addColorStop(1, "rgba(255,120,40,0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);
    const open = ease((k - 0.45) * 2.5);
    // the egg: two halves parting
    c.fillStyle = "#3a2a20";
    for (const side of [-1, 1]) {
      c.save();
      c.translate(x + side * open * 40, y + open * 10);
      c.rotate(side * open * 0.5);
      c.beginPath();
      c.ellipse(0, 0, 44, 60, 0, side < 0 ? Math.PI / 2 : -Math.PI / 2, side < 0 ? Math.PI * 1.5 : Math.PI / 2);
      c.fill();
      c.restore();
    }
    if (open > 0.05) dragonShape(F, x, y - open * 30, 0.6 + open * 0.4, "#5a2a18", Math.sin(t * 6) * open);
    // cracks before it opens
    if (open < 0.05 && k > 0.15) {
      c.strokeStyle = "rgba(255,210,120,0.9)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x - 30, y - 10);
      c.lineTo(x - 8, y + 4);
      c.lineTo(x + 6, y - 12);
      c.lineTo(x + 30, y + 2);
      c.stroke();
    }
  },
  plague(F) {
    const { c, W, H, t } = F;
    ground(F);
    const roofs = skyline(F, "#0b0d0a");
    for (let i = 0; i < 8; i++) {
      const x = ((t * 20 + i * 180) % (W + 300)) - 150;
      c.fillStyle = "rgba(110,140,80,0.12)";
      c.beginPath();
      c.ellipse(x, groundY(F) - 60 - (i % 3) * 30, 220, 60, 0, 0, Math.PI * 2);
      c.fill();
    }
    roofs.forEach((r, i) => {
      if (i % 5 === 0) {
        c.fillStyle = `rgba(255,210,140,${0.4 + 0.3 * Math.sin(t * 3 + i)})`;
        c.fillRect(r.x - 2, r.y + 12, 4, 6);
      }
    });
    crowd(F, W * 0.3, W * 0.7, "#0c0d0a", 0.6);
    void H;
  },
  battle(F) {
    const { c, W, k, t } = F;
    ground(F, "#100c08");
    const close = ease(k * 1.4);
    for (const side of [0, 1]) {
      const col = css(side ? F.c1 : F.c0, 0.95);
      for (let row = 0; row < 3; row++) for (let i = 0; i < 14; i++) {
        const x = side === 0 ? W * 0.05 + i * 14 + close * W * 0.28 : W * 0.95 - i * 14 - close * W * 0.28;
        const y = groundY(F) + 10 + row * 22;
        const bob = Math.sin(t * 6 + i + row) * 2;
        c.fillStyle = "#0b0907";
        c.fillRect(x, y - 22 + bob, 6, 22);
        c.strokeStyle = "#b8b0a0";
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x + 3, y - 20 + bob);
        c.lineTo(x + (side ? -16 : 22), y - 40 + bob);
        c.stroke();
        if (i === 0 && row === 0) {
          c.fillStyle = col;
          c.fillRect(x + (side ? -20 : 6), y - 60, 18, 12);
        }
      }
    }
    if (close > 0.9) for (let i = 0; i < 30; i++) {
      c.fillStyle = `rgba(200,170,120,${0.15})`;
      c.beginPath();
      c.arc(W / 2 + (hash(i, 1) - 0.5) * 200, groundY(F) + 10 - hash(i, 2) * 60 - (t % 2) * 10, 10 + hash(i, 3) * 20, 0, Math.PI * 2);
      c.fill();
    }
  },
  wonder(F) {
    const { c, W, H, k } = F;
    ground(F, "#141008");
    rays(F, W / 2, groundY(F) - 200, "255,230,160", 0.1);
    const rise = ease(k * 1.2);
    const levels = 7;
    for (let l = 0; l < levels * rise; l++) {
      const w = 260 - l * 30, h = 30;
      c.fillStyle = l % 2 ? "#2a2418" : "#33291a";
      c.fillRect(W / 2 - w / 2, groundY(F) - (l + 1) * h, w, h);
    }
    skyline(F, "#0d0b08", 0, 0.02, 0.2);
    skyline(F, "#0d0b08", 0, 0.8, 0.98);
    void H;
  },
  dragonfall(F) {
    const { c, W, H, k, t } = F;
    ground(F);
    skyline(F, "#0d0a09", 0, 0.05, 0.4);
    const p = ease(k * 1.3);
    const x = W * 0.75 - p * W * 0.1, y = H * 0.15 + p * (groundY(F) - H * 0.15 - 10);
    dragonShape(F, x, y, 1.6, "#1a0e0c", Math.sin(t * 10) * (1 - p) * 0.8, -1);
    c.save();
    if (p > 0.98) {
      for (let i = 0; i < 40; i++) {
        const ph = (t * 0.5 + hash(i, 1)) % 1;
        c.fillStyle = `rgba(150,120,100,${0.3 * (1 - ph)})`;
        c.beginPath();
        c.arc(x + (hash(i, 2) - 0.5) * 300 * ph, groundY(F) - ph * 80, 8 + ph * 30, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  },
  dragon(F) {
    const { W, H, k, t } = F;
    ground(F);
    skyline(F);
    dragonShape(F, -100 + ease(k) * (W + 200), H * 0.22 + Math.sin(t) * 10, 1.3, "#140c0a", Math.sin(t * 6));
    if (F.e.dragons && F.e.dragons.length > 1) dragonShape(F, -200 + ease(k * 0.9) * (W + 200), H * 0.32, 0.9, "#1a1210", Math.sin(t * 6 + 1));
  },
  mourning(F) {
    const { c, W, H, t, k } = F;
    ground(F);
    skyline(F, "#0a0a0c", 0.3);
    for (let i = 0; i < 24; i++) {
      const x = W * 0.2 + (i / 24) * W * 0.6;
      const y = groundY(F) + 20 + (i % 2) * 10;
      c.fillStyle = "#0a0a0c";
      c.fillRect(x - 1, y - 14, 3, 14);
      c.fillStyle = `rgba(255,210,130,${0.6 * ease(k * 2) * (0.7 + 0.3 * Math.sin(t * 5 + i))})`;
      c.beginPath();
      c.arc(x, y - 17, 3, 0, Math.PI * 2);
      c.fill();
    }
    void H;
  },
  heaven(F) {
    const { c, W, H, t, k } = F;
    for (let i = 0; i < 10; i++) {
      c.fillStyle = "rgba(220,220,255,0.08)";
      c.beginPath();
      c.ellipse(((i * 230 + t * 15) % (W + 400)) - 200, H * 0.55 + (i % 3) * 50, 260, 50, 0, 0, Math.PI * 2);
      c.fill();
    }
    const close = ease(k * 1.4);
    const pts = [[W * 0.15 + close * W * 0.27, H * 0.38, F.c0], [W * 0.85 - close * W * 0.27, H * 0.38, F.c1]] as const;
    for (const [x, y, col] of pts) {
      const g = c.createRadialGradient(x, y, 4, x, y, 140);
      g.addColorStop(0, css(col, 0.95));
      g.addColorStop(1, css(col, 0));
      c.fillStyle = g;
      c.fillRect(x - 140, y - 140, 280, 280);
    }
    if (close > 0.95) {
      c.strokeStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 30)})`;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(W / 2, H * 0.38);
      for (let y = H * 0.38; y < H; y += 30) c.lineTo(W / 2 + (hash(y | 0, (t * 8) | 0) - 0.5) * 80, y);
      c.stroke();
    }
  },
  founding(F) {
    const { c, W, k } = F;
    ground(F, "#14110a");
    rays(F, W / 2, groundY(F), "255,230,170", 0.1);
    const rise = ease(k * 1.2);
    c.save();
    c.beginPath();
    c.rect(0, groundY(F) - 400 * rise, W, 400 * rise);
    c.clip();
    skyline(F, "#100d08", 0, 0.3, 0.7);
    c.restore();
    crowd(F, W * 0.15, W * 0.85, "#0e0c08", 0);
  },
  sea(F) {
    const { c, W, H, t, k } = F;
    for (let r = 0; r < 6; r++) {
      c.strokeStyle = `rgba(120,170,210,${0.15 + r * 0.04})`;
      c.lineWidth = 2;
      c.beginPath();
      for (let x = 0; x <= W; x += 20) c.lineTo(x, H * 0.62 + r * 22 + Math.sin(x / 60 + t * 2 + r) * 6);
      c.stroke();
    }
    c.fillStyle = "#0a0e12";
    c.fillRect(0, H * 0.62 + 130, W, H);
    const x = W * 0.2 + k * W * 0.5, y = H * 0.6 + Math.sin(t * 2) * 5;
    c.fillStyle = "#0b0a09";
    c.beginPath();
    c.moveTo(x - 50, y);
    c.lineTo(x + 50, y);
    c.lineTo(x + 36, y + 16);
    c.lineTo(x - 36, y + 16);
    c.fill();
    c.fillRect(x - 2, y - 70, 4, 70);
    c.fillStyle = "#d8d0c0";
    c.beginPath();
    c.moveTo(x + 2, y - 66);
    c.quadraticCurveTo(x + 40, y - 40, x + 2, y - 10);
    c.fill();
  },
  temple(F) {
    const { c, W, k } = F;
    ground(F);
    rays(F, W / 2, groundY(F) - 220, "241,199,91", 0.12 * ease(k * 2));
    c.fillStyle = "#0e0b10";
    c.fillRect(W / 2 - 120, groundY(F) - 150, 240, 150);
    c.beginPath();
    c.arc(W / 2, groundY(F) - 150, 90, Math.PI, 0);
    c.fill();
    c.fillRect(W / 2 - 4, groundY(F) - 290, 8, 60);
    crowd(F, W * 0.15, W * 0.85, "#0c0a0e", ease(k * 2));
  },
  discovery(F) {
    const { c, W, H, t, k } = F;
    ground(F);
    skyline(F, "#0b0d10");
    const x = W / 2, y = H * 0.32;
    const g = c.createRadialGradient(x, y, 2, x, y, 160 * ease(k * 1.5) + 10);
    g.addColorStop(0, "rgba(200,235,255,0.9)");
    g.addColorStop(1, "rgba(120,180,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + t * 0.4;
      const r = 40 + ease(k) * 120 + Math.sin(t * 3 + i) * 6;
      c.fillStyle = "rgba(200,235,255,0.7)";
      c.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, 2.5, 2.5);
    }
  },
  creature(F) {
    const { c, W, H, t, k } = F;
    ground(F);
    skyline(F, "#0b0d0b", 0, 0.05, 0.45);
    // a great shape in the mist, its eyes
    const x = W * 0.72, y = groundY(F) - 120;
    c.fillStyle = `rgba(10,14,10,${0.6 + 0.4 * ease(k * 2)})`;
    c.beginPath();
    c.ellipse(x, y, 150, 120, 0, Math.PI, 0);
    c.fill();
    c.fillRect(x - 150, y, 300, groundY(F) - y);
    const blink = Math.sin(t * 1.3) > 0.97 ? 0.1 : 1;
    c.fillStyle = `rgba(255,220,120,${ease(k * 2) * blink})`;
    c.beginPath();
    c.ellipse(x - 30, y - 40, 7, 4 * blink, 0, 0, Math.PI * 2);
    c.ellipse(x + 30, y - 40, 7, 4 * blink, 0, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 6; i++) {
      c.fillStyle = "rgba(150,170,150,0.08)";
      c.beginPath();
      c.ellipse(((i * 260 + t * 25) % (W + 400)) - 200, groundY(F) - 20 - (i % 2) * 40, 240, 40, 0, 0, Math.PI * 2);
      c.fill();
    }
    void H;
  },
  ice(F) {
    const { c, W, H, t, k } = F;
    ground(F, "#c8d4de");
    skyline(F, "#1a2028");
    for (let i = 0; i < 200 * ease(k * 2); i++) {
      const x = (hash(i, 1) * W + t * 30 * (0.5 + hash(i, 2))) % W;
      const y = (hash(i, 3) * H + t * 60 * (0.5 + hash(i, 4))) % H;
      c.fillStyle = "rgba(240,248,255,0.8)";
      c.fillRect(x, y, 2.5, 2.5);
    }
  },
  omen(F) {
    const { c, W, H, t, k } = F;
    ground(F);
    skyline(F);
    const x = W * 0.3 + k * W * 0.4, y = H * 0.18 + k * 30;
    c.strokeStyle = "rgba(220,200,255,0.5)";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - 160, y - 50);
    c.stroke();
    c.fillStyle = `rgba(240,230,255,${0.8 + 0.2 * Math.sin(t * 8)})`;
    c.beginPath();
    c.arc(x, y, 6, 0, Math.PI * 2);
    c.fill();
    crowd(F, W * 0.2, W * 0.8, "#0c0a10", 0);
  },
};
