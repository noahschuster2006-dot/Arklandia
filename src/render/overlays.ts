// Vector overlays shared across the three wrap copies via GraphicsContext (§14.1).
import { GraphicsContext } from "pixi.js";
import { SQRT3 } from "../sim/hex";
import type { World } from "../sim/types";
import { CATEGORICAL, SPECIES_BY_CLIMATE } from "./palette";
import { shift, uniqueDigits } from "../sim/variety";

const VOLCANO_ROCK = [0x3a2c27, 0x2e2a2c, 0x45302a, 0x332622, 0x3c3530, 0x2a2420, 0x4a3a32, 0x38302e, 0x302a34, 0x40342a];
const LAVA = [0xff7a2a, 0xff5a1a, 0xffa03a, 0xff6a3a, 0xffc04a];
/** profile 18, rock 10, crater 5, flank light 4, scars 5, lava streams 4, skirt 4 */
const VOLCANO_SLOTS = [18, VOLCANO_ROCK.length, 5, 4, 5, 4, 4];

/** Rivers as smoothed polylines, widening downstream. */
export function buildRivers(world: World, S: number): GraphicsContext {
  const { grid, tiles } = world;
  const ctx = new GraphicsContext();
  const N = grid.count;
  const isRiver = (i: number) => i >= 0 && tiles.land[i] === 1 && tiles.riverFlow[i] > 0;
  const hasUpstream = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (isRiver(i) && tiles.downstream[i] >= 0) hasUpstream[tiles.downstream[i]] = 1;
  }
  const drawn = new Uint8Array(N);
  for (let s = 0; s < N; s++) {
    if (!isRiver(s) || hasUpstream[s]) continue; // start at sources
    const pts: number[] = [];
    const flows: number[] = [];
    let i = s;
    let x = grid.cx[i], y = grid.cy[i];
    pts.push(x, y);
    flows.push(tiles.riverFlow[i]);
    for (let guard = 0; guard < 400; guard++) {
      const d = tiles.downstream[i];
      if (d < 0) break;
      x += grid.wrapDx(grid.cx[d] - grid.cx[i]);
      y = grid.cy[d];
      if (!tiles.land[d]) {
        // run into the sea: stop just past the shore
        const px = pts[pts.length - 2], py = pts[pts.length - 1];
        pts.push(px + (x - px) * 0.6, py + (y - py) * 0.6);
        flows.push(flows[flows.length - 1]);
        break;
      }
      pts.push(x, y);
      flows.push(tiles.riverFlow[d] || tiles.riverFlow[i]);
      if (drawn[d]) break; // joined an existing river
      drawn[d] = 1;
      i = d;
    }
    drawn[s] = 1;
    if (pts.length < 4) continue;
    // Chaikin smoothing (2 passes), keeping endpoints.
    let P = pts, F = flows;
    for (let pass = 0; pass < 2; pass++) {
      const nP: number[] = [P[0], P[1]];
      const nF: number[] = [F[0]];
      for (let k = 0; k < P.length / 2 - 1; k++) {
        const ax = P[k * 2], ay = P[k * 2 + 1], bx = P[k * 2 + 2], by = P[k * 2 + 3];
        nP.push(ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25, ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75);
        nF.push(F[k], F[k + 1]);
      }
      nP.push(P[P.length - 2], P[P.length - 1]);
      nF.push(F[F.length - 1]);
      P = nP;
      F = nF;
    }
    for (let k = 0; k < P.length / 2 - 1; k++) {
      const w = Math.min(0.32, 0.07 + Math.sqrt(F[k]) * 0.035) * S;
      ctx.moveTo(P[k * 2] * S, P[k * 2 + 1] * S).lineTo(P[k * 2 + 2] * S, P[k * 2 + 3] * S);
      ctx.stroke({ width: w, color: 0x3d6f95, cap: "round", alpha: 0.95 });
    }
  }
  return ctx;
}

export function buildHexGrid(world: World, S: number): GraphicsContext {
  const { grid } = world;
  const ctx = new GraphicsContext();
  for (let i = 0; i < grid.count; i++) {
    const x = grid.cx[i] * S, y = grid.cy[i] * S;
    const pts: number[] = [];
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + (k * Math.PI) / 3;
      pts.push(x + Math.cos(a) * S, y + Math.sin(a) * S);
    }
    ctx.poly(pts, true);
  }
  ctx.stroke({ width: 0.6, color: 0x111111, alpha: 0.18 });
  return ctx;
}

export function hexOutline(ctx: GraphicsContext, x: number, y: number, S: number, color: number, width: number) {
  const pts: number[] = [];
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 6 + (k * Math.PI) / 3;
    pts.push(x + Math.cos(a) * S, y + Math.sin(a) * S);
  }
  ctx.poly(pts, true).stroke({ width, color, alpha: 0.95 });
}

/** Catmull-Rom closed curve sampled into points. */
export function closedSpline(path: number[], samplesPerSeg = 10): number[] {
  const n = path.length / 2;
  const out: number[] = [];
  const P = (k: number) => [path[((k + n) % n) * 2], path[((k + n) % n) * 2 + 1]];
  for (let k = 0; k < n; k++) {
    const [x0, y0] = P(k - 1), [x1, y1] = P(k), [x2, y2] = P(k + 1), [x3, y3] = P(k + 2);
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg, t2 = t * t, t3 = t2 * t;
      out.push(
        0.5 * (2 * x1 + (-x0 + x2) * t + (2 * x0 - 5 * x1 + 4 * x2 - x3) * t2 + (-x0 + 3 * x1 - 3 * x2 + x3) * t3),
        0.5 * (2 * y1 + (-y0 + y2) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t2 + (-y0 + 3 * y1 - 3 * y2 + y3) * t3),
      );
    }
  }
  return out;
}

export function chainColor(chainId: number): number {
  return parseInt(CATEGORICAL[chainId % 7].slice(1), 16);
}

function dashedLoop(ctx: GraphicsContext, pts: number[], S: number, dash: number, gap: number, style: object) {
  const n = pts.length / 2;
  let carry = 0;
  let on = true;
  for (let k = 0; k < n; k++) {
    let ax = pts[k * 2] * S, ay = pts[k * 2 + 1] * S;
    const bx = pts[((k + 1) % n) * 2] * S, by = pts[((k + 1) % n) * 2 + 1] * S;
    let segLen = Math.hypot(bx - ax, by - ay);
    while (segLen > 0) {
      const need = (on ? dash : gap) - carry;
      const step = Math.min(need, segLen);
      const t = step / segLen;
      const nx = ax + (bx - ax) * t, ny = ay + (by - ay) * t;
      if (on) ctx.moveTo(ax, ay).lineTo(nx, ny);
      segLen -= step;
      carry += step;
      ax = nx;
      ay = ny;
      if (carry >= (on ? dash : gap) - 1e-6) {
        carry = 0;
        on = !on;
      }
    }
  }
  ctx.stroke(style);
}

/** All Burning Flight paths as dashed loops (§6.4). */
export function buildFlights(world: World, S: number, highlightChain = -1): GraphicsContext {
  const ctx = new GraphicsContext();
  for (const chain of world.chains) {
    const live = chain.volcanoes.some((v) => world.volcanoes[v].state !== "EXTINCT");
    const pts = closedSpline(chain.flight.path);
    const hi = chain.id === highlightChain;
    dashedLoop(ctx, pts, S, S * 0.55, S * 0.35, {
      width: (hi ? 0.22 : 0.11) * S,
      color: chainColor(chain.id),
      alpha: hi ? 1 : live ? 0.6 : 0.22,
      cap: "round",
    });
  }
  return ctx;
}

/** Dragon territory discs for the "dragons" map mode (adult radius 3, elder 4: §6.1). */
export function buildTerritories(world: World, S: number): GraphicsContext {
  const ctx = new GraphicsContext();
  for (const v of world.volcanoes) {
    if (v.state === "EXTINCT") continue;
    const sp = SPECIES_BY_CLIMATE.get(v.climate)!;
    const color = parseInt(sp.color.slice(1), 16);
    const r = (2 + v.sizeTier * 0.5) * SQRT3 * S;
    const x = world.grid.cx[v.tile] * S, y = world.grid.cy[v.tile] * S;
    ctx.circle(x, y, r).fill({ color, alpha: 0.13 }).stroke({ width: 0.08 * S, color, alpha: 0.55 });
  }
  return ctx;
}

/** Volcano cones: dark cone with a crater whose glow depends on heat. */
export function buildVolcanoIcons(world: World, S: number): GraphicsContext {
  const ctx = new GraphicsContext();
  // each volcano its own cone (§38.5): profile, rock, crater, flanks, scars and lava streams, one-to-one per volcano
  for (const v of world.volcanoes) {
    const [profile, rockI, craterI, flank, scars, streams, ash] = uniqueDigits(v.id + 1, world.params.seed, 9501, VOLCANO_SLOTS);
    const x = world.grid.cx[v.tile] * S, y = world.grid.cy[v.tile] * S;
    const w = S * (0.45 + v.sizeTier * 0.1) * (0.9 + (profile % 3) * 0.08);
    const h = w * [1.05, 0.8, 1.3, 0.95, 1.15, 0.7][Math.floor(profile / 3) % 6];
    const crater = w * (0.22 + craterI * 0.05);
    const dead = v.state === "EXTINCT";
    const rock = dead ? shift(0x6a6560, rockI * 12, 0, 0) : VOLCANO_ROCK[rockI];
    const ink = { width: S * 0.07, color: 0x1c1512, alpha: 0.9 };
    const top = y - h * 0.55, base = y + h * 0.45;
    // the profile: straight cone, concave, shield, broken rim, twin vents, stepped
    const shape = Math.floor(profile / 3) % 6;
    let pts: number[];
    if (shape === 1) pts = [x - w * 1.15, base, x - w * 0.5, y, x - crater, top, x + crater, top, x + w * 0.5, y, x + w * 1.15, base];
    else if (shape === 2) pts = [x - w, base, x - w * 0.55, y - h * 0.2, x - crater, top, x + crater * 0.3, top + h * 0.12, x + crater, top - h * 0.05, x + w * 0.6, y - h * 0.15, x + w, base];
    else if (shape === 3) pts = [x - w, base, x - crater * 1.2, top, x - crater * 0.2, top + h * 0.1, x + crater * 0.4, top - h * 0.08, x + crater, top + h * 0.05, x + w, base];
    else if (shape === 4) pts = [x - w, base, x - w * 0.6, y - h * 0.1, x - w * 0.55, y - h * 0.15, x - crater, top, x + crater, top, x + w * 0.55, y - h * 0.15, x + w * 0.6, y - h * 0.1, x + w, base];
    else pts = [x - w, base, x - crater, top, x + crater, top, x + w, base];
    ctx.poly(pts, true).fill({ color: rock }).stroke(ink);
    // the lit flank
    ctx.poly([x - w * 0.15, base, x - crater * 0.6, top + h * 0.05, x - crater, top, x - w, base], true).fill({ color: 0xffffff, alpha: 0.06 + flank * 0.025 });
    // gullies and scars down the slopes
    for (let k = 0; k < scars; k++) {
      const t = (k + 1) / (scars + 1), sx = x - crater + t * crater * 2;
      ctx.moveTo(sx, top + h * 0.08).lineTo(sx + (t - 0.5) * w * 1.1, base - h * 0.1).stroke({ width: S * 0.03, color: 0x1c1512, alpha: 0.4 });
    }
    // an ash or snow skirt
    if (ash === 1) ctx.ellipse(x, base, w * 1.05, h * 0.12).fill({ color: 0x2a2624, alpha: 0.35 });
    if (ash === 2 && !dead) ctx.poly([x - crater * 1.4, top + h * 0.2, x - crater, top, x + crater, top, x + crater * 1.4, top + h * 0.2], true).fill({ color: 0xeeeeea, alpha: 0.75 });
    if (ash === 3) for (let k = 0; k < 3; k++) ctx.circle(x + (k - 1) * w * 0.5, base - h * 0.05, S * 0.06).fill({ color: 0x8a7a6a });
    if (!dead) {
      const hot = v.state === "ACTIVE" ? LAVA[craterI % LAVA.length] : 0xb0522a;
      ctx.ellipse(x, top, crater, crater * 0.38).fill({ color: hot, alpha: 0.6 + v.heat * 0.4 });
      // lava streams for the active ones
      if (v.state === "ACTIVE") for (let k = 0; k < streams; k++) {
        const side = k % 2 ? 1 : -1, sx = x + side * crater * (0.3 + k * 0.2);
        ctx.moveTo(sx, top).quadraticCurveTo(sx + side * w * 0.2, y, sx + side * w * (0.35 + k * 0.1), base - h * 0.15).stroke({ width: S * 0.05, color: hot, alpha: 0.8 });
      }
    }
  }
  return ctx;
}

/** Realm fills and borders from the tile→faction ownership array (§14.1 political view). */
export function buildRealms(world: World, S: number, owner: Int32Array, colorOf: (f: number) => number): GraphicsContext {
  const { grid } = world;
  const ctx = new GraphicsContext();
  const byFaction = new Map<number, number[]>();
  for (let i = 0; i < grid.count; i++) {
    const f = owner[i];
    if (f < 0 || !world.tiles.land[i]) continue;
    let list = byFaction.get(f);
    if (!list) byFaction.set(f, (list = []));
    list.push(i);
  }
  for (const [f, tiles] of byFaction) {
    const color = colorOf(f);
    for (const i of tiles) {
      const x = grid.cx[i] * S, y = grid.cy[i] * S;
      const pts: number[] = [];
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3;
        pts.push(x + Math.cos(a) * S * 1.02, y + Math.sin(a) * S * 1.02);
      }
      ctx.poly(pts, true);
    }
    ctx.fill({ color, alpha: 0.28 });
    // borders: edges to tiles owned by someone else
    for (const i of tiles) {
      const x = grid.cx[i], y = grid.cy[i];
      for (let k = 0; k < 6; k++) {
        const n = grid.neighbors[i * 6 + k];
        if (n < 0 || owner[n] === f || !world.tiles.land[n]) continue; // coast is already inked
        const dx = grid.wrapDx(grid.cx[n] - x);
        const dy = grid.cy[n] - y;
        const th = Math.atan2(dy, dx);
        const a1 = th - Math.PI / 6, a2 = th + Math.PI / 6;
        ctx.moveTo((x + Math.cos(a1)) * S, (y + Math.sin(a1)) * S).lineTo((x + Math.cos(a2)) * S, (y + Math.sin(a2)) * S);
      }
    }
    ctx.stroke({ width: S * 0.16, color, alpha: 0.95, cap: "round" });
  }
  return ctx;
}

export interface TownMark {
  id: number;
  culture: number;
  era: number;
  tile: number;
  pop: number;
  capital: boolean;
  color: number;
  walls: number;
  /** Great Works standing here (§25) */
  works?: number;
}

export function townRadius(pop: number): number {
  return 0.16 + Math.min(0.42, Math.log10(Math.max(10, pop)) * 0.075);
}

/** Settlement markers: discs sized by population, capitals as diamonds with a ring. */
export function buildTowns(world: World, S: number, towns: TownMark[]): GraphicsContext {
  const { grid } = world;
  const ctx = new GraphicsContext();
  const sorted = [...towns].sort((a, b) => a.pop - b.pop);
  for (const t of sorted) {
    const x = grid.cx[t.tile] * S, y = grid.cy[t.tile] * S;
    const r = townRadius(t.pop) * S;
    if (t.capital) {
      const R = r * 1.35;
      ctx.poly([x, y - R, x + R, y, x, y + R, x - R, y], true)
        .fill({ color: t.color })
        .stroke({ width: S * 0.09, color: 0x1a1612 });
      ctx.circle(x, y, R * 1.45).stroke({ width: S * 0.06, color: 0xf4efe4, alpha: 0.85 });
    } else {
      ctx.circle(x, y, r).fill({ color: t.color }).stroke({ width: S * (t.walls > 0 ? 0.1 : 0.07), color: t.walls > 0 ? 0xf4efe4 : 0x1a1612 });
    }
  }
  return ctx;
}

/** A Burning Flight in progress: a broad fiery band along the loop (animated by the view). */
export function buildFlightFlash(world: World, S: number, chainId: number, dragons: number): GraphicsContext {
  const ctx = new GraphicsContext();
  const chain = world.chains[chainId];
  const pts = closedSpline(chain.flight.path).map((v) => v * S);
  const w = Math.min(1.6, 0.45 + dragons * 0.05) * S;
  ctx.poly(pts, true).stroke({ width: w * 2.2, color: 0xff3d00, alpha: 0.22, join: "round" });
  ctx.poly(pts, true).stroke({ width: w, color: 0xff7a1a, alpha: 0.75, join: "round" });
  ctx.poly(pts, true).stroke({ width: w * 0.3, color: 0xffe08a, alpha: 0.9, join: "round" });
  return ctx;
}
