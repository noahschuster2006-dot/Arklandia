// Draws any design of the living design system (§35.1) as a full figure: gods, beasts, mythical creatures,
// dragons and people. Each body plan has a skeleton; each part's family picks a shape, its size scales it, its
// detail adds lines, its material colours it and its mark overlays it. Pure 2D canvas, deterministic.
import type { Design, Part, Slot } from "../sim/design";

const MATS = ["#a88a6a", "#b98a4a", "#d8d0c0", "#3a3330", "#d8b048", "#8a8580", "#5f8a4a", "#3f7f9f", "#9a2f2a", "#b8c0c8", "#6a4a30", "#c09040", "#5a6470", "#9a4a2a", "#3a5030", "#ece4d4", "#2a2a2c", "#4a8a6a", "#d89a3a", "#7a5a9a", "#6a7480", "#d8c8a0", "#141416", "#e8e4dc", "#2a8a5a", "#2a4a9a", "#a0203a", "#e8dcc0", "#5a7a9a", "#d8a08a"];
const MARKS = ["", "#d9c9b0", "#ffd56a", "#2a2420", "#c0504d", "#fff6c8", "#7fa860", "#3a2a20", "#8a5a3a", "#e8e0d0", "#1a1a1a", "#c8c0a8", "#5a3a2a", "#4a2a5a", "#8ad0ff", "#d8d8c8", "#8aa060", "#f0f0f0", "#ff8a3a", "#d8f0ff"];
const SIZE = [0.8, 0.9, 1, 1.12, 1.25];
/** the size class, and each design's own few percent either way (§38.2) */
const sz = (p: Part | undefined) => SIZE[p?.size ?? 2] * (0.9 + (((((p?.index ?? 0) + 1) * 2654435761) >>> 0) % 21) / 100);

type C = CanvasRenderingContext2D;
const col = (p: Part | undefined, fallback: string) => (p ? MATS[p.material] ?? fallback : fallback);
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

export function drawDesign(cv: HTMLCanvasElement, d: Design, size = 160, t = 0): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = Math.round(size * dpr);
  cv.style.width = cv.style.height = `${size}px`;
  const c = cv.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, size, size);
  c.save();
  c.translate(size / 2, size * 0.55);
  const s = (size / 160) * (({ colossal: 0.95, drake: 0.74, quadruped: 0.8, serpent: 0.82, aquatic: 0.82, avian: 0.85, insectile: 0.85 } as Record<string, number>)[d.plan] ?? 0.9);
  c.scale(s, s);
  paint(c, d, t);
  c.restore();
}

function paint(c: C, d: Design, t: number): void {
  const P = d.parts;
  const body = col(P.hide, d.palette.base);
  aura(c, P.aura, d.palette.glow, t);
  // wings and tail go behind
  if (P.wings && P.wings.family !== "none") wings(c, P.wings, d);
  switch (d.plan) {
    case "quadruped":
    case "drake":
      tail(c, P.tail, body, 1);
      quad(c, d, body);
      break;
    case "serpent":
      serpent(c, d, body);
      break;
    case "aquatic":
      fish(c, d, body);
      break;
    case "avian":
      tail(c, P.tail, body, 1);
      bird(c, d, body);
      break;
    case "insectile":
      insect(c, d, body);
      break;
    case "amorphous":
      blob(c, d, body, t);
      break;
    default:
      tail(c, P.tail, body, 0);
      biped(c, d, body);
  }
  special(c, P.special, d, t);
}

// ---- plans ----
function biped(c: C, d: Design, body: string): void {
  const P = d.parts;
  const k = sz(P.torso);
  const w = ({ slender: 22, stocky: 34, massive: 42, lean: 26, barrel: 36, plated: 34, ribbed: 26, crystal: 30, bark: 30, molten: 32, watery: 30, cloud: 38, segment: 30 } as Record<string, number>)[P.torso?.shape ?? "lean"] ?? 28;
  legs(c, P.legs, body, w * k);
  // torso
  c.fillStyle = shade(body, 0.85);
  c.beginPath();
  c.moveTo(-w * k, -40);
  c.quadraticCurveTo(-w * k * 1.1, 10, -w * k * 0.7, 40);
  c.lineTo(w * k * 0.7, 40);
  c.quadraticCurveTo(w * k * 1.1, 10, w * k, -40);
  c.closePath();
  c.fill();
  detail(c, P.torso, -w * k, -40, w * k * 2, 80);
  markings(c, P.markings, w * k);
  adorn(c, P.adornment, w * k);
  arms(c, P.arms, body, w * k, d.plan === "many_limbed");
  head(c, d, 0, -62, body);
}

function quad(c: C, d: Design, body: string): void {
  const P = d.parts;
  const k = sz(P.torso);
  c.fillStyle = shade(body, 0.6);
  const legsN = P.legs?.shape === "six" ? 6 : 4;
  for (let i = 0; i < legsN; i++) {
    const x = -38 * k + (i * 76 * k) / (legsN - 1);
    c.fillRect(x - 5, 5, 10, 38);
    if (P.legs?.shape === "hooves") {
      c.fillStyle = "#2a2420";
      c.fillRect(x - 6, 40, 12, 5);
      c.fillStyle = shade(body, 0.6);
    }
  }
  c.fillStyle = shade(body, 0.85);
  c.beginPath();
  c.ellipse(0, 0, 50 * k, 24 * k, 0, 0, Math.PI * 2);
  c.fill();
  detail(c, P.torso, -50 * k, -24 * k, 100 * k, 48 * k);
  markings(c, P.markings, 40 * k);
  // neck to head
  c.strokeStyle = shade(body, 0.85);
  c.lineWidth = 16 * k;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(38 * k, -8);
  c.quadraticCurveTo(55 * k, -30, 58 * k, -40);
  c.stroke();
  head(c, d, 60 * k, -48, body, 0.75);
}

function serpent(c: C, d: Design, body: string): void {
  const k = sz(d.parts.torso);
  c.strokeStyle = shade(body, 0.85);
  c.lineCap = "round";
  c.lineWidth = 18 * k;
  c.beginPath();
  c.moveTo(-60, 40);
  c.bezierCurveTo(-10, 60, -60, -10, 0, 0);
  c.bezierCurveTo(50, 10, 40, -40, 20, -45);
  c.stroke();
  c.strokeStyle = MARKS[d.parts.markings?.mark ?? 0] || shade(body, 1.2);
  c.lineWidth = 2;
  c.setLineDash([4, 6]);
  c.stroke();
  c.setLineDash([]);
  head(c, d, 18, -55, body, 0.7);
}

function fish(c: C, d: Design, body: string): void {
  const k = sz(d.parts.torso);
  c.fillStyle = shade(body, 0.85);
  c.beginPath();
  c.ellipse(0, 0, 55 * k, 22 * k, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(-50 * k, 0);
  c.lineTo(-80 * k, -22);
  c.lineTo(-80 * k, 22);
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(-5, -20 * k);
  c.lineTo(15, -40 * k);
  c.lineTo(25, -18 * k);
  c.fill();
  markings(c, d.parts.markings, 40 * k);
  head(c, d, 50 * k, -4, body, 0.6);
}

function bird(c: C, d: Design, body: string): void {
  const k = sz(d.parts.torso);
  legs(c, d.parts.legs, body, 14);
  c.fillStyle = shade(body, 0.85);
  c.beginPath();
  c.ellipse(0, 0, 30 * k, 38 * k, -0.2, 0, Math.PI * 2);
  c.fill();
  markings(c, d.parts.markings, 26 * k);
  head(c, d, 10, -48 * k, body, 0.7);
}

function insect(c: C, d: Design, body: string): void {
  const k = sz(d.parts.torso);
  c.strokeStyle = shade(body, 0.5);
  c.lineWidth = 3;
  for (let i = 0; i < 3; i++) for (const sgn of [-1, 1]) {
    c.beginPath();
    c.moveTo(sgn * 10, -5 + i * 14);
    c.lineTo(sgn * 40, -15 + i * 16);
    c.lineTo(sgn * 50, 30 + i * 6);
    c.stroke();
  }
  c.fillStyle = shade(body, 0.85);
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.ellipse(0, -10 + i * 22, (18 - i * 2) * k * (i === 2 ? 1.4 : 1), 13 * k, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (d.parts.arms && d.parts.arms.family !== "none") arms(c, d.parts.arms, body, 16, false);
  head(c, d, 0, -38, body, 0.65);
}

function blob(c: C, d: Design, body: string, t: number): void {
  c.fillStyle = shade(body, 0.8);
  c.globalAlpha = 0.85;
  c.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 45 + Math.sin(a * 3 + t * 2) * 8 + Math.cos(a * 5) * 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.9;
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.fill();
  c.globalAlpha = 1;
  eyes(c, d.parts.eyes, 0, -8, 1.2, d.palette.glow);
  markings(c, d.parts.markings, 30);
}

// ---- parts ----
function head(c: C, d: Design, x: number, y: number, body: string, k0 = 1): void {
  const P = d.parts;
  const h = P.head;
  const k = SIZE[h?.size ?? 2] * k0;
  const skin = h?.shape === "flame" ? d.palette.glow : h?.shape === "stone" ? "#8a8580" : h?.shape === "skull" ? "#e8e0d0" : body;
  c.save();
  c.translate(x, y);
  // hair behind
  hair(c, P.hair, k, d.palette.glow);
  c.fillStyle = skin;
  c.beginPath();
  switch (h?.shape) {
    case "long": c.ellipse(0, 0, 14 * k, 22 * k, 0, 0, Math.PI * 2); break;
    case "broad": c.ellipse(0, 0, 22 * k, 17 * k, 0, 0, Math.PI * 2); break;
    case "snout": case "horse": c.ellipse(6 * k, 2 * k, 22 * k, 13 * k, 0.15, 0, Math.PI * 2); break;
    case "wedge": c.moveTo(-14 * k, -12 * k); c.lineTo(28 * k, 0); c.lineTo(-14 * k, 14 * k); c.closePath(); break;
    case "fish": c.ellipse(4 * k, 0, 20 * k, 12 * k, 0, 0, Math.PI * 2); break;
    case "insect": c.ellipse(0, 0, 14 * k, 12 * k, 0, 0, Math.PI * 2); break;
    case "hood": c.ellipse(0, 0, 22 * k, 20 * k, 0, 0, Math.PI * 2); break;
    case "maned": c.ellipse(0, 0, 18 * k, 18 * k, 0, 0, Math.PI * 2); break;
    default: c.ellipse(0, 0, 17 * k, 19 * k, 0, 0, Math.PI * 2);
  }
  c.fill();
  if (h?.shape === "beak") {
    c.fillStyle = "#d8a84a";
    c.beginPath();
    c.moveTo(10 * k, -4 * k);
    c.lineTo(30 * k, 4 * k);
    c.lineTo(10 * k, 8 * k);
    c.fill();
  }
  if (h?.shape === "many") {
    for (const sx of [-1, 1]) {
      c.fillStyle = shade(skin, 0.8);
      c.beginPath();
      c.ellipse(sx * 20 * k, 4 * k, 10 * k, 13 * k, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (h?.shape === "mask") {
    c.fillStyle = "#e8d8b0";
    c.fillRect(-12 * k, -12 * k, 24 * k, 22 * k);
  }
  detail(c, h, -15 * k, -18 * k, 30 * k, 36 * k);
  if (h?.shape !== "eyeless") eyes(c, P.eyes, 0, -3 * k, k, d.palette.glow);
  mouth(c, P.mouth, k);
  horns(c, P.horns, k, d.palette.glow);
  c.restore();
}

function eyes(c: C, e: Part | undefined, x: number, y: number, k: number, glow: string): void {
  const shape = e?.shape ?? "round";
  const color = shape === "glow" || shape === "ember" || shape === "star" ? glow : shape === "hollow" ? "#000" : shape === "blind" ? "#eee" : "#1a1410";
  c.fillStyle = color;
  if (shape === "one") {
    c.beginPath();
    c.arc(x, y, 7 * k, 0, Math.PI * 2);
    c.fill();
    return;
  }
  const n = shape === "many" ? 5 : 2;
  for (let i = 0; i < n; i++) {
    const ex = x + (n === 2 ? (i ? 6 : -6) : (i - 2) * 5) * k;
    const ey = y + (n === 2 ? 0 : -Math.abs(i - 2) * 2) * k;
    c.beginPath();
    if (shape === "slit" || shape === "narrow" || shape === "almond") c.ellipse(ex, ey, 3.2 * k, 1.6 * k, 0, 0, Math.PI * 2);
    else c.arc(ex, ey, (shape === "bright" ? 3 : 2.2) * k, 0, Math.PI * 2);
    c.fill();
    if (shape === "glow" || shape === "ember" || shape === "star") {
      c.fillStyle = "rgba(255,255,255,0.8)";
      c.fillRect(ex - 0.6, ey - 0.6, 1.2, 1.2);
      c.fillStyle = color;
    }
  }
}

function mouth(c: C, m: Part | undefined, k: number): void {
  if (!m || m.family === "none") return;
  c.strokeStyle = "#2a1a14";
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(-5 * k, 9 * k);
  c.quadraticCurveTo(0, (m.shape === "smile" ? 13 : 10) * k, 5 * k, 9 * k);
  c.stroke();
  c.fillStyle = "#f2ead8";
  if (m.shape === "tusk") for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 5 * k, 9 * k); c.lineTo(sx * 7 * k, 2 * k); c.lineTo(sx * 3 * k, 9 * k); c.fill(); }
  if (m.shape === "fangs") for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 3 * k, 9 * k); c.lineTo(sx * 2 * k, 14 * k); c.lineTo(sx * 1 * k, 9 * k); c.fill(); }
  if (m.shape === "beard") { c.fillStyle = "#6a4a2a"; c.beginPath(); c.moveTo(-10 * k, 6 * k); c.lineTo(0, 26 * k); c.lineTo(10 * k, 6 * k); c.fill(); }
  if (m.shape === "breath") { c.fillStyle = "rgba(255,140,40,0.8)"; c.beginPath(); c.moveTo(4 * k, 9 * k); c.lineTo(30 * k, 2 * k); c.lineTo(30 * k, 18 * k); c.fill(); }
  if (m.shape === "tendrils") { c.strokeStyle = "#5a7a6a"; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 3 * k, 10 * k); c.quadraticCurveTo(i * 5 * k, 18 * k, i * 3 * k, 24 * k); c.stroke(); } }
}

function horns(c: C, h: Part | undefined, k: number, glow: string): void {
  if (!h || h.family === "none") return;
  c.fillStyle = h.shape === "crown" || h.shape === "halo" ? "#e8c050" : MATS[h.material] ?? "#d8d0c0";
  c.strokeStyle = c.fillStyle;
  switch (h.shape) {
    case "pears": case "lears": case "rears":
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 15 * k, -2 * k); c.lineTo(sx * (h.shape === "lears" ? 32 : h.shape === "pears" ? 24 : 19) * k, (h.shape === "rears" ? 0 : -10) * k); c.lineTo(sx * 15 * k, 6 * k); c.fill(); }
      break;
    case "halo":
      c.strokeStyle = glow;
      c.lineWidth = 2.5;
      c.beginPath();
      c.ellipse(0, -26 * k, 16 * k, 5 * k, 0, 0, Math.PI * 2);
      c.stroke();
      break;
    case "crown":
      c.beginPath();
      c.moveTo(-12 * k, -16 * k);
      for (let i = 0; i <= 4; i++) c.lineTo(-12 * k + i * 6 * k, (i % 2 ? -22 : -30) * k);
      c.lineTo(12 * k, -16 * k);
      c.fill();
      break;
    case "antler": case "branch":
      c.lineWidth = 2.4;
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 8 * k, -16 * k); c.lineTo(sx * 18 * k, -36 * k); c.moveTo(sx * 13 * k, -26 * k); c.lineTo(sx * 24 * k, -28 * k); c.moveTo(sx * 16 * k, -32 * k); c.lineTo(sx * 12 * k, -42 * k); c.stroke(); }
      break;
    case "spikes":
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 6 * k - 3, -16 * k); c.lineTo(i * 6 * k, -30 * k); c.lineTo(i * 6 * k + 3, -16 * k); c.fill(); }
      break;
    case "feelers":
      c.lineWidth = 1.5;
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 5 * k, -16 * k); c.quadraticCurveTo(sx * 20 * k, -40 * k, sx * 28 * k, -34 * k); c.stroke(); }
      break;
    default:
      // ram, bull, tusks, crest, fins
      c.lineWidth = 4 * k;
      c.lineCap = "round";
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 10 * k, -14 * k); c.quadraticCurveTo(sx * 30 * k, -24 * k, sx * (h.shape === "ram" ? 22 : 30) * k, (h.shape === "ram" ? -2 : -30) * k); c.stroke(); }
  }
}

function hair(c: C, h: Part | undefined, k: number, glow: string): void {
  if (!h || h.family === "none" || h.shape === "shaved") return;
  const colr = h.shape === "flames" ? glow : h.shape === "vines" || h.shape === "weed" ? "#4a7a3a" : h.shape === "stars" ? "#2a2a5a" : h.shape === "smoke" ? "rgba(80,80,90,0.7)" : MATS[h.material] ?? "#4a3020";
  c.fillStyle = colr;
  c.beginPath();
  if (h.shape === "long" || h.shape === "braids" || h.shape === "weed" || h.shape === "vines") c.ellipse(0, 6 * k, 20 * k, 30 * k, 0, 0, Math.PI * 2);
  else if (h.shape === "mane") c.arc(0, 0, 28 * k, 0, Math.PI * 2);
  else if (h.shape === "flames") for (let i = -3; i <= 3; i++) { c.moveTo(i * 6 * k - 4, -12 * k); c.lineTo(i * 6 * k, -36 * k + Math.abs(i) * 4 * k); c.lineTo(i * 6 * k + 4, -12 * k); }
  else if (h.shape === "topknot") { c.ellipse(0, -16 * k, 18 * k, 8 * k, 0, 0, Math.PI * 2); c.moveTo(0, -24 * k); c.arc(0, -28 * k, 5 * k, 0, Math.PI * 2); }
  else c.ellipse(0, -8 * k, 20 * k, 16 * k, 0, 0, Math.PI * 2);
  c.fill();
  if (h.shape === "stars") for (let i = 0; i < 6; i++) { c.fillStyle = "#fff"; c.fillRect(-14 * k + i * 5 * k, -14 * k + (i % 3) * 4 * k, 1.5, 1.5); }
}

function arms(c: C, a: Part | undefined, body: string, w: number, many: boolean): void {
  if (!a || a.family === "none") return;
  const n = a.shape === "many" || many ? 3 : 1;
  c.strokeStyle = a.shape === "flame" ? "#ff8a3a" : a.shape === "bone" ? "#e8e0d0" : a.shape === "branches" ? "#6a4a2a" : a.shape === "tentacles" ? "#5a7a8a" : shade(body, 0.75);
  c.lineWidth = a.shape === "muscled" ? 12 : 8;
  c.lineCap = "round";
  for (let i = 0; i < n; i++) for (const sx of [-1, 1]) {
    c.beginPath();
    c.moveTo(sx * w * 0.95, -32 + i * 12);
    if (a.shape === "tentacles") c.bezierCurveTo(sx * (w + 30), -10 + i * 10, sx * (w + 5), 20, sx * (w + 25), 30 + i * 6);
    else c.quadraticCurveTo(sx * (w + 18), -10 + i * 14, sx * (w + 10 + i * 8), 18 + i * 8);
    c.stroke();
    if (a.shape === "claws" || a.shape === "pincers") {
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(sx * (w + 10 + i * 8), 18 + i * 8);
      c.lineTo(sx * (w + 16 + i * 8), 26 + i * 8);
      c.stroke();
      c.lineWidth = 8;
    }
  }
}

function legs(c: C, l: Part | undefined, body: string, w: number): void {
  if (!l || l.family === "none") return;
  c.strokeStyle = l.shape === "roots" ? "#6a4a2a" : l.shape === "smoke" ? "rgba(90,90,100,0.6)" : shade(body, 0.7);
  c.lineWidth = l.shape === "pillars" ? 16 : 9;
  c.lineCap = "round";
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.moveTo(sx * w * 0.4, 36);
    if (l.shape === "roots") {
      c.lineTo(sx * w * 0.5, 62);
      c.moveTo(sx * w * 0.5, 62);
      c.lineTo(sx * w * 0.9, 74);
      c.moveTo(sx * w * 0.5, 62);
      c.lineTo(sx * w * 0.2, 76);
    } else c.lineTo(sx * w * 0.5, 74);
    c.stroke();
  }
  if (l.shape === "hooves" || l.shape === "talons") {
    c.fillStyle = "#2a2420";
    for (const sx of [-1, 1]) c.fillRect(sx * w * 0.5 - 6, 72, 12, 5);
  }
}

function wings(c: C, wg: Part, d: Design): void {
  const k = SIZE[wg.size];
  const colr = wg.shape === "fire" ? d.palette.glow : wg.shape === "light" ? "#fff6c8" : wg.shape === "shadow" ? "rgba(20,20,30,0.85)" : wg.shape === "insect" ? "rgba(220,240,255,0.45)" : MATS[wg.material] ?? "#7a6a5a";
  c.fillStyle = colr;
  const pairs = wg.shape === "four" ? 2 : 1;
  for (let p = 0; p < pairs; p++) for (const sx of [-1, 1]) {
    c.beginPath();
    c.moveTo(sx * 10, -40 + p * 26);
    c.quadraticCurveTo(sx * 70 * k, -90 + p * 30, sx * 92 * k, -50 + p * 30);
    if (wg.shape === "leather" || wg.shape === "tattered") {
      for (let i = 0; i < 4; i++) c.quadraticCurveTo(sx * (80 - i * 16) * k, -30 + p * 30 + (i % 2) * 10, sx * (70 - i * 18) * k, -20 + p * 30);
    } else c.quadraticCurveTo(sx * 60 * k, -10 + p * 30, sx * 10, -10 + p * 26);
    c.closePath();
    c.fill();
  }
}

function tail(c: C, tl: Part | undefined, body: string, quadruped: number): void {
  if (!tl || tl.family === "none") return;
  c.strokeStyle = tl.shape === "flame" ? "#ff8a3a" : shade(body, 0.75);
  c.lineWidth = tl.shape === "fish" || tl.shape === "serpent" ? 10 : 6;
  c.lineCap = "round";
  const n = tl.shape === "many" ? 3 : 1;
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.moveTo(quadruped ? -45 : -6, quadruped ? -4 : 34);
    c.quadraticCurveTo(-80 + i * 6, 20 - i * 10, -88 + i * 10, -18 - i * 12);
    c.stroke();
  }
  if (tl.shape === "barbed") {
    c.fillStyle = shade(body, 0.6);
    c.beginPath();
    c.moveTo(-88, -18);
    c.lineTo(-98, -28);
    c.lineTo(-80, -26);
    c.fill();
  }
}

function aura(c: C, a: Part | undefined, glow: string, t: number): void {
  if (!a || a.family === "none") return;
  const g = c.createRadialGradient(0, -20, 10, 0, -20, 95);
  const colr = a.shape === "shadow" ? "rgba(10,10,20," : a.shape === "mist" ? "rgba(200,220,230," : null;
  g.addColorStop(0, colr ? colr + "0.5)" : glow + "aa");
  g.addColorStop(1, colr ? colr + "0)" : glow + "00");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, -20, 95 + Math.sin(t * 2) * 4, 0, Math.PI * 2);
  c.fill();
}

function markings(c: C, m: Part | undefined, w: number): void {
  if (!m || m.family === "none") return;
  c.strokeStyle = m.shape === "veins" ? "#ff9a4a" : m.shape === "runes" ? "#9ad0ff" : m.shape === "starmarks" ? "#fff" : MARKS[m.mark] || "rgba(30,20,15,0.6)";
  c.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    const y = -28 + i * 14;
    if (m.shape === "spots" || m.shape === "starmarks") c.arc(((i * 37) % 30) - 15, y, 2.5, 0, Math.PI * 2);
    else if (m.shape === "runes") { c.moveTo(-6, y); c.lineTo(0, y - 6); c.lineTo(6, y); }
    else { c.moveTo(-w * 0.6, y); c.lineTo(w * 0.6, y + (m.shape === "scars" ? 6 : 0)); }
    c.stroke();
  }
}

function adorn(c: C, a: Part | undefined, w: number): void {
  if (!a || a.family === "none") return;
  c.fillStyle = a.shape === "jewels" ? "#6fd3ff" : a.shape === "armour" ? "#9aa0a8" : a.shape === "robes" ? "#5a3a7a" : a.shape === "garlands" ? "#7fb060" : "#c8a050";
  if (a.shape === "robes" || a.shape === "armour") c.fillRect(-w * 0.8, -10, w * 1.6, 50);
  else if (a.shape === "chains") { c.strokeStyle = "#888"; c.lineWidth = 2; c.setLineDash([3, 2]); c.beginPath(); c.moveTo(-w, -30); c.lineTo(w, 20); c.stroke(); c.setLineDash([]); }
  else { c.beginPath(); c.ellipse(0, -36, w * 0.6, 5, 0, 0, Math.PI * 2); c.fill(); }
}

function detail(c: C, p: Part | undefined, x: number, y: number, w: number, h: number): void {
  if (!p || !p.detail) return;
  c.strokeStyle = "rgba(0,0,0,0.18)";
  c.lineWidth = 1;
  const n = 2 + (p.detail % 4);
  if (p.detail >= 8) {
    // the newer textures: scales, feathers, etching, beads, knots, glints, fur, spines
    const k = p.detail - 8;
    c.strokeStyle = k === 5 ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.2)";
    for (let i = 0; i < 10 + k * 2; i++) {
      const px = x + w * (0.1 + ((i * 37) % 80) / 100), py = y + h * (0.1 + ((i * 53) % 80) / 100);
      c.beginPath();
      if (k === 0 || k === 1) c.arc(px, py, 3 + k * 2, 0, Math.PI);
      else if (k === 3) c.arc(px, py, 1.5, 0, Math.PI * 2);
      else if (k === 6) { c.moveTo(px, py); c.lineTo(px + 2, py + 6); }
      else if (k === 7) { c.moveTo(px, py); c.lineTo(px, py - 6); }
      else { c.moveTo(px - 3, py); c.lineTo(px + 3, py + (k === 4 ? 3 : 0)); }
      c.stroke();
    }
    return;
  }
  for (let i = 1; i <= n; i++) {
    c.beginPath();
    if (p.detail % 2) { c.moveTo(x + (w * i) / (n + 1), y + h * 0.15); c.lineTo(x + (w * i) / (n + 1), y + h * 0.85); }
    else { c.moveTo(x + w * 0.15, y + (h * i) / (n + 1)); c.lineTo(x + w * 0.85, y + (h * i) / (n + 1)); }
    c.stroke();
  }
}

function special(c: C, s: Part | undefined, d: Design, t: number): void {
  if (!s || s.family === "none") return;
  if (s.shape === "burning") {
    for (let i = 0; i < 14; i++) {
      c.fillStyle = `rgba(255,${120 + i * 8},40,0.6)`;
      c.fillRect(Math.sin(i * 7 + t * 3) * 40, -60 + ((i * 13 + t * 40) % 110), 3, 6);
    }
  } else if (s.shape === "third") {
    c.fillStyle = d.palette.glow;
    c.beginPath();
    c.arc(0, -72, 3, 0, Math.PI * 2);
    c.fill();
  } else if (s.shape === "crystals") {
    c.fillStyle = "rgba(180,220,255,0.8)";
    for (const [x, y] of [[-30, -20], [28, -10], [-20, 20]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5, y - 14); c.lineTo(x + 10, y); c.fill(); }
  } else if (s.shape === "twoheads") {
    c.save();
    c.globalAlpha = 0.9;
    c.scale(0.8, 0.8);
    head(c, d, -34, -70, d.palette.base);
    c.restore();
  }
}
export type { Slot };
