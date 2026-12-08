// The map: terrain texture + overlays, three side-by-side copies for east–west wrap,
// a pan/zoom camera, hover and selection.
import {
  Application,
  CanvasSource,
  Container,
  Graphics,
  GraphicsContext,
  Sprite,
  Text,
  Texture,
} from "pixi.js";
import type { World } from "../sim/types";
import {
  buildFlightFlash,
  buildFlights,
  buildHexGrid,
  buildRealms,
  buildRivers,
  type TownMark,
  townRadius,
  buildTerritories,
  buildVolcanoIcons,
  chainColor,
  hexOutline,
} from "./overlays";
import type { MapMode } from "./palette";
import { buildTerrainCanvas } from "./terrainTexture";
import { CityView } from "./cityView";
import { LiveLayer } from "./live";
import { FxLayer } from "./fx";
import { drawTownIcon, type Kit } from "./architecture";
import { pixiPen } from "./pen";

/** Texture pixels per map unit (hex circumradius). */
export const S = 16;
/** Beyond this the terrain texture softens; local detail comes in later milestones. */
const MAX_ZOOM = 7;

export interface Layers {
  rivers: boolean;
  volcanoes: boolean;
  flights: boolean;
  grid: boolean;
  labels: boolean;
  realms: boolean;
  towns: boolean;
  ruins: boolean;
}

export interface TownLabel {
  id: number;
  tile: number;
  name: string;
  pop: number;
  capital: boolean;
}

interface Copy {
  root: Container;
  terrain: Sprite;
  territory: Graphics;
  rivers: Graphics;
  grid: Graphics;
  flights: Graphics;
  glows: Container;
  volcanoes: Graphics;
  realms: Graphics;
  towns: Container;
  townGfx: Map<number, Graphics>;
  townLabels: Container;
  townText: Map<number, Text>;
  labels: Container;
  continentLabels: Text[];
  volcanoLabels: Text[];
}

export class MapView {
  private app = new Application();
  private worldRoot = new Container();
  private copies: Copy[] = [];
  private hover = new Graphics();
  private selection = new Graphics();
  private textures = new Map<MapMode, Texture>();
  private world!: World;
  private mode: MapMode = "biome";
  private widthPx = 0;
  private heightPx = 0;
  private camX = 0;
  private camY = 0;
  private zoom = 1;
  get zoomLevel() { return this.zoom; }
  private lastT = 0;
  private flightCtx: GraphicsContext | null = null;
  private highlightChain = -1;
  private glowTexture!: Texture;
  private flashes: { gfx: Graphics[]; ctx: GraphicsContext; start: number }[] = [];
  private now = 0;
  private realmCtx: GraphicsContext | null = null;
  /** culture architecture kits, supplied by main.ts (§33.2) */
  kitOf: (culture: number) => Kit | null = () => null;
  private iconCache = new Map<string, GraphicsContext>();
  private townKeys = new Map<number, string>();
  private townLabelData: TownLabel[] = [];
  /** the animation layer (§33.7) */
  fx = new FxLayer();
  /** the live layer (§37): walking, marching, prowling, flying units */
  live = new LiveLayer();
  /** a unit was clicked (§37) */
  onPickUnit: (ref: { kind: string; id: number }) => void = () => {};
  /** smooth zoom: where the wheel wants the camera, and the screen point that stays put */
  private zoomTarget = 0;
  private zoomAnchor: [number, number] = [0, 0];
  /** the city view (§33.1 level 3) */
  city = new CityView();
  /** asks main.ts to open the town on this tile (double-click, or wheel past max zoom) */
  onEnterCity: (tile: number) => void = () => {};
  onExitCity: () => void = () => {};
  private fade = new Graphics();
  /** "As they see it" (A3): tiles the chosen culture knows; null = the true map */
  private knownMask: { known: Uint8Array; ink: number; paper: number } | null = null;
  private fogCtx: GraphicsContext | null = null;
  private fadeT = -1;
  layers: Layers = { rivers: true, volcanoes: true, flights: false, grid: false, labels: true, realms: true, towns: true, ruins: true };
  onHover: (tile: number) => void = () => {};
  onSelect: (tile: number) => void = () => {};

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({
      resizeTo: host,
      background: "#101418",
      antialias: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: true,
    });
    host.appendChild(this.app.canvas);
    this.app.stage.addChild(this.worldRoot);
    this.glowTexture = makeGlowTexture();
    this.fx.init();
    this.city.init(this.fx.tex);
    this.app.stage.addChild(this.city.root, this.fade);
    this.bindInput();
    this.app.ticker.add((t) => this.animate(t.lastTime));
    window.addEventListener("resize", () => {
      this.applyCamera();
      this.city.resize(this.app.screen.width, this.app.screen.height);
    });
  }

  private ruinsKey = "";
  private ruinsCtx: GraphicsContext | null = null;
  /** Ruins not built over (§24): broken columns, gold-rimmed once excavated. */
  setRuins(list: { tile: number; found: boolean }[]): void {
    const key = list.map((r) => `${r.tile}${r.found ? "f" : ""}`).join(",");
    if (key === this.ruinsKey || !this.world) return;
    this.ruinsKey = key;
    this.ruinsCtx?.destroy();
    const ctx = new GraphicsContext();
    const g = this.world.grid;
    for (const r of list) {
      const x = g.cx[r.tile] * S, y = g.cy[r.tile] * S + S * 0.1;
      ctx.ellipse(x, y + S * 0.05, S * 0.36, S * 0.12).fill({ color: 0x2a2520, alpha: 0.35 });
      for (const [dx, h] of [[-0.22, 0.32], [-0.05, 0.5], [0.12, 0.22], [0.27, 0.38]] as [number, number][]) {
        ctx.rect(x + dx * S - S * 0.045, y - h * S, S * 0.09, h * S).fill({ color: 0xc9c0ae }).stroke({ width: S * 0.02, color: r.found ? 0xb8913a : 0x3a332b });
      }
      ctx.rect(x - S * 0.28, y - S * 0.52, S * 0.3, S * 0.06).fill({ color: 0xc9c0ae }).stroke({ width: S * 0.02, color: 0x3a332b });
    }
    this.ruinsCtx = ctx;
    for (const c of this.copies) {
      const rg = c.root.getChildByLabel("ruins") as Graphics | null;
      if (rg) rg.context = ctx;
    }
  }

  get seenAsCulture(): boolean {
    return this.knownMask !== null;
  }
  /** Show the world as one culture knows it (A3): unknown lands blank, its own map style. */
  setKnown(m: { known: Uint8Array; ink: number; paper: number } | null): void {
    this.knownMask = m;
    this.fogCtx?.destroy();
    this.fogCtx = null;
    if (m && this.world) {
      const { grid } = this.world;
      const ctx = new GraphicsContext();
      // a wash of the map-maker's paper over what they know
      ctx.rect(0, 0, this.widthPx, this.heightPx).fill({ color: m.paper, alpha: 0.22 });
      const hex = (i: number, k = 1.05) => {
        const x = grid.cx[i] * S, y = grid.cy[i] * S;
        const pts: number[] = [];
        for (let j = 0; j < 6; j++) {
          const a = Math.PI / 6 + (j * Math.PI) / 3;
          pts.push(x + Math.cos(a) * S * k, y + Math.sin(a) * S * k);
        }
        return pts;
      };
      for (let i = 0; i < grid.count; i++) if (!m.known[i]) ctx.poly(hex(i));
      ctx.fill({ color: m.paper });
      // the edge of the known world, in the map-maker's ink
      for (let i = 0; i < grid.count; i++) {
        if (!m.known[i]) continue;
        const x = grid.cx[i] * S, y = grid.cy[i] * S;
        for (let k = 0; k < 6; k++) {
          const n = grid.neighbors[i * 6 + k];
          if (n < 0 || m.known[n]) continue;
          let dx = grid.cx[n] * S - x;
          if (dx > this.widthPx / 2) dx -= this.widthPx;
          if (dx < -this.widthPx / 2) dx += this.widthPx;
          const a = Math.atan2(grid.cy[n] * S - y, dx);
          ctx.moveTo(x + Math.cos(a - Math.PI / 6) * S, y + Math.sin(a - Math.PI / 6) * S);
          ctx.lineTo(x + Math.cos(a + Math.PI / 6) * S, y + Math.sin(a + Math.PI / 6) * S);
        }
      }
      ctx.stroke({ color: m.ink, width: 2.4, alpha: 0.9 });
      this.fogCtx = ctx;
    }
    for (const c of this.copies) {
      const fog = c.root.getChildByLabel("fog") as Graphics | null;
      if (fog) {
        fog.context = this.fogCtx ?? new GraphicsContext();
        fog.visible = !!this.fogCtx;
      }
      for (const t of c.continentLabels) t.renderable = !m;
    }
    this.fx.root.visible = this.fx.underlay.visible = !m;
  }

  /** Swap between the map and a city, with a short fade (§33.1). */
  showCity(on: boolean): void {
    this.worldRoot.visible = !on;
    if (!on) this.city.close();
    this.fadeT = this.now;
    this.hover.clear();
  }
  get screenSize(): { w: number; h: number } {
    return { w: this.app.screen.width, h: this.app.screen.height };
  }

  setWorld(world: World): void {
    this.world = world;
    for (const t of this.textures.values()) t.destroy(true);
    this.textures.clear();
    for (const c of this.copies) c.root.destroy({ children: true });
    this.copies = [];
    this.worldRoot.removeChildren();

    const terrain = this.textureFor(this.mode);
    this.widthPx = terrain.width;
    this.heightPx = terrain.height;

    const riverCtx = buildRivers(world, S);
    const gridCtx = buildHexGrid(world, S);
    this.flightCtx = buildFlights(world, S, this.highlightChain);
    const territoryCtx = buildTerritories(world, S);
    const volcanoCtx = buildVolcanoIcons(world, S);

    for (let k = -1; k <= 1; k++) {
      const root = new Container();
      root.x = k * this.widthPx;
      const terrainSprite = new Sprite(terrain);
      const territory = new Graphics(territoryCtx);
      const rivers = new Graphics(riverCtx);
      const grid = new Graphics(gridCtx);
      const flights = new Graphics(this.flightCtx);
      const glows = new Container();
      const volcanoes = new Graphics(volcanoCtx);
      const labels = new Container();
      const realms = new Graphics();
      const towns = new Container();
      const townLabels = new Container();
      for (const v of world.volcanoes) {
        if (v.state === "EXTINCT") continue;
        const g = new Sprite(this.glowTexture);
        g.anchor.set(0.5);
        g.x = world.grid.cx[v.tile] * S;
        g.y = world.grid.cy[v.tile] * S - S * 0.4;
        g.blendMode = "add";
        g.tint = v.state === "ACTIVE" ? 0xff8a3a : 0xc0602a;
        const size = S * (1.6 + v.sizeTier * 0.5) * (0.6 + v.heat * 0.6);
        g.width = g.height = size * 2;
        g.alpha = 0.35 + v.heat * 0.4;
        (g as Sprite & { baseAlpha: number; phase: number }).baseAlpha = g.alpha;
        (g as Sprite & { baseAlpha: number; phase: number }).phase = v.id * 1.7;
        glows.addChild(g);
      }
      const continentLabels = world.continents.map((c) => {
        const t = new Text({
          text: c.name.toUpperCase(),
          style: {
            fontFamily: "Georgia, 'Iowan Old Style', 'Palatino Linotype', serif",
            fontSize: 22,
            letterSpacing: 8,
            fill: 0xf4efe4,
            stroke: { color: 0x1d1a16, width: 4, join: "round" },
          },
        });
        t.anchor.set(0.5);
        t.x = c.centerX * S;
        t.y = c.centerY * S;
        t.alpha = 0.85;
        labels.addChild(t);
        return t;
      });
      const volcanoLabels = world.volcanoes.map((v) => {
        const t = new Text({
          text: v.name,
          style: {
            fontFamily: "Georgia, 'Iowan Old Style', serif",
            fontStyle: "italic",
            fontSize: 13,
            fill: 0xf8e6cf,
            stroke: { color: 0x1d1a16, width: 3, join: "round" },
          },
        });
        t.anchor.set(0.5, 0);
        t.x = world.grid.cx[v.tile] * S;
        t.y = world.grid.cy[v.tile] * S + S * 0.75;
        labels.addChild(t);
        return t;
      });
      root.addChild(terrainSprite, territory, realms, rivers, grid, flights, glows, volcanoes, towns, townLabels, labels);
      this.worldRoot.addChild(root);
      this.copies.push({
        root, terrain: terrainSprite, territory, rivers, grid, flights, glows, volcanoes, realms, towns, townGfx: new Map(), townLabels,
        townText: new Map(), labels, continentLabels, volcanoLabels,
      });
      const ruinsG = new Graphics();
      ruinsG.label = "ruins";
      root.addChildAt(ruinsG, root.getChildIndex(towns));
      const fog = new Graphics();
      fog.label = "fog";
      root.addChild(fog);
    }
    this.ruinsKey = "";
    this.fx.setWorld(world, S, this.widthPx, this.heightPx);
    this.live.setWorld(world, S, this.widthPx);
    this.worldRoot.addChild(this.fx.underlay, this.live.root, this.fx.root, this.selection, this.hover);
    this.live.onClash = (x, y) => this.fx.clash(x, y);
    this.selection.clear();
    this.hover.clear();
    this.realmCtx?.destroy();
    for (const c of this.iconCache.values()) c.destroy();
    this.iconCache.clear();
    this.townKeys.clear();
    for (const f of this.flashes) f.ctx.destroy();
    this.flashes = [];
    this.realmCtx = null;
    this.townLabelData = [];
    this.fitWorld();
    this.applyLayers();
  }

  /** Rebuild the terrain after a palette change (A7). */
  refreshPalette(): void {
    for (const t of this.textures.values()) t.destroy(true);
    this.textures.clear();
    if (this.world) this.setMode(this.mode);
  }

  setMode(mode: MapMode): void {
    this.mode = mode;
    const tex = this.textureFor(mode);
    for (const c of this.copies) c.terrain.texture = tex;
    this.applyLayers();
  }

  setLayers(layers: Partial<Layers>): void {
    Object.assign(this.layers, layers);
    this.applyLayers();
  }

  highlightFlight(chainId: number): void {
    if (chainId === this.highlightChain) return;
    this.highlightChain = chainId;
    const ctx = buildFlights(this.world, S, chainId);
    for (const c of this.copies) c.flights.context = ctx;
    this.flightCtx?.destroy();
    this.flightCtx = ctx;
    this.applyLayers();
  }

  selectTile(tile: number): void {
    this.selection.clear();
    if (tile < 0) return;
    const ctx = this.selection.context;
    const g = this.world.grid;
    for (const off of [-this.widthPx, 0, this.widthPx]) {
      hexOutline(ctx, g.cx[tile] * S + off, g.cy[tile] * S, S, 0xffd27a, 2.2 / this.zoom);
    }
  }

  private applyLayers(): void {
    const L = this.layers;
    for (const c of this.copies) {
      c.rivers.visible = L.rivers;
      c.volcanoes.visible = L.volcanoes;
      c.glows.visible = L.volcanoes;
      c.flights.visible = L.flights || this.highlightChain >= 0;
      c.territory.visible = this.mode === "dragons";
      c.grid.visible = L.grid && this.zoom > 0.55;
      c.labels.visible = L.labels;
      c.realms.visible = L.realms;
      c.towns.visible = L.towns;
      c.townLabels.visible = L.towns && L.labels;
      const ruins = c.root.getChildByLabel("ruins");
      if (ruins) ruins.visible = L.ruins;
    }
    this.updateLabelScale();
  }

  /** Show a Burning Flight sweeping its loop for a few seconds. */
  flashFlight(chainId: number, dragons: number): void {
    if (!this.world || this.flashes.length > 12) return;
    const ctx = buildFlightFlash(this.world, S, chainId, dragons);
    const gfx = this.copies.map((c) => {
      const g = new Graphics(ctx);
      g.blendMode = "add";
      c.root.addChildAt(g, c.root.getChildIndex(c.towns));
      return g;
    });
    this.flashes.push({ gfx, ctx, start: this.now });
  }

  /** Political overlay from the tile→faction array (redrawn only when ownership changes). */
  setRealms(owner: Int32Array, colorOf: (f: number) => number): void {
    const old = this.realmCtx;
    this.realmCtx = buildRealms(this.world, S, owner, colorOf);
    for (const c of this.copies) c.realms.context = this.realmCtx;
    old?.destroy();
  }

  setTowns(marks: TownMark[], labels: TownLabel[]): void {
    // one cached drawing per look (culture, era, size, walls, capital, colour, layout), shared by every copy
    const g = this.world.grid;
    const seen = new Set<number>();
    for (const t of marks) {
      seen.add(t.id);
      const size = Math.max(0, Math.min(7, Math.round(Math.log2(Math.max(20, t.pop) / 30)) + 1));
      const key = `${t.culture}|${t.era}|${size}|${t.walls > 0 ? 1 : 0}|${t.capital ? 1 : t.pop > 15000 ? 2 : 0}|${t.color}|${t.id % 3}|${Math.min(3, t.works ?? 0)}`;
      if (this.townKeys.get(t.id) === key) continue;
      this.townKeys.set(t.id, key);
      let ctx = this.iconCache.get(key);
      if (!ctx) {
        ctx = new GraphicsContext();
        const kit = this.kitOf(t.culture);
        if (kit) drawTownIcon(pixiPen(ctx), kit, t.era, t.pop, t.walls, t.capital, t.color, t.id % 3, S);
        else ctx.circle(0, 0, townRadius(t.pop) * S).fill({ color: t.color }).stroke({ width: S * 0.07, color: 0x1a1612 });
        // a golden obelisk for each Great Work (§25)
        for (let w = 0; w < Math.min(3, t.works ?? 0); w++) {
          const x = S * (0.42 + w * 0.13), h = S * 0.5;
          ctx.poly([x - S * 0.05, 0, x + S * 0.05, 0, x + S * 0.025, -h, x, -h - S * 0.07, x - S * 0.025, -h]).fill({ color: 0xe8c26a }).stroke({ width: S * 0.025, color: 0x3a2a10 });
        }
        this.iconCache.set(key, ctx);
      }
      for (const c of this.copies) {
        let gfx = c.townGfx.get(t.id);
        if (!gfx) {
          gfx = new Graphics();
          c.townGfx.set(t.id, gfx);
          c.towns.addChild(gfx);
        }
        gfx.context = ctx;
        gfx.x = g.cx[t.tile] * S;
        gfx.y = g.cy[t.tile] * S;
        gfx.zIndex = g.cy[t.tile];
      }
    }
    for (const c of this.copies) {
      c.towns.sortableChildren = true;
      for (const [id, gfx] of c.townGfx) {
        if (seen.has(id)) continue;
        gfx.destroy();
        c.townGfx.delete(id);
      }
    }
    for (const id of [...this.townKeys.keys()]) if (!seen.has(id)) this.townKeys.delete(id);
    if (this.iconCache.size > 3000) {
      // drop drawings no town uses any more
      const used = new Set(this.townKeys.values());
      for (const [k, ctx] of this.iconCache) if (!used.has(k)) {
        ctx.destroy();
        this.iconCache.delete(k);
      }
    }
    this.townLabelData = labels;
    this.syncTownLabels();
  }

  private syncTownLabels(): void {
    const g = this.world.grid;
    const seen = new Set<number>();
    for (const c of this.copies) {
      for (const d of this.townLabelData) {
        seen.add(d.id);
        let t = c.townText.get(d.id);
        if (!t) {
          t = new Text({
            text: d.name,
            style: {
              fontFamily: "Georgia, 'Iowan Old Style', serif",
              fontSize: 13,
              fill: 0xfaf6ee,
              stroke: { color: 0x15120e, width: 3.5, join: "round" },
            },
          });
          t.anchor.set(0.5, 0);
          c.townText.set(d.id, t);
          c.townLabels.addChild(t);
        }
        if (t.text !== d.name) t.text = d.name;
        t.x = g.cx[d.tile] * S;
        t.y = g.cy[d.tile] * S + townRadius(d.pop) * S * (d.capital ? 1.9 : 1.1) + 1;
        (t as Text & { rank: number }).rank = d.capital ? 1e12 : d.pop;
      }
      for (const [id, t] of c.townText) {
        if (!seen.has(id)) {
          t.destroy();
          c.townText.delete(id);
        }
      }
    }
    this.updateLabelScale();
  }

  private textureFor(mode: MapMode): Texture {
    let tex = this.textures.get(mode);
    if (!tex) {
      const canvas = buildTerrainCanvas(this.world, mode, S);
      const source = new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: "linear" });
      tex = new Texture({ source });
      this.textures.set(mode, tex);
    }
    return tex;
  }

  // ---- camera -------------------------------------------------------------------

  private fitWorld(): void {
    const sw = this.app.screen.width, sh = this.app.screen.height;
    this.zoom = Math.min(sw / this.widthPx, sh / this.heightPx) * 0.98;
    this.camX = this.widthPx / 2;
    this.camY = this.heightPx / 2;
    this.applyCamera();
  }

  private minZoom(): number {
    return (this.app.screen.height / this.heightPx) * 0.6;
  }

  private applyCamera(): void {
    if (!this.widthPx) return;
    const sw = this.app.screen.width, sh = this.app.screen.height;
    this.zoom = Math.max(this.minZoom(), Math.min(MAX_ZOOM, this.zoom));
    this.camX = ((this.camX % this.widthPx) + this.widthPx) % this.widthPx;
    const halfH = sh / 2 / this.zoom;
    const margin = this.heightPx * 0.08;
    if (halfH * 2 > this.heightPx + margin * 2) this.camY = this.heightPx / 2;
    else this.camY = Math.max(halfH - margin, Math.min(this.heightPx - halfH + margin, this.camY));
    this.worldRoot.scale.set(this.zoom);
    this.worldRoot.x = sw / 2 - this.camX * this.zoom;
    this.worldRoot.y = sh / 2 - this.camY * this.zoom;
    const hw = sw / 2 / this.zoom, hh = sh / 2 / this.zoom;
    this.fx.view = { x0: this.camX - hw, x1: this.camX + hw, y0: this.camY - hh, y1: this.camY + hh, zoom: this.zoom, camX: this.camX };
    this.live.view = this.fx.view;
    this.applyLayersLight();
  }

  private lastZoomBucket = -1;
  private applyLayersLight(): void {
    const bucket = Math.round(this.zoom * 40);
    if (bucket === this.lastZoomBucket) return;
    this.lastZoomBucket = bucket;
    // up close the land turns to crisp pixels, like a sandbox (§37); further out it stays smooth
    const crisp = this.zoom >= 2.4 ? "nearest" : "linear";
    for (const t of this.textures.values()) if (t.source.scaleMode !== crisp) t.source.scaleMode = crisp;
    this.applyLayers();
  }

  private updateLabelScale(): void {
    const z = this.zoom;
    const inv = 1 / z;
    for (const c of this.copies) {
      for (const t of c.continentLabels) {
        t.scale.set(inv);
        t.alpha = z < 0.9 ? 0.9 : Math.max(0, 0.9 - (z - 0.9) * 1.5);
        t.visible = t.alpha > 0.02;
      }
      // town labels: capitals always, others as zoom allows (bigger towns first)
      const minPop = z > 2 ? 0 : z > 1.4 ? 800 : z > 0.9 ? 4000 : 1e12;
      for (const t of c.townText.values()) {
        const rank = (t as Text & { rank: number }).rank;
        t.scale.set(inv * (rank >= 1e12 ? 1.08 : 0.92));
        t.visible = rank >= minPop;
      }
      for (const t of c.volcanoLabels) {
        t.scale.set(inv);
        t.visible = z > 1.35;
        t.alpha = Math.min(1, (z - 1.35) * 3);
      }
    }
  }

  screenToTile(sx: number, sy: number): number {
    const wx = (sx - this.worldRoot.x) / this.zoom;
    const wy = (sy - this.worldRoot.y) / this.zoom;
    return this.world.grid.fromPoint(wx / S, wy / S);
  }

  private bindInput(): void {
    const canvas = this.app.canvas;
    let dragging = false;
    let moved = 0;
    let lastX = 0, lastY = 0;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    let wheelPast = 0;
    canvas.addEventListener("dblclick", (e) => {
      if (!this.city.active && this.world) this.onEnterCity(this.screenToTile(e.offsetX, e.offsetY));
    });

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      dragging = true;
      moved = 0;
      lastX = e.offsetX;
      lastY = e.offsetY;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    canvas.addEventListener("pointermove", (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinchDist);
        pinchDist = d;
        moved += 10;
        return;
      }
      if (this.city.active) {
        if (dragging) {
          const dx = e.offsetX - lastX, dy = e.offsetY - lastY;
          moved += Math.abs(dx) + Math.abs(dy);
          this.city.pan(dx, dy);
          lastX = e.offsetX;
          lastY = e.offsetY;
        }
        this.city.hover(e.offsetX, e.offsetY);
        return;
      }
      if (dragging && this.brush && this.world && pointers.size === 1) {
        // painting with a power in a Sandbox world (§37.3): the drag casts, it does not pan
        moved += Math.abs(e.offsetX - lastX) + Math.abs(e.offsetY - lastY);
        lastX = e.offsetX;
        lastY = e.offsetY;
        if (moved >= 5) this.onBrush(this.screenToTile(e.offsetX, e.offsetY));
      } else if (dragging) {
        const dx = e.offsetX - lastX, dy = e.offsetY - lastY;
        moved += Math.abs(dx) + Math.abs(dy);
        this.camX -= dx / this.zoom;
        this.camY -= dy / this.zoom;
        lastX = e.offsetX;
        lastY = e.offsetY;
        this.applyCamera();
      }
      if (this.world) this.updateHover(e.offsetX, e.offsetY);
    });
    const end = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = 0;
      if (this.city.active) {
        if (dragging && moved < 5) this.city.click(e.offsetX, e.offsetY);
      } else if (dragging && moved < 5 && this.world) {
        // a unit under the pointer comes first (§37)
        const hit = !this.aiming ? this.live.pick((e.offsetX - this.worldRoot.x) / this.zoom, (e.offsetY - this.worldRoot.y) / this.zoom) : null;
        if (hit) {
          this.onPickUnit(hit);
          if (pointers.size === 0) dragging = false;
          return;
        }
        const tile = this.screenToTile(e.offsetX, e.offsetY);
        this.selectTile(tile);
        this.onSelect(tile);
      }
      if (pointers.size === 0) dragging = false;
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("pointerleave", () => {
      this.hover.clear();
      this.onHover(-1);
    });
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const f = Math.exp(-e.deltaY * 0.0015);
        if (this.city.active) {
          if (!this.city.zoomAt(e.offsetX, e.offsetY, f) && f < 1) this.onExitCity();
          return;
        }
        // wheeling in past the closest map zoom over a town walks into it
        if (f > 1 && this.zoom >= MAX_ZOOM - 0.01 && this.world) {
          wheelPast += e.deltaY;
          if (wheelPast < -400) {
            wheelPast = 0;
            this.onEnterCity(this.screenToTile(e.offsetX, e.offsetY));
          }
        } else wheelPast = 0;
        this.zoomSmooth(e.offsetX, e.offsetY, f);
      },
      { passive: false },
    );
  }

  /** wheel zoom eases toward its target (§37): the point under the cursor stays under it */
  private zoomSmooth(sx: number, sy: number, factor: number): void {
    const base = this.zoomTarget > 0 ? this.zoomTarget : this.zoom;
    this.zoomTarget = Math.max(this.minZoom(), Math.min(MAX_ZOOM, base * factor));
    this.zoomAnchor = [sx, sy];
  }
  /** a power is being aimed: clicks go to the map, not to units */
  aiming = false;
  /** ...and in a Sandbox world a drag paints with it */
  brush = false;
  onBrush: (tile: number) => void = () => {};

  private zoomAt(sx: number, sy: number, factor: number): void {
    const wx = (sx - this.worldRoot.x) / this.zoom;
    const wy = (sy - this.worldRoot.y) / this.zoom;
    this.zoom = Math.max(this.minZoom(), Math.min(MAX_ZOOM, this.zoom * factor));
    const sw = this.app.screen.width, sh = this.app.screen.height;
    this.camX = wx - (sx - sw / 2) / this.zoom;
    this.camY = wy - (sy - sh / 2) / this.zoom;
    this.applyCamera();
  }

  private updateHover(sx: number, sy: number): void {
    const tile = this.screenToTile(sx, sy);
    this.hover.clear();
    if (tile >= 0) {
      const wx = (sx - this.worldRoot.x) / this.zoom;
      const g = this.world.grid;
      let x = g.cx[tile] * S;
      while (x - wx > this.widthPx / 2) x -= this.widthPx;
      while (wx - x > this.widthPx / 2) x += this.widthPx;
      hexOutline(this.hover.context, x, g.cy[tile] * S, S, 0xffffff, 1.5 / this.zoom);
    }
    // units under the pointer can be clicked (§37)
    const hit = !this.aiming && this.live.pick((sx - this.worldRoot.x) / this.zoom, (sy - this.worldRoot.y) / this.zoom);
    (this.app.canvas as HTMLCanvasElement).style.cursor = hit ? "pointer" : "";
    this.onHover(tile);
  }

  /** Centre the camera on a tile (used by the inspector). */
  focusTile(tile: number, zoom?: number): void {
    this.zoomTarget = 0;
    this.camX = this.world.grid.cx[tile] * S;
    this.camY = this.world.grid.cy[tile] * S;
    if (zoom) this.zoom = zoom;
    this.applyCamera();
  }

  private animate(timeMs: number): void {
    const t = timeMs / 1000;
    this.now = t;
    if (this.zoomTarget > 0) {
      const k = 1 - Math.exp(-14 * Math.min(0.05, Math.max(0.001, t - (this.lastT || t))));
      const z = this.zoom + (this.zoomTarget - this.zoom) * Math.max(0.12, k);
      if (Math.abs(z - this.zoomTarget) < this.zoomTarget * 0.002) {
        this.zoomAt(this.zoomAnchor[0], this.zoomAnchor[1], this.zoomTarget / this.zoom);
        this.zoomTarget = 0;
      } else this.zoomAt(this.zoomAnchor[0], this.zoomAnchor[1], z / this.zoom);
    }
    this.lastT = t;
    this.fx.update(t);
    this.live.update(t);
    this.city.tick(t);
    if (this.fadeT >= 0) {
      const k = (t - this.fadeT) / 0.45;
      this.fade.clear();
      if (k < 1) this.fade.rect(0, 0, this.app.screen.width, this.app.screen.height).fill({ color: 0x000000, alpha: 1 - k });
      else this.fadeT = -1;
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      const k = (t - f.start) / 3.5;
      if (k >= 1) {
        for (const g of f.gfx) g.destroy();
        f.ctx.destroy();
        this.flashes.splice(i, 1);
        continue;
      }
      const a = k < 0.15 ? k / 0.15 : (1 - k) / 0.85;
      for (const g of f.gfx) g.alpha = a * (0.85 + 0.15 * Math.sin(t * 14));
    }
    for (const c of this.copies) {
      if (!c.glows.visible) continue;
      for (const child of c.glows.children) {
        const g = child as Sprite & { baseAlpha: number; phase: number };
        g.alpha = g.baseAlpha * (0.82 + 0.18 * Math.sin(t * 1.3 + g.phase));
      }
    }
  }

  chainColorCss(chainId: number): string {
    return "#" + chainColor(chainId).toString(16).padStart(6, "0");
  }
}

function makeGlowTexture(): Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(0.25, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return Texture.from(canvas);
}
