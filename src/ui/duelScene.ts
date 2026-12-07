// The duel scene (§35.8): when legends or renowned fighters meet to the death and someone is watching, the
// duel plays out: the two face each other, blows are exchanged paced by the odds, a turning point shows the
// hands laid on it, and a finishing sequence ends in the outcome the sim already decided. Cosmetic only:
// the exchange is drawn from a hash of the Moment, never from the sim's random streams.
import { drawDesign } from "../render/creature";
import { drawPortrait } from "../render/portrait";
import type { DuelFighter, MomentView } from "../sim/sagas";
import { esc } from "./entityInspector";

const hash = (n: number, k: number) => {
  let h = (n * 374761393 + k * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

interface Blow {
  t: number;
  from: 0 | 1;
  hit: boolean;
  dmg: number;
}

export class DuelScene {
  readonly el: HTMLElement;
  private cv: HTMLCanvasElement;
  private faces: (HTMLCanvasElement | null)[] = [null, null];
  private raf = 0;
  private queue: MomentView[] = [];
  private cur: MomentView | null = null;
  private t0 = 0;
  private blows: Blow[] = [];
  private len = 9000;
  reduced = false;
  onPick: (kind: "character" | "dragon" | "creature", id: number) => void = () => {};

  constructor() {
    this.el = document.createElement("div");
    this.el.id = "duel";
    this.el.className = "hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "A duel to the death");
    this.cv = document.createElement("canvas");
    this.el.appendChild(this.cv);
    const ui = document.createElement("div");
    ui.className = "duel-ui";
    this.el.appendChild(ui);
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      const who = t.closest("[data-fighter]") as HTMLElement | null;
      if (who) {
        const [k, id] = who.dataset.fighter!.split(":");
        return this.onPick(k as "character" | "dragon" | "creature", Number(id));
      }
      if (t.closest("[data-skip]")) this.finish();
    });
  }

  get playing(): boolean {
    return !!this.cur;
  }
  /** Queue a resolved duel to be shown. */
  play(m: MomentView): void {
    if (!m.duel || !m.resolved) return;
    if (this.cur?.id === m.id || this.queue.some((q) => q.id === m.id)) return;
    this.queue.push(m);
    if (!this.cur) this.next();
  }

  private next(): void {
    const m = this.queue.shift();
    if (!m) return;
    this.cur = m;
    const [a, b] = m.duel!.fighters;
    this.faces = [this.face(a), this.face(b)];
    this.bodies = [this.body(a), this.body(b)];
    this.plan(m);
    this.t0 = performance.now();
    this.len = this.reduced ? 2500 : 9000;
    this.el.classList.remove("hidden");
    const ui = this.el.querySelector(".duel-ui")!;
    const hands = m.hands.filter((h) => h.text);
    ui.innerHTML = `<div class="duel-head"><div class="duel-kind">${m.duel!.why === "throne" ? "Trial by combat" : m.duel!.why === "monster" ? "Against the legend" : "Champions"} · Year ${m.year} · ${esc(m.place)}</div>` +
      `<h2>${esc(m.title)}</h2><div class="sub">${esc(m.stakes)}</div></div>` +
      `<div class="duel-names"><a data-fighter="${a.kind}:${a.id}">${esc(a.name)}${a.arm ? `<span class="sub"> · ${esc(a.arm)}</span>` : ""}</a><a data-fighter="${b.kind}:${b.id}">${esc(b.name)}${b.arm ? `<span class="sub"> · ${esc(b.arm)}</span>` : ""}</a></div>` +
      (hands.length ? `<div class="duel-hands">${hands.map((h) => `<div class="side${h.side}">${h.god === -1 ? "✦" : h.god === -2 ? "⚔" : "☁"} ${esc(h.text)}</div>`).join("")}</div>` : "") +
      `<div class="duel-out"></div><button class="duel-skip" data-skip>Skip ▸</button>`;
    ui.querySelectorAll(".duel-names a").forEach((el, i) => {
      const f = this.faces[i];
      if (f) {
        f.className = "duel-face";
        el.prepend(f);
      }
    });
    cancelAnimationFrame(this.raf);
    const loop = () => {
      this.draw();
      if (this.cur) this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  private bodies: (HTMLCanvasElement | null)[] = [null, null];
  private face(f: DuelFighter): HTMLCanvasElement | null {
    if (f.kind !== "character" || !f.portrait) return null;
    const cv = document.createElement("canvas");
    drawPortrait(cv, f.portrait, 160);
    return cv;
  }
  private body(f: DuelFighter): HTMLCanvasElement | null {
    if (!f.design) return null;
    const cv = document.createElement("canvas");
    drawDesign(cv, f.design, 260);
    return cv;
  }

  /** the exchange: blows land more often for the side the odds favoured; the last blow is the outcome */
  private plan(m: MomentView): void {
    const pA = m.odds.find((o) => o.id === "a")?.p ?? 0.5;
    const n = 6 + Math.floor(hash(m.id, 1) * 5);
    this.blows = [];
    for (let i = 0; i < n - 1; i++) {
      const from: 0 | 1 = hash(m.id, 10 + i) < pA ? 0 : 1;
      this.blows.push({ t: 0.08 + (i / n) * 0.72, from, hit: hash(m.id, 40 + i) < 0.55, dmg: 0.06 + hash(m.id, 70 + i) * 0.12 });
    }
    const win = m.resolved === "a" ? 0 : m.resolved === "b" ? 1 : -1;
    this.blows.push({ t: 0.84, from: win === 1 ? 1 : 0, hit: true, dmg: 2 });
    if (win === -1) this.blows.push({ t: 0.86, from: 1, hit: true, dmg: 2 });
  }

  private finish(): void {
    cancelAnimationFrame(this.raf);
    this.cur = null;
    this.el.classList.add("hidden");
    this.next();
  }

  private draw(): void {
    const m = this.cur;
    if (!m) return;
    const now = performance.now();
    const k = Math.min(1, (now - this.t0) / this.len);
    const W = this.el.clientWidth, H = this.el.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.cv.width !== Math.round(W * dpr)) {
      this.cv.width = Math.round(W * dpr);
      this.cv.height = Math.round(H * dpr);
    }
    const c = this.cv.getContext("2d")!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // a darkening field under a low sky
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#120d14");
    g.addColorStop(0.6, "#2a1c16");
    g.addColorStop(1, "#0b0806");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // dust and embers
    for (let i = 0; i < 60; i++) {
      const x = (hash(i, 3) * W + now * 0.01 * (0.3 + hash(i, 4))) % W;
      const y = H * 0.35 + hash(i, 5) * H * 0.55 - ((now * 0.02 * hash(i, 6)) % (H * 0.3));
      c.fillStyle = `rgba(255,${150 + Math.floor(hash(i, 7) * 80)},90,${0.15 + hash(i, 8) * 0.3})`;
      c.fillRect(x, y, 2, 2);
    }
    // health from the blows so far
    const hp = [1, 1];
    let lastHit: Blow | null = null;
    for (const b of this.blows) if (b.t <= k && b.hit) {
      hp[1 - b.from] = Math.max(0, hp[1 - b.from] - b.dmg);
      lastHit = b;
    }
    const cx = W / 2, cy = H * 0.55;
    const gap = Math.min(W * 0.22, 260);
    // they close in, then circle
    const close = Math.min(1, k / 0.12);
    const sway = Math.sin(now / 380) * 10 * (1 - Math.max(0, k - 0.84) * 6);
    const lunge = (side: number) => {
      let off = 0;
      for (const b of this.blows) {
        const d = (k - b.t) * this.len;
        if (b.from === side && d > -250 && d < 250) off = Math.max(off, (1 - Math.abs(d) / 250) * 60);
      }
      return off;
    };
    const fallen = (side: number) => hp[side] <= 0;
    const fx = [cx - gap * (2 - close) + sway + lunge(0), cx + gap * (2 - close) - sway - lunge(1)];
    for (const side of [0, 1]) this.drawFighter(c, m.duel!.fighters[side], this.faces[side], this.bodies[side], fx[side], cy, side, fallen(side), k);
    // the clash: sparks where blows land
    if (lastHit) {
      const d = (k - lastHit.t) * this.len;
      if (d < 400) {
        const sx = cx, sy = cy - 40;
        for (let i = 0; i < 24; i++) {
          const a = hash(i, 9) * Math.PI * 2, r = (d / 400) * (30 + hash(i, 11) * 70);
          c.fillStyle = `rgba(255,${200 + Math.floor(hash(i, 12) * 55)},120,${1 - d / 400})`;
          c.fillRect(sx + Math.cos(a) * r, sy + Math.sin(a) * r, 3, 3);
        }
        if (lastHit.dmg >= 2) {
          c.fillStyle = `rgba(255,240,200,${0.35 * (1 - d / 400)})`;
          c.fillRect(0, 0, W, H);
        }
      }
    }
    // health bars
    for (const side of [0, 1]) {
      const x = side === 0 ? W * 0.08 : W * 0.62;
      c.fillStyle = "rgba(255,255,255,0.12)";
      c.fillRect(x, H * 0.24, W * 0.3, 8);
      c.fillStyle = side === 0 ? "#e8c264" : "#d9675f";
      c.fillRect(x, H * 0.24, W * 0.3 * hp[side], 8);
    }
    // the outcome
    if (k > 0.88) {
      const out = this.el.querySelector(".duel-out")!;
      if (!out.textContent) out.innerHTML = m.text ? esc(m.text) : "";
      out.classList.add("shown");
    }
    if (k >= 1 && now - this.t0 > this.len + 3500) this.finish();
  }

  private drawFighter(c: CanvasRenderingContext2D, f: DuelFighter, face: HTMLCanvasElement | null, body: HTMLCanvasElement | null, x: number, y: number, side: number, dead: boolean, k: number): void {
    c.save();
    c.translate(x, y);
    if (dead) {
      const d = Math.min(1, (k - 0.84) / 0.08);
      c.rotate((side === 0 ? -1 : 1) * d * 1.2);
      c.globalAlpha = 1 - d * 0.5;
      c.filter = `grayscale(${d})`;
    }
    if (body) {
      // the living design (§35.1): the body faces its foe; a person raises what they carry
      const s = f.kind === "dragon" ? (f.legendary ? 1.45 : 1.2) : 1;
      c.save();
      c.scale(side === 0 ? -s : s, s);
      c.drawImage(body, -130, -170, 260, 260);
      c.restore();
      if (f.kind === "character") {
        const dir = side === 0 ? 1 : -1;
        const swing = Math.sin(performance.now() / 200 + side) * 8;
        c.strokeStyle = "#cfd3d8";
        c.lineCap = "round";
        const cls = f.armCls ?? "blade";
        if (cls === "gun" || cls === "ranged") {
          c.lineWidth = 5;
          c.beginPath();
          c.moveTo(dir * 18, -40);
          c.lineTo(dir * 78, -48 + swing * 0.3);
          c.stroke();
        } else {
          c.lineWidth = cls === "blunt" || cls === "axe" ? 6 : 4;
          c.beginPath();
          c.moveTo(dir * 22, -30);
          c.lineTo(dir * 72, -110 + swing);
          c.stroke();
          if (cls === "axe" || cls === "blunt") {
            c.fillStyle = "#cfd3d8";
            c.beginPath();
            c.arc(dir * 72, -110 + swing, 9, 0, Math.PI * 2);
            c.fill();
          }
          if (cls === "arcane") {
            c.fillStyle = "rgba(190,150,255,0.8)";
            c.beginPath();
            c.arc(dir * 72, -110 + swing, 7 + Math.sin(performance.now() / 120) * 2, 0, Math.PI * 2);
            c.fill();
          }
        }
      }
    } else if (f.kind === "dragon") {
      // a dragon rears: wings, neck and the glow of its fire
      const col = f.color ?? "#c55";
      const s = f.legendary ? 1.35 : 1.1;
      c.scale(side === 0 ? s : -s, s);
      c.fillStyle = col;
      c.globalAlpha *= 0.9;
      c.beginPath();
      c.moveTo(0, 40);
      c.quadraticCurveTo(-60, -10, -150, -90);
      c.quadraticCurveTo(-70, -40, -30, -20);
      c.quadraticCurveTo(-10, -80, 20, -110);
      c.quadraticCurveTo(45, -120, 55, -100);
      c.quadraticCurveTo(25, -80, 30, -20);
      c.quadraticCurveTo(80, -40, 150, -90);
      c.quadraticCurveTo(70, -10, 40, 40);
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(255,190,90,0.9)";
      c.beginPath();
      c.arc(50, -103, 3, 0, Math.PI * 2);
      c.fill();
    } else {
      // a figure: body, a raised weapon, and the portrait as the face
      c.fillStyle = side === 0 ? "#3a3022" : "#3a2224";
      c.beginPath();
      c.moveTo(-34, 90);
      c.lineTo(-24, -10);
      c.lineTo(24, -10);
      c.lineTo(34, 90);
      c.closePath();
      c.fill();
      c.strokeStyle = "#cfd3d8";
      c.lineWidth = 4;
      c.beginPath();
      const dir = side === 0 ? 1 : -1;
      c.moveTo(dir * 20, 0);
      c.lineTo(dir * 70, -70 + Math.sin(performance.now() / 200 + side) * 8);
      c.stroke();
      if (face) c.drawImage(face, -45, -100, 90, 90);
      else {
        c.fillStyle = "#c9a27a";
        c.beginPath();
        c.arc(0, -55, 34, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }
}
