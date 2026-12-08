// The live layer (§37): the world seen up close, moving. Villagers wander their towns and go out to the fields and
// back, soldiers march to the front of every war and clash there, rulers and heroes stand at their seats with their
// names over them, creatures prowl their haunts and dragons wheel over their lairs. Everything is clickable.
// Cosmetic only: built from the frame's LiveView and the town list; nothing here feeds the sim (Math.random is fine).
import { Container, Sprite, Text, Texture } from "pixi.js";
import type { World } from "../sim/types";
import type { LiveView, TownView } from "../sim/view";

type Kind = "villager" | "worker" | "soldier" | "notable" | "creature" | "dragon";
interface Agent {
  kind: Kind;
  s: Sprite;
  shadow?: Sprite;
  x: number;
  y: number;
  tx: number;
  ty: number;
  speed: number;
  wait: number;
  /** home point: town or lair centre */
  hx: number;
  hy: number;
  range: number;
  key: string;
  /** what a click opens */
  ref: { kind: "settlement" | "character" | "creature" | "dragon"; id: number };
  label?: Text;
  /** soldiers: which side, the front, a clash timer */
  side?: number;
  fx?: number;
  fy?: number;
  hp?: number;
  phase: number;
  seen: number;
  base: number;
  /** dragons: the two wing frames */
  frames?: [Texture, Texture];
}

const SKIN: Record<string, string> = { HUMAN: "#e2b48f", ELF: "#f1dcc4", DWARF: "#d8a07a", ORC: "#6f8f4a", GOBLIN: "#9aa64a", HALF_ELF: "#e8c8a8", ORC_MAN: "#a8956f" };
const HEIGHT: Record<string, number> = { HUMAN: 1, ELF: 1.08, DWARF: 0.78, ORC: 1.1, GOBLIN: 0.72, HALF_ELF: 1.03, ORC_MAN: 1.06 };

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): Texture {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  c.imageSmoothingEnabled = false;
  draw(c);
  const t = Texture.from(cv);
  t.source.scaleMode = "nearest";
  return t;
}
const px = (c: CanvasRenderingContext2D, col: string, x: number, y: number, w = 1, h = 1) => {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
};
const css = (n: number) => "#" + n.toString(16).padStart(6, "0");
const darker = (n: number, k = 0.65) => ((((n >> 16) & 255) * k) << 16) | ((((n >> 8) & 255) * k) << 8) | ((n & 255) * k);

/** a little pixel person: 9×13, skin, hair, cloth in the realm's colour, and what they carry */
function personTex(species: string, cloth: number, kind: "villager" | "worker" | "soldier" | "ruler" | "hero", frame: number): Texture {
  return canvasTex(9, 13, (c) => {
    const skin = SKIN[species] ?? SKIN.HUMAN;
    const cl = css(cloth), dk = css(darker(cloth));
    const ears = species === "ELF" || species === "HALF_ELF" || species === "GOBLIN";
    // head
    px(c, skin, 3, 1, 3, 3);
    px(c, kind === "ruler" ? "#d6ad3a" : species === "ORC" || species === "GOBLIN" ? "#3a3020" : "#4a3020", 3, 0, 3, 1);
    if (kind === "ruler") px(c, "#d6ad3a", 3, 0, 1, 1), px(c, "#d6ad3a", 5, 0, 1, 1), px(c, "#f0d070", 4, 0, 1, 1);
    if (ears) px(c, skin, 2, 1, 1, 1), px(c, skin, 6, 1, 1, 1);
    if (species === "DWARF") px(c, "#8a5a2e", 3, 3, 3, 2);
    if (species === "ORC" || species === "ORC_MAN") px(c, "#efe6cf", 3, 3, 1, 1), px(c, "#efe6cf", 5, 3, 1, 1);
    px(c, "#1a1410", 3, 2, 1, 1);
    px(c, "#1a1410", 5, 2, 1, 1);
    // body
    px(c, cl, 2, 4, 5, 5);
    px(c, dk, 2, 8, 5, 1);
    if (kind === "soldier" || kind === "hero") px(c, "#9aa0a6", 3, 4, 3, 2);
    if (kind === "ruler") px(c, "#7a1a1a", 1, 4, 1, 6), px(c, "#7a1a1a", 7, 4, 1, 6);
    // arms
    px(c, skin, 1, 5 + (frame ? 1 : 0), 1, 2);
    px(c, skin, 7, 5 + (frame ? 0 : 1), 1, 2);
    // legs, walking
    const lg = "#3a2c20";
    if (frame) px(c, lg, 3, 9, 1, 3), px(c, lg, 5, 9, 1, 2);
    else px(c, lg, 3, 9, 1, 2), px(c, lg, 5, 9, 1, 3);
    // what they carry
    if (kind === "soldier") {
      px(c, "#c8c8c8", 8, 0, 1, 1);
      px(c, "#7a5a3a", 8, 1, 1, 10);
      px(c, cl, 0, 5, 2, 4);
      px(c, "#d6ad3a", 0, 6, 1, 1);
    } else if (kind === "hero") {
      px(c, "#dfe4ea", 8, 2, 1, 6);
      px(c, "#a07a3a", 7, 7, 2, 1);
    } else if (kind === "worker") {
      px(c, "#7a5a3a", 8, 2, 1, 8);
      px(c, "#9aa0a6", 7, 1, 2, 1);
    }
  });
}

/** small silhouettes for creatures by body plan */
function creatureTex(plan: string, col: number): Texture {
  const k = css(col), d = css(darker(col, 0.55));
  const eye = "#ffdf6a";
  const T: Record<string, [number, number, (c: CanvasRenderingContext2D) => void]> = {
    quadruped: [14, 9, (c) => { px(c, k, 2, 2, 9, 4); px(c, k, 10, 0, 3, 3); px(c, eye, 12, 1); px(c, d, 2, 6, 1, 3); px(c, d, 5, 6, 1, 3); px(c, d, 8, 6, 1, 3); px(c, d, 10, 6, 1, 3); px(c, k, 0, 2, 2, 1); }],
    avian: [15, 9, (c) => { px(c, k, 5, 3, 5, 3); px(c, d, 0, 1, 5, 2); px(c, d, 10, 1, 5, 2); px(c, k, 9, 2, 2, 2); px(c, eye, 10, 2); px(c, "#d6ad3a", 11, 3); px(c, d, 6, 6, 1, 2); px(c, d, 8, 6, 1, 2); }],
    serpent: [16, 7, (c) => { for (let i = 0; i < 14; i++) px(c, i % 4 < 2 ? k : d, i, 3 + Math.round(Math.sin(i * 0.8) * 2), 2, 2); px(c, eye, 15, 3); }],
    biped: [9, 14, (c) => { px(c, k, 3, 0, 3, 3); px(c, eye, 4, 1); px(c, k, 2, 3, 5, 6); px(c, d, 1, 4, 1, 4); px(c, d, 7, 4, 1, 4); px(c, d, 3, 9, 1, 5); px(c, d, 5, 9, 1, 5); }],
    colossal: [14, 18, (c) => { px(c, k, 4, 0, 6, 4); px(c, eye, 5, 1); px(c, eye, 8, 1); px(c, k, 2, 4, 10, 8); px(c, d, 0, 5, 2, 7); px(c, d, 12, 5, 2, 7); px(c, d, 3, 12, 3, 6); px(c, d, 8, 12, 3, 6); }],
    insectile: [13, 8, (c) => { px(c, k, 3, 2, 7, 4); px(c, d, 9, 2, 3, 3); px(c, eye, 11, 2); for (let i = 0; i < 3; i++) px(c, d, 3 + i * 2, 6, 1, 2), px(c, d, 3 + i * 2, 0, 1, 2); }],
    many_limbed: [13, 9, (c) => { px(c, k, 4, 2, 5, 5); px(c, eye, 5, 3); px(c, eye, 7, 3); for (let i = 0; i < 4; i++) px(c, d, i * 4, 6 + (i % 2), 2, 1), px(c, d, i * 4 + 1, 7, 1, 2); }],
    aquatic: [15, 7, (c) => { px(c, k, 2, 2, 10, 3); px(c, d, 12, 1, 3, 5); px(c, eye, 3, 3); px(c, d, 6, 0, 3, 2); }],
    amorphous: [11, 11, (c) => { px(c, k, 2, 2, 7, 7); px(c, k, 1, 4, 9, 4); px(c, d, 3, 8, 5, 3); px(c, eye, 4, 4); px(c, eye, 6, 4); }],
    drake: [17, 10, (c) => { px(c, k, 5, 4, 7, 3); px(c, d, 1, 0, 5, 4); px(c, d, 11, 0, 5, 4); px(c, k, 12, 3, 3, 2); px(c, eye, 14, 3); px(c, k, 1, 5, 4, 1); px(c, d, 6, 7, 1, 2); px(c, d, 10, 7, 1, 2); }],
  };
  const [w, h, draw] = T[plan] ?? T.quadruped;
  return canvasTex(w, h, draw);
}

function dragonTex(col: number, frame: number): Texture {
  const k = css(col), d = css(darker(col, 0.6));
  return canvasTex(21, 13, (c) => {
    px(c, k, 6, 6, 9, 3);
    px(c, k, 15, 5, 3, 2);
    px(c, "#ffdf6a", 17, 5);
    px(c, k, 1, 7, 5, 1);
    px(c, k, 0, 8, 2, 1);
    if (frame) {
      px(c, d, 6, 0, 3, 6); px(c, d, 9, 1, 3, 5); px(c, d, 12, 3, 2, 3);
    } else {
      px(c, d, 4, 9, 4, 3); px(c, d, 8, 9, 4, 4); px(c, d, 12, 9, 2, 2);
    }
    px(c, d, 8, 9, 1, 1);
  });
}
const shadowTex = () => {
  const cv = document.createElement("canvas");
  cv.width = 32;
  cv.height = 12;
  const c = cv.getContext("2d")!;
  const g = c.createRadialGradient(16, 6, 0, 16, 6, 16);
  g.addColorStop(0, "rgba(0,0,0,0.45)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.scale(1, 0.375);
  c.fillRect(0, 0, 32, 32);
  return Texture.from(cv);
};

const DRAGON_COL: Record<string, number> = {};
export function setDragonColors(m: Record<string, number>): void {
  Object.assign(DRAGON_COL, m);
}

export class LiveLayer {
  root = new Container();
  private labels = new Container();
  private agents: Agent[] = [];
  private byKey = new Map<string, Agent>();
  private tex = new Map<string, Texture>();
  private world!: World;
  private S = 16;
  private widthPx = 0;
  private towns: TownView[] = [];
  private live: LiveView | null = null;
  private realmColor: (f: number) => number = () => 0xcccccc;
  private t = 0;
  private syncAt = 0;
  private shadowT: Texture | null = null;
  view = { x0: 0, y0: 0, x1: 0, y1: 0, zoom: 1, camX: 0 };
  /** a clash at the front: the fx layer shows sparks and the cry of battle */
  onClash: (x: number, y: number) => void = () => {};
  enabled = true;
  reduced = false;

  constructor() {
    this.root.sortableChildren = true;
    this.labels.zIndex = 1000;
    this.root.addChild(this.labels);
  }

  setWorld(world: World, S: number, widthPx: number): void {
    this.world = world;
    this.S = S;
    this.widthPx = widthPx;
    for (const a of this.agents) this.drop(a);
    this.agents = [];
    this.byKey.clear();
  }

  setFrame(towns: TownView[], live: LiveView | undefined, realmColor: (f: number) => number): void {
    this.towns = towns;
    this.live = live ?? null;
    this.realmColor = realmColor;
    this.syncAt = 0;
  }

  private texture(key: string, make: () => Texture): Texture {
    let t = this.tex.get(key);
    if (!t) {
      t = make();
      this.tex.set(key, t);
    }
    return t;
  }

  private near(ax: number, bx: number): number {
    const w = this.widthPx;
    while (bx - ax > w / 2) bx -= w;
    while (ax - bx > w / 2) bx += w;
    return bx;
  }
  private xy(tile: number): [number, number] {
    const g = this.world.grid;
    return [g.cx[tile] * this.S, g.cy[tile] * this.S];
  }
  private onLand(x: number, y: number): boolean {
    const t = this.world.grid.fromPoint(((x % this.widthPx) + this.widthPx) % this.widthPx / this.S, y / this.S);
    return t >= 0 && this.world.tiles.land[t] === 1;
  }
  private inView(x: number, y: number, pad: number): boolean {
    const v = this.view;
    const xx = this.near(v.camX, x);
    return xx > v.x0 - pad && xx < v.x1 + pad && y > v.y0 - pad && y < v.y1 + pad;
  }

  private add(key: string, kind: Kind, tex: Texture, x: number, y: number, range: number, ref: Agent["ref"], base: number, speed: number): Agent {
    const s = new Sprite(tex);
    s.anchor.set(0.5, 1);
    s.zIndex = kind === "dragon" ? 50 : kind === "creature" ? 20 : 10;
    this.root.addChild(s);
    const a: Agent = { kind, s, x, y, tx: x, ty: y, speed, wait: Math.random() * 2, hx: x, hy: y, range, key, ref, phase: Math.random() * 10, seen: this.t, base };
    if (kind === "dragon" || kind === "creature") {
      a.shadow = new Sprite((this.shadowT ??= shadowTex()));
      a.shadow.anchor.set(0.5);
      a.shadow.zIndex = 1;
      this.root.addChild(a.shadow);
    }
    this.agents.push(a);
    this.byKey.set(key, a);
    return a;
  }
  private drop(a: Agent): void {
    a.s.destroy();
    a.shadow?.destroy();
    a.label?.destroy();
    this.byKey.delete(a.key);
  }

  /** decide who should be on the map, near the view: add the missing, mark the rest as seen */
  private sync(): void {
    if (!this.world || !this.enabled) return;
    const S = this.S, z = this.view.zoom;
    const pad = S * 4;
    const cap = this.reduced ? 300 : 1400;
    let budget = cap;
    const touch = (key: string, make: () => Agent | null) => {
      const a = this.byKey.get(key) ?? (budget > 0 ? make() : null);
      if (a) {
        a.seen = this.t;
        budget--;
      }
    };
    const showPeople = z >= 1.05;
    // villagers and workers, more in bigger towns
    if (showPeople) {
      for (const tw of this.towns) {
        const [x, y] = this.xy(tw.tile);
        if (!this.inView(x, y, pad)) continue;
        const n = Math.min(this.reduced ? 3 : 12, Math.round(1.5 + Math.log2(Math.max(2, tw.pop)) * 0.9));
        const col = this.realmColor(tw.faction);
        const sp = tw.species ?? "HUMAN";
        for (let i = 0; i < n; i++) {
          const worker = i % 3 === 2;
          const kind: Kind = worker ? "worker" : "villager";
          touch(`t${tw.id}:${i}`, () => {
            const ox = (Math.random() - 0.5) * S * 0.8, oy = (Math.random() - 0.5) * S * 0.8;
            const f = Math.floor(Math.random() * 2);
            const tex = this.texture(`${sp}:${col}:${kind}:${f}`, () => personTex(sp, col, kind, f));
            const a = this.add(`t${tw.id}:${i}`, kind, tex, x + ox, y + oy, S * (worker ? 2.4 : 1.1), { kind: "settlement", id: tw.id }, HEIGHT[sp] ?? 1, S * (0.22 + Math.random() * 0.12));
            a.hx = x;
            a.hy = y;
            return a;
          });
        }
      }
    }
    const live = this.live;
    if (!live) return;
    // rulers, champions, riders and generals at their seats, named
    if (showPeople) {
      for (const n of live.notables) {
        const [x, y] = this.xy(n.tile);
        if (!this.inView(x, y, pad)) continue;
        touch(`n${n.id}`, () => {
          const col = this.realmColor(n.faction);
          const k = n.role === "ruler" ? "ruler" : "hero";
          const tex = this.texture(`${n.species}:${col}:${k}:0`, () => personTex(n.species, col, k, 0));
          const a = this.add(`n${n.id}`, "notable", tex, x + (Math.random() - 0.5) * S * 0.4, y, S * 0.7, { kind: "character", id: n.id }, (HEIGHT[n.species] ?? 1) * 1.15, S * 0.16);
          if (n.role === "ruler") a.label = new Text({ text: n.name, style: { fontFamily: "Inter, system-ui, sans-serif", fontSize: 11, fill: n.role === "ruler" ? 0xffe8a8 : 0xe8f0ff, stroke: { color: 0x111111, width: 3 } } });
          if (a.label) {
            a.label.anchor.set(0.5, 1);
            a.label.resolution = 2;
            this.labels.addChild(a.label);
          }
          return a;
        });
      }
      // armies at the front of every war: attackers come from their side, defenders hold the town
      for (const w of live.wars) {
        const [fx, fy] = this.xy(w.front);
        if (!this.inView(fx, fy, pad)) continue;
        const per = this.reduced ? 3 : 7;
        for (const side of [0, 1]) {
          const fac = side ? w.b : w.a;
          const col = this.realmColor(fac);
          for (let i = 0; i < per; i++) {
            touch(`w${w.a}-${w.b}:${side}:${i}`, () => {
              const ang = (w.a * 1.7 + w.b) % 6.28;
              const dist = side ? S * 0.3 : S * 2.2;
              const sx = fx + Math.cos(ang) * dist + (Math.random() - 0.5) * S * 0.6;
              const sy = fy + Math.sin(ang) * dist * 0.6 + (Math.random() - 0.5) * S * 0.6;
              const f = i % 2;
              const tex = this.texture(`HUMAN-s:${col}:${f}`, () => personTex("HUMAN", col, "soldier", f));
              const a = this.add(`w${w.a}-${w.b}:${side}:${i}`, "soldier", tex, sx, sy, S * 0.6, { kind: "settlement", id: -1 }, 1, S * (0.3 + Math.random() * 0.1));
              a.side = side;
              a.fx = fx + Math.cos(ang) * S * 0.7;
              a.fy = fy + Math.sin(ang) * S * 0.4;
              a.hp = 4 + Math.random() * 10;
              a.ref = { kind: "settlement", id: -1 };
              return a;
            });
          }
        }
      }
    }
    // creatures prowl near their haunts (seen from further out: they are big)
    if (z >= 0.7) {
      for (const c of live.creatures) {
        const [x, y] = this.xy(c.tile);
        if (!this.inView(x, y, pad)) continue;
        touch(`c${c.id}`, () => {
          const col = c.danger > 0.65 ? 0x8a3a2a : c.danger > 0.35 ? 0x6a5a3a : 0x5a7a6a;
          const tex = this.texture(`cr:${c.plan}:${col}`, () => creatureTex(c.plan, c.legendary ? 0xa03020 : col));
          const big = (c.plan === "colossal" ? 1.8 : 1) * (c.legendary ? 1.35 : 1) * (0.9 + c.danger * 0.4);
          return this.add(`c${c.id}`, "creature", tex, x, y, S * 1.6, { kind: "creature", id: c.id }, big, S * 0.18);
        });
      }
      for (const d of live.dragons) {
        const [x, y] = this.xy(d.tile);
        if (!this.inView(x, y, pad * 2)) continue;
        touch(`d${d.id}`, () => {
          const col = DRAGON_COL[d.species] ?? 0xc8503a;
          const t0 = this.texture(`dr:${col}:0`, () => dragonTex(col, 0)), t1 = this.texture(`dr:${col}:1`, () => dragonTex(col, 1));
          const tex = t0;
          const size = Math.min(2.4, 0.8 + d.age / 120) * (d.legendary ? 1.3 : 1);
          const a = this.add(`d${d.id}`, "dragon", tex, x, y, S * (1.2 + Math.random()), { kind: "dragon", id: d.id }, size, 0);
          a.frames = [t0, t1];
          if (d.rider >= 0 || d.legendary) {
            a.label = new Text({ text: d.name, style: { fontFamily: "Inter, system-ui, sans-serif", fontSize: 11, fill: 0xffc89a, stroke: { color: 0x111111, width: 3 } } });
            a.label.anchor.set(0.5, 1);
            a.label.resolution = 2;
            this.labels.addChild(a.label);
          }
          return a;
        });
      }
    }
  }

  /** the unit under a point of the world, for clicks */
  pick(wx: number, wy: number): Agent["ref"] | null {
    let best: Agent | null = null, bd = (this.S * 0.45) ** 2;
    for (const a of this.agents) {
      if (!a.s.visible || a.ref.id < 0) continue;
      const dx = this.near(wx, a.x) - wx, dy = a.y - a.s.height * 0.5 - wy;
      const d = dx * dx + dy * dy;
      if (d < bd * (a.kind === "dragon" || a.kind === "creature" ? 2.5 : 1)) {
        bd = d;
        best = a;
      }
    }
    return best ? best.ref : null;
  }

  update(t: number): void {
    const dt = Math.min(0.1, Math.max(0, t - this.t));
    this.t = t;
    if (!this.world) return;
    if (!this.enabled) {
      if (this.agents.length) {
        for (const a of this.agents) this.drop(a);
        this.agents = [];
      }
      return;
    }
    if (t >= this.syncAt) {
      this.syncAt = t + 0.5;
      this.sync();
      // whoever was not wanted in the last pass leaves
      for (let i = this.agents.length - 1; i >= 0; i--) {
        const a = this.agents[i];
        if (t - a.seen > 1.2) {
          this.drop(a);
          this.agents[i] = this.agents[this.agents.length - 1];
          this.agents.pop();
        }
      }
    }
    const S = this.S, z = this.view.zoom, camX = this.view.camX;
    // units keep a readable size on screen (people ~15px, creatures ~26px, dragons ~48px) but never outgrow the land
    const size = (kind: Kind, texH: number) => {
      const [px, maxW] = kind === "dragon" ? [48, S * 2.2] : kind === "creature" ? [26, S * 1.1] : [15, S * 0.55];
      return Math.min(px / z, maxW) / texH;
    };
    const showLabels = z >= 2.2;
    for (const a of this.agents) {
      a.phase += dt;
      if (a.kind === "dragon") {
        // wheel over the lair, with a shadow on the ground
        const ang = a.phase * 0.5 + a.base;
        a.x = a.hx + Math.cos(ang) * a.range;
        a.y = a.hy + Math.sin(ang) * a.range * 0.55 - S * 0.9;
        const k = size("dragon", 13) * Math.min(1.4, a.base);
        a.s.scale.set(k * (Math.cos(ang) < 0 ? 1 : -1), k);
        if (a.frames) a.s.texture = a.frames[Math.floor(a.phase * 4) % 2];
        if (a.shadow) {
          a.shadow.x = this.near(camX, a.x);
          a.shadow.y = a.y + S * 0.9;
          a.shadow.scale.set(k * 0.5, k * 0.5);
          a.shadow.alpha = 0.6;
        }
      } else {
        if (a.wait > 0) a.wait -= dt;
        else {
          const dx = a.tx - a.x, dy = a.ty - a.y;
          const d = Math.hypot(dx, dy);
          if (d < 0.5) {
            a.wait = a.kind === "soldier" ? 0.2 + Math.random() * 0.6 : 0.5 + Math.random() * 2.5;
            this.retarget(a);
          } else {
            const step = Math.min(d, a.speed * dt);
            const nx = a.x + (dx / d) * step, ny = a.y + (dy / d) * step;
            if (a.kind === "creature" && a.base > 1.5 || this.onLand(nx, ny)) {
              a.x = nx;
              a.y = ny;
            } else this.retarget(a);
            a.s.scale.x = Math.abs(a.s.scale.x) * (dx < 0 ? -1 : 1);
          }
        }
        const walking = a.wait <= 0;
        const bob = walking ? Math.abs(Math.sin(a.phase * 9)) * S * 0.03 : 0;
        a.s.y = a.y - bob;
        const sx = size(a.kind, a.kind === "creature" ? 10 : 13) * a.base;
        a.s.scale.set(sx * (a.s.scale.x < 0 ? -1 : 1), sx);
        if (a.shadow) {
          a.shadow.x = this.near(camX, a.x);
          a.shadow.y = a.y;
          a.shadow.scale.set(sx * 0.42, sx * 0.42);
        }
        // the clash: soldiers at the front strike, and some fall and are replaced
        if (a.kind === "soldier" && a.fx !== undefined && Math.hypot(a.x - a.fx, a.y - a.fy!) < S * 0.5) {
          if (Math.random() < dt * 1.2) this.onClash(this.near(camX, a.x), a.y - S * 0.2);
          a.hp! -= dt;
          if (a.hp! <= 0) {
            a.hp = 4 + Math.random() * 10;
            const back = a.side ? S * 0.3 : S * 2.2;
            a.x = a.fx + (Math.random() - 0.5) * back;
            a.y = a.fy! + (Math.random() - 0.5) * back * 0.6;
          }
        }
      }
      a.s.x = this.near(camX, a.x);
      if (a.kind !== "dragon") a.s.y = a.s.y || a.y;
      else a.s.y = a.y;
      if (a.label) {
        a.label.visible = showLabels || (a.kind === "dragon" && z >= 1.2);
        a.label.x = a.s.x;
        a.label.y = a.s.y - Math.abs(a.s.height) - 2 / z;
        a.label.scale.set(1 / z);
      }
    }
  }

  private retarget(a: Agent): void {
    const S = this.S;
    if (a.kind === "soldier" && a.fx !== undefined) {
      // close on the front and press around it
      a.tx = a.fx + (Math.random() - 0.5) * S * 0.7;
      a.ty = a.fy! + (Math.random() - 0.5) * S * 0.5;
      return;
    }
    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * a.range;
      const tx = a.hx + Math.cos(ang) * r, ty = a.hy + Math.sin(ang) * r * 0.7;
      if (a.kind === "creature" && a.base > 1.5 || this.onLand(tx, ty)) {
        a.tx = tx;
        a.ty = ty;
        return;
      }
    }
    a.tx = a.hx;
    a.ty = a.hy;
  }

  count(): number {
    return this.agents.length;
  }
}
