// The live layer (§37): the world seen up close, moving. Villagers wander their towns and go out to the fields and
// back, soldiers march to the front of every war and clash there, rulers and heroes stand at their seats with their
// names over them, creatures prowl their haunts and dragons wheel over their lairs. Everything is clickable.
// Cosmetic only: built from the frame's LiveView and the town list; nothing here feeds the sim (Math.random is fine).
// Life (§41.2): every unit has a mind (needs, temper, memories). Whenever two come within sight they notice each
// other and the encounter engine decides what happens: a greeting, a trade, a quarrel, a hunt, a flight, a duel…
import { Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import type { World } from "../sim/types";
import type { LiveView, TownView } from "../sim/view";
import { mix32 } from "../sim/variety";
import { DRAGON_H, DRAGON_W, creatureSize, creatureSpec, drawCreature, drawDragon, drawMount, drawPerson, dragonSpec, mountSpec, personSpec, type PersonSpec, type Role } from "./sprites";
import { SPECIES } from "../sim/content";
import { initiative, meet, solo, type Encounter, type Situation } from "../sim/encounters";
import { Rng } from "../sim/rng";
import lifePowerData from "../data/lifepowers.json";
import { beastBeing, creatureBeing, dragonBeing, mindOf, notableBeing, personBeing, placeOf, refresh, seasonOf, weatherOf, type Mind } from "./life";

type Kind = "villager" | "worker" | "soldier" | "notable" | "creature" | "dragon" | "beast";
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
  /** its own two frames (walk or wing), made for it alone and freed when it leaves */
  frames?: [Texture, Texture];
  /** life (§41.2) */
  mind?: Mind;
  faction: number;
  busy: number;
  mode?: "flee" | "fight" | "chase" | "together" | "stand" | "dying" | "gather";
  /** kept on screen until this time though no town or record wants it (a god's summoning) */
  pin?: number;
  other?: Agent;
  bubble?: Text;
  bubbleT: number;
  bubbleNext?: string;
  /** carried off (vanishes when the carrying ends) / dead and to be removed */
  carried?: boolean;
  dead?: boolean;
}

/** a god's touch on the living folk (§41.4), from src/data/lifepowers.json */
export interface LifePower {
  id: string; name: string; icon: string; cat: string; kind: "good" | "ill" | "neutral"; desc: string;
  radius: number; secs: number;
  bias?: Record<string, number>; needs?: Record<string, number>; weather?: string;
  mode?: "scatter" | "gather" | "freeze"; meet?: boolean; kill?: number; only?: "beast";
  spawn?: { what: "herd" | "pack" | "travellers" | "pilgrims"; n: number };
}
export const LIFE_POWERS = lifePowerData.powers as LifePower[];
export const LIFE_CATS = lifePowerData.categories as { id: string; name: string; icon: string }[];
export const LIFE_BY_ID: Record<string, LifePower> = Object.fromEntries(LIFE_POWERS.map((p) => [p.id, p]));
const WILD_LOOK = ["grey", "lean", "scarred", "young", "old", "rangy", "dark", "pale", "limping", "great", "bold", "skittish", "shaggy", "one-eared"];
interface Zone { x: number; y: number; r: number; until: number; bias?: Record<string, number>; weather?: string; color: number; seed: number }
const ZONE_COLOR: Record<string, number> = { good: 0xffe28a, ill: 0xe05a5a, neutral: 0x9ad0ff, rain: 0x6fa8ff, storm: 0x8f9ad8, snow: 0xffffff, heat: 0xffa040, fog: 0xcfd6dc, clear: 0xfff2b0 };

/** two frames of a sprite drawn by `draw(c, frame)` */
function frames(w: number, h: number, draw: (c: CanvasRenderingContext2D, f: number) => void): [Texture, Texture] {
  return [0, 1].map((f) => canvasTex(w, h, (c) => draw(c, f))) as [Texture, Texture];
}
/** a person, mounted or on foot */
function personFrames(spec: PersonSpec): [Texture, Texture] {
  if (!spec.mount) return frames(12, 18, (c, f) => drawPerson(c, spec, f));
  const m = mountSpec(spec.d[0] * 977 + spec.d[7], 0, spec.mount, spec.realm);
  m.d = spec.d.slice(0, 5).map((x, i) => x % [16, 7, 8, 3, 4][i]);
  return frames(18, 21, (c, f) => {
    drawPerson(c, spec, 0, 2, 0);
    drawMount(c, m, f, 0, 7);
  });
}

const HEIGHT_CLASSIC: Record<string, number> = { HUMAN: 1, ELF: 1.08, DWARF: 0.78, ORC: 1.1, GOBLIN: 0.72, HALF_ELF: 1.03, ORC_MAN: 1.06 };
/** how tall a people stands on the map: the classic table, else the pool people's look.height (§39), kept to a readable range */
const HEIGHT: Record<string, number> = new Proxy(HEIGHT_CLASSIC, { get: (t, k: string) => t[k] ?? (SPECIES[k]?.look ? Math.max(0.6, Math.min(1.5, SPECIES[k].look!.height)) : undefined) });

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
  /** 0 when time is paused (life stops with it), else 1 */
  timeScale = 1;
  /** the calendar day (0–364) and year, for seasons and weather (§41.1) */
  day = 0;
  year = 0;
  /** an encounter happened on screen (for the Life feed) */
  onEncounter: (e: Encounter, tile: number) => void = () => {};
  /** realms at war with each other, "a:b" both ways */
  private warPairs = new Set<string>();
  private atWarAny = new Set<number>();
  private lifeAt = 0;
  private lifeRng = new Rng(4242);
  private zones: Zone[] = [];
  private zoneG = new Graphics();
  private summoned = 0;
  private pairCool = new Map<string, number>();
  /** units that died or were carried off, and when they may be replaced */
  private gone = new Map<string, number>();

  constructor() {
    this.root.sortableChildren = true;
    this.labels.zIndex = 1000;
    this.root.addChild(this.labels);
    this.zoneG.zIndex = 2;
    this.root.addChild(this.zoneG);
  }

  setWorld(world: World, S: number, widthPx: number): void {
    this.world = world;
    this.S = S;
    this.widthPx = widthPx;
    for (const a of this.agents) this.drop(a);
    this.agents = [];
    this.byKey.clear();
    this.zones = [];
  }

  setFrame(towns: TownView[], live: LiveView | undefined, realmColor: (f: number) => number): void {
    this.towns = towns;
    this.live = live ?? null;
    this.realmColor = realmColor;
    this.warPairs.clear();
    this.atWarAny.clear();
    for (const w of live?.wars ?? []) {
      this.warPairs.add(`${w.a}:${w.b}`);
      this.warPairs.add(`${w.b}:${w.a}`);
      this.atWarAny.add(w.a);
      this.atWarAny.add(w.b);
    }
    this.syncAt = 0;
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
    const a: Agent = { kind, s, x, y, tx: x, ty: y, speed, wait: Math.random() * 2, hx: x, hy: y, range, key, ref, phase: Math.random() * 10, seen: this.t, base, faction: -1, busy: 0, bubbleT: 0 };
    if (kind === "dragon" || kind === "creature" || kind === "beast") {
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
    if (a.frames) for (const t of a.frames) t.destroy(true);
    a.shadow?.destroy();
    a.label?.destroy();
    a.bubble?.destroy();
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
      if ((this.gone.get(key) ?? 0) > this.t) return;
      const a = this.byKey.get(key) ?? (budget > 0 ? make() : null);
      if (a) {
        a.seen = this.t;
        budget--;
      }
    };
    const showPeople = z >= 1.05;
    const live = this.live;
    // villagers and workers, more in bigger towns, and the beasts a riding people keeps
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
            const rl = live?.realms[tw.faction];
            const fr = personFrames(personSpec(tw.id * 64 + i, 1, sp, kind as Role, col, rl?.era ?? 1, rl?.culture ?? -1, live?.world ?? 0));
            const a = this.add(`t${tw.id}:${i}`, kind, fr[0], x + ox, y + oy, S * (worker ? 2.4 : 1.1), { kind: "settlement", id: tw.id }, HEIGHT[sp] ?? 1, S * (0.22 + Math.random() * 0.12));
            a.frames = fr;
            a.hx = x;
            a.hy = y;
            a.faction = tw.faction;
            a.mind = mindOf(a.key, () => personBeing(a.key, sp, kind === "worker" ? "worker" : "villager", tw.faction, rl?.faith ?? -1, i));
            return a;
          });
        }
        const mount = live?.realms[tw.faction]?.mount;
        if (mount) for (let i = 0; i < 2; i++) touch(`h${tw.id}:${i}`, () => {
          const m = mountSpec(tw.id * 8 + i, live!.world, mount, col);
          m.d[4] = 0;
          const fr = frames(18, 14, (c, f) => drawMount(c, m, f));
          const a = this.add(`h${tw.id}:${i}`, "beast", fr[0], x + (Math.random() - 0.5) * S, y + (Math.random() - 0.5) * S, S * 1.8, { kind: "settlement", id: tw.id }, mount === "MAMMOTH" ? 1.5 : 1, S * 0.12);
          a.frames = fr;
          a.faction = tw.faction;
          a.mind = mindOf(a.key, () => beastBeing(a.key, mount, tw.faction));
          return a;
        });
      }
    }
    if (!live) return;
    // rulers, champions, riders and generals at their seats, named
    if (showPeople) {
      for (const n of live.notables) {
        const [x, y] = this.xy(n.tile);
        if (!this.inView(x, y, pad)) continue;
        touch(`n${n.id}`, () => {
          const col = this.realmColor(n.faction);
          const rl = live.realms[n.faction];
          const k: Role = n.role === "ruler" ? "ruler" : n.role === "general" ? "general" : n.role === "rider" ? "rider" : "hero";
          const spec = personSpec(n.id, 3, n.species, k, col, rl?.era ?? 1, n.culture, live.world, n.id);
          if (rl?.mount && (k === "general" || (k === "ruler" && n.id % 2 === 0))) spec.mount = rl.mount;
          const fr = personFrames(spec);
          const tex = fr[0];
          const a = this.add(`n${n.id}`, "notable", tex, x + (Math.random() - 0.5) * S * 0.4, y, S * 0.7, { kind: "character", id: n.id }, (HEIGHT[n.species] ?? 1) * 1.15, S * 0.16);
          a.frames = fr;
          a.faction = n.faction;
          a.mind = mindOf(a.key, () => notableBeing(a.key, n, rl?.faith ?? -1));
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
              const rl = live.realms[fac];
              const sp = rl?.species ?? "HUMAN";
              const spec = personSpec(mix32(mix32(w.a, w.b), side * 64 + i) % 1_000_000_007, 2, sp, "soldier", col, rl?.era ?? 1, rl?.culture ?? -1, live.world);
              if (rl?.mount && i % 3 === 1) spec.mount = rl.mount;
              const fr = personFrames(spec);
              const a = this.add(`w${w.a}-${w.b}:${side}:${i}`, "soldier", fr[0], sx, sy, S * 0.6, { kind: "settlement", id: -1 }, HEIGHT[sp] ?? 1, S * (0.3 + Math.random() * 0.1) * (spec.mount ? 1.5 : 1));
              a.frames = fr;
              a.side = side;
              a.fx = fx + Math.cos(ang) * S * 0.7;
              a.fy = fy + Math.sin(ang) * S * 0.4;
              a.hp = 4 + Math.random() * 10;
              a.ref = { kind: "settlement", id: -1 };
              a.faction = fac;
              a.mind = mindOf(a.key, () => personBeing(a.key, sp, "soldier", fac, rl?.faith ?? -1, i));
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
          const spec = creatureSpec(c.id, live.world, c.plan, c.arch, c.danger, c.legendary);
          const [cw, ch] = creatureSize(c.plan);
          const fr = frames(cw, ch, (cx, f) => drawCreature(cx, spec, f));
          const big = (c.plan === "colossal" ? 1.8 : 1) * (c.legendary ? 1.35 : 1) * (0.9 + c.danger * 0.4) * (0.9 + spec.d[7] * 0.1);
          const a = this.add(`c${c.id}`, "creature", fr[0], x, y, S * 1.6, { kind: "creature", id: c.id }, big, S * 0.18);
          a.frames = fr;
          a.mind = mindOf(a.key, () => creatureBeing(a.key, c));
          return a;
        });
      }
      for (const d of live.dragons) {
        const [x, y] = this.xy(d.tile);
        if (!this.inView(x, y, pad * 2)) continue;
        touch(`d${d.id}`, () => {
          const col = DRAGON_COL[d.species] ?? 0xc8503a;
          const spec = dragonSpec(d.id, live.world, col);
          const [t0, t1] = frames(DRAGON_W, DRAGON_H, (c, f) => drawDragon(c, spec, f));
          const tex = t0;
          const size = Math.min(2.4, 0.8 + d.age / 120) * (d.legendary ? 1.3 : 1);
          const a = this.add(`d${d.id}`, "dragon", tex, x, y, S * (1.2 + Math.random()), { kind: "dragon", id: d.id }, size, 0);
          a.frames = [t0, t1];
          a.mind = mindOf(a.key, () => dragonBeing(a.key, d));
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
    const dt = Math.min(0.1, Math.max(0, t - this.t)) * this.timeScale;
    this.t = t;
    if (!this.world) return;
    if (!this.enabled) {
      this.zoneG.clear();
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
        if (t - a.seen > 1.2 && !(a.pin && a.pin > t)) {
          this.drop(a);
          this.agents[i] = this.agents[this.agents.length - 1];
          this.agents.pop();
        }
      }
    }
    this.drawZones();
    // life: meetings and solitary acts, four times a second (§41.2)
    if (t >= this.lifeAt) {
      this.lifeAt = t + 0.25;
      this.zones = this.zones.filter((z) => z.until > this.t);
      this.lifeTick();
      for (let i = this.agents.length - 1; i >= 0; i--) {
        const a = this.agents[i];
        if (!a.dead) continue;
        this.drop(a);
        this.agents[i] = this.agents[this.agents.length - 1];
        this.agents.pop();
      }
    }
    const S = this.S, z = this.view.zoom, camX = this.view.camX;
    // units keep a readable size on screen (people ~15px, creatures ~26px, dragons ~48px) but never outgrow the land
    const size = (kind: Kind, texH: number) => {
      const [px, maxW] = kind === "dragon" ? [48, S * 2.2] : kind === "creature" ? [26, S * 1.1] : kind === "beast" ? [16, S * 0.7] : [17, S * 0.6];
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
        const k = size("dragon", DRAGON_H) * Math.min(1.4, a.base);
        a.s.scale.set(k * (Math.cos(ang) < 0 ? 1 : -1), k);
        if (a.frames) a.s.texture = a.frames[Math.floor(a.phase * 4) % 2];
        if (a.shadow) {
          a.shadow.x = this.near(camX, a.x);
          a.shadow.y = a.y + S * 0.9;
          a.shadow.scale.set(k * 0.5, k * 0.5);
          a.shadow.alpha = 0.6;
        }
      } else {
        const lifeLed = this.lifeMove(a, dt);
        if (lifeLed) { /* the encounter moves it */ }
        else if (a.wait > 0) a.wait -= dt;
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
        const walking = lifeLed ? a.mode !== "stand" && a.mode !== "dying" : a.wait <= 0;
        const bob = walking ? Math.abs(Math.sin(a.phase * 9)) * S * 0.03 : 0;
        a.s.y = a.y - bob;
        const sx = size(a.kind, a.kind === "creature" || a.kind === "beast" ? a.s.texture.height * 0.8 : 18) * a.base;
        if (a.frames) a.s.texture = a.frames[walking ? Math.floor(a.phase * 6) % 2 : 0];
        a.s.scale.set(sx * (a.s.scale.x < 0 ? -1 : 1), sx);
        if (a.shadow) {
          a.shadow.x = this.near(camX, a.x);
          a.shadow.y = a.y;
          a.shadow.scale.set(sx * 0.42, sx * 0.42);
        }
        // the clash: soldiers at the front strike, and some fall and are replaced
        if (a.kind === "soldier" && !lifeLed && a.fx !== undefined && Math.hypot(a.x - a.fx, a.y - a.fy!) < S * 0.5) {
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
      if (a.mind && dt > 0) {
        const n = a.mind.needs;
        n.hunger = Math.min(1, n.hunger + dt * 0.006);
        n.fatigue = Math.min(1, n.fatigue + dt * 0.004);
        n.social = Math.min(1, n.social + dt * 0.005);
        n.fear *= 1 - dt * 0.08;
        n.mood *= 1 - dt * 0.02;
        n.hurt = Math.max(0, n.hurt - dt * 0.004);
        n.health = Math.min(1, n.health + dt * 0.003);
      }
      if (a.bubble) {
        a.bubbleT -= dt;
        if (a.bubbleT < (a.bubbleNext ? 1.9 : 0) && a.bubbleNext) {
          a.bubble.text = a.bubbleNext;
          a.bubbleNext = undefined;
        }
        a.bubble.visible = a.bubbleT > 0 && z >= 1.4;
        a.bubble.x = a.s.x;
        a.bubble.y = a.s.y - Math.abs(a.s.height) - (a.label?.visible ? 14 : 2) / z;
        a.bubble.scale.set(1 / z);
      }
      if (a.label) {
        a.label.visible = showLabels || (a.kind === "dragon" && z >= 1.2);
        a.label.x = a.s.x;
        a.label.y = a.s.y - Math.abs(a.s.height) - 2 / z;
        a.label.scale.set(1 / z);
      }
    }
  }

  // ---- life (§41.2–41.3) --------------------------------------------------------------------------------------------
  /** the ground point of a unit (dragons fly above their shadow) */
  private ground(a: Agent): [number, number] {
    return a.kind === "dragon" ? [a.x, a.y + this.S * 0.9] : [a.x, a.y];
  }
  private sight(a: Agent): number {
    const S = this.S;
    return a.kind === "dragon" ? S * 1.4 : a.kind === "creature" ? S * 0.8 : a.kind === "beast" ? S * 0.45 : S * 0.4;
  }
  private situation(a: Agent, b: Agent, tile: number, witnesses: number, danger: boolean): Situation {
    const mem = a.mind!.mem.get(b.key);
    const ba = a.mind!.being, bb = b.mind!.being;
    const w = this.world;
    const biome = w.tiles.biome[tile];
    const nearTown = a.kind !== "dragon" && Math.hypot(a.x - a.hx, a.y - a.hy) < this.S * 0.9 && (a.kind === "villager" || a.kind === "worker" || a.kind === "notable");
    const fields = a.kind === "worker" && !nearTown;
    const battle = a.kind === "soldier" && a.fx !== undefined && Math.hypot(a.x - a.fx, a.y - a.fy!) < this.S;
    const place = fields && biome === 2 ? "fields" : placeOf(biome, w.tiles.riverFlow[tile] > 0, nearTown, battle);
    const kin = ba.kind === "person" && bb.kind === "person" && ba.species === bb.species && ba.name.slice(0, 2) === bb.name.slice(0, 2) && a.faction === b.faction;
    // a god's touch on the place: its weather, and how meetings there lean (§41.4)
    let zw: string | undefined, bias: Record<string, number> | undefined;
    if (this.zones.length) {
      const [gx, gy] = this.ground(a);
      for (const z of this.zones) {
        if (z.until < this.t || Math.hypot(this.near(gx, z.x) - gx, z.y - gy) > z.r) continue;
        if (z.weather) zw = z.weather;
        if (z.bias) {
          bias = { ...(bias ?? {}) };
          for (const [k, v] of Object.entries(z.bias)) bias[k] = (bias[k] ?? 1) * v;
        }
      }
    }
    return {
      bias, rel: mem?.rel ?? 0, met: mem?.met ?? 0, kin, sameRealm: a.faction >= 0 && a.faction === b.faction, atWar: this.warPairs.has(`${a.faction}:${b.faction}`),
      atWarAny: this.atWarAny.has(a.faction), sameFaith: ba.faith >= 0 && ba.faith === bb.faith, place, weather: zw ?? weatherOf(tile, biome, this.day, this.year),
      season: seasonOf(this.day), witnesses, dangerNear: danger,
    };
  }
  private say(a: Agent, icon: string, secs: number, first?: string): void {
    if (!a.bubble) {
      a.bubble = new Text({ text: "", style: { fontFamily: "Inter, system-ui, 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif", fontSize: 13, fill: 0xffffff, stroke: { color: 0x111111, width: 3 } } });
      a.bubble.anchor.set(0.5, 1);
      a.bubble.resolution = 2;
      this.labels.addChild(a.bubble);
    }
    a.bubble.text = first ?? icon;
    a.bubbleNext = first ? icon : undefined;
    a.bubbleT = secs;
    a.bubble.visible = true;
  }
  /** apply an encounter's effects to a mind and its unit */
  private feel(a: Agent, other: Agent, fx: Encounter["ea"], enc: Encounter): void {
    const m = a.mind!, n = m.needs;
    n.mood = Math.max(-1, Math.min(1, n.mood + fx.mood));
    n.fear = Math.max(0, Math.min(1, n.fear + fx.fear));
    n.hunger = Math.max(0, Math.min(1, n.hunger + fx.hunger));
    n.fatigue = Math.max(0, Math.min(1, n.fatigue + fx.fatigue));
    n.greed = Math.max(0, Math.min(1, n.greed + fx.greed));
    n.social = Math.max(0, Math.min(1, n.social + fx.social - 0.15));
    if (fx.hurt > 0) { n.hurt = Math.min(1, n.hurt + fx.hurt); n.health = Math.max(0.05, n.health - fx.hurt * 0.6); }
    if (fx.heal) { n.hurt = Math.max(0, n.hurt - fx.heal); n.health = Math.min(1, n.health + fx.heal); }
    if (fx.learn || fx.gift) n.mood = Math.min(1, n.mood + 0.05);
    const mem = m.mem.get(other.key) ?? { rel: 0, met: 0, last: 0 };
    mem.rel = Math.max(-1, Math.min(1, mem.rel + fx.rel));
    mem.met++;
    mem.last = this.t;
    m.mem.set(other.key, mem);
    if (m.mem.size > 40) m.mem.delete(m.mem.keys().next().value as string);
    if (fx.tamed && other.mind) other.mind.being.tamed = true;
    const S = this.S;
    a.busy = 1.2 + Math.random() * 1.6;
    a.wait = 0;
    a.mode = "stand";
    a.other = other;
    // named beings (rulers, heroes, creatures, dragons) live and die in the sim itself: here they are only wounded
    const named = a.kind === "notable" || a.kind === "creature" || a.kind === "dragon";
    if (named && (fx.dead || fx.captive)) {
      fx = { ...fx, dead: false, captive: false, flee: true };
    }
    if (fx.dead) {
      a.mode = "dying";
      a.busy = 1.6;
      this.gone.set(a.key, this.t + 90);
    } else if (fx.captive && enc.intent !== "arrest") {
      a.mode = "together";
      a.busy = 2.5;
      this.gone.set(a.key, this.t + 60);
      a.carried = true; // vanishes when the carrying ends
    } else if (fx.flee) {
      a.mode = "flee";
      a.busy = 2.5;
      const dx = a.x - other.x, dy = a.y - other.y, d = Math.hypot(dx, dy) || 1;
      a.tx = a.x + (dx / d) * S * 1.6;
      a.ty = a.y + (dy / d) * S * 1.2;
    } else if (fx.fight) {
      a.mode = "fight";
      a.busy = 2.2;
    } else if (fx.chase) {
      a.mode = "chase";
      a.busy = 3;
    } else if (fx.together || fx.tamed) {
      a.mode = "together";
      a.busy = 8;
    }
  }
  /** the god's hand on the living folk near a tile (§41.4): returns what happened, in words */
  lifePower(id: string, tile: number): { ok: boolean; msg: string } {
    const p = LIFE_BY_ID[id];
    if (!p || !this.world || tile < 0) return { ok: false, msg: "Nothing there to touch." };
    const S = this.S;
    const [cx, cy] = this.xy(tile);
    const R = p.radius * S;
    if (p.secs > 0 && (p.bias || p.weather)) {
      this.zones = this.zones.filter((z) => z.until > this.t);
      this.zones.push({ x: cx, y: cy, r: R, until: this.t + p.secs, bias: p.bias, weather: p.weather, color: ZONE_COLOR[p.weather ?? p.kind] ?? 0xffffff, seed: this.zones.length * 7919 + Math.floor(this.t) });
    }
    if (p.spawn && !this.onLand(cx, cy)) return { ok: false, msg: `${p.name}: they come only to land. Click on the shore or inland.` };
    if (p.spawn) this.summon(p, cx, cy);
    const hit = this.agents.filter((a) => {
      if (!a.mind || a.mode === "dying") return false;
      if (p.only === "beast" && a.kind !== "beast" && a.kind !== "creature") return false;
      const [gx, gy] = this.ground(a);
      return Math.hypot(this.near(cx, gx) - cx, gy - cy) <= R;
    });
    const dist = (a: Agent) => { const [gx, gy] = this.ground(a); return Math.hypot(this.near(cx, gx) - cx, gy - cy); };
    let killed = "";
    if (p.kill) {
      // the nearest who is no one of note: rulers, heroes, creatures and dragons live and die in the sim itself
      const prey = hit.filter((a) => a.kind !== "notable" && a.kind !== "creature" && a.kind !== "dragon").sort((x, y) => dist(x) - dist(y)).slice(0, p.kill);
      for (const a of prey) {
        a.mode = "dying";
        a.busy = 1.6;
        this.gone.set(a.key, this.t + 90);
        killed = a.mind!.being.label;
        this.onClash(this.near(this.view.camX, a.x), a.y - S * 0.2);
      }
    }
    for (const a of hit) {
      if (a.mode === "dying") continue;
      const n = a.mind!.needs as unknown as Record<string, number>;
      for (const [k, v] of Object.entries(p.needs ?? {})) if (k in n) n[k] = Math.max(k === "mood" ? -1 : 0, Math.min(1, n[k] + v));
      if (n.health !== undefined) n.health = Math.max(0.05, n.health);
      if (p.mode === "scatter") {
        const [gx, gy] = this.ground(a);
        const dx = this.near(cx, gx) - cx, dy = gy - cy, d = Math.hypot(dx, dy) || 1;
        a.mode = "flee";
        a.busy = 2.5;
        a.tx = a.x + (dx / d) * S * 1.8;
        a.ty = a.y + (dy / d) * S * 1.3;
      } else if (p.mode === "gather") {
        a.mode = "gather";
        a.busy = 3.5;
        a.tx = cx + (Math.random() - 0.5) * S * 0.6;
        a.ty = cy + (Math.random() - 0.5) * S * 0.4 + (a.kind === "dragon" ? -S * 0.9 : 0);
      } else if (p.mode === "freeze") {
        a.mode = "stand";
        a.other = undefined;
        a.busy = 5;
      }
      if (p.meet) {
        if (!p.mode) a.busy = 0;
        for (const b of hit) this.pairCool.delete(a.key < b.key ? a.key + "|" + b.key : b.key + "|" + a.key);
      }
      this.say(a, p.icon, 2.2);
    }
    const near = this.nearestTown(tile);
    const where = near ? ` near ${near.name}` : "";
    const who = hit.length === 1 ? "one being" : `${hit.length} beings`;
    const msg = killed ? `${p.name}: lightning struck ${killed}${where}.` :
      p.spawn ? `${p.name}${where}: ${p.desc}` :
      hit.length ? `${p.name} touches ${who}${where}.${p.secs > 0 && (p.bias || p.weather) ? ` It lingers ${p.secs} seconds.` : ""}` :
      p.weather || p.bias ? `${p.name}${where}: the place keeps it for ${p.secs} seconds.` : `${p.name}: no one is there to feel it. Zoom in where folk are.`;
    return { ok: hit.length > 0 || !!p.spawn || !!p.weather || !!p.bias, msg };
  }
  /** the places a god has touched: a faint ring, and the weather falling inside it */
  private drawZones(): void {
    const g = this.zoneG;
    g.clear();
    if (!this.zones.length) return;
    const z = this.view.zoom, t = this.t, S = this.S;
    for (const zn of this.zones) {
      const left = zn.until - t;
      if (left <= 0) continue;
      const fade = Math.min(1, left / 5);
      const x = this.near(this.view.camX, zn.x), y = zn.y;
      g.circle(x, y, zn.r).stroke({ width: 1.5 / z, color: zn.color, alpha: 0.45 * fade });
      g.circle(x, y, zn.r).fill({ color: zn.color, alpha: (zn.weather === "fog" ? 0.22 : zn.weather === "heat" ? 0.1 : 0.05) * fade });
      const w = zn.weather;
      if (!w || w === "clear" || w === "fog" || w === "heat") continue;
      // weather marks: each falls through the ring on its own loop
      const n = w === "snow" ? 40 : 34;
      for (let i = 0; i < n; i++) {
        const h = mix32(zn.seed, i);
        const fx = ((h & 1023) / 1023) * 2 - 1, fy0 = (((h >> 10) & 1023) / 1023) * 2 - 1;
        const speed = w === "snow" ? 0.25 : 1.4;
        const fy = ((fy0 + 1 + t * speed * (0.8 + ((h >> 20) & 15) / 40)) % 2) - 1;
        if (fx * fx + fy * fy > 1) continue;
        const px = x + fx * zn.r + (w === "snow" ? Math.sin(t * 1.5 + i) * S * 0.05 : 0), py = y + fy * zn.r;
        if (w === "snow") g.circle(px, py, 1.1 / z).fill({ color: 0xffffff, alpha: 0.8 * fade });
        else g.moveTo(px, py).lineTo(px - S * 0.04, py + S * 0.12).stroke({ width: 1 / z, color: w === "storm" ? 0xb0c0ff : 0x9cc4ff, alpha: 0.6 * fade });
      }
      if (w === "storm" && ((t * 3 + zn.seed) % 7) < 0.12) g.circle(x, y, zn.r).fill({ color: 0xffffff, alpha: 0.18 * fade });
    }
  }
  private nearestTown(tile: number): TownView | undefined {
    const [x, y] = this.xy(tile);
    let best: TownView | undefined, bd = (this.S * 4) ** 2;
    for (const tw of this.towns) {
      const [tx, ty] = this.xy(tw.tile);
      const d = (this.near(x, tx) - x) ** 2 + (ty - y) ** 2;
      if (d < bd) { bd = d; best = tw; }
    }
    return best;
  }
  /** beings a god calls to a place: a wild herd or pack, travellers or pilgrims */
  private summon(p: LifePower, cx: number, cy: number): void {
    const S = this.S, w = this.world, live = this.live;
    const sp = p.spawn!;
    const tile = w.grid.fromPoint(((cx % this.widthPx) + this.widthPx) % this.widthPx / S, cy / S);
    const biome = tile >= 0 ? w.tiles.biome[tile] : 2;
    const town = this.nearestTown(tile);
    for (let i = 0; i < sp.n; i++) {
      const key = `g${++this.summoned}`;
      let x = cx + (Math.random() - 0.5) * S * 1.2, y = cy + (Math.random() - 0.5) * S * 0.8;
      if (!this.onLand(x, y)) { x = cx; y = cy; }
      let a: Agent;
      if (sp.what === "herd" || sp.what === "pack") {
        const mount = sp.what === "pack" ? "WOLF" : biome === 8 ? (i % 3 ? "ELK" : "MAMMOTH") : biome === 9 ? "LIZARD" : biome === 5 || biome === 6 ? "RAM" : biome === 3 || biome === 4 ? "ELK" : "HORSE";
        const m = mountSpec(this.summoned * 31 + 7, live?.world ?? 0, mount, 0x8a7a66);
        m.d[4] = 0;
        const fr = frames(18, 14, (c, f) => drawMount(c, m, f));
        a = this.add(key, "beast", fr[0], x, y, S * 1.6, { kind: "settlement", id: town?.id ?? -1 }, mount === "MAMMOTH" ? 1.5 : 1, S * (sp.what === "pack" ? 0.2 : 0.14));
        a.frames = fr;
        const b = beastBeing(key, mount, -1);
        const word = b.label.split(" the ")[1] ?? mount.toLowerCase();
        a.mind = mindOf(key, () => ({ ...b, label: ((l) => `${/^[aeiou]/.test(l) ? "an" : "a"} ${l}`)(`${WILD_LOOK[this.summoned % WILD_LOOK.length]} ${word === "war wolf" ? "wolf" : word}`), tamed: false, role: "wild", predator: sp.what === "pack", danger: sp.what === "pack" ? 0.35 : 0.08 }));
        if (sp.what === "pack") a.mind.needs.hunger = 0.85;
      } else {
        const spc = town?.species ?? "HUMAN";
        const fac = town?.faction ?? -1;
        const rl = live?.realms[fac];
        const col = fac >= 0 ? this.realmColor(fac) : 0xbba98a;
        const fr = personFrames(personSpec(900_000 + this.summoned, 5, spc, "villager", col, rl?.era ?? 1, rl?.culture ?? -1, live?.world ?? 0));
        a = this.add(key, "villager", fr[0], this.onLand(x - S * 1.2, y) ? x - S * 1.2 : x, y, S * 1.4, { kind: "settlement", id: town?.id ?? -1 }, HEIGHT[spc] ?? 1, S * 0.26);
        a.frames = fr;
        a.faction = fac;
        const b = personBeing(key, spc, "villager", fac, rl?.faith ?? -1, 3);
        const word = sp.what === "pilgrims" ? "pilgrim" : "traveller";
        a.mind = mindOf(key, () => ({ ...b, stage: "adult", role: sp.what === "pilgrims" ? "priest" : "trader", label: `${b.name} the ${word}`, atHome: false }));
        if (sp.what === "pilgrims") a.mind.needs.mood = 0.5;
        a.tx = x;
        a.ty = y;
      }
      a.hx = x;
      a.hy = y;
      a.pin = this.t + Math.max(90, p.secs * 2);
      this.say(a, p.icon, 2.5);
    }
  }
  private lifeTick(): void {
    const S = this.S;
    if (!this.world || this.timeScale <= 0) return;
    // spatial buckets the size of the widest sight
    const cell = S * 1.4;
    const grid = new Map<number, Agent[]>();
    const keyOf = (x: number, y: number) => Math.floor(x / cell) * 100003 + Math.floor(y / cell);
    for (const a of this.agents) {
      if (!a.mind || a.mode === "dying") continue;
      const [gx, gy] = this.ground(a);
      const k = keyOf(gx, gy);
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(a);
    }
    const dangerous = (a: Agent) => a.kind === "dragon" || (a.kind === "creature" && (a.mind!.being.danger > 0.4));
    let meetings = 0;
    for (const a of this.agents) {
      if (!a.mind || a.busy > 0 || a.mode === "dying") continue;
      const [ax, ay] = this.ground(a);
      const cx = Math.floor(ax / cell), cy = Math.floor(ay / cell);
      let best: Agent | null = null, bd = Infinity, witnesses = 0, danger = false;
      for (let ix = -1; ix <= 1; ix++)
        for (let iy = -1; iy <= 1; iy++) {
          for (const b of grid.get((cx + ix) * 100003 + cy + iy) ?? []) {
            if (b === a || b.mode === "dying") continue;
            const [bx, by] = this.ground(b);
            const d = Math.hypot(bx - ax, by - ay);
            const r = Math.max(this.sight(a), this.sight(b));
            if (d > r) continue;
            witnesses++;
            if (dangerous(b)) danger = true;
            if ((this.pairCool.get(a.key < b.key ? a.key + "|" + b.key : b.key + "|" + a.key) ?? 0) > this.t) continue;
            if (d < bd) { bd = d; best = b; }
          }
        }
      if (!best) {
        // alone with the land: forage, fish, shelter, bask (§41.3)
        if (Math.random() < 0.012) {
          const tile = this.world.grid.fromPoint(((ax % this.widthPx) + this.widthPx) % this.widthPx / S, ay / S);
          if (tile < 0) continue;
          const sit = this.situation(a, a, tile, 0, false);
          const act = solo(this.lifeRng, refresh(a.mind), sit);
          const n = a.mind.needs as unknown as Record<string, number>;
          for (const [k, v] of Object.entries(act.fx)) if (typeof v === "number" && k in n) n[k] = Math.max(0, Math.min(1, n[k] + v));
          this.say(a, act.icon, 2);
          a.busy = 1.5;
          a.wait = 1.5;
        }
        continue;
      }
      if (meetings++ > 40) break;
      const b = best;
      const tile = this.world.grid.fromPoint(((ax % this.widthPx) + this.widthPx) % this.widthPx / S, ay / S);
      if (tile < 0) continue;
      const pa = refresh(a.mind), pb = refresh(b.mind!);
      // the one who acts: if b is busy, a acts; else the bolder and more curious
      const aFirst = b.busy > 0 || initiative(this.lifeRng, pa, pb);
      const [x, y] = aFirst ? [a, b] : [b, a];
      const sx = this.situation(x, y, tile, witnesses, danger), sy = this.situation(y, x, tile, witnesses, danger);
      const e = meet(this.lifeRng, x.mind!.being, y.mind!.being, sx, sy);
      this.pairCool.set(a.key < b.key ? a.key + "|" + b.key : b.key + "|" + a.key, this.t + 6 + Math.random() * 6);
      // both noticed: "!" over each, then what they do
      this.feel(x, y, e.ea, e);
      this.feel(y, x, e.eb, e);
      this.say(x, e.icon, 2.4, "❗");
      this.say(y, e.eb.flee ? "💨" : e.eb.fight ? "💢" : e.response === "laugh" ? "😆" : e.response === "refuse" ? "✋" : e.response === "welcome" ? "😊" : e.response === "cry" ? "😢" : e.response === "pray" ? "🙏" : "❗", 2.2, "❗");
      this.onEncounter(e, tile);
    }
    if (this.pairCool.size > 4000) for (const [k, v] of this.pairCool) if (v < this.t) this.pairCool.delete(k);
    if (this.gone.size > 2000) for (const [k, v] of this.gone) if (v < this.t) this.gone.delete(k);
  }
  /** move a unit by its current life mode; true if it handled the movement */
  private lifeMove(a: Agent, dt: number): boolean {
    if (!a.mode || a.busy <= 0) {
      if (a.mode === "dying") {
        a.dead = true;
        return true;
      }
      a.mode = undefined;
      return false;
    }
    a.busy -= dt;
    const o = a.other;
    const S = this.S;
    const go = (tx: number, ty: number, k: number) => {
      const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
      if (d < 0.3) return;
      const step = Math.min(d, a.speed * k * dt);
      const nx = a.x + (dx / d) * step, ny = a.y + (dy / d) * step;
      if (a.kind === "dragon" || this.onLand(nx, ny) || (a.kind === "creature" && a.base > 1.5)) { a.x = nx; a.y = ny; }
      a.s.scale.x = Math.abs(a.s.scale.x) * (dx < 0 ? -1 : 1);
    };
    switch (a.mode) {
      case "dying":
        a.s.alpha = Math.max(0, a.busy / 1.6);
        a.s.rotation = (1 - a.busy / 1.6) * 1.4;
        if (a.busy <= 0) a.dead = true;
        return true;
      case "flee":
        go(a.tx, a.ty, 2.4);
        return true;
      case "fight":
        if (o && o.mode !== "dying") {
          const d = Math.hypot(o.x - a.x, o.y - a.y);
          if (d > S * 0.12) go(o.x, o.y, 1.5);
          else if (Math.random() < dt * 2) this.onClash(this.near(this.view.camX, a.x), a.y - S * 0.15);
        }
        return true;
      case "chase":
        if (o) go(o.x, o.y, 2);
        return true;
      case "gather":
        go(a.tx, a.ty, 1.8);
        return true;
      case "together":
        if (o && o.mode !== "dying") {
          const d = Math.hypot(o.x - a.x, o.y - a.y);
          if (d > S * 0.15) go(o.x + S * 0.08, o.y, 1.1);
        }
        if (a.busy <= 0.05 && a.carried) a.dead = true;
        return true;
      default:
        // stand and face the other
        if (o) a.s.scale.x = Math.abs(a.s.scale.x) * (o.x < a.x ? -1 : 1);
        return true;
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
      if ((a.kind === "creature" && a.base > 1.5) || this.onLand(tx, ty)) {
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
