// The time-lapse atlas (A1): the whole political map replayed decade by decade, with realms' names where they
// stood, towns sized by their people, and each decade's headline. Play, scrub, change the pace, and export the
// replay as a video (WebM, recorded from the canvas in the browser).
import { SQRT3, HexGrid } from "../sim/hex";
import { decodeOwner, type AtlasData, type AtlasFrame } from "../sim/atlas";
import type { World } from "../sim/types";
import { BIOME_COLORS } from "../render/palette";

// the live map palette, so the colour-blind set (A7) applies here too
const biomeCss = (b: number) => {
  const c = BIOME_COLORS[b];
  return c ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : "#888";
};

export interface AtlasHost {
  atlas(): Promise<AtlasData>;
}

export class AtlasPanel {
  readonly el: HTMLElement;
  private cv: HTMLCanvasElement;
  private base: HTMLCanvasElement | null = null;
  private data: AtlasData | null = null;
  private grid: HexGrid | null = null;
  private owner: Int32Array | null = null;
  private i = 0;
  private playing = false;
  private pace = 3;
  private raf = 0;
  private lastT = 0;
  private acc = 0;
  private scale = 8;
  private recorder: MediaRecorder | null = null;
  world: World | null = null;
  reduced = false;
  /** a saga's realms (A5): only these are tinted and named */
  private focus: Set<number> | null = null;

  constructor(private host: AtlasHost) {
    this.el = document.createElement("div");
    this.el.id = "atlas";
    this.el.className = "hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "Time-lapse atlas");
    this.el.innerHTML = `<div class="atlas-bar">
        <b>Atlas</b>
        <button data-a="play" title="Play or pause (Space)">▶</button>
        <input type="range" min="0" max="0" value="0" data-a="scrub" aria-label="Year" />
        <span class="atlas-year">—</span>
        <label>Pace <select data-a="pace"><option value="1">1 decade/s</option><option value="3" selected>3 decades/s</option><option value="8">8 decades/s</option><option value="20">20 decades/s</option></select></label>
        <button data-a="export" title="Record the whole replay as a video file">Export video</button>
        <button data-a="close" title="Close (Esc)">✕</button>
      </div>
      <div class="atlas-stage"><canvas></canvas></div>
      <div class="atlas-head"></div>`;
    this.cv = this.el.querySelector("canvas")!;
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest("[data-a]") as HTMLElement | null;
      if (!a) return;
      const act = a.dataset.a;
      if (act === "play") this.setPlaying(!this.playing);
      else if (act === "close") this.toggle(false);
      else if (act === "export") void this.exportVideo();
    });
    this.el.querySelector<HTMLInputElement>("[data-a=scrub]")!.addEventListener("input", (e) => {
      this.setPlaying(false);
      this.show(Number((e.target as HTMLInputElement).value));
    });
    this.el.querySelector<HTMLSelectElement>("[data-a=pace]")!.addEventListener("change", (e) => (this.pace = Number((e.target as HTMLSelectElement).value)));
    document.addEventListener("keydown", (e) => {
      if (this.el.classList.contains("hidden")) return;
      if (e.key === "Escape") this.toggle(false);
      else if (e.key === " ") {
        e.preventDefault();
        this.setPlaying(!this.playing);
      } else if (e.key === "ArrowRight") this.show(this.i + 1);
      else if (e.key === "ArrowLeft") this.show(this.i - 1);
    });
  }

  get open(): boolean {
    return !this.el.classList.contains("hidden");
  }

  async toggle(on = !this.open, focus?: { factions: number[]; title: string }, year?: number): Promise<void> {
    this.focus = on && focus?.factions.length ? new Set(focus.factions) : null;
    this.el.querySelector(".atlas-bar b")!.textContent = this.focus ? `Atlas · ${focus!.title}` : "Atlas";
    if (!on) {
      this.setPlaying(false);
      this.el.classList.add("hidden");
      return;
    }
    if (!this.world) return;
    this.el.classList.remove("hidden");
    this.data = await this.host.atlas();
    this.grid = new HexGrid(this.data.width, this.data.height);
    this.buildBase();
    const scrub = this.el.querySelector<HTMLInputElement>("[data-a=scrub]")!;
    scrub.max = String(Math.max(0, this.data.frames.length - 1));
    if (year === undefined) {
      this.show(0);
      this.setPlaying(true);
    } else {
      // open at a year, still (the Legends page's "jump to this year")
      this.setPlaying(false);
      this.show(this.frameAt(year));
    }
  }

  private frameAt(year: number): number {
    const fr = this.data?.frames ?? [];
    let best = 0;
    for (let k = 0; k < fr.length; k++) if (Math.abs(fr[k].year - year) < Math.abs(fr[best].year - year)) best = k;
    return best;
  }

  /** A small still of the map at a year (the Legends page): the tale's realms tinted, the place marked. */
  async snapshot(year: number, factions: number[], tile: number, width = 260, fresh = false): Promise<HTMLCanvasElement | null> {
    if (!this.world) return null;
    if (!this.data || fresh) {
      this.data = await this.host.atlas();
      this.grid = new HexGrid(this.data.width, this.data.height);
      this.snapBase = null;
    }
    const d = this.data, g = this.grid!;
    if (!d.frames.length) return null;
    const scale = width / g.unitWidth;
    if (!this.snapBase || this.snapBase.width !== Math.ceil(g.unitWidth * scale)) this.snapBase = this.paintBase(scale);
    const cv = document.createElement("canvas");
    cv.width = this.snapBase.width;
    cv.height = this.snapBase.height;
    const c = cv.getContext("2d")!;
    const f = d.frames[this.frameAt(year)];
    const owner = decodeOwner(f.runs, g.count);
    this.paint(c, this.snapBase, scale, f, owner, factions.length ? new Set(factions) : null, false);
    if (tile >= 0 && tile < g.count) {
      const x = g.cx[tile] * scale, y = g.cy[tile] * scale;
      c.strokeStyle = "#ffd66b";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, Math.max(5, scale * 2.2), 0, Math.PI * 2);
      c.stroke();
    }
    return cv;
  }
  private snapBase: HTMLCanvasElement | null = null;

  private setPlaying(on: boolean): void {
    this.playing = on && !!this.data?.frames.length;
    this.el.querySelector("[data-a=play]")!.textContent = this.playing ? "❚❚" : "▶";
    cancelAnimationFrame(this.raf);
    if (!this.playing) return;
    if (this.i >= (this.data?.frames.length ?? 1) - 1) this.show(0);
    this.lastT = performance.now();
    this.acc = 0;
    const loop = (t: number) => {
      if (!this.playing) return;
      this.acc += ((t - this.lastT) / 1000) * this.pace * (this.reduced ? 0.5 : 1);
      this.lastT = t;
      while (this.acc >= 1) {
        this.acc -= 1;
        if (this.i >= this.data!.frames.length - 1) {
          this.setPlaying(false);
          this.recorder?.stop();
          return;
        }
        this.show(this.i + 1);
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** the land, drawn once: each tile a hex in its biome's colour */
  private buildBase(): void {
    const g = this.grid!;
    const stage = this.el.querySelector(".atlas-stage") as HTMLElement;
    const maxW = Math.max(400, stage.clientWidth - 20), maxH = Math.max(300, stage.clientHeight - 20);
    this.scale = Math.max(3, Math.min(maxW / g.unitWidth, maxH / g.unitHeight));
    this.base = this.paintBase(this.scale);
    this.cv.width = this.base.width;
    this.cv.height = this.base.height;
  }

  private paintBase(scale: number): HTMLCanvasElement {
    const g = this.grid!, w = this.world!;
    const W = Math.ceil(g.unitWidth * scale), H = Math.ceil(g.unitHeight * scale);
    const b = document.createElement("canvas");
    b.width = W;
    b.height = H;
    const c = b.getContext("2d")!;
    c.fillStyle = "#16263a";
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < g.count; i++) {
      c.fillStyle = w.tiles.land[i] ? biomeCss(w.tiles.biome[i]) : "#1d3550";
      this.hex(c, i, scale);
    }
    return b;
  }

  private hex(c: CanvasRenderingContext2D, i: number, s = this.scale): void {
    const g = this.grid!;
    const x = g.cx[i] * s, y = g.cy[i] * s, r = s * 1.02;
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 3) * k + Math.PI / 6;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (k) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.fill();
  }

  private show(i: number): void {
    const d = this.data;
    if (!d || !d.frames.length || !this.base) return;
    this.i = Math.max(0, Math.min(d.frames.length - 1, i));
    const f = d.frames[this.i];
    const g = this.grid!;
    this.owner = decodeOwner(f.runs, g.count, this.owner ?? undefined);
    this.paint(this.cv.getContext("2d")!, this.base, this.scale, f, this.owner, this.focus, true);
    this.caption(f);
  }

  private paint(c: CanvasRenderingContext2D, base: HTMLCanvasElement, scale: number, f: AtlasFrame, owner: Int32Array, fx: Set<number> | null, yearMark: boolean): void {
    const g = this.grid!;
    c.drawImage(base, 0, 0);
    const colors = new Map(f.realms.map((r) => [r.id, r.color]));
    for (let t = 0; t < g.count; t++) {
      const o = owner[t];
      if (o < 0) continue;
      c.globalAlpha = !fx ? 0.55 : fx.has(o) ? 0.75 : 0.1;
      c.fillStyle = `#${(colors.get(o) ?? 0x999999).toString(16).padStart(6, "0")}`;
      this.hex(c, t, scale);
    }
    c.globalAlpha = 1;
    // borders: where a neighbour belongs to another realm
    c.strokeStyle = "rgba(20,14,10,0.75)";
    c.lineWidth = Math.max(1, scale * 0.18);
    c.beginPath();
    for (let t = 0; t < g.count; t++) {
      const o = owner[t];
      if (o < 0) continue;
      for (let k = 0; k < 3; k++) {
        const n = g.neighbors[t * 6 + k];
        if (n < 0 || owner[n] === o) continue;
        if (Math.abs(g.cx[n] - g.cx[t]) > SQRT3 * 2) continue;
        const mx = ((g.cx[t] + g.cx[n]) / 2) * scale, my = ((g.cy[t] + g.cy[n]) / 2) * scale;
        const dx = (g.cy[n] - g.cy[t]) * scale * 0.55, dy = -(g.cx[n] - g.cx[t]) * scale * 0.55;
        c.moveTo(mx - dx, my - dy);
        c.lineTo(mx + dx, my + dy);
      }
    }
    c.stroke();
    // towns
    for (let k = 0; k < f.towns.length; k += 2) {
      const t = f.towns[k], pop = f.towns[k + 1];
      const r = Math.max(1.2, Math.min(scale * 0.9, Math.sqrt(pop) / 18));
      c.fillStyle = "#f4ead8";
      c.beginPath();
      c.arc(g.cx[t] * scale, g.cy[t] * scale, r, 0, Math.PI * 2);
      c.fill();
    }
    // the great realms' names
    const big = fx ? f.realms.filter((r) => fx.has(r.id)) : [...f.realms].sort((a, b) => b.area - a.area).slice(0, 10);
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const r of big) {
      if (r.area < 6 && !fx) continue;
      const size = Math.max(8, Math.min(22, 8 + Math.sqrt(r.area) * 1.1) * Math.min(1, scale / 6));
      c.font = `600 ${size}px Georgia, serif`;
      c.lineWidth = 3;
      c.strokeStyle = "rgba(10,8,6,0.8)";
      c.strokeText(r.name, r.cx * scale, r.cy * scale);
      c.fillStyle = "#f8f0e0";
      c.fillText(r.name, r.cx * scale, r.cy * scale);
    }
    if (!yearMark) return;
    // the year, large, on the map itself (so it is in an exported video)
    c.font = "600 28px Georgia, serif";
    c.textAlign = "left";
    c.lineWidth = 4;
    c.strokeStyle = "rgba(0,0,0,0.7)";
    c.strokeText(`Year ${f.year}`, 16, 34);
    c.fillStyle = "#f3d9a4";
    c.fillText(`Year ${f.year}`, 16, 34);
  }

  private caption(f: AtlasFrame): void {
    this.el.querySelector(".atlas-year")!.textContent = `Year ${f.year}`;
    this.el.querySelector<HTMLInputElement>("[data-a=scrub]")!.value = String(this.i);
    const c = this.cv.getContext("2d")!;
    if (f.headline) {
      c.font = "15px Georgia, serif";
      c.textAlign = "center";
      c.lineWidth = 4;
      c.strokeStyle = "rgba(0,0,0,0.75)";
      // wrap onto at most two lines so the headline survives in exported video too
      const words = f.headline.split(" "), lines: string[] = [""];
      for (const w of words) {
        const t = lines[lines.length - 1] ? lines[lines.length - 1] + " " + w : w;
        if (c.measureText(t).width > this.cv.width - 40 && lines[lines.length - 1]) {
          if (lines.length === 2) { lines[1] += "…"; break; }
          lines.push(w);
        } else lines[lines.length - 1] = t;
      }
      lines.forEach((ln, k) => {
        const y = this.cv.height - 18 - (lines.length - 1 - k) * 20;
        c.strokeText(ln, this.cv.width / 2, y);
        c.fillStyle = "#f4ead8";
        c.fillText(ln, this.cv.width / 2, y);
      });
    }
  }

  /** play the whole history from the start while recording the canvas, then save it */
  private async exportVideo(): Promise<void> {
    if (!this.data?.frames.length || this.recorder) return;
    if (typeof MediaRecorder === "undefined" || !this.cv.captureStream) {
      this.el.querySelector(".atlas-head")!.textContent = "This browser cannot record video.";
      return;
    }
    const stream = this.cv.captureStream(30);
    const type = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      this.recorder = null;
      this.el.classList.remove("recording");
      const blob = new Blob(chunks, { type: "video/webm" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `arklandia-atlas-${this.data!.frames[this.data!.frames.length - 1].year}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    };
    this.recorder = rec;
    this.el.classList.add("recording");
    this.show(0);
    rec.start();
    this.setPlaying(true);
  }
}
