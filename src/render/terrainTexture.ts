// Renders the hex world as a smooth, continuous landscape texture (§14.1):
// blended biome colours, hillshade, an ink coastline and small terrain glyphs.
import { WrappedNoise } from "../sim/noise";
import { Rng, hashSeed } from "../sim/rng";
import { Biome, type World } from "../sim/types";
import { hex, type MapMode, mix, type RGB, tileColor } from "./palette";

const INK: RGB = hex("#2b2823");

function hash01(i: number, salt: number): number {
  let h = Math.imul(i ^ (salt * 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function terrainSize(world: World, pxPerUnit: number): { width: number; height: number } {
  return {
    width: Math.round(world.grid.unitWidth * pxPerUnit),
    height: Math.round(world.grid.unitHeight * pxPerUnit),
  };
}

/** Fields are built on a coarse grid (FIELD px per map unit), blurred, then upsampled. */
const FIELD = 5;

function boxBlur(src: Float32Array, w: number, h: number, r: number, wrapX: boolean): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) {
      const x = wrapX ? ((k % w) + w) % w : Math.max(0, Math.min(w - 1, k));
      acc += src[y * w + x];
    }
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / n;
      const xo = wrapX ? (((x - r) % w) + w) % w : Math.max(0, x - r);
      const xi = wrapX ? (x + r + 1) % w : Math.min(w - 1, x + r + 1);
      acc += src[y * w + xi] - src[y * w + xo];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += tmp[Math.max(0, Math.min(h - 1, k)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / n;
      const yo = Math.max(0, y - r);
      const yi = Math.min(h - 1, y + r + 1);
      acc += tmp[yi * w + x] - tmp[yo * w + x];
    }
  }
  return out;
}
const blur2 = (a: Float32Array, w: number, h: number, r: number) => boxBlur(boxBlur(a, w, h, r, true), w, h, r, true);

export function buildTerrainCanvas(world: World, mode: MapMode, S: number): HTMLCanvasElement {
  const { grid, tiles } = world;
  const N = grid.count;
  const { width: Wpx, height: Hpx } = terrainSize(world, S);
  const unitW = grid.unitWidth;

  // Per-tile colours for this mode.
  const col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const c = tileColor(world, i, mode);
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
  }

  // ---- 1. coarse fields by barycentric interpolation over the dual triangle lattice ----
  const fw = Math.round(unitW * FIELD);
  const fh = Math.round(grid.unitHeight * FIELD);
  const FN = fw * fh;
  const fL = new Float32Array(FN);
  const fE = new Float32Array(FN);
  const fLand = [new Float32Array(FN), new Float32Array(FN), new Float32Array(FN)];
  const fSea = [new Float32Array(FN), new Float32Array(FN), new Float32Array(FN)];
  const maxY = grid.cy[N - 1];
  // nearest same-kind colour for each tile (so land colour never bleeds into sea and vice versa)
  const nearestOf = (h: number, wantLand: number): number => {
    if (tiles.land[h] === wantLand) return h;
    for (let k = 0; k < 6; k++) {
      const n = grid.neighbors[h * 6 + k];
      if (n >= 0 && tiles.land[n] === wantLand) return n;
    }
    return h;
  };
  for (let fy = 0; fy < fh; fy++) {
    const uy = Math.min(maxY, Math.max(1, (fy + 0.5) / FIELD));
    for (let fx = 0; fx < fw; fx++) {
      const ux = (fx + 0.5) / FIELD;
      const h = grid.fromPoint(ux, uy);
      if (h < 0) continue;
      let ox = ux - grid.cx[h];
      if (ox > unitW / 2) ox -= unitW; else if (ox < -unitW / 2) ox += unitW;
      const oy = uy - grid.cy[h];
      // the two neighbours whose directions bracket the offset
      let a = -1, b = -1, da = -Infinity, db = -Infinity;
      let ax = 0, ay = 0, bx = 0, by = 0;
      for (let k = 0; k < 6; k++) {
        const n = grid.neighbors[h * 6 + k];
        if (n < 0) continue;
        let vx = grid.cx[n] - grid.cx[h];
        if (vx > unitW / 2) vx -= unitW; else if (vx < -unitW / 2) vx += unitW;
        const vy = grid.cy[n] - grid.cy[h];
        const d = (vx * ox + vy * oy) / Math.hypot(vx, vy);
        if (d > da) { db = da; b = a; bx = ax; by = ay; da = d; a = n; ax = vx; ay = vy; }
        else if (d > db) { db = d; b = n; bx = vx; by = vy; }
      }
      const p = fy * fw + fx;
      let wh = 1, wa = 0, wb = 0;
      if (a >= 0 && b >= 0) {
        const det = ax * by - bx * ay;
        if (Math.abs(det) > 1e-6) {
          wa = (ox * by - bx * oy) / det;
          wb = (ax * oy - ox * ay) / det;
          wa = Math.max(0, wa); wb = Math.max(0, wb);
          wh = Math.max(0, 1 - wa - wb);
          const s = wh + wa + wb; wh /= s; wa /= s; wb /= s;
        }
      }
      const ids = [h, a < 0 ? h : a, b < 0 ? h : b];
      const ws = [wh, wa, wb];
      let L = 0, E = 0;
      for (let k = 0; k < 3; k++) {
        const t = ids[k];
        L += tiles.land[t] * ws[k];
        E += tiles.elevation[t] * ws[k];
        const tl = nearestOf(t, 1), ts = nearestOf(t, 0);
        for (let c = 0; c < 3; c++) {
          fLand[c][p] += col[tl * 3 + c] * ws[k];
          fSea[c][p] += col[ts * 3 + c] * ws[k];
        }
      }
      fL[p] = L;
      fE[p] = E;
    }
  }

  // ---- 2. smooth the fields -------------------------------------------------------------
  const L2 = blur2(fL, fw, fh, 1);
  // Natural, ragged coastlines: fractal noise only near the shore (keeps the sim's land/sea intact).
  const coastNoise = new WrappedNoise(new Rng(hashSeed("coast", world.params.seed)), unitW);
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      const p = y * fw + x;
      const near = 1 - Math.abs(L2[p] - 0.5) * 2; // 1 at the coast, 0 deep inland/offshore
      if (near <= 0) continue;
      const ux = (x + 0.5) / FIELD, uy = (y + 0.5) / FIELD;
      L2[p] += coastNoise.fbm(ux, uy, 0.55, 3, 0.55) * 0.22 * near;
    }
  }
  const E2 = blur2(fE, fw, fh, 2);
  const land2 = fLand.map((f) => blur2(f, fw, fh, 1));
  const sea2 = fSea.map((f) => blur2(blur2(f, fw, fh, 4), fw, fh, 3));
  // hillshade per field cell (light from the north-west)
  const shade = new Float32Array(FN);
  const kShade = 2.4 * FIELD;
  for (let y = 0; y < fh; y++) {
    const up = Math.max(0, y - 1), dn = Math.min(fh - 1, y + 1);
    for (let x = 0; x < fw; x++) {
      const l = y * fw + (x === 0 ? fw - 1 : x - 1);
      const r = y * fw + (x === fw - 1 ? 0 : x + 1);
      const s = 1 + ((E2[r] - E2[l]) * 0.75 + (E2[dn * fw + x] - E2[up * fw + x]) * 0.75) * kShade;
      shade[y * fw + x] = Math.max(0.6, Math.min(1.32, s));
    }
  }

  // ---- 3. full-resolution pass: bilinear sampling, coastline ink, shallow-water halo ----
  const img = new ImageData(Wpx, Hpx);
  const data = img.data;
  const scale = FIELD / S;
  const inkWidthPx = Math.max(1.2, S * 0.09);
  for (let py = 0; py < Hpx; py++) {
    const gy = Math.max(0, Math.min(fh - 1.001, (py + 0.5) * scale - 0.5));
    const y0 = Math.floor(gy), ty = gy - y0, y1 = Math.min(fh - 1, y0 + 1);
    for (let px = 0; px < Wpx; px++) {
      let gx = (px + 0.5) * scale - 0.5;
      if (gx < 0) gx += fw;
      const x0 = Math.floor(gx) % fw, tx = gx - Math.floor(gx), x1 = (x0 + 1) % fw;
      const i00 = y0 * fw + x0, i10 = y0 * fw + x1, i01 = y1 * fw + x0, i11 = y1 * fw + x1;
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      const bil = (f: Float32Array) => f[i00] * w00 + f[i10] * w10 + f[i01] * w01 + f[i11] * w11;
      const L = bil(L2);
      const o = (py * Wpx + px) * 4;
      // |grad L| in per-pixel units, for a constant-width coastline
      const gLx = ((L2[i10] - L2[i00]) * (1 - ty) + (L2[i11] - L2[i01]) * ty) * scale;
      const gLy = ((L2[i01] - L2[i00]) * (1 - tx) + (L2[i11] - L2[i10]) * tx) * scale;
      const grad = Math.max(1e-4, Math.hypot(gLx, gLy));
      const distPx = (L - 0.5) / grad; // signed distance to the coast in pixels
      let r: number, g: number, b: number;
      if (distPx >= 0) {
        const s = bil(shade);
        r = bil(land2[0]) * s; g = bil(land2[1]) * s; b = bil(land2[2]) * s;
        if (distPx < inkWidthPx) {
          const a = 0.88 * (1 - distPx / inkWidthPx) ** 0.6;
          r += (INK[0] - r) * a; g += (INK[1] - g) * a; b += (INK[2] - b) * a;
        }
      } else {
        r = bil(sea2[0]); g = bil(sea2[1]); b = bil(sea2[2]);
        const halo = -distPx / (S * 0.55);
        if (halo < 1) {
          const a = (1 - halo) * 0.3;
          r += (206 - r) * a; g += (224 - g) * a; b += (228 - b) * a;
        }
      }
      data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = Wpx;
  canvas.height = Hpx;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(img, 0, 0);
  if (mode === "biome" || mode === "dragons") drawGlyphs(ctx, world, S, Wpx, mode === "dragons");
  return canvas;
}

/** Small hand-drawn-style marks: peaks, hills, trees, reeds, dunes. */
function drawGlyphs(ctx: CanvasRenderingContext2D, world: World, S: number, Wpx: number, muted: boolean) {
  const { grid, tiles } = world;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha = muted ? 0.45 : 1;
  const draw = (x: number, y: number, fn: (x: number, y: number) => void) => {
    fn(x, y);
    if (x < S * 2) fn(x + Wpx, y);
    if (x > Wpx - S * 2) fn(x - Wpx, y);
  };
  const toCss = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

  // every world draws its land in its own hand: the same tile in two worlds gets different marks (§38.4)
  const ws = Math.imul(world.params.seed | 0, 0x2c1b3c6d) >>> 0;
  const h = (i: number, salt: number) => hash01((i ^ ws) >>> 0, salt);
  const tint = (c: RGB, i: number, salt: number, amt: number): string => {
    const k = 1 + (h(i, salt) - 0.5) * amt, g = (h(i, salt + 1) - 0.5) * amt * 40;
    return toCss([c[0] * k + g * 0.3, c[1] * k + g * 0.5, c[2] * k - g * 0.2]);
  };
  // the world's own rock and its favoured mountain and hill hands
  const rockBase: RGB = mix([185, 177, 164], [[150, 140, 150], [190, 160, 130], [140, 150, 130], [175, 170, 175]][Math.floor(h(0, 900) * 4)] as RGB, h(0, 901) * 0.6);
  const favPeak = Math.floor(h(0, 902) * 6);
  const favHill = Math.floor(h(0, 903) * 5);
  const stroke = (w: number) => { ctx.strokeStyle = "rgba(43,40,35,0.75)"; ctx.lineWidth = Math.max(1, S * w); };

  const peak = (i: number, p: number, x: number, y: number, w: number, hgt: number, snow: boolean) => {
    const style = h(i, 80 + p) < 0.5 ? favPeak : Math.floor(h(i, 82 + p) * 6);
    const lit = snow ? "#f3f4f2" : tint(rockBase, i, 84 + p, 0.25);
    const dark = snow ? "#b9c2c8" : tint([rockBase[0] * 0.66, rockBase[1] * 0.64, rockBase[2] * 0.62], i, 86 + p, 0.25);
    const base = y + hgt * 0.35, top = y - hgt * 0.65;
    // the ridge outline, from left foot to right foot
    let pts: [number, number][];
    switch (style) {
      case 1: pts = [[x - w, base], [x - w * 0.45, y - hgt * 0.1], [x - w * 0.2, y - hgt * 0.3], [x, top], [x + w * 0.3, y - hgt * 0.2], [x + w, base]]; break; // jagged
      case 2: pts = [[x - w, base], [x - w * 0.35, top + hgt * 0.15], [x + w * 0.35, top + hgt * 0.15], [x + w, base]]; break; // flat-topped
      case 3: pts = [[x - w, base], [x - w * 0.1, top], [x + w * 0.15, y - hgt * 0.35], [x + w, base]]; break; // leaning crag
      case 4: pts = [[x - w, base], [x - w * 0.5, y - hgt * 0.35], [x - w * 0.3, y - hgt * 0.25], [x, top], [x + w * 0.25, y - hgt * 0.45], [x + w * 0.5, y - hgt * 0.2], [x + w, base]]; break; // saw
      case 5: pts = [[x - w * 0.8, base], [x - w * 0.15, top - hgt * 0.15], [x + w * 0.15, top - hgt * 0.15], [x + w * 0.8, base]]; break; // needle
      default: pts = [[x - w, base], [x, top], [x + w, base]];
    }
    const ti = pts.reduce((m, q, k) => (q[1] < pts[m][1] ? k : m), 0);
    const tx = pts[ti][0];
    draw(x, y, (X, Y) => {
      const dx = X - x, dy = Y - y;
      ctx.fillStyle = lit;
      ctx.beginPath(); pts.forEach(([px, py], k) => (k ? ctx.lineTo(px + dx, py + dy) : ctx.moveTo(px + dx, py + dy))); ctx.closePath(); ctx.fill();
      // the shadowed flank
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(tx + dx, pts[ti][1] + dy);
      for (let k = ti + 1; k < pts.length; k++) ctx.lineTo(pts[k][0] + dx, pts[k][1] + dy);
      ctx.lineTo(tx + dx, base + dy); ctx.closePath(); ctx.fill();
      // a snow cap on the tall ones that are not snowbound
      if (!snow && hgt > S * 0.75 && h(i, 88 + p) < 0.55) {
        ctx.fillStyle = "#eef0ee";
        ctx.beginPath(); ctx.moveTo(tx + dx, pts[ti][1] + dy); ctx.lineTo(tx + dx - w * 0.22, pts[ti][1] + dy + hgt * 0.28); ctx.lineTo(tx + dx, pts[ti][1] + dy + hgt * 0.2); ctx.lineTo(tx + dx + w * 0.2, pts[ti][1] + dy + hgt * 0.26); ctx.closePath(); ctx.fill();
      }
      stroke(0.07);
      ctx.beginPath(); pts.forEach(([px, py], k) => (k ? ctx.lineTo(px + dx, py + dy) : ctx.moveTo(px + dx, py + dy))); ctx.stroke();
      // a few strata or gully strokes
      if (h(i, 90 + p) < 0.5) { ctx.lineWidth = Math.max(0.6, S * 0.035); ctx.beginPath(); ctx.moveTo(tx + dx - w * 0.15, pts[ti][1] + dy + hgt * 0.35); ctx.lineTo(tx + dx - w * 0.35, base + dy - hgt * 0.1); ctx.stroke(); }
    });
  };

  const tree = (i: number, p: number, x: number, y: number, r: number, col: RGB, temp: number, deep: boolean) => {
    // ten tree hands; the climate picks which are likely and the tile picks among them
    const pick = h(i, 120 + p);
    const kind = temp < 0.3 ? (pick < 0.5 ? 0 : pick < 0.8 ? 6 : 7)
      : temp < 0.45 ? [0, 6, 1, 4, 7][Math.floor(pick * 5)]
      : temp > 0.75 ? [1, 5, 8, 2, 9][Math.floor(pick * 5)]
      : [1, 2, 3, 4, 9, deep ? 6 : 1][Math.floor(pick * 6)];
    const c = tint(col, i, 130 + p * 3, 0.35);
    const sh = "rgba(30,40,25,0.28)";
    const trunk = "#5a4432";
    draw(x, y, (x, y) => {
      switch (kind) {
        case 0: ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y - r * 1.6); ctx.lineTo(x + r, y + r * 0.7); ctx.lineTo(x - r, y + r * 0.7); ctx.fill(); break; // conifer
        case 6: ctx.fillStyle = c; for (let t = 0; t < 3; t++) { ctx.beginPath(); ctx.moveTo(x, y - r * (1.7 - t * 0.6)); ctx.lineTo(x + r * (0.55 + t * 0.25), y - r * (0.7 - t * 0.6)); ctx.lineTo(x - r * (0.55 + t * 0.25), y - r * (0.7 - t * 0.6)); ctx.fill(); } break; // tiered fir
        case 7: ctx.strokeStyle = trunk; ctx.lineWidth = Math.max(0.8, r * 0.18); ctx.beginPath(); ctx.moveTo(x, y + r * 0.6); ctx.lineTo(x, y - r); ctx.moveTo(x, y - r * 0.3); ctx.lineTo(x + r * 0.5, y - r * 0.8); ctx.moveTo(x, y); ctx.lineTo(x - r * 0.5, y - r * 0.5); ctx.stroke(); break; // bare
        case 2: ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y - r * 0.4, r * 0.45, r * 1.15, 0, 0, Math.PI * 2); ctx.fill(); break; // poplar
        case 3: ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.35, r * 1.1, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = c; for (const [ox, oy] of [[-0.45, 0.1], [0.45, 0.1], [0, -0.4]]) { ctx.beginPath(); ctx.arc(x + ox * r, y + oy * r, r * 0.65, 0, Math.PI * 2); ctx.fill(); } break; // oak cluster
        case 4: ctx.strokeStyle = "#e8e4da"; ctx.lineWidth = Math.max(0.8, r * 0.16); ctx.beginPath(); ctx.moveTo(x, y + r * 0.6); ctx.lineTo(x, y - r * 0.4); ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y - r * 0.6, r * 0.7, 0, Math.PI * 2); ctx.fill(); break; // birch
        case 5: ctx.strokeStyle = trunk; ctx.lineWidth = Math.max(0.8, r * 0.16); ctx.beginPath(); ctx.moveTo(x, y + r * 0.6); ctx.quadraticCurveTo(x + r * 0.3, y - r * 0.3, x + r * 0.1, y - r * 1.1); ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = Math.max(0.8, r * 0.22); ctx.beginPath(); for (const a of [-2.6, -2, -1.1, -0.5]) { ctx.moveTo(x + r * 0.1, y - r * 1.1); ctx.lineTo(x + r * 0.1 + Math.cos(a) * r * 0.9, y - r * 1.1 - Math.sin(a) * r * 0.5 + r * 0.2); } ctx.stroke(); break; // palm
        case 8: ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y - r * 0.3, r * 0.85, Math.PI, 0); ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = Math.max(0.6, r * 0.12); ctx.beginPath(); for (let t = -2; t <= 2; t++) { ctx.moveTo(x + t * r * 0.35, y - r * 0.3); ctx.lineTo(x + t * r * 0.4, y + r * 0.6); } ctx.stroke(); break; // willow
        case 9: ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(x + r * 0.3, y + r * 0.3, r * 1.1, r * 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y - r * 0.2, r * 1.1, r * 0.55, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = trunk; ctx.lineWidth = Math.max(0.6, r * 0.14); ctx.beginPath(); ctx.moveTo(x, y + r * 0.6); ctx.lineTo(x, y + r * 0.2); ctx.stroke(); break; // acacia
        default: ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.35, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); // round
      }
    });
  };

  for (let i = 0; i < grid.count; i++) {
    if (!tiles.land[i]) continue;
    const b = tiles.biome[i] as Biome;
    const x0 = grid.cx[i] * S;
    const y0 = grid.cy[i] * S;
    const temp = tiles.temperature[i];
    switch (b) {
      case Biome.HIGH_MOUNTAINS: {
        const r0 = h(i, 1);
        const peaks = r0 < 0.4 ? 1 : r0 < 0.85 ? 2 : 3;
        for (let p = 0; p < peaks; p++) {
          const off = peaks === 1 ? 0 : (p / (peaks - 1) - 0.5) * S * 0.8;
          const x = x0 + (h(i, 2 + p) - 0.5) * S * 0.6 + off;
          const y = y0 + (h(i, 5 + p) - 0.3) * S * 0.5 + (p === 1 && peaks === 3 ? -S * 0.15 : 0);
          const w = S * (0.45 + h(i, 8 + p) * 0.35) * (peaks === 3 ? 0.8 : 1);
          const hgt = w * (0.95 + h(i, 11 + p) * 0.55);
          peak(i, p, x, y, w, hgt, temp < 0.38);
        }
        break;
      }
      case Biome.HILLS: {
        const style = h(i, 19) < 0.55 ? favHill : Math.floor(h(i, 18) * 5);
        const n = 1 + Math.floor(h(i, 17) * 3);
        for (let p = 0; p < n; p++) {
          const x = x0 + (n === 1 ? 0 : (p / (n - 1) - 0.5) * S * 0.9) + (h(i, 20 + p) - 0.5) * S * 0.4;
          const y = y0 + (h(i, 22 + p) - 0.5) * S * 0.6;
          const r = S * (0.24 + h(i, 24 + p) * 0.18);
          draw(x, y, (x, y) => {
            ctx.strokeStyle = "rgba(60,58,40,0.55)";
            ctx.lineWidth = Math.max(1, S * 0.07);
            if (style === 1 || style === 3) {
              // a filled mound
              ctx.fillStyle = tint([120, 128, 82], i, 26 + p, 0.3);
              ctx.beginPath(); ctx.arc(x, y + r * 0.6, r, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
              if (style === 3) { ctx.fillStyle = "#8a8478"; ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.1, r * 0.18, 0, Math.PI * 2); ctx.fill(); }
            } else if (style === 2) {
              ctx.beginPath(); ctx.arc(x, y + r * 0.6, r, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
              ctx.beginPath(); ctx.arc(x + r * 0.5, y + r * 0.9, r * 0.7, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
            } else if (style === 4) {
              // a rounded hill with grass tufts
              ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.6); ctx.quadraticCurveTo(x - r * 0.2, y - r * 0.6, x + r, y + r * 0.6); ctx.stroke();
              ctx.lineWidth = Math.max(0.6, S * 0.035);
              for (let t = 0; t < 3; t++) { const tx = x - r * 0.4 + t * r * 0.4; ctx.beginPath(); ctx.moveTo(tx, y + r * 0.2); ctx.lineTo(tx - r * 0.08, y); ctx.moveTo(tx, y + r * 0.2); ctx.lineTo(tx + r * 0.08, y); ctx.stroke(); }
            } else { ctx.beginPath(); ctx.arc(x, y + r * 0.6, r, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
          });
        }
        break;
      }
      case Biome.FOREST:
      case Biome.DEEP_FOREST: {
        const deep = b === Biome.DEEP_FOREST;
        const n = (deep ? 6 : 3) + Math.floor(h(i, 29) * 3);
        const base: RGB = deep ? [38, 72, 44] : [64, 104, 60];
        const cold = mix(base, [52, 74, 70], (0.45 - temp) * 1.5);
        const warm = temp > 0.7 ? mix(cold, [96, 110, 50], (temp - 0.7) * 1.5) : cold;
        const order: [number, number, number][] = [];
        for (let p = 0; p < n; p++) {
          const a = h(i, 30 + p) * Math.PI * 2;
          const rr = Math.sqrt(h(i, 40 + p)) * S * 0.75;
          order.push([x0 + Math.cos(a) * rr, y0 + Math.sin(a) * rr * 0.85, p]);
        }
        order.sort((u, v) => u[1] - v[1]);
        for (const [x, y, p] of order) tree(i, p, x, y, S * (deep ? 0.2 : 0.19) * (0.75 + h(i, 50 + p) * 0.5), warm, temp, deep);
        break;
      }
      case Biome.PLAINS: {
        // a lone tree, a stone, a flower patch or grass now and then
        const t = h(i, 140);
        if (t < 0.07) tree(i, 9, x0 + (h(i, 141) - 0.5) * S, y0 + (h(i, 142) - 0.5) * S, S * 0.17, [70, 110, 58], temp, false);
        else if (t < 0.12) draw(x0, y0, (x, y) => { ctx.fillStyle = "#9a9488"; ctx.beginPath(); ctx.ellipse(x, y, S * 0.12, S * 0.08, 0, 0, Math.PI * 2); ctx.fill(); });
        else if (t < 0.2) draw(x0, y0, (x, y) => { const fc = ["#e8c84a", "#d86a8a", "#f0f0e8", "#a070d0", "#e8884a"][Math.floor(h(i, 143) * 5)]; ctx.fillStyle = fc; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x + (h(i, 150 + k) - 0.5) * S * 0.5, y + (h(i, 155 + k) - 0.5) * S * 0.4, Math.max(0.6, S * 0.035), 0, Math.PI * 2); ctx.fill(); } });
        else if (t < 0.32) draw(x0, y0, (x, y) => { ctx.strokeStyle = "rgba(70,90,40,0.45)"; ctx.lineWidth = Math.max(0.6, S * 0.03); ctx.beginPath(); for (let k = -1; k <= 1; k++) { ctx.moveTo(x + k * S * 0.06, y); ctx.lineTo(x + k * S * 0.1, y - S * 0.14); } ctx.stroke(); });
        break;
      }
      case Biome.TUNDRA: {
        const t = h(i, 160);
        if (t < 0.15) draw(x0, y0, (x, y) => { ctx.fillStyle = "#a8a8a4"; ctx.beginPath(); ctx.ellipse(x, y, S * 0.14, S * 0.07, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#eef2f2"; ctx.beginPath(); ctx.ellipse(x - S * 0.03, y - S * 0.03, S * 0.1, S * 0.04, 0, 0, Math.PI * 2); ctx.fill(); });
        else if (t < 0.25) tree(i, 11, x0, y0, S * 0.13, [52, 74, 70], 0.2, false);
        break;
      }
      case Biome.SWAMP: {
        ctx.strokeStyle = "rgba(40,62,52,0.7)";
        ctx.lineWidth = Math.max(1, S * 0.06);
        const n = 2 + Math.floor(h(i, 59) * 3);
        for (let p = 0; p < n; p++) {
          const x = x0 + (h(i, 60 + p) - 0.5) * S * 1.1;
          const y = y0 + (h(i, 63 + p) - 0.5) * S * 0.9;
          const w = S * (0.22 + h(i, 66 + p) * 0.15);
          const kind = Math.floor(h(i, 69 + p) * 4);
          draw(x, y, (x, y) => {
            ctx.strokeStyle = "rgba(40,62,52,0.7)";
            ctx.lineWidth = Math.max(1, S * 0.06);
            if (kind === 3) { ctx.fillStyle = "rgba(60,90,80,0.5)"; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.4, 0, 0, Math.PI * 2); ctx.fill(); return; } // a pool
            ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x + w, y); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(x - w * 0.3, y); ctx.lineTo(x - w * 0.45, y - w * 0.8);
            ctx.moveTo(x + w * 0.2, y); ctx.lineTo(x + w * 0.3, y - w * 0.7);
            if (kind >= 1) { ctx.moveTo(x, y); ctx.lineTo(x + w * 0.05, y - w); }
            ctx.stroke();
            if (kind === 2) { ctx.fillStyle = "#6a4a2a"; ctx.beginPath(); ctx.ellipse(x + w * 0.05, y - w, w * 0.06, w * 0.16, 0, 0, Math.PI * 2); ctx.fill(); } // a bulrush head
          });
        }
        break;
      }
      case Biome.DESERT: {
        const n = 1 + Math.floor(h(i, 69) * 3);
        for (let p = 0; p < n; p++) {
          const x = x0 + (h(i, 70 + p) - 0.5) * S * 1.1;
          const y = y0 + (h(i, 72 + p) - 0.5) * S * 0.9;
          const r = S * (0.25 + h(i, 74 + p) * 0.2);
          const kind = h(i, 76 + p);
          draw(x, y, (x, y) => {
            ctx.strokeStyle = "rgba(150,120,70,0.5)";
            ctx.lineWidth = Math.max(1, S * 0.06);
            if (kind < 0.06) { ctx.strokeStyle = "#5a8a4a"; ctx.lineWidth = Math.max(1, S * 0.07); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - r * 0.9); ctx.moveTo(x, y - r * 0.4); ctx.lineTo(x - r * 0.25, y - r * 0.4); ctx.lineTo(x - r * 0.25, y - r * 0.65); ctx.stroke(); } // a cactus
            else if (kind < 0.12) { ctx.fillStyle = "#b89a6a"; ctx.beginPath(); ctx.moveTo(x - r * 0.5, y); ctx.lineTo(x - r * 0.35, y - r * 0.5); ctx.lineTo(x + r * 0.35, y - r * 0.5); ctx.lineTo(x + r * 0.5, y); ctx.fill(); } // a mesa
            else { ctx.beginPath(); ctx.moveTo(x - r, y); ctx.quadraticCurveTo(x + (kind - 0.5) * r, y - r * 0.7, x + r, y); ctx.stroke(); }
          });
        }
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
}
