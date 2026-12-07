// Pointy-top hex grid in "odd-r" offset layout, wrapping east–west.
// Map units: hex circumradius = 1, so the horizontal spacing is sqrt(3) and the vertical 1.5.

export const SQRT3 = Math.sqrt(3);

const NEIGHBORS_EVEN: readonly [number, number][] = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
const NEIGHBORS_ODD: readonly [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];

const STAMPS = new WeakMap<HexGrid, { seen: Int32Array; gen: number }>();
function stampOf(g: HexGrid): { seen: Int32Array; gen: number } {
  let st = STAMPS.get(g);
  if (!st) STAMPS.set(g, (st = { seen: new Int32Array(g.count), gen: 0 }));
  return st;
}

export class HexGrid {
  readonly count: number;
  /** World width in map units (one full wrap). */
  readonly unitWidth: number;
  readonly unitHeight: number;
  /** neighbors[i * 6 + k], -1 past the poles. */
  readonly neighbors: Int32Array;
  readonly cx: Float32Array;
  readonly cy: Float32Array;

  constructor(readonly width: number, readonly height: number) {
    this.count = width * height;
    this.unitWidth = SQRT3 * width;
    this.unitHeight = 1.5 * (height - 1) + 2;
    this.neighbors = new Int32Array(this.count * 6);
    this.cx = new Float32Array(this.count);
    this.cy = new Float32Array(this.count);
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const i = r * width + c;
        this.cx[i] = SQRT3 * (c + 0.5 * (r & 1));
        this.cy[i] = 1 + 1.5 * r;
        const offs = r & 1 ? NEIGHBORS_ODD : NEIGHBORS_EVEN;
        for (let k = 0; k < 6; k++) {
          const nr = r + offs[k][1];
          const nc = (((c + offs[k][0]) % width) + width) % width;
          this.neighbors[i * 6 + k] = nr < 0 || nr >= height ? -1 : nr * width + nc;
        }
      }
    }
  }

  col(i: number): number {
    return i % this.width;
  }
  row(i: number): number {
    return Math.floor(i / this.width);
  }

  /** Shortest signed x difference on the wrapped cylinder. */
  wrapDx(dx: number): number {
    const w = this.unitWidth;
    dx = dx % w;
    if (dx > w / 2) dx -= w;
    else if (dx < -w / 2) dx += w;
    return dx;
  }

  /** Euclidean distance in map units, wrap-aware. */
  unitDistance(a: number, b: number): number {
    const dx = this.wrapDx(this.cx[b] - this.cx[a]);
    const dy = this.cy[b] - this.cy[a];
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** Hex-step distance, wrap-aware. */
  distance(a: number, b: number): number {
    const ar = this.row(a), ac = this.col(a);
    const br = this.row(b), bc = this.col(b);
    const aq = ac - (ar - (ar & 1)) / 2;
    let best = Infinity;
    for (const shift of [-this.width, 0, this.width]) {
      const bq = bc + shift - (br - (br & 1)) / 2;
      const dq = bq - aq;
      const dr = br - ar;
      const d = (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
      if (d < best) best = d;
    }
    return best;
  }

  /** Hex index containing a point in map units, or -1 beyond the poles. x wraps. */
  fromPoint(x: number, y: number): number {
    const yy = y - 1;
    const q = (SQRT3 / 3) * x - yy / 3;
    const r = (2 / 3) * yy;
    // cube round
    let rx = Math.round(q);
    let rz = Math.round(r);
    const ry = Math.round(-q - r);
    const dx = Math.abs(rx - q);
    const dy = Math.abs(ry - (-q - r));
    const dz = Math.abs(rz - r);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (!(dy > dz)) rz = -rx - ry;
    const row = rz;
    if (row < 0 || row >= this.height) return -1;
    const col = rx + (row - (row & 1)) / 2;
    const wc = ((col % this.width) + this.width) % this.width;
    return row * this.width + wc;
  }

  /** All hexes within `radius` steps of `center` (BFS), including center. */
  within(center: number, radius: number): number[] {
    const out = [center];
    if (radius === 1) {
      // fast path: the neighbours are distinct except at the poles
      for (let k = 0; k < 6; k++) {
        const n = this.neighbors[center * 6 + k];
        if (n >= 0 && n !== center && !out.includes(n)) out.push(n);
      }
      return out;
    }
    // a generation-stamped "seen" array instead of a Set: same BFS order, no allocation per call
    const st = stampOf(this);
    const g = ++st.gen;
    st.seen[center] = g;
    let from = 0;
    for (let d = 0; d < radius; d++) {
      const to = out.length;
      for (let i = from; i < to; i++) {
        const h = out[i];
        for (let k = 0; k < 6; k++) {
          const n = this.neighbors[h * 6 + k];
          if (n >= 0 && st.seen[n] !== g) {
            st.seen[n] = g;
            out.push(n);
          }
        }
      }
      from = to;
    }
    return out;
  }

  /** Multi-source BFS step distances (capped at maxDist, else 255). */
  bfsDistance(sources: Iterable<number>, passable: (i: number) => boolean, maxDist = 254): Uint8Array {
    const dist = new Uint8Array(this.count).fill(255);
    let frontier: number[] = [];
    for (const s of sources) {
      dist[s] = 0;
      frontier.push(s);
    }
    for (let d = 1; d <= maxDist && frontier.length; d++) {
      const next: number[] = [];
      for (const h of frontier) {
        for (let k = 0; k < 6; k++) {
          const n = this.neighbors[h * 6 + k];
          if (n >= 0 && dist[n] === 255 && passable(n)) {
            dist[n] = d;
            next.push(n);
          }
        }
      }
      frontier = next;
    }
    return dist;
  }
}
