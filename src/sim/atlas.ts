// The time-lapse atlas (A1, §33.6): every ten years the worker keeps a small snapshot of the political map (who
// holds each tile, run-length encoded), the realms' names and colours, the towns, and the decade's headline, so the
// whole history can be replayed and exported. Kept beside the sim, never in its state: watching changes nothing.
import type { SimState } from "./state";
import { factionOwnership } from "./view";

export interface AtlasRealm { id: number; name: string; color: number; cx: number; cy: number; area: number }
export interface AtlasFrame {
  year: number;
  /** owner runs: value, length, value, length… over all tiles (-1 = no one) */
  runs: Int32Array;
  realms: AtlasRealm[];
  /** tile, population pairs */
  towns: Float32Array;
  headline: string;
}
export interface AtlasData { width: number; height: number; frames: AtlasFrame[] }

const MAX_FRAMES = 700;

export class AtlasRecorder {
  frames: AtlasFrame[] = [];
  every = 10;
  private last = -Infinity;

  reset(): void {
    this.frames = [];
    this.every = 10;
    this.last = -Infinity;
  }

  /** take up a saved record again */
  load(frames: AtlasFrame[], every: number): void {
    this.frames = frames;
    this.every = every;
    this.last = frames.length ? frames[frames.length - 1].year : -Infinity;
  }

  /** after each step: keep a snapshot when its decade has come */
  maybeRecord(state: SimState): void {
    const y = state.year;
    // a rewind (Undo) drops what came after
    if (this.frames.length && this.frames[this.frames.length - 1].year > y) {
      while (this.frames.length && this.frames[this.frames.length - 1].year > y) this.frames.pop();
      this.last = this.frames.length ? this.frames[this.frames.length - 1].year : -Infinity;
    }
    if (y - this.last < this.every && this.frames.length) return;
    this.record(state);
  }

  record(state: SimState): void {
    const owner = factionOwnership(state);
    const runs: number[] = [];
    let v = owner[0], n = 0;
    for (let i = 0; i < owner.length; i++) {
      if (owner[i] === v) n++;
      else {
        runs.push(v, n);
        v = owner[i];
        n = 1;
      }
    }
    runs.push(v, n);
    // realms: area and centre (the wrap is ignored: a realm across the seam centres oddly, rarely)
    const g = state.world.grid;
    const acc = new Map<number, { x: number; y: number; n: number }>();
    for (let i = 0; i < owner.length; i++) {
      const f = owner[i];
      if (f < 0) continue;
      const a = acc.get(f) ?? { x: 0, y: 0, n: 0 };
      a.x += g.cx[i];
      a.y += g.cy[i];
      a.n++;
      acc.set(f, a);
    }
    const realms: AtlasRealm[] = [];
    for (const [id, a] of acc) {
      const f = state.factions[id];
      if (!f) continue;
      realms.push({ id, name: f.name, color: f.color, cx: a.x / a.n, cy: a.y / a.n, area: a.n });
    }
    const towns: number[] = [];
    for (const s of state.settlements) {
      if (!s.alive) continue;
      let pop = 0;
      for (const p of s.pops) pop += p.count;
      towns.push(s.tile, pop);
    }
    // the decade's headline: its most important entry
    const since = this.frames.length ? this.frames[this.frames.length - 1].year : -1;
    let best: { imp: number; text: string } | null = null;
    for (let i = state.chronicle.length - 1; i >= 0; i--) {
      const e = state.chronicle[i];
      if (e.year <= since) break;
      if (!best || e.imp > best.imp) best = e;
    }
    this.frames.push({ year: state.year, runs: Int32Array.from(runs), realms, towns: Float32Array.from(towns), headline: best && best.imp >= 3 ? best.text : "" });
    this.last = state.year;
    // a long history: keep every other snapshot and record half as often
    if (this.frames.length > MAX_FRAMES) {
      this.frames = this.frames.filter((_, i) => i % 2 === 0 || i === this.frames.length - 1);
      this.every *= 2;
    }
  }

  data(state: SimState): AtlasData {
    return { width: state.world.grid.width, height: state.world.grid.height, frames: this.frames };
  }
}

/** decode a frame's owner runs into a tile array */
export function decodeOwner(runs: Int32Array, count: number, out?: Int32Array): Int32Array {
  const o = out ?? new Int32Array(count);
  let i = 0;
  for (let r = 0; r < runs.length; r += 2) {
    o.fill(runs[r], i, i + runs[r + 1]);
    i += runs[r + 1];
  }
  return o;
}
