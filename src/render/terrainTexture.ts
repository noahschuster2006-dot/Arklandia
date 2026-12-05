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

  for (let i = 0; i < grid.count; i++) {
    if (!tiles.land[i]) continue;
    const b = tiles.biome[i] as Biome;
    const x0 = grid.cx[i] * S;
    const y0 = grid.cy[i] * S;
    const temp = tiles.temperature[i];
    switch (b) {
      case Biome.HIGH_MOUNTAINS: {
        const peaks = hash01(i, 1) < 0.5 ? 1 : 2;
        for (let p = 0; p < peaks; p++) {
          const x = x0 + (hash01(i, 2 + p) - 0.5) * S * 0.9 + (peaks === 2 ? (p ? 0.35 : -0.35) * S : 0);
          const y = y0 + (hash01(i, 5 + p) - 0.3) * S * 0.5;
          const w = S * (0.55 + hash01(i, 8 + p) * 0.25);
          const hgt = w * (1.05 + hash01(i, 11 + p) * 0.3);
          draw(x, y, (x, y) => {
            const snow = temp < 0.38;
            ctx.fillStyle = snow ? "#f3f4f2" : "#b9b1a4";
            ctx.beginPath(); ctx.moveTo(x - w, y + hgt * 0.35); ctx.lineTo(x, y - hgt * 0.65); ctx.lineTo(x, y + hgt * 0.35); ctx.fill();
            ctx.fillStyle = snow ? "#b9c2c8" : "#7a7166";
            ctx.beginPath(); ctx.moveTo(x, y - hgt * 0.65); ctx.lineTo(x + w, y + hgt * 0.35); ctx.lineTo(x, y + hgt * 0.35); ctx.fill();
            ctx.strokeStyle = "rgba(43,40,35,0.75)";
            ctx.lineWidth = Math.max(1, S * 0.07);
            ctx.beginPath(); ctx.moveTo(x - w, y + hgt * 0.35); ctx.lineTo(x, y - hgt * 0.65); ctx.lineTo(x + w, y + hgt * 0.35); ctx.stroke();
          });
        }
        break;
      }
      case Biome.HILLS: {
        ctx.strokeStyle = "rgba(60,58,40,0.55)";
        ctx.lineWidth = Math.max(1, S * 0.07);
        for (let p = 0; p < 2; p++) {
          const x = x0 + (p - 0.5) * S * 0.8 + (hash01(i, 20 + p) - 0.5) * S * 0.4;
          const y = y0 + (hash01(i, 22 + p) - 0.5) * S * 0.6;
          const r = S * (0.28 + hash01(i, 24 + p) * 0.12);
          draw(x, y, (x, y) => { ctx.beginPath(); ctx.arc(x, y + r * 0.6, r, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); });
        }
        break;
      }
      case Biome.FOREST:
      case Biome.DEEP_FOREST: {
        const deep = b === Biome.DEEP_FOREST;
        const n = deep ? 7 : 4;
        const base: RGB = deep ? [38, 72, 44] : [64, 104, 60];
        const cold = mix(base, [52, 74, 70], (0.45 - temp) * 1.5);
        for (let p = 0; p < n; p++) {
          const a = hash01(i, 30 + p) * Math.PI * 2;
          const rr = Math.sqrt(hash01(i, 40 + p)) * S * 0.75;
          const x = x0 + Math.cos(a) * rr;
          const y = y0 + Math.sin(a) * rr * 0.85;
          const r = S * (deep ? 0.2 : 0.19) * (0.85 + hash01(i, 50 + p) * 0.35);
          draw(x, y, (x, y) => {
            if (temp < 0.4) {
              // conifers
              ctx.fillStyle = toCss(cold);
              ctx.beginPath(); ctx.moveTo(x, y - r * 1.6); ctx.lineTo(x + r, y + r * 0.7); ctx.lineTo(x - r, y + r * 0.7); ctx.fill();
            } else {
              ctx.fillStyle = "rgba(30,40,25,0.28)";
              ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.35, r, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = toCss(cold);
              ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
            }
          });
        }
        break;
      }
      case Biome.SWAMP: {
        ctx.strokeStyle = "rgba(40,62,52,0.7)";
        ctx.lineWidth = Math.max(1, S * 0.06);
        for (let p = 0; p < 3; p++) {
          const x = x0 + (hash01(i, 60 + p) - 0.5) * S * 1.1;
          const y = y0 + (hash01(i, 63 + p) - 0.5) * S * 0.9;
          const w = S * 0.3;
          draw(x, y, (x, y) => {
            ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x + w, y); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(x - w * 0.3, y); ctx.lineTo(x - w * 0.45, y - w * 0.8);
            ctx.moveTo(x + w * 0.2, y); ctx.lineTo(x + w * 0.3, y - w * 0.7); ctx.stroke();
          });
        }
        break;
      }
      case Biome.DESERT: {
        ctx.strokeStyle = "rgba(150,120,70,0.5)";
        ctx.lineWidth = Math.max(1, S * 0.06);
        for (let p = 0; p < 2; p++) {
          const x = x0 + (hash01(i, 70 + p) - 0.5) * S * 1.1;
          const y = y0 + (hash01(i, 72 + p) - 0.5) * S * 0.9;
          const r = S * 0.35;
          draw(x, y, (x, y) => { ctx.beginPath(); ctx.moveTo(x - r, y); ctx.quadraticCurveTo(x, y - r * 0.7, x + r, y); ctx.stroke(); });
        }
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
}
