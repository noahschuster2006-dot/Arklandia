// The Heavens (§32.8): a second, animated view of the divine realm. Each pantheon is a floating land sized by
// its belief, drawn after its style (peak-hall, grove, sun-temple, ziggurat…); gods are figures sized by tier
// with their family and rivalry lines; servants' halls drift up toward the player's Throne Beyond and
// usurpers' halls build walls; a War in Heaven throws lightning at the Throne. Drawn on a 2D canvas.
import type { HeavensSummary } from "../sim/heavensView";
import { GLYPH_CHAR, esc } from "./entityInspector";

type P = HeavensSummary["pantheons"][number];
type G = P["gods"][number];
interface Placed { p: P; x: number; y: number; r: number; phase: number }
interface Dot { g: G; x: number; y: number; r: number }

export class HeavensPanel {
  open = false;
  onPick: (id: number) => void = () => {};
  private root: HTMLElement;
  private cv: HTMLCanvasElement;
  private tip: HTMLElement;
  private data: HeavensSummary | null = null;
  private placed: Placed[] = [];
  private dots: Dot[] = [];
  private ruinedGods = new Set<number>();
  private stars: [number, number, number, number][] = [];
  private hover: Dot | null = null;
  private raf = 0;
  private reduced = false;

  constructor(private fetch: () => Promise<HeavensSummary>) {
    this.root = document.createElement("div");
    this.root.id = "heavens";
    this.root.className = "hidden";
    this.root.innerHTML = `<canvas></canvas><div class="hv-head"><b>The Heavens</b><span class="sub"></span><button class="close" title="Back to the world (H or Esc)">✕</button></div><div class="hv-tip hidden"></div>`;
    document.body.appendChild(this.root);
    this.cv = this.root.querySelector("canvas")!;
    this.tip = this.root.querySelector(".hv-tip")!;
    this.root.querySelector(".close")!.addEventListener("click", () => this.toggle(false));
    this.cv.addEventListener("pointermove", (e) => this.onMove(e));
    this.cv.addEventListener("click", () => this.hover && this.onPick(this.hover.g.id));
    for (let i = 0; i < 260; i++) this.stars.push([Math.random(), Math.random(), Math.random() * 1.4 + 0.3, Math.random() * 6.28]);
    window.addEventListener("resize", () => this.layout());
  }

  setReduced(on: boolean): void {
    this.reduced = on;
  }

  toggle(on = !this.open): void {
    this.open = on;
    this.root.classList.toggle("hidden", !on);
    if (on) {
      void this.refresh();
      const loop = (t: number) => {
        if (!this.open) return;
        this.draw(t / 1000);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    } else cancelAnimationFrame(this.raf);
  }

  private last = 0;
  /** called every frame by main.ts; refetches at most every 2 s while open */
  tick(): void {
    if (!this.open || performance.now() - this.last < 2000) return;
    void this.refresh();
  }

  private async refresh(): Promise<void> {
    this.last = performance.now();
    this.data = await this.fetch();
    const d = this.data;
    (this.root.querySelector(".hv-head .sub") as HTMLElement).textContent = !d.active
      ? "True God: no idols have been raised; only your Throne stands here."
      : `${d.pantheons.filter((p) => !p.faded).length} living heavens · ${d.believers.toLocaleString()} believe in you${d.war >= 0 ? " · WAR IN HEAVEN" : ""}${d.godWars.length ? ` · ${d.godWars.map((w) => w.name).join(" · ")}` : ""}`;
    this.layout();
  }

  private layout(): void {
    const W = (this.cv.width = this.root.clientWidth * devicePixelRatio);
    const H = (this.cv.height = this.root.clientHeight * devicePixelRatio);
    const ps = this.data?.pantheons ?? [];
    const maxG = Math.max(1, ...ps.map((p) => p.grandeur));
    const n = ps.length;
    const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(n * 1.6))));
    this.placed = ps.map((p, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const rows = Math.ceil(n / cols);
      // servants drift up toward the Throne; usurpers sink away and wall themselves in
      const lean = (p.servants - p.usurpers * 2) * 0.03;
      const x = W * (0.12 + (0.76 * (col + 0.5 + (row % 2 ? 0.25 : -0.1))) / cols);
      const y = H * (0.36 + (0.58 * (row + 0.5)) / Math.max(1, rows) - lean);
      const r = Math.min(W / cols, H / Math.max(2, rows)) * (p.faded ? 0.22 : 0.16 + 0.22 * Math.sqrt(p.grandeur / maxG));
      return { p, x, y, r, phase: i * 1.7 };
    });
  }

  private draw(t: number): void {
    const c = this.cv.getContext("2d")!;
    const W = this.cv.width, H = this.cv.height, k = devicePixelRatio;
    const slow = this.reduced ? 0.2 : 1;
    // sky
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#1a1430");
    sky.addColorStop(0.5, "#0d1428");
    sky.addColorStop(1, "#05070f");
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);
    for (const [sx, sy, sr, ph] of this.stars) {
      c.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.3 * slow + ph);
      c.fillStyle = "#f4ecd8";
      c.beginPath();
      c.arc(sx * W, sy * H, sr * k, 0, 6.28);
      c.fill();
    }
    c.globalAlpha = 1;
    // the Throne Beyond
    const tx = W / 2, ty = H * 0.12;
    const war = this.data && this.data.war >= 0;
    c.save();
    c.translate(tx, ty);
    c.rotate(t * 0.05 * slow);
    for (let i = 0; i < 16; i++) {
      c.rotate(Math.PI / 8);
      const g = c.createLinearGradient(0, 0, 0, -H * 0.2);
      g.addColorStop(0, "rgba(255,226,138,0.25)");
      g.addColorStop(1, "rgba(255,226,138,0)");
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-6 * k, 0);
      c.lineTo(6 * k, 0);
      c.lineTo(0, -H * 0.2);
      c.fill();
    }
    c.restore();
    const glow = c.createRadialGradient(tx, ty, 0, tx, ty, 60 * k);
    glow.addColorStop(0, "rgba(255,246,210,0.95)");
    glow.addColorStop(1, "rgba(255,226,138,0)");
    c.fillStyle = glow;
    c.beginPath();
    c.arc(tx, ty, 60 * k, 0, 6.28);
    c.fill();
    c.fillStyle = "#ffe28a";
    c.font = `${13 * k}px Georgia, serif`;
    c.textAlign = "center";
    c.fillText("The Throne Beyond", tx, ty + 44 * k);
    if (this.data) c.fillText(`✦ ${this.data.favor} Favor`, tx, ty + 60 * k);

    // relationship lines first, then islands and gods
    this.dots = [];
    const pos = new Map<number, Dot>();
    for (const pl of this.placed) {
      const bob = Math.sin(t * 0.6 * slow + pl.phase) * 6 * k;
      this.island(c, pl, pl.y + bob, t * slow, k);
      const gods = pl.p.gods;
      gods.forEach((g, i) => {
        const a = (i / Math.max(1, gods.length)) * Math.PI * 2 + pl.phase;
        const rr = g.head ? 0 : pl.r * (0.38 + 0.18 * (i % 2));
        const x = pl.x + Math.cos(a + t * 0.03 * slow) * rr;
        const y = pl.y + bob - pl.r * 0.22 + Math.sin(a + t * 0.03 * slow) * rr * 0.35;
        const d: Dot = { g, x, y, r: (6 + g.tier * 3.2) * k };
        this.dots.push(d);
        if (pl.p.faded) this.ruinedGods.add(g.id);
        pos.set(g.id, d);
      });
    }
    for (const d of this.dots) for (const rel of d.g.relations) {
      const o = pos.get(rel.god);
      if (!o || (rel.kind !== "RIVAL" && o.g.id < d.g.id)) continue;
      c.strokeStyle = rel.kind === "SPOUSE" ? "rgba(255,214,120,0.7)" : rel.kind === "RIVAL" ? "rgba(255,90,80,0.7)" : rel.kind === "ALLY" ? "rgba(140,230,160,0.6)" : "rgba(220,220,255,0.3)";
      c.lineWidth = (rel.kind === "SPOUSE" ? 2 : 1) * k;
      c.setLineDash(rel.kind === "RIVAL" ? [5 * k, 4 * k] : []);
      c.beginPath();
      c.moveTo(d.x, d.y);
      c.quadraticCurveTo((d.x + o.x) / 2, Math.min(d.y, o.y) - 30 * k, o.x, o.y);
      c.stroke();
    }
    c.setLineDash([]);
    for (const d of this.dots) {
      c.globalAlpha = this.ruinedGods.has(d.g.id) ? 0.4 : 1;
      this.god(c, d, t * slow, k);
    }
    c.globalAlpha = 1;
    // wars of the gods (§35.6): lightning crackles between the two
    for (const gw of this.data?.godWars ?? []) {
      const a = pos.get(gw.a), b = pos.get(gw.b);
      if (!a || !b || Math.sin(t * 5 + gw.a) < 0.3) continue;
      c.strokeStyle = "rgba(255,150,110,0.9)";
      c.lineWidth = 2 * k;
      c.beginPath();
      c.moveTo(a.x, a.y);
      for (let i = 1; i <= 10; i++) c.lineTo(a.x + ((b.x - a.x) * i) / 10 + (Math.random() - 0.5) * 24 * k, a.y + ((b.y - a.y) * i) / 10 + (Math.random() - 0.5) * 24 * k);
      c.stroke();
    }
    // War in Heaven: lightning between the usurper and the Throne
    if (war) {
      const u = pos.get(this.data!.war);
      if (u && Math.sin(t * 7) > 0.6) {
        c.strokeStyle = "rgba(255,255,255,0.9)";
        c.lineWidth = 2 * k;
        c.beginPath();
        c.moveTo(u.x, u.y);
        for (let i = 1; i <= 8; i++) c.lineTo(u.x + ((tx - u.x) * i) / 8 + (Math.random() - 0.5) * 30 * k, u.y + ((ty - u.y) * i) / 8);
        c.stroke();
      }
    }
  }

  private island(c: CanvasRenderingContext2D, pl: Placed, y: number, t: number, k: number): void {
    const { p, x, r } = pl;
    const ruined = p.faded;
    // underside rock
    c.fillStyle = ruined ? "#3a3a40" : "#4a3c30";
    c.beginPath();
    c.moveTo(x - r, y);
    for (let i = 0; i <= 10; i++) c.lineTo(x - r + (2 * r * i) / 10, y + r * (0.25 + 0.45 * Math.sin((i / 10) * Math.PI)) * (0.8 + 0.3 * ((i * 7) % 3) / 3));
    c.closePath();
    c.fill();
    // top
    c.fillStyle = ruined ? "#55565e" : "#7a9a5a";
    c.beginPath();
    c.ellipse(x, y, r, r * 0.28, 0, 0, 6.28);
    c.fill();
    // a halo by belief
    if (!ruined) {
      const h = c.createRadialGradient(x, y - r * 0.2, r * 0.2, x, y - r * 0.2, r * 1.3);
      h.addColorStop(0, "rgba(255,240,200,0.12)");
      h.addColorStop(1, "rgba(255,240,200,0)");
      c.fillStyle = h;
      c.beginPath();
      c.arc(x, y - r * 0.2, r * 1.3, 0, 6.28);
      c.fill();
    }
    this.building(c, p.realm, x, y, r, ruined, t, k);
    if (p.usurpers > 0 && !ruined) {
      c.strokeStyle = "#8a7a6a";
      c.lineWidth = 3 * k;
      c.beginPath();
      c.ellipse(x, y, r * 0.95, r * 0.26, 0, Math.PI, 0);
      c.stroke();
    }
    c.fillStyle = ruined ? "#8a8a90" : "#e8e4dc";
    c.font = `${12 * k}px Georgia, serif`;
    c.textAlign = "center";
    c.fillText(p.name + (ruined ? " (ruined)" : ""), x, y + r * 0.62 + 12 * k);
    c.fillStyle = "#9aa1a8";
    c.font = `${10 * k}px system-ui, sans-serif`;
    c.fillText(`${p.style}${ruined ? "" : ` · ${p.worshippers.toLocaleString()} worship`}`, x, y + r * 0.62 + 25 * k);
  }

  /** a hall after the pantheon's style */
  private building(c: CanvasRenderingContext2D, realm: string, x: number, y: number, r: number, ruined: boolean, t: number, k: number): void {
    const s = r * 0.5;
    c.fillStyle = ruined ? "#77787f" : "#e9dcc0";
    c.strokeStyle = ruined ? "#5a5a60" : "#b89a60";
    c.lineWidth = 1.5 * k;
    const by = y - r * 0.05;
    const tri = (w: number, h: number, yy: number) => { c.beginPath(); c.moveTo(x - w, yy); c.lineTo(x, yy - h); c.lineTo(x + w, yy); c.closePath(); c.fill(); c.stroke(); };
    switch (realm) {
      case "peak-hall":
        c.fillStyle = ruined ? "#66676d" : "#8b8b95"; tri(s, s * 1.3, by);
        c.fillStyle = ruined ? "#77787f" : "#f1e8d0"; c.fillRect(x - s * 0.35, by - s * 1.25, s * 0.7, s * 0.25); break;
      case "sun-temple": case "ziggurat":
        for (let i = 0; i < 4; i++) { const w = s * (1 - i * 0.22); c.fillRect(x - w, by - (i + 1) * s * 0.22, w * 2, s * 0.22); c.strokeRect(x - w, by - (i + 1) * s * 0.22, w * 2, s * 0.22); }
        if (realm === "sun-temple" && !ruined) { c.fillStyle = "#ffb050"; c.beginPath(); c.arc(x, by - s * 1.1, s * 0.18 * (1 + 0.1 * Math.sin(t * 3)), 0, 6.28); c.fill(); }
        break;
      case "grove": case "spirit-wood": case "dreaming land":
        for (let i = -2; i <= 2; i++) { c.fillStyle = ruined ? "#5a5f58" : realm === "dreaming land" ? "#c27a4a" : "#3f7a3a"; c.beginPath(); c.arc(x + i * s * 0.35, by - s * (0.5 + 0.1 * (i % 2)), s * 0.25, 0, 6.28); c.fill(); }
        break;
      case "jade court": case "shrine-isles":
        c.fillStyle = ruined ? "#77787f" : realm === "jade court" ? "#7fc4a0" : "#d8584a";
        for (let i = 0; i < 3; i++) { const w = s * (0.8 - i * 0.2); c.fillRect(x - w, by - (i + 1) * s * 0.35, w * 2, s * 0.08); c.fillRect(x - w * 0.6, by - (i + 1) * s * 0.35, w * 1.2, s * 0.3); }
        break;
      case "world-wheel":
        c.beginPath(); c.arc(x, by - s * 0.7, s * 0.6, 0, 6.28); c.stroke();
        for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + t * 0.3; c.beginPath(); c.moveTo(x, by - s * 0.7); c.lineTo(x + Math.cos(a) * s * 0.6, by - s * 0.7 + Math.sin(a) * s * 0.6); c.stroke(); }
        break;
      case "sky-tent":
        c.beginPath(); c.arc(x, by, s * 0.6, Math.PI, 0); c.fill(); c.stroke(); break;
      case "fire-temple":
        c.fillRect(x - s * 0.5, by - s * 0.6, s, s * 0.6);
        if (!ruined) { c.fillStyle = `rgba(255,${140 + 40 * Math.sin(t * 5)},60,0.9)`; c.beginPath(); c.ellipse(x, by - s * 0.8, s * 0.15, s * 0.3, 0, 0, 6.28); c.fill(); }
        break;
      case "throne of the One":
        c.fillRect(x - s * 0.12, by - s * 1.5, s * 0.24, s * 1.5);
        if (!ruined) { c.fillStyle = "rgba(255,250,220,0.8)"; c.beginPath(); c.arc(x, by - s * 1.6, s * 0.2, 0, 6.28); c.fill(); }
        break;
      case "crossroads":
        c.lineWidth = 4 * k; c.beginPath(); c.moveTo(x - s, by - s * 0.1); c.lineTo(x + s, by + s * 0.1); c.moveTo(x - s * 0.5, by + s * 0.12); c.lineTo(x + s * 0.5, by - s * 0.12); c.stroke(); break;
      default: // great hall, temple-city, river-palace
        c.fillRect(x - s * 0.8, by - s * 0.5, s * 1.6, s * 0.5); c.strokeRect(x - s * 0.8, by - s * 0.5, s * 1.6, s * 0.5); tri(s * 0.9, s * 0.35, by - s * 0.5);
        if (realm === "river-palace" && !ruined) { c.strokeStyle = "#5aa0e0"; c.lineWidth = 3 * k; c.beginPath(); c.moveTo(x - r, y + r * 0.1); c.quadraticCurveTo(x, y - r * 0.15, x + r, y + r * 0.1); c.stroke(); }
    }
  }

  private god(c: CanvasRenderingContext2D, d: Dot, t: number, k: number): void {
    const { g, x, r } = d;
    const y = d.y + Math.sin(t * 1.5 + g.id) * 2 * k;
    d.y = y;
    const col = g.demoted === "demon" ? "#b0302a" : g.color;
    const halo = c.createRadialGradient(x, y, 0, x, y, r * 2.4);
    halo.addColorStop(0, col + "aa");
    halo.addColorStop(1, col + "00");
    c.fillStyle = halo;
    c.beginPath();
    c.arc(x, y, r * (2.2 + 0.2 * Math.sin(t * 2 + g.id)), 0, 6.28);
    c.fill();
    c.fillStyle = "#15110c";
    c.strokeStyle = col;
    c.lineWidth = (this.hover?.g.id === g.id ? 3 : 1.5) * k;
    c.beginPath();
    c.arc(x, y, r, 0, 6.28);
    c.fill();
    c.stroke();
    c.fillStyle = "#fff8e6";
    c.font = `${r * 1.1}px serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(GLYPH_CHAR[g.glyph] ?? "✦", x, y + 1);
    c.textBaseline = "alphabetic";
    if (g.head) {
      c.fillStyle = "#ffe28a";
      c.font = `${r}px serif`;
      c.fillText("♛", x, y - r * 1.25);
    }
    if (g.bound) {
      c.strokeStyle = "#cfd6e0";
      c.setLineDash([3 * k, 2 * k]);
      c.beginPath();
      c.arc(x, y, r * 1.35, 0, 6.28);
      c.stroke();
      c.setLineDash([]);
    }
    if (g.tier >= 3 || this.hover?.g.id === g.id) {
      c.fillStyle = "#e8e4dc";
      c.font = `${10 * k}px Georgia, serif`;
      c.fillText(g.name, x, y + r + 12 * k);
    }
  }

  private onMove(e: PointerEvent): void {
    const rect = this.cv.getBoundingClientRect();
    const x = (e.clientX - rect.left) * devicePixelRatio, y = (e.clientY - rect.top) * devicePixelRatio;
    this.hover = this.dots.find((d) => Math.hypot(d.x - x, d.y - y) < d.r + 4) ?? null;
    this.cv.style.cursor = this.hover ? "pointer" : "default";
    if (!this.hover) return this.tip.classList.add("hidden");
    const g = this.hover.g;
    const tiers = ["a notion", "a spirit", "a minor god", "a major god", "a great god", "supreme"];
    this.tip.innerHTML = `<b>${esc(g.name)}</b>, ${esc(g.epithet)}<div class="sub">${tiers[g.tier]}${g.head ? " · rules" : ""}${g.demoted ? ` · ${g.demoted}` : ""} · ${g.stance.toLowerCase()}${g.bound ? " · bound" : ""} · ${g.belief.toLocaleString()} belief</div><div class="sub">Click to open the card</div>`;
    this.tip.style.left = `${e.clientX - rect.left + 14}px`;
    this.tip.style.top = `${e.clientY - rect.top + 12}px`;
    this.tip.classList.remove("hidden");
  }
}
