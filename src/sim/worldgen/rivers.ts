// Stage 4: drainage and rivers. Priority-flood fills basins so every land tile drains to the sea.
import type { HexGrid } from "../hex";

class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size(): number {
    return this.keys.length;
  }
  push(key: number, val: number): void {
    const k = this.keys;
    const v = this.vals;
    k.push(key);
    v.push(val);
    let i = k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [k[p], k[i]] = [k[i], k[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }
  pop(): number {
    const k = this.keys;
    const v = this.vals;
    const top = v[0];
    const lastK = k.pop()!;
    const lastV = v.pop()!;
    if (k.length) {
      k[0] = lastK;
      v[0] = lastV;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && k[l] < k[m]) m = l;
        if (r < k.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
}

export interface RiverResult {
  riverFlow: Float32Array;
  downstream: Int32Array;
}

export function generateRivers(
  grid: HexGrid,
  elevation: Float32Array,
  land: Uint8Array,
  rainfall: Float32Array,
  temperature: Float32Array,
): RiverResult {
  const N = grid.count;
  const filled = new Float32Array(N);
  const done = new Uint8Array(N);
  const downstream = new Int32Array(N).fill(-1);
  const heap = new MinHeap();

  // Seed with every coastal land tile (its outlet is the adjacent sea).
  for (let i = 0; i < N; i++) {
    if (!land[i]) {
      done[i] = 1;
      continue;
    }
    for (let k = 0; k < 6; k++) {
      const j = grid.neighbors[i * 6 + k];
      if (j >= 0 && !land[j]) {
        filled[i] = elevation[i];
        done[i] = 1;
        downstream[i] = j;
        heap.push(filled[i], i);
        break;
      }
    }
  }
  const order: number[] = [];
  while (heap.size) {
    const i = heap.pop();
    order.push(i);
    for (let k = 0; k < 6; k++) {
      const j = grid.neighbors[i * 6 + k];
      if (j < 0 || done[j]) continue;
      done[j] = 1;
      filled[j] = Math.max(elevation[j], filled[i] + 1e-5);
      downstream[j] = i;
      heap.push(filled[j], j);
    }
  }

  // Accumulate flow from the top of the watershed downwards.
  const riverFlow = new Float32Array(N);
  const acc = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (land[i]) acc[i] = 0.15 + rainfall[i] * (temperature[i] < 0.15 ? 0.4 : 1);
  }
  for (let o = order.length - 1; o >= 0; o--) {
    const i = order[o];
    const d = downstream[i];
    if (d >= 0 && land[d]) acc[d] += acc[i];
  }
  const RIVER_THRESHOLD = 4.2;
  for (let i = 0; i < N; i++) {
    if (land[i] && acc[i] >= RIVER_THRESHOLD) riverFlow[i] = acc[i];
  }
  return { riverFlow, downstream };
}
