// The city view (§33.1 level 3): zoom into a settlement and see it as it is. Streets, districts, walls,
// harbour and fields; houses in the culture's architecture; a building for every art the realm knows and
// a cold ruin for every art it lost; crowds whose figures match its peoples; notables at their seats; bonded
// dragons on their roosts. All of it moves (§33.7): smoke, walkers, livestock, boats, banners, forge glow,
// dragons taking off, day and night, and reactions to whatever happens here while you watch.
import { Container, Graphics, GraphicsContext, Sprite, Text, type Texture } from "pixi.js";
import type { ChronicleEntry } from "../sim/state";
import type { CityInfo } from "../sim/view";
import { drawBuilding, drawTower, drawWalls, type Kit, STRUCTURES } from "./architecture";
import { realmArms, drawBannerFlag } from "./heraldry";
import { hash2, mix, pixiPen, prng, shade } from "./pen";
import { drawGreatWork, drawStructure, drawWaterside } from "./structures";
import { SPECIES } from "../sim/content";

const BIOME_GROUND = [0x24405c, 0xb8bd86, 0xa7b56b, 0x6a9452, 0x41703f, 0xa3a072, 0x8d867a, 0x4d3b35, 0xb9c3b6, 0xdcc48f, 0x62775a];
const BURN_TYPES = new Set(["raid", "burning_flight", "weaponized_flight", "rider_attack", "settlement_fell", "pogrom", "revolt", "siege"]);
const CHEER_TYPES = new Set(["succession", "new_dynasty", "peace", "hold_retaken", "dragon_slain", "holy_city", "forge_hatching", "calendar"]);
const MOURN_TYPES = new Set(["house_extinct", "plague", "tech_lost", "faction_fell"]);
const KNEEL_TYPES = new Set(["conversion", "schism", "doctrine", "holy_city"]);
const WATERSIDE = new Set(["jetty", "harbour", "shipyard", "drydock", "lighthouse"]);

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

interface Slot { x: number; y: number }
interface Drawn { g: Container; x: number; y: number; w: number; h: number; label: string; ref?: { kind: "character" | "dragon"; id: number }; actor?: boolean; name?: Text }
interface Walker { s: Sprite; x: number; y: number; tx: number; ty: number; speed: number; wait: number; mode: string; phase: number }
interface Part { s: Sprite; x: number; y: number; vx: number; vy: number; ay: number; life: number; age: number; a0: number; a1: number; sc0: number; sc1: number; flicker: number }
interface DragonActor { s: Sprite; rx: number; ry: number; mode: "perch" | "fly"; t: number; next: number; phase: number }
interface Grow { g: Container; t: number; dur: number; scaffold?: Graphics }

export class CityView {
  root = new Container();
  private world = new Container();
  private ground = new Graphics();
  private shadeG = new Graphics();
  private tex!: Record<string, Texture>;
  info: CityInfo | null = null;
  private kit!: Kit;
  active = false;
  private cam = { x: 0, y: 0, zoom: 1 };
  private screen = { w: 1, h: 1 };
  private R = 300;
  private u = 34;
  private slots: Slot[] = [];
  private structSlots = new Map<string, Slot>();
  private shoreY = Infinity;
  private drawn: Drawn[] = [];
  private houseDrawn: Drawn[] = [];
  private structDrawn = new Map<string, Drawn>();
  private walkers: Walker[] = [];
  private parts: Part[] = [];
  private pool: Sprite[] = [];
  private dragons: DragonActor[] = [];
  private lights: Sprite[] = [];
  private glows: Sprite[] = [];
  private banners: Sprite[] = [];
  /** the mage tower's orb: where element motes rise (§21) */
  private orb: { x: number; y: number; cols: number[] } | null = null;
  private boats: { s: Sprite; x: number; y: number; v: number; phase: number }[] = [];
  private beasts: { s: Sprite; cx: number; cy: number; r: number; a: number; v: number }[] = [];
  private grows: Grow[] = [];
  private seenEvents = new Set<number>();
  private builtKey = "";
  private t = 0;
  private dayPhase = 0;
  reduced = false;
  dayNight = true;
  onToast: (text: string) => void = () => {};
  onPick: (ref: { kind: "character" | "dragon"; id: number }) => void = () => {};
  onHover: (label: string) => void = () => {};

  init(tex: Record<string, Texture>): void {
    this.tex = tex;
    this.world.sortableChildren = true;
    this.root.addChild(this.ground, this.world, this.shadeG);
    this.root.visible = false;
  }

  // ---- open / update ---------------------------------------------------------------------------
  open(info: CityInfo, kit: Kit, w: number, h: number): void {
    this.close();
    this.active = true;
    this.root.visible = true;
    this.info = info;
    this.kit = kit;
    this.screen = { w, h };
    this.layout(info);
    this.build(info, true);
    for (const e of info.events) this.seenEvents.add(e.id);
    const fit = Math.min(w / (this.R * 3), h / (this.R * 2.1));
    this.dayPhase = 0.32; // arrive in the morning
    this.cam = { x: 0, y: -this.R * 0.05, zoom: fit };
    this.applyCam();
  }

  close(): void {
    this.active = false;
    this.root.visible = false;
    this.info = null;
    this.builtKey = "";
    for (const d of this.drawn) if (!d.actor) d.g.destroy();
    this.drawn = [];
    this.houseDrawn = [];
    this.structDrawn.clear();
    for (const w of this.walkers) w.s.destroy();
    this.walkers = [];
    for (const p of this.parts) p.s.destroy();
    this.parts = [];
    for (const d of this.dragons) d.s.destroy();
    this.dragons = [];
    for (const s of [...this.lights, ...this.glows, ...this.banners]) s.destroy();
    this.lights = [];
    this.glows = [];
    this.banners = [];
    for (const b of this.boats) b.s.destroy();
    this.boats = [];
    for (const b of this.beasts) b.s.destroy();
    this.beasts = [];
    this.grows = [];
    this.seenEvents.clear();
    this.world.removeChildren();
    this.ground.clear();
  }

  resize(w: number, h: number): void {
    this.screen = { w, h };
    this.applyCam();
  }

  /** New data from the worker while the city is open. */
  update(info: CityInfo, kit: Kit): void {
    if (!this.active || !this.info || info.id !== this.info.id) return;
    const prev = this.info;
    this.info = info;
    this.kit = kit;
    // knowledge changes: raise new buildings, ruin lost ones (§33.4)
    const prevKnown = new Set(prev.known);
    const gained = info.known.filter((k) => !prevKnown.has(k));
    const lostNow = info.known.length < prev.known.length ? prev.known.filter((k) => !info.known.includes(k)) : [];
    this.build(info, false);
    const changedHands = prev.faction !== info.faction;
    if (changedHands) this.onToast(`${info.name} now answers to ${info.factionName}.`);
    const raised: string[] = [];
    for (const tech of changedHands ? [] : gained) {
      const st = STRUCTURES.find((s) => s.tech === tech);
      if (!st) continue;
      const d = this.structDrawn.get(st.kind);
      if (d) this.raise(d, true);
      raised.push(st.label);
    }
    if (raised.length === 1) this.onToast(`${info.name} raised ${/^[aeiou]/i.test(raised[0]) ? "an" : "a"} ${raised[0]}.`);
    else if (raised.length > 1) this.onToast(`${info.name} raised ${list(raised)}.`);
    const cold: string[] = [];
    for (const tech of changedHands ? [] : lostNow) {
      const st = STRUCTURES.find((s) => s.tech === tech);
      const d = st ? this.structDrawn.get(st.kind) : undefined;
      if (d) this.smoke(d.x, d.y - this.u * 0.5, 3, false);
      if (st) cold.push(st.label);
    }
    if (cold.length === 1) this.onToast(`The ${cold[0]} of ${info.name} went cold.`);
    else if (cold.length > 1) this.onToast(`In ${info.name} the ${list(cold)} went cold.`);
    // a Great Work finished while we watch: a glint, cheering crowds and a toast (§33.7)
    for (const w of info.works) {
      const before = prev.works.find((x) => x.id === w.id);
      if (w.done && before && !before.done) {
        const d = this.drawn.find((x) => x.label.startsWith(w.name[0].toUpperCase() + w.name.slice(1)));
        if (d) this.sparkle(d.x, d.y - this.u * 2.5, 0xffe9a0, 40);
        for (const wk of this.walkers) if (Math.random() < 0.6 && d) this.send(wk, d.x + (Math.random() - 0.5) * this.u * 4, d.y + this.u * (0.5 + Math.random()), "cheer");
        this.onToast(`${w.name[0].toUpperCase() + w.name.slice(1)} of ${info.name} is finished.`);
      }
    }
    // events that happen here while we watch
    for (const e of info.events) {
      if (this.seenEvents.has(e.id)) continue;
      this.seenEvents.add(e.id);
      if (e.year < info.year - 3) continue;
      this.react(e);
    }
  }

  // ---- layout (stable per city) ------------------------------------------------------------------
  private layout(info: CityInfo): void {
    const r = prng(hash2(info.id, 31337));
    const u = this.u;
    const R = (this.R = Math.max(200, Math.min(900, 150 + Math.sqrt(Math.max(50, info.pop)) * 2.6)));
    this.shoreY = info.coastal ? R * 0.72 : Infinity;
    // structure slots: a ring round the plaza; waterside ones along the shore
    this.structSlots.clear();
    const kinds = [...new Set(STRUCTURES.map((s) => s.kind))].filter((k) => k !== "fields" && k !== "pens");
    const inner = kinds.filter((k) => !WATERSIDE.has(k));
    inner.forEach((k, i) => {
      const ring = i % 3;
      const a = (i / inner.length) * Math.PI * 2 + r() * 0.15 + ring * 0.6;
      const rad = R * (0.34 + ring * 0.17);
      let x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.6;
      if (y > this.shoreY - u * 1.2) y = this.shoreY - u * 1.4;
      // keep clear of the four roads
      if (Math.abs(x) < u * 0.9) x += x >= 0 ? u : -u;
      if (Math.abs(y) < u * 0.6) y += y >= 0 ? u * 0.7 : -u * 0.7;
      this.structSlots.set(k, { x, y });
    });
    WATERSIDE.forEach((k) => {
      const i = [...WATERSIDE].indexOf(k);
      this.structSlots.set(k, { x: -R * 0.6 + i * R * 0.32 + (r() - 0.5) * u, y: this.shoreY + u * 0.1 });
    });
    // house slots, nearest the plaza first
    const slots: (Slot & { d: number })[] = [];
    for (let tries = 0; tries < 4000 && slots.length < 260; tries++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      const x = Math.cos(a) * d * R * 0.95, y = Math.sin(a) * d * R * 0.58;
      if (y > this.shoreY - u * 0.8) continue;
      const nd = Math.hypot(x / R, y / (R * 0.6));
      if (nd < 0.22) continue;
      if (Math.abs(x) < u * 0.55 || Math.abs(y) < u * 0.35) continue; // roads
      let clash = false;
      for (const s of slots) if (Math.abs(s.x - x) < u * 1.05 && Math.abs(s.y - y) < u * 0.75) { clash = true; break; }
      if (clash) continue;
      for (const s of this.structSlots.values()) if (Math.abs(s.x - x) < u * 1.5 && Math.abs(s.y - y) < u * 1.0) { clash = true; break; }
      if (clash) continue;
      slots.push({ x, y, d: nd + r() * 0.15 });
    }
    slots.sort((a, b) => a.d - b.d);
    this.slots = slots;
  }

  private houseCount(info: CityInfo): number {
    return Math.max(3, Math.min(this.slots.length, Math.round(Math.sqrt(info.pop) * 1.3)));
  }

  // ---- building the scene ------------------------------------------------------------------------
  private build(info: CityInfo, first: boolean): void {
    const recentBurn = info.events.filter((e) => BURN_TYPES.has(e.type) && e.year >= info.year - 12).length;
    const key = `${info.era}|${info.walls > 0}|${info.known.join(",")}|${info.lost.join(",")}|${this.houseCount(info)}|${recentBurn}|${info.capital}|${info.factionColor}|${info.dragons.length}|${info.notables.map((n) => n.id).join(",")}|${info.alive}|${info.works.map((w) => `${w.id}${w.done ? "" : Math.round(w.progress * 10)}`).join(",")}|${info.magic.elements.map((e) => e.name).join(",")}`;
    if (key === this.builtKey) return;
    const hadHouses = this.houseDrawn.length;
    this.builtKey = key;
    for (const d of this.drawn) if (!d.actor) d.g.destroy();
    this.drawn = [];
    this.houseDrawn = [];
    this.structDrawn.clear();
    for (const s of [...this.lights, ...this.glows, ...this.banners]) s.destroy();
    this.lights = [];
    this.glows = [];
    this.banners = [];
    const u = this.u, R = this.R, kit = this.kit, era = info.era;
    const known = new Set(info.known);
    const lost = new Set(info.lost);
    const r = prng(hash2(info.id, 99));
    this.drawGround(info, known);

    const add = (x: number, y: number, w: number, h: number, label: string, draw: (p: ReturnType<typeof pixiPen>) => void, ref?: Drawn["ref"]) => {
      const ctx = new GraphicsContext();
      draw(pixiPen(ctx));
      const g = new Graphics(ctx);
      g.x = x;
      g.y = y;
      g.zIndex = y;
      this.world.addChild(g);
      const d: Drawn = { g, x, y, w, h, label, ref };
      this.drawn.push(d);
      return d;
    };

    // houses, some scorched after recent burnings
    const n = this.houseCount(info);
    const burnK = Math.min(0.5, recentBurn * 0.12);
    const people = info.groups.map((g) => g.species);
    for (let i = 0; i < n; i++) {
      const s = this.slots[i];
      const hr = prng(hash2(info.id, i + 1000));
      const w = u * kit.wide * (0.8 + hr() * 0.4), h = u * kit.tall * (0.55 + hr() * 0.25) * (era >= 5 && i < n * 0.3 ? 1.6 : 1);
      const scorched = hr() < burnK;
      const label = `Homes of ${people.length > 1 && hr() < 0.35 ? people[1 + Math.floor(hr() * (people.length - 1))].toLowerCase().replace("_", "-") + " families" : "the townsfolk"}`;
      const d = add(s.x, s.y, w, h * 1.8, scorched ? "A burned-out house" : label, (p) => {
        drawBuilding(p, 0, 0, w, h, kit, era, kit.roof, u * 0.035, info.id * 512 + i + 1);
        if (scorched) p.poly([-w / 2, 0, -w / 2, -h * 0.9, -w * 0.1, -h * 1.3, w * 0.3, -h * 0.8, w / 2, -h * 1.1, w / 2, 0], 0x1a1714, undefined, 0.72);
      });
      this.houseDrawn.push(d);
      if (!first && i >= hadHouses) this.raise(d, false);
      // a window that lights at night
      if (!scorched) {
        const L = new Sprite(this.tex.glow);
        L.anchor.set(0.5);
        L.tint = 0xffc870;
        L.scale.set(0.22);
        L.x = s.x - w * 0.2;
        L.y = s.y - h * 0.45;
        L.zIndex = s.y + 0.5;
        L.alpha = 0;
        L.blendMode = "add";
        this.world.addChild(L);
        this.lights.push(L);
      }
    }

    // the plaza: temple, palace or hall, the people's ornament
    add(0, -R * 0.2, u * 1.8, u * 1.8, "The temple", (p) => drawStructure(p, "temple", 0, 0, u * 1.25, kit, era, false, info.faithColor));
    if (info.capital || info.pop > 12000) {
      add(R * 0.16, -R * 0.06, u * 1.6, u * 3, info.capital ? `The seat of ${info.factionName}` : "The great hall", (p) => drawTower(p, 0, 0, u * 1.3, u * 2.1 * kit.tall, kit, era, info.factionColor, u * 0.04));
      const b = new Sprite(this.tex.banner);
      b.anchor.set(0, 1);
      b.tint = info.factionColor;
      b.scale.set(0.9);
      b.x = R * 0.16 + u * 0.05;
      b.y = -R * 0.06 - u * 2.1 * kit.tall * 1.6;
      b.zIndex = -R * 0.06 + 1;
      this.world.addChild(b);
      this.banners.push(b);
    }
    // the realm's arms hang over the plaza
    const arms = realmArms(info.faction, info.factionSpecies, info.factionColor);
    add(-R * 0.12, R * 0.02, u, u * 1.6, `Arms of ${info.factionName}`, (p) => {
      p.line([0, 0, 0, -u * 1.6], { color: 0x3a2a1c, width: u * 0.06 });
      drawBannerFlag(p, u * 0.3, -u * 1.55, u * 0.55, arms);
    });

    // a building for every art the realm keeps, a ruin for every art it lost
    for (const st of STRUCTURES) {
      if (st.kind === "fields" || st.kind === "pens" || this.structDrawn.has(st.kind)) continue;
      const has = known.has(st.tech), gone = lost.has(st.tech);
      if (!has && !gone) continue;
      const wet = WATERSIDE.has(st.kind);
      if (wet && !info.coastal) continue;
      const slot = this.structSlots.get(st.kind);
      if (!slot) continue;
      const ruined = !has;
      const d = add(slot.x, slot.y, u * 2, u * 2, ruined ? `Ruins of the ${st.label} (the art was lost)` : st.label[0].toUpperCase() + st.label.slice(1), (p) =>
        wet ? drawWaterside(p, st.kind, 0, 0, u, kit, era, ruined) : drawStructure(p, st.kind, 0, 0, u, kit, era, ruined, info.faithColor));
      this.structDrawn.set(st.kind, d);
      if (!ruined && ["forge", "smithy", "foundry", "bigforge", "greatforge", "smelter", "kiln"].includes(st.kind)) {
        const g = new Sprite(this.tex.glow);
        g.anchor.set(0.5);
        g.tint = 0xff8a3a;
        g.blendMode = "add";
        g.scale.set(st.kind === "greatforge" ? 1.4 : 0.7);
        g.x = slot.x - u * 0.3;
        g.y = slot.y - u * 0.3;
        g.zIndex = slot.y + 1;
        this.world.addChild(g);
        this.glows.push(g);
      }
    }

    // a mage tower where magic is practised, its orb glowing with the elements known here (§21)
    this.orb = null;
    if (info.magic.elements.length) {
      const cols = info.magic.elements.map((e) => parseInt(e.color.slice(1), 16));
      const ox = -R * 0.18, oy = -R * 0.07;
      add(ox, oy, u * 1.2, u * 3.4, `The mage tower (${info.magic.elements.map((e) => e.name).join(", ")})`, (p) => {
        p.poly([-u * 0.35, 0, -u * 0.22, -u * 2.6, u * 0.22, -u * 2.6, u * 0.35, 0], shade(kit.wallColor, 0.8), { color: 0x2a241e, width: u * 0.04 });
        p.poly([-u * 0.34, -u * 2.6, 0, -u * 3.3, u * 0.34, -u * 2.6], 0x3a3550, { color: 0x2a241e, width: u * 0.04 });
        p.circle(0, -u * 3.45, u * 0.18, cols[0], { color: 0x2a241e, width: u * 0.03 });
        for (let i = 0; i < 3; i++) p.rect(-u * 0.06, -u * (0.6 + i * 0.7), u * 0.12, u * 0.24, 0xffe9a0);
      });
      this.orb = { x: ox, y: oy - u * 3.45, cols };
    }

    // Great Works stand just outside the town, where there is room for them (§25)
    const SPOTS: [number, number][] = [[1.25, -0.25], [0.6, -1.05], [1.3, 0.5], [-0.6, -1.05], [-1.25, -0.25], [-1.3, 0.5]];
    let spot = 0;
    for (const w of info.works) {
      if (w.id === "gw_sea_wall" && info.coastal) {
        add(0, this.shoreY + u * 0.5, R * 2, u * 1.4, w.done ? "The Sea Wall" : `The Sea Wall (${Math.round(w.progress * 100)}% built)`, (p) => drawGreatWork(p, w.id, 0, 0, R / 8, kit, era, w.done ? 1 : w.progress, false, info.id * 64 + 1));
        continue;
      }
      const wv = info.id * 64 + spot + 1;
      const [sx, sy] = SPOTS[spot++ % SPOTS.length];
      const x = sx * R, y = Math.min(this.shoreY - u * 2, sy * R * 0.62);
      const unfinished = !w.done;
      const name = w.name[0].toUpperCase() + w.name.slice(1);
      add(x, y, u * 5, u * 4.5, unfinished ? `${name} (${Math.round(w.progress * 100)}% built${w.progress < 1 && !info.alive ? ", abandoned" : ""})` : name, (p) => drawGreatWork(p, w.id, 0, 0, u * 1.1, kit, era, w.done ? 1 : w.progress, !info.alive, wv));
    }

    // walls and gates
    if (info.walls > 0) {
      add(0, R * 0.62 + 1, R * 2, R * 1.2, "The walls", (p) => {
        // drawn as two halves so the back wall sits behind the town and the front wall before it
        drawWalls(p, 0, -R * 0.62 - 1, R, R * 0.62, kit, era, u * 0.12);
      }).g.zIndex = -R * 0.7;
      for (const [gx, gy] of [[R, 0], [-R, 0], [0, -R * 0.62], [0, R * 0.62]] as [number, number][]) {
        if (gy > this.shoreY - u) continue;
        add(gx, gy, u * 1.4, u * 1.8, "A gate", (p) => drawTower(p, 0, 0, u * 1.1, u * 1.2, { ...kit, tower: kit.tower === "tree" ? "gate" : "gate" }, era, info.factionColor, u * 0.035));
      }
    }

    // notables stand about the plaza, with their names
    info.notables.slice(0, 8).forEach((c, i) => {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const x = Math.cos(a) * R * 0.17, y = Math.sin(a) * R * 0.095 + u * 0.2;
      const sp = new Sprite(this.tex.person);
      sp.anchor.set(0.5, 1);
      const mage = info.magic.mages[c.id];
      sp.tint = mage ? parseInt(mage.slice(1), 16) : c.portrait.role === "ruler" ? 0xf1c75b : 0xf2ead8;
      sp.scale.set(1.4);
      const holder = new Container();
      holder.addChild(sp);
      const label = new Text({ text: c.label.split(" ")[0], style: { fontFamily: "Georgia, serif", fontSize: 13, fill: 0xfaf6ee, stroke: { color: 0x15120e, width: 3 } } });
      label.anchor.set(0.5, 1);
      label.y = -u * 0.7;
      holder.addChild(label);
      const g = holder;
      g.x = x;
      g.y = y;
      g.zIndex = y + 2;
      this.world.addChild(g);
      this.drawn.push({ g, x, y, w: u * 0.8, h: u * 1.2, label: `${c.label} (${c.sub})`, ref: { kind: "character", id: c.id }, name: label });
    });

    // bonded dragons perch in a ring about the seat (the realm's roost)
    const keepX = R * 0.16, keepY = -R * 0.06;
    for (const d of this.dragons) d.s.destroy();
    const shown = info.dragons.slice(0, 10);
    this.dragons = shown.map((d, i) => {
      const s = new Sprite(this.tex.dragon);
      s.anchor.set(0.5);
      s.tint = parseInt(d.color.slice(1), 16);
      this.world.addChild(s);
      const a = (i / shown.length) * Math.PI * 2 + 0.4;
      return { s, rx: keepX + Math.cos(a) * u * (2.2 + (i % 2) * 0.8), ry: keepY + Math.sin(a) * u * 1.3, mode: "perch", t: 0, next: 4 + r() * 16, phase: r() * 6 } as DragonActor;
    });
    shown.forEach((d, i) => this.drawn.push({ g: this.dragons[i].s, x: this.dragons[i].rx, y: this.dragons[i].ry, w: u * 1.4, h: u, label: `${d.label}${d.rider ? `, ridden by ${d.rider}` : ""}`, ref: { kind: "dragon", id: d.id }, actor: true }));

    if (first) this.spawnLife(info, known);
    else this.syncWalkers(info);
    this.applyCam();
  }

  private drawGround(info: CityInfo, known: Set<string>): void {
    const g = this.ground;
    g.clear();
    const R = this.R, u = this.u;
    const p = pixiPen(g.context);
    const base = BIOME_GROUND[info.biome] ?? 0xa7b56b;
    const r = prng(hash2(info.id, 5));
    p.rect(-R * 4, -R * 3, R * 8, R * 6, shade(base, 0.92));
    // patches of varied ground
    for (let i = 0; i < 140; i++) p.ellipse((r() - 0.5) * R * 6, (r() - 0.5) * R * 4, u * (1 + r() * 4), u * (0.6 + r() * 2), shade(base, 0.85 + r() * 0.25), undefined, 0.5);
    // hills or mountains behind
    if (info.hilly >= 3) {
      for (let i = 0; i < 9; i++) {
        const x = -R * 2 + i * R * 0.5 + (r() - 0.5) * R * 0.3, w = R * (0.5 + r() * 0.5), h = R * (0.35 + r() * 0.4) * (info.hilly > 8 ? 1.5 : 1);
        p.poly([x - w, -R * 0.85, x, -R * 0.85 - h, x + w, -R * 0.85], shade(0x8d867a, 0.8 + r() * 0.3), { color: 0x1c1814, width: u * 0.05, alpha: 0.4 });
        if (info.hilly > 8) p.poly([x - w * 0.25, -R * 0.85 - h * 0.75, x, -R * 0.85 - h, x + w * 0.25, -R * 0.85 - h * 0.75], 0xf0f0f0);
      }
    }
    // fields and pastures outside the town
    if (known.has("AGRICULTURE")) {
      const crops = [0xd8c46a, 0xb9b45a, 0x8fae5a, 0xc8a85a, 0x9a8a4a];
      for (let i = 0; i < 22; i++) {
        const a = r() * Math.PI * 2;
        const d = R * (1.15 + r() * 0.7);
        const x = Math.cos(a) * d, y = Math.sin(a) * d * 0.62;
        if (y > this.shoreY - u) continue;
        const w = u * (2 + r() * 2.5), h = u * (1.2 + r() * 1.4);
        p.rect(x - w / 2, y - h / 2, w, h, crops[Math.floor(r() * crops.length)], { color: 0x6a5a3a, width: u * 0.04, alpha: 0.6 });
        for (let k = 1; k < 5; k++) p.line([x - w / 2, y - h / 2 + (k * h) / 5, x + w / 2, y - h / 2 + (k * h) / 5], { color: 0x6a5a3a, width: u * 0.02, alpha: 0.35 });
      }
    }
    if (known.has("HUSBANDRY")) {
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * R * 0.9, y = -R * 0.78;
        p.ellipse(x, y, u * 2.2, u * 1.1, mix(base, 0x9ab06a, 0.5), { color: 0x6a4e34, width: u * 0.05 });
      }
    }
    // roads out of the gates
    const road = info.era >= 3 ? 0xb3aa98 : 0x9a8466;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
      if (dy > 0 && info.coastal) continue;
      p.line([0, 0, dx * R * 3, dy * R * 2], { color: road, width: u * 0.55 });
    }
    // trees round about
    const trees = info.forested >= 3 ? 90 : 25;
    for (let i = 0; i < trees; i++) {
      const a = r() * Math.PI * 2, d = R * (1.1 + r() * 1.4);
      const x = Math.cos(a) * d, y = Math.sin(a) * d * 0.62;
      if (y > this.shoreY - u * 0.5) continue;
      p.rect(x - u * 0.05, y - u * 0.4, u * 0.1, u * 0.4, 0x5a4030);
      p.circle(x, y - u * 0.55, u * (0.32 + r() * 0.2), shade(0x41703f, 0.8 + r() * 0.4));
    }
    // the plaza
    p.ellipse(0, 0, R * 0.2, R * 0.12, info.era >= 3 ? 0xc9bfa8 : 0xa8946e, { color: 0x6a5a44, width: u * 0.05 });
    // the sea
    if (info.coastal) {
      const sy = this.shoreY;
      const pts: number[] = [-R * 4, sy + u * 0.4];
      for (let x = -R * 4; x <= R * 4; x += u) pts.push(x, sy + u * 0.4 + Math.sin(x * 0.02) * u * 0.3);
      pts.push(R * 4, R * 3, -R * 4, R * 3);
      p.poly(pts, 0xd8c99a);
      const wpts: number[] = [-R * 4, sy + u * 0.8];
      for (let x = -R * 4; x <= R * 4; x += u) wpts.push(x, sy + u * 0.8 + Math.sin(x * 0.02 + 1) * u * 0.3);
      wpts.push(R * 4, R * 3, -R * 4, R * 3);
      p.poly(wpts, 0x2f6488);
      p.rect(-R * 4, sy + u * 3, R * 8, R * 3, 0x24506e, undefined, 0.7);
    }
  }

  /** A building rises (scaffold, then the finished thing with a glint). */
  private raise(d: Drawn, scaffold: boolean): void {
    d.g.scale.y = 0.01;
    let sc: Graphics | undefined;
    if (scaffold) {
      sc = new Graphics();
      const p = pixiPen(sc.context);
      const w = d.w * 0.6, h = d.h * 0.6;
      for (let i = -1; i <= 1; i++) p.line([i * w * 0.5, 0, i * w * 0.5, -h], { color: 0x8a6a46, width: 2 });
      for (let k = 1; k <= 3; k++) p.line([-w * 0.5, (-h * k) / 3, w * 0.5, (-h * k) / 3], { color: 0x8a6a46, width: 1.5 });
      sc.x = d.x;
      sc.y = d.y;
      sc.zIndex = d.y + 0.2;
      this.world.addChild(sc);
    }
    this.grows.push({ g: d.g, t: 0, dur: scaffold ? 2.6 : 1.2, scaffold: sc });
  }

  // ---- living things -------------------------------------------------------------------------------
  private spawnLife(info: CityInfo, known: Set<string>): void {
    const r = prng(hash2(info.id, 7));
    const u = this.u, R = this.R;
    this.syncWalkers(info);
    // livestock in the pastures
    if (known.has("HUSBANDRY")) {
      for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) {
        const s = this.acquire("spark");
        s.tint = [0xf2ead8, 0x8a6a46, 0x3a2a1c][k % 3];
        s.scale.set(0.9);
        s.alpha = 1;
        this.beasts.push({ s, cx: (i - 1) * R * 0.9, cy: -R * 0.78, r: u * 1.4, a: r() * 6, v: 0.1 + r() * 0.2 });
      }
    }
    // boats in the harbour
    if (info.coastal && (known.has("FISHING") || known.has("SAILING"))) {
      const n = known.has("OCEAN_HULLS") ? 5 : known.has("SAILING") ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const s = this.acquire("ship");
        s.alpha = 1;
        s.scale.set(known.has("IRONCLADS") && i === 0 ? 1.6 : 1.1);
        this.boats.push({ s, x: (r() - 0.5) * R * 3, y: this.shoreY + u * (1.6 + r() * 2.5), v: (r() < 0.5 ? -1 : 1) * u * (0.2 + r() * 0.5), phase: r() * 6 });
      }
    }
  }

  private syncWalkers(info: CityInfo): void {
    const want = Math.max(6, Math.min(this.reduced ? 30 : 120, Math.round(info.pop / 60))) * (info.plague ? 0.4 : 1) * (info.alive ? 1 : 0);
    const r = prng(hash2(info.id, this.walkers.length + 3));
    const total = info.groups.reduce((a, g) => a + g.count, 0) || 1;
    while (this.walkers.length < want) {
      // each figure is one of the town's peoples, in proportion
      let k = r() * total;
      const g = info.groups.find((x) => (k -= x.count) < 0) ?? info.groups[0];
      const s = this.acquire("person");
      s.alpha = 1;
      s.tint = g ? parseInt(g.color.slice(1), 16) : 0xf2ead8;
      const sc = g?.species === "DWARF" || g?.species === "GOBLIN" ? 0.85 : g?.species === "ORC" ? 1.25 : g?.species === "ELF" ? 1.15 : g && SPECIES[g.species]?.look ? Math.max(0.7, Math.min(1.5, SPECIES[g.species].look!.height * 1.05)) : 1.05;
      s.scale.set(sc);
      s.anchor.set(0.5, 1);
      const p = this.randomPoint(r);
      this.walkers.push({ s, x: p.x, y: p.y, tx: p.x, ty: p.y, speed: this.u * (0.6 + r() * 0.7), wait: r() * 3, mode: "walk", phase: r() * 6 });
    }
    while (this.walkers.length > want) this.release(this.walkers.pop()!.s);
  }

  private randomPoint(r: () => number = Math.random): Slot {
    const R = this.R, u = this.u;
    const k = r();
    if (k < 0.35) {
      // along a road
      const dir = Math.floor(r() * 4);
      const d = r() * R * 1.1;
      const [dx, dy] = [[1, 0], [-1, 0], [0, -1], [0, 1]][dir];
      return { x: dx * d + (r() - 0.5) * u * 0.4, y: Math.min(this.shoreY - u * 0.5, dy * d * 0.62 + (r() - 0.5) * u * 0.3) };
    }
    if (k < 0.6) return { x: (r() - 0.5) * R * 0.36, y: (r() - 0.5) * R * 0.2 };
    const s = this.slots[Math.floor(r() * Math.min(this.slots.length, this.houseDrawn.length || 1))] ?? { x: 0, y: 0 };
    return { x: s.x + (r() - 0.5) * u * 0.6, y: s.y + u * 0.25 };
  }

  /** Something happened here: the town reacts (§33.7). */
  private react(e: ChronicleEntry): void {
    const R = this.R, u = this.u;
    if (BURN_TYPES.has(e.type)) {
      for (let i = 0; i < 6; i++) {
        const h = this.houseDrawn[Math.floor(Math.random() * this.houseDrawn.length)];
        if (h) this.fire(h.x, h.y - u * 0.3, 5);
      }
      if (e.type !== "siege") for (const w of this.walkers) this.send(w, (Math.random() < 0.5 ? -1 : 1) * R * 1.3, (Math.random() - 0.5) * R * 0.4, "flee");
      if (["raid", "burning_flight", "weaponized_flight", "rider_attack"].includes(e.type)) this.flyover(e.type === "weaponized_flight" ? 6 : 2);
    } else if (CHEER_TYPES.has(e.type)) {
      for (const w of this.walkers) if (Math.random() < 0.7) this.send(w, (Math.random() - 0.5) * R * 0.3, (Math.random() - 0.5) * R * 0.16, "cheer");
      this.sparkle(0, -u * 1.2, 0xf1c75b, 24);
    } else if (KNEEL_TYPES.has(e.type)) {
      for (const w of this.walkers) if (Math.random() < 0.6) this.send(w, (Math.random() - 0.5) * R * 0.25, -R * 0.13 + Math.random() * u, "kneel");
    } else if (MOURN_TYPES.has(e.type)) {
      for (const w of this.walkers) if (Math.random() < 0.5) this.send(w, (Math.random() - 0.5) * R * 0.2, -R * 0.12 + Math.random() * u, "mourn");
      if (e.type === "plague") for (let i = 0; i < 20; i++) this.spawn("puff", (Math.random() - 0.5) * R, (Math.random() - 0.5) * R * 0.5, { vx: 4, vy: -3, life: 5, sc0: 1, sc1: 3, a0: 0.35, a1: 0, tint: 0x7c9a3a });
    } else if (e.type === "eruption" || e.type === "supervolcano") {
      for (let i = 0; i < 60; i++) this.spawn("puff", (Math.random() - 0.5) * R * 3, -R * 1.2, { vx: 20, vy: 30, life: 8, sc0: 1, sc1: 4, a0: 0.45, a1: 0, tint: 0x5b5652 });
    }
  }

  private send(w: Walker, x: number, y: number, mode: string): void {
    w.tx = x;
    w.ty = Math.min(this.shoreY - this.u * 0.5, y);
    w.mode = mode;
    w.wait = 0;
    w.speed = mode === "flee" ? this.u * 2.2 : this.u * 1.1;
  }

  private flyover(n: number): void {
    const R = this.R;
    for (let i = 0; i < n; i++) {
      const s = this.acquire("dragon");
      s.tint = 0xffb36b;
      s.scale.set(1.6);
      const y = -R * 0.3 + (Math.random() - 0.5) * R * 0.4;
      this.parts.push({ s, x: -R * 2 - i * 60, y, vx: R * 0.9, vy: 0, ay: 0, life: 5, age: 0, a0: 1, a1: 1, sc0: 1.6, sc1: 1.6, flicker: 0 });
      s.zIndex = 99999;
    }
  }

  // ---- particles -----------------------------------------------------------------------------------
  private acquire(tex: string): Sprite {
    const s = this.pool.pop() ?? new Sprite();
    s.texture = this.tex[tex] ?? this.tex.glow;
    s.anchor.set(0.5);
    s.visible = true;
    s.alpha = 0;
    s.tint = 0xffffff;
    s.blendMode = "normal";
    s.scale.set(1);
    this.world.addChild(s);
    return s;
  }
  private release(s: Sprite): void {
    s.removeFromParent();
    if (this.pool.length < 1500) this.pool.push(s);
    else s.destroy();
  }
  private spawn(tex: string, x: number, y: number, o: Partial<Part> & { tint?: number }): void {
    if (this.parts.length > 1800) return;
    const s = this.acquire(tex);
    if (o.tint !== undefined) s.tint = o.tint;
    this.parts.push({ s, x, y, vx: 0, vy: 0, ay: 0, life: 1, age: 0, a0: 1, a1: 0, sc0: 1, sc1: 1, flicker: 0, ...o });
  }
  private fire(x: number, y: number, dur: number): void {
    for (let i = 0; i < dur * 8; i++) {
      const d = Math.random() * dur;
      setTimeout(() => {
        if (!this.active) return;
        this.spawn("flame", x + (Math.random() - 0.5) * this.u * 0.8, y, { vy: -this.u * 1.2, life: 0.7, sc0: 0.9, sc1: 0.3, a0: 1, a1: 0, flicker: 1 });
        this.spawn("puff", x, y - this.u * 0.6, { vx: this.u * 0.4, vy: -this.u * 1.2, life: 2.5, sc0: 0.8, sc1: 2.4, a0: 0.5, a1: 0, tint: 0x2a2522 });
      }, d * 1000);
    }
  }
  private smoke(x: number, y: number, dur: number, dark: boolean): void {
    for (let i = 0; i < dur * 4; i++) setTimeout(() => this.active && this.spawn("puff", x, y, { vx: this.u * 0.4, vy: -this.u * 0.9, life: 3, sc0: 0.6, sc1: 2.2, a0: 0.45, a1: 0, tint: dark ? 0x2a2522 : 0x9a948c }), Math.random() * dur * 1000);
  }
  private sparkle(x: number, y: number, tint: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = this.u * (1 + Math.random() * 2);
      this.spawn("spark", x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.u, ay: this.u * 2, life: 1.4, sc0: 1.6, sc1: 0.4, a0: 1, a1: 0, tint, flicker: 0.5 });
    }
  }

  // ---- per frame -----------------------------------------------------------------------------------
  tick(t: number): void {
    if (!this.active || !this.info) return;
    const dt = Math.min(0.1, Math.max(0, t - this.t));
    this.t = t;
    const info = this.info;
    const u = this.u;
    const slow = this.reduced ? 0.4 : 1;
    // the day turns (a minute per day), lamps and hearths light at dusk
    this.dayPhase = this.dayNight ? (this.dayPhase + dt / 60) % 1 : 0.3;
    const night = Math.max(0, Math.cos(this.dayPhase * Math.PI * 2)) ** 1.5;
    const dark = info.darkYears > 0 ? 0.35 : 0;
    this.shadeG.clear();
    const dimA = night * 0.42 + dark;
    if (dimA > 0.01) this.shadeG.rect(-this.R * 5, -this.R * 4, this.R * 10, this.R * 8).fill({ color: dark ? 0x2a2622 : 0x0a1430, alpha: Math.min(0.6, dimA) });
    const lightK = Math.min(1, night * 1.4 + dark * 1.5) * (info.era >= 6 ? 1.2 : 1);
    for (let i = 0; i < this.lights.length; i++) this.lights[i].alpha = lightK * (0.6 + 0.4 * Math.sin(t * 2 + i));
    for (let i = 0; i < this.glows.length; i++) this.glows[i].alpha = 0.55 + 0.35 * Math.sin(t * 9 + i * 1.7) * Math.random();
    for (const b of this.banners) b.scale.x = 0.9 * (0.85 + 0.15 * Math.sin(t * 3));
    // chimney and hearth smoke
    if (this.houseDrawn.length && Math.random() < dt * Math.min(12, this.houseDrawn.length * 0.12) * slow) {
      const h = this.houseDrawn[Math.floor(Math.random() * this.houseDrawn.length)];
      this.spawn("puff", h.x + h.w * 0.25, h.y - h.h * 0.55, { vx: u * 0.35, vy: -u * 0.6, life: 3.5, sc0: 0.3, sc1: 1.3, a0: info.era >= 5 ? 0.45 : 0.3, a1: 0, tint: info.era >= 5 ? 0x3b3836 : 0xc9c3ba });
    }
    for (const [k, d] of this.structDrawn) {
      if (["mill", "smelter", "greatforge", "forge", "bigforge", "foundry"].includes(k) && Math.random() < dt * 1.5 * slow && !d.label.startsWith("Ruins"))
        this.spawn("puff", d.x + u * 0.3, d.y - u * 1.6, { vx: u * 0.4, vy: -u * 0.9, life: 4, sc0: 0.6, sc1: 2.2, a0: 0.45, a1: 0, tint: 0x3b3836 });
    }
    // motes of the elements drift up from the mage tower
    if (this.orb && Math.random() < dt * 6 * slow) {
      const o = this.orb;
      const tint = o.cols[Math.floor(Math.random() * o.cols.length)];
      const a = Math.random() * Math.PI * 2;
      this.spawn("spark", o.x + Math.cos(a) * u * 0.3, o.y + Math.sin(a) * u * 0.2, { vx: Math.cos(a) * u * 0.3, vy: -u * 0.5, life: 2.2, sc0: 1.3, sc1: 0.3, a0: 0.95, a1: 0, tint, flicker: 0.4 });
    }
    if (info.plague && Math.random() < dt * 2) this.spawn("puff", (Math.random() - 0.5) * this.R, (Math.random() - 0.5) * this.R * 0.5, { vx: 3, vy: -2, life: 5, sc0: 1, sc1: 3, a0: 0.3, a1: 0, tint: 0x7c9a3a });
    if (info.darkYears > 0) for (let i = 0; i < dt * 30; i++) this.spawn("flake", (Math.random() - 0.5) * this.R * 3, -this.R * 1.2, { vx: u * 0.4, vy: u * 1.4, life: 7, sc0: 1.5, sc1: 1.5, a0: 0.6, a1: 0, tint: 0x9a948c });
    // buildings rising
    for (let i = this.grows.length - 1; i >= 0; i--) {
      const g = this.grows[i];
      g.t += dt;
      const k = Math.min(1, g.t / g.dur);
      if (!g.g.destroyed) g.g.scale.y = k < 1 ? 1 - (1 - k) ** 3 : 1;
      if (k >= 1) {
        if (g.scaffold) {
          g.scaffold.destroy();
          if (!g.g.destroyed) this.sparkle(g.g.x, g.g.y - u, 0xffe9a0, 18);
        }
        this.grows.splice(i, 1);
      }
    }
    // walkers: wander, flee, gather, cheer, kneel, mourn
    for (const w of this.walkers) {
      const dx = w.tx - w.x, dy = w.ty - w.y;
      const d = Math.hypot(dx, dy);
      if (d > 1) {
        const step = Math.min(d, w.speed * dt * slow);
        w.x += (dx / d) * step;
        w.y += (dy / d) * step;
        w.s.scale.x = Math.abs(w.s.scale.x) * (dx < 0 ? -1 : 1);
      } else if ((w.wait -= dt) <= 0) {
        if (w.mode === "walk" || Math.random() < 0.08) {
          const p = this.randomPoint();
          w.tx = p.x;
          w.ty = p.y;
          w.mode = "walk";
          w.speed = u * (0.6 + Math.random() * 0.7);
          w.wait = Math.random() * 4;
        } else w.wait = 1 + Math.random() * 2;
      }
      const bob = w.mode === "cheer" && d <= 1 ? -Math.abs(Math.sin(t * 8 + w.phase)) * u * 0.25 : d > 1 ? -Math.abs(Math.sin(t * 10 + w.phase)) * u * 0.04 : 0;
      w.s.x = w.x;
      w.s.y = w.y + bob + (w.mode === "kneel" && d <= 1 ? u * 0.12 : 0);
      w.s.zIndex = w.y;
      w.s.alpha = w.mode === "mourn" ? 0.7 : 1;
    }
    // livestock graze, boats bob and sail
    for (const b of this.beasts) {
      b.a += b.v * dt * slow;
      b.s.x = b.cx + Math.cos(b.a) * b.r * (0.4 + 0.6 * Math.sin(b.a * 0.7));
      b.s.y = b.cy + Math.sin(b.a * 1.3) * b.r * 0.4;
      b.s.zIndex = b.s.y;
    }
    for (const b of this.boats) {
      b.x += b.v * dt * slow;
      if (b.x > this.R * 3) b.x = -this.R * 3;
      if (b.x < -this.R * 3) b.x = this.R * 3;
      b.s.x = b.x;
      b.s.y = b.y + Math.sin(t * 1.5 + b.phase) * u * 0.06;
      b.s.rotation = Math.sin(t * 1.2 + b.phase) * 0.05;
      b.s.scale.x = Math.abs(b.s.scale.x) * (b.v < 0 ? -1 : 1);
      b.s.zIndex = b.y;
    }
    // dragons perch, then take off and circle the town
    for (const d of this.dragons) {
      d.t += dt;
      if (d.mode === "perch") {
        d.s.x = d.rx;
        d.s.y = d.ry - u * 0.4 + Math.sin(t * 1.4 + d.phase) * u * 0.05;
        d.s.scale.set(0.7, 0.7 * (0.96 + 0.04 * Math.sin(t * 2 + d.phase)));
        if (d.t > d.next) {
          d.mode = "fly";
          d.t = 0;
        }
      } else {
        const a = d.t * 0.5 * slow + d.phase;
        const k = Math.min(1, d.t / 2, Math.max(0, (14 - d.t) / 2));
        d.s.x = d.rx * (1 - k) + Math.cos(a) * this.R * 0.8 * k;
        d.s.y = (d.ry - u * 0.4) * (1 - k) + (Math.sin(a) * this.R * 0.35 - this.R * 0.35) * k;
        d.s.scale.set((-Math.sin(a) < 0 ? -1 : 1) * 0.9, 0.9 * (0.85 + 0.15 * Math.abs(Math.sin(t * 6))));
        if (d.t > 14) {
          d.mode = "perch";
          d.t = 0;
          d.next = 8 + Math.random() * 20;
        }
      }
      d.s.zIndex = d.mode === "perch" ? d.ry + 1 : 99998;
    }
    // particles
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        this.release(p.s);
        this.parts[i] = this.parts[this.parts.length - 1];
        this.parts.pop();
        continue;
      }
      p.vy += p.ay * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.s.x = p.x;
      p.s.y = p.y;
      p.s.zIndex = p.s.texture === this.tex.dragon ? 99999 : p.y + 50;
      const sc = p.sc0 + (p.sc1 - p.sc0) * k;
      p.s.scale.set(p.vx < 0 && p.s.texture === this.tex.dragon ? -sc : sc, sc);
      p.s.alpha = Math.max(0, (p.a0 + (p.a1 - p.a0) * k) * (p.flicker ? 1 - Math.random() * 0.35 * p.flicker : 1) * Math.min(1, p.age / 0.15));
    }
  }

  // ---- camera and picking --------------------------------------------------------------------------
  private applyCam(): void {
    const z = this.cam.zoom;
    for (const d of this.drawn) if (d.name) {
      d.name.visible = z > 1.25;
      d.name.scale.set(Math.min(1.6, 1 / z));
    }
    this.root.scale.set(z);
    this.root.x = this.screen.w / 2 - this.cam.x * z;
    this.root.y = this.screen.h / 2 - this.cam.y * z;
  }
  minZoom(): number {
    return Math.min(this.screen.w / (this.R * 4), this.screen.h / (this.R * 2.6));
  }
  pan(dx: number, dy: number): void {
    this.cam.x -= dx / this.cam.zoom;
    this.cam.y -= dy / this.cam.zoom;
    const lim = this.R * 2;
    this.cam.x = Math.max(-lim, Math.min(lim, this.cam.x));
    this.cam.y = Math.max(-lim * 0.8, Math.min(lim * 0.8, this.cam.y));
    this.applyCam();
  }
  /** returns false when zooming out past the whole town (the map takes over) */
  zoomAt(sx: number, sy: number, f: number): boolean {
    const wx = (sx - this.root.x) / this.cam.zoom, wy = (sy - this.root.y) / this.cam.zoom;
    const nz = Math.min(4, this.cam.zoom * f);
    if (nz < this.minZoom()) return false;
    this.cam.zoom = nz;
    this.cam.x = wx - (sx - this.screen.w / 2) / nz;
    this.cam.y = wy - (sy - this.screen.h / 2) / nz;
    this.applyCam();
    return true;
  }
  private hit(sx: number, sy: number): Drawn | null {
    const wx = (sx - this.root.x) / this.cam.zoom, wy = (sy - this.root.y) / this.cam.zoom;
    let best: Drawn | null = null;
    for (const d of this.drawn) {
      if (d.g.destroyed) continue;
      if (wx > d.x - d.w / 2 && wx < d.x + d.w / 2 && wy > d.y - d.h && wy < d.y + 4) {
        if (!best || (d.ref && !best.ref) || (!!d.ref === !!best.ref && d.y > best.y)) best = d;
      }
    }
    return best;
  }
  hover(sx: number, sy: number): void {
    const d = this.hit(sx, sy);
    for (const x of this.drawn) if (x.name) x.name.visible = this.cam.zoom > 1.25 || x === d;
    this.onHover(d ? d.label : "");
  }
  click(sx: number, sy: number): void {
    const d = this.hit(sx, sy);
    if (d?.ref) this.onPick(d.ref);
  }
}
