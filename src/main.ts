// Arklandia entry point: the map (M1) plus the live simulation (M2).
import { type Layers, MapView, type TownLabel } from "./render/mapView";
import type { TownMark } from "./render/overlays";
import type { MapMode } from "./render/palette";
import type { ChronicleEntry } from "./sim/state";
import type { Encounter } from "./sim/encounters";
import type { World } from "./sim/types";
import type { CodexTab } from "./sim/codex";
import type { CultureMap } from "./sim/knownWorld";
import type { CityInfo, FactionView, Frame, Ref, TownView } from "./sim/view";
import { generateWorld } from "./sim/worldgen";
import { worldParamsFor, fullSetup } from "./sim/sim";
import { DRAGON_SPECIES, SPECIES_BY_CLIMATE } from "./sim/systems/dragons";
import { setDragonColors } from "./render/live";
import { setHeraldryWorld } from "./render/heraldry";
import { ERA_MATERIALS, KitBook } from "./render/architecture";
import type { SimSetup } from "./sim/state";
import { decodeSetup, encodeSetup, openSetup } from "./ui/setup";
import { renderWager } from "./ui/wagerPanel";
import { ChroniclePanel } from "./ui/chronicle";
import { CodexPanel } from "./ui/codex";
import { esc, renderEntity } from "./ui/entityInspector";
import { renderInspector, tileFlightChains } from "./ui/inspector";
import { renderLegend } from "./ui/legend";
import { buildSettings, loadSettings, type Settings } from "./ui/settings";
import { paletteMode, setPaletteMode } from "./render/palette";
import { SimClient } from "./ui/simClient";
import { PowersUI } from "./ui/powers";
import { GodBar } from "./ui/godbar";
import { CatalogPanel } from "./ui/catalog";
import { showTitle } from "./ui/title";
import { installTooltips, setTooltips } from "./ui/tooltip";
import { installFullscreen, setAutoFullscreen } from "./ui/fullscreen";
import { HeavensPanel } from "./ui/heavensPanel";
import { SagaUI } from "./ui/sagas";
import { DuelScene } from "./ui/duelScene";
import { EventScene, sceneKindOf } from "./ui/eventScene";
import { AtlasPanel } from "./ui/atlas";
import { FamilyTreePanel } from "./ui/familyTree";
import { SavesPanel } from "./ui/saves";
import { LegendsPanel } from "./ui/legends";
import { RulePanel } from "./ui/rule";
import { Achievements } from "./ui/achievements";
import { Music, type MusicFocus } from "./ui/music";
import { MusicPanel } from "./ui/musicPanel";
import { ModsPanel } from "./ui/modsPanel";
import { Tutorial, TUTORIAL_SETUP } from "./ui/tutorial";
import type { SetupChoice } from "./ui/setup";
import { SPECIES } from "./sim/content";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const MODES: [MapMode, string][] = [
  ["biome", "Biomes"],
  ["relief", "Relief"],
  ["temperature", "Climate"],
  ["rainfall", "Rainfall"],
  ["continents", "Continents"],
  ["dragons", "Dragons"],
];
const LAYERS: [keyof Layers, string][] = [
  ["realms", "Realms"],
  ["towns", "Towns"],
  ["ruins", "Ruins"],
  ["rivers", "Rivers"],
  ["volcanoes", "Volcanoes"],
  ["flights", "Flights"],
  ["labels", "Labels"],
  ["grid", "Hexes"],
];

const view = new MapView();
const sim = new SimClient();
let chronicle: ChroniclePanel;
let powers: PowersUI;
let godbar: GodBar;
let sagas: SagaUI;
let duel: DuelScene;
let scene: EventScene;
let atlas: AtlasPanel;
let ftree: FamilyTreePanel;
/** the speed to go back to when a held Moment unfolds (0: one year, as by +1) */
let heldResume = 0;
let heavens: HeavensPanel;
/** the character the camera follows (Watch, §2.3 Sight & time) */
let watching = -1;
let watchTile = -1;
let watchAt = 0;
function followWatched() {
  const now = performance.now();
  if (watching < 0 || now < watchAt || cityId >= 0) return;
  watchAt = now + 1500;
  const id = watching;
  void sim.inspect("character", id).then((info) => {
    if (watching !== id || !info || info.kind !== "character") return;
    if (info.died >= 0) {
      watching = -1;
      return toast(`${info.name} is dead; you stop watching.`);
    }
    const t = info.settlement ? knownTownTiles.get(info.settlement.id) ?? -1 : -1;
    if (t >= 0 && t !== watchTile) {
      watchTile = t;
      view.focusTile(t);
    }
  });
}
let world: World;
let mode: MapMode = "biome";
let flightsByTile = new Map<number, number[]>();
let speed = 0;
/** the time ladder (§41.1): a day, week or month per second, then years per second */
const SPEED_STEPS: Record<string, number> = { day: 1 / 365, week: 7 / 365, month: 30.4 / 365, "1": 1, "10": 10, "100": 100, Infinity };
const SPEED_LADDER = [SPEED_STEPS.day, SPEED_STEPS.week, SPEED_STEPS.month, 1, 10, 100, Infinity];
const speedOf = (k: string | undefined) => SPEED_STEPS[k ?? ""] ?? Number(k);
let lastSpeed = SPEED_STEPS.day;
let clockDay = 0;
const SEASONS = ["Deep winter", "Thaw", "Spring", "High spring", "Early summer", "Midsummer", "High summer", "Harvest", "Autumn", "Late autumn", "First frost", "Midwinter"];
/** "Year 92 · Midsummer, day 171" */
const dateText = (y: number, d: number) => `Year ${y.toLocaleString()}` + (speed > 0 && speed < 2 ? ` · ${SEASONS[Math.min(11, Math.floor(d / 30.42))]}, day ${d + 1}` : "");
const speedText = (v: number) => v === Infinity ? "Max" : v < 6 / 365 ? "1 day/s" : v < 20 / 365 ? "1 week/s" : v < 1 ? "1 month/s" : `${Math.round(v)} yr${Math.round(v) === 1 ? "" : "s"}/s`;
let year = 0;
let towns: TownView[] = [];
let townByTile = new Map<number, TownView>();
let factions = new Map<number, FactionView>();
let lastOwner: Int32Array | null = null;
type Tint = "realm" | "faith" | "people" | "era";
/** the Era map mode (§33.4): realms by how far their knowledge has come (a colour-blind-safe sequence) */
const ERA_COLORS = [0x888888, 0x46327e, 0x365c8d, 0x277f8e, 0x1fa187, 0x7ad151, 0xfde725];
const ERA_LABELS = ["", "Stone & bronze", "Iron", "Classical", "Medieval", "Gunpowder", "Industry"];
let tint: Tint = "realm";
let tintKey = "";
/** Okabe-Ito colours for the peoples when the colour-blind palette is on (A7) */
const CVD_PEOPLE: Record<string, string> = { HUMAN: "#E69F00", ELF: "#009E73", DWARF: "#0072B2", ORC: "#D55E00", GOBLIN: "#F0E442", HALF_ELF: "#56B4E9", ORC_MAN: "#CC79A7" };
const peopleColor = (species: string, fallback: number): number => (paletteMode === "cvd" && CVD_PEOPLE[species] ? parseInt(CVD_PEOPLE[species].slice(1), 16) : fallback);
const tintOf = (f: FactionView | undefined) => (!f ? 0x888888 : tint === "faith" ? f.faithColor : tint === "people" ? peopleColor(f.species, f.speciesColor) : tint === "era" ? ERA_COLORS[Math.max(1, Math.min(6, f.era))] : f.color);
let lastFaiths: Frame["faiths"] = [];
const SPECIES_KEY: [string, string, string][] = [
  ["Humans", "#d9a441", "HUMAN"], ["Elves", "#4fb36b", "ELF"], ["Dwarves", "#b5713a", "DWARF"], ["Orcs", "#c2453a", "ORC"],
  ["Goblins", "#9aa63a", "GOBLIN"], ["Half-Elves", "#5fc2c0", "HALF_ELF"], ["Orc-Men", "#c77d4a", "ORC_MAN"],
];
function renderTintKey() {
  const el = $("tintkey");
  if (tint === "realm") {
    el.classList.add("hidden");
    return;
  }
  el.classList.remove("hidden");
  const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");
  if (tint === "faith") {
    const top = [...lastFaiths].sort((a, b) => b.followers - a.followers).slice(0, 10);
    el.innerHTML = `<h3>Faiths</h3><ul class="key">${top.map((f) => `<li><span class="swatch" style="background:${hex(f.color)}"></span><a class="ref" data-ref="faith:${f.id}">${f.name.replace(/^the /, "")}</a><span class="sub">${f.followers.toLocaleString()}</span></li>`).join("")}</ul>`;
  } else if (tint === "era") {
    const eras = new Map<number, number>();
    for (const f of factions.values()) eras.set(f.era, (eras.get(f.era) ?? 0) + 1);
    el.innerHTML = `<h3>Eras of knowledge</h3><ul class="key">${[6, 5, 4, 3, 2, 1].map((e) => `<li class="${eras.get(e) ? "" : "faded"}"><span class="swatch" style="background:${hex(ERA_COLORS[e])}"></span>${ERA_LABELS[e]}<span class="sub">${eras.get(e) ?? 0} realm${eras.get(e) === 1 ? "" : "s"}</span></li>`).join("")}</ul>`;
  } else {
    const present = new Set([...factions.values()].map((f) => f.species));
    el.innerHTML = `<h3>Ruling peoples</h3><ul class="key">${[...SPECIES_KEY.filter(([, , id]) => present.has(id)), ...[...present].filter((id) => !SPECIES_KEY.some(([, , k]) => k === id) && SPECIES[id]).map((id): [string, string, string] => [SPECIES[id].plural ?? id, SPECIES[id].color ?? "#888888", id])].map(([n, c, id]) => `<li title="${esc(SPECIES[id]?.inspiration ?? "")}"><span class="swatch" style="background:${paletteMode === "cvd" ? CVD_PEOPLE[id] ?? c : c}"></span>${n}</li>`).join("")}</ul>`;
  }
}
function redrawRealms() {
  if (!lastOwner) return;
  view.setRealms(lastOwner, (id) => tintOf(factions.get(id)));
}

// inspector state: what is open, and the way back
type Open = { kind: "tile" | Ref["kind"]; id: number; label?: string };
let open: Open | null = null;
/** inspector hist with back and forward (§33.5) */
let hist: Open[] = [];
let hIdx = -1;
function visit(o: Open) {
  const cur = hist[hIdx];
  if (cur && cur.kind === o.kind && cur.id === o.id) return;
  hist = hist.slice(0, hIdx + 1);
  hist.push(o);
  if (hist.length > 60) hist.shift();
  hIdx = hist.length - 1;
}
function navOf() {
  const crumbs = hist.slice(Math.max(0, hIdx - 3), hIdx).map((o, k) => ({ label: o.label ?? o.kind, i: Math.max(0, hIdx - 3) + k }));
  return { back: hIdx > 0, forward: hIdx < hist.length - 1, crumbs };
}
function goHistory(i: number) {
  const o = hist[i];
  if (!o) return;
  hIdx = i;
  open = null;
  if (o.kind === "tile") showTile(o.id, false);
  else void showEntity(o.kind as Ref["kind"], o.id, false);
}

function setLoading(on: boolean, text = "Shaping the world…") {
  $("loading-text").textContent = text;
  $("loading").classList.toggle("done", !on);
}
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

let setup: Partial<SimSetup> = {};
/** a new world from a setup, or (with `file`) a saved one taken up again */
async function newWorld(next: Partial<SimSetup> | number, file?: Blob) {
  setup = typeof next === "number" ? { ...setup, seed: next } : next;
  const seed = setup.seed ?? 1;
  setHeraldryWorld(seed);
  setLoading(true);
  await nextFrame();
  exitCity();
  unsee();
  setSpeed(0);
  // The worker generates the same world from the same seed; the UI keeps its own copy for drawing.
  world = generateWorld(worldParamsFor(fullSetup(setup)));
  if (atlas) {
    void atlas.toggle(false);
    atlas.world = world;
  }
  ftree?.close();
  flightsByTile = tileFlightChains(world);
  view.setWorld(world);
  view.setMode(mode);
  view.highlightFlight(-1);
  lastOwner = null;
  towns = [];
  knownTownTiles.clear();
  kits = new KitBook(seed);
  view.kitOf = (c) => (kits.cultures.has(c) ? kits.kit(c) : null);
  townByTile.clear();
  factions.clear();
  chronicle.reset();
  powers.reset();
  sagas.reset();
  codex.trueGod = (setup.divinity ?? "TRUE_GOD") === "TRUE_GOD";
  watching = -1;
  closeInspector();
  renderLegend($("legend"), mode, world);
  ($("seed") as HTMLInputElement).value = String(seed);
  const code = encodeSetup({ ...setup, seed: undefined } as Partial<SimSetup>);
  history.replaceState(null, "", `#seed=${seed}${code && code !== "e30" ? `&s=${code}` : ""}`);
  if (file) {
    const r = await sim.load(file);
    if ("error" in r) toast(r.error);
    else year = r.year;
  } else sim.init(setup);
  setLoading(false);
}

// ---- the animation layer (§33.7) ------------------------------------------------------------
const knownTownTiles = new Map<number, number>();
let kits = new KitBook(1);
let codex: CodexPanel;
let lastRuins: Frame["ruins"] = [];
function dragonColor(climate: string | undefined): number {
  const sp = climate ? SPECIES_BY_CLIMATE[climate] : undefined;
  const c = sp ? (DRAGON_SPECIES[sp] as unknown as { color?: string }).color : undefined;
  return c ? parseInt(c.slice(1), 16) : 0xffb36b;
}
function feedFx(f: Frame, rate: number) {
  for (const t of f.towns) knownTownTiles.set(t.id, t.tile);
  view.fx.rate = speed > 0 ? rate : 0;
  view.fx.setLiving({
    towns: f.towns,
    volcanoes: f.volcanoes.flatMap((v, i) => (world.volcanoes[i] ? [{ tile: world.volcanoes[i].tile, n: v.n, heat: v.heat, state: v.state, color: dragonColor(world.volcanoes[i].climate) }] : [])),
    darkYears: f.darkYears,
    climate: f.climate.anom,
    realmColor: (id) => factions.get(id)?.color ?? 0xcccccc,
    faithColor: (id) => factions.get(id)?.faithColor ?? 0xf1c75b,
    capitalTile: (id) => knownTownTiles.get(factions.get(id)?.capital ?? -1) ?? -1,
    townTile: (id) => knownTownTiles.get(id) ?? -1,
    champions: f.god.champions.map((c) => c.tile).filter((t) => t >= 0),
  });
  for (const e of f.chronicle) view.fx.play(e);
  // the live layer (§37): towns' folk, armies at the fronts, rulers, creatures and dragons
  view.live.setFrame(seenBy ? f.towns.filter((t) => seenBy!.known[t.tile]) : f.towns, f.live, (id) => factions.get(id)?.color ?? 0xb8a890);
}

// the climate redraws the land (§23); rebuilding the terrain is costly, so at most every few seconds
let terrainDue = 0;
let terrainTimer: number | undefined;
function applyClimateTiles(t: NonNullable<Frame["tiles"]>) {
  world.tiles.land.set(t.land);
  world.tiles.biome.set(t.biome);
  const now = performance.now();
  if (terrainTimer !== undefined) return;
  const wait = Math.max(0, terrainDue - now);
  terrainTimer = window.setTimeout(() => {
    terrainTimer = undefined;
    terrainDue = performance.now() + 4000;
    view.refreshPalette();
  }, wait);
}

let achievements: Achievements | null = null;
let tutorial: Tutorial | null = null;
let rule: RulePanel | null = null;
/** start what the setup screen chose: a world, or the tutorial's world with its guide (§31) */
async function begin(choice: SetupChoice): Promise<void> {
  if (choice.tutorial) {
    await newWorld({ ...TUTORIAL_SETUP } as Partial<SimSetup>);
    tutorial?.start();
    return;
  }
  tutorial?.stop();
  await newWorld(choice);
}
const worldName = () => `${(setup.startMode ?? "WRECK").replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}, seed ${setup.seed ?? 1}`;
/** the town nearest the middle of the view chooses the music (§31) */
function musicFocus(): MusicFocus | null {
  if (!world || !towns.length) return null;
  const { w, h } = view.screenSize;
  const c = cityId >= 0 ? towns.find((t) => t.id === cityId)?.tile ?? -1 : view.screenToTile(w / 2, h / 2);
  if (c < 0) return null;
  const g = world.grid;
  let best = towns[0], bd = Infinity;
  for (const t of towns) {
    const dx = g.cx[t.tile] - g.cx[c], dy = g.cy[t.tile] - g.cy[c];
    const d = dx * dx + dy * dy;
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  const near = Math.sqrt(bd) < 12;
  const f = factions.get(best.faction);
  return { culture: best.culture, species: best.species, era: best.era, war: !!f?.atWar, plague: best.plague, coastal: best.coastal || !near, crowd: near ? Math.min(1, Math.log10(Math.max(10, best.pop)) / 5) : 0 };
}
const music = new Music(musicFocus);
const musicPanel = new MusicPanel(music, document.getElementById("status")!);
void musicPanel;
function onFrame(f: Frame, rate: number) {
  // a frame still in flight from the world just replaced (the title screen's) is dropped
  if (!world || f.volcanoes.length !== world.volcanoes.length) return;
  if (f.achievements) achievements?.unlock(f.achievements, worldName(), f.year);
  music.onFrame(f);
  tutorial?.onFrame(f);
  if (rule) {
    document.getElementById("rule-btn")?.classList.toggle("hidden", f.player === undefined);
    rule.update(f.player);
  }
  if (f.cultures.length) kits.add(f.cultures);
  if (f.tiles) applyClimateTiles(f.tiles);
  year = f.year;
  $("year").textContent = dateText(f.year, clockDay);
  towns = f.towns;
  townByTile = new Map(towns.map((t) => [t.tile, t]));
  factions = new Map(f.factions.map((x) => [x.id, x]));
  const colorOf = (id: number) => tintOf(factions.get(id));
  // faiths and peoples change without borders moving: redraw when the tint of any realm changes
  const key = tint === "realm" ? "" : f.factions.map((x) => `${x.id}:${tintOf(x)}`).join(",");
  if (f.owner || key !== tintKey) {
    if (f.owner) lastOwner = f.owner;
    tintKey = key;
    redrawRealms();
  }
  const shown = seenBy ? towns.filter((t) => seenBy!.known[t.tile]) : towns;
  const marks: TownMark[] = shown.map((t) => ({ id: t.id, culture: t.culture, era: t.era, tile: t.tile, pop: t.pop, capital: t.capital, color: colorOf(t.faction), walls: t.walls, works: t.works }));
  const labels: TownLabel[] = shown.map((t) => ({ id: t.id, tile: t.tile, name: seenBy?.names[t.id] ?? t.name, pop: t.pop, capital: t.capital }));
  if (seenBy && performance.now() - seenAt > 3000) void seeAs(seenBy.culture, false);
  view.setTowns(marks, labels);
  lastRuins = f.ruins;
  view.setRuins(seenBy ? f.ruins.filter((r) => seenBy!.known[r.tile]) : f.ruins);
  chronicle.add(f.chronicle);
  // the greatest moments get a scene (A2): always the epochal ones; the major ones when watching closely
  if (settings.scenes !== false && cityId < 0 && speed > 0 && speed !== Infinity && !duel.playing)
    for (const e of f.chronicle) if (sceneKindOf(e) && (e.imp >= 5 || (e.imp >= 4 && rate <= 5))) scene.play(e);
  powers.update(f.god);
  godbar.update(f.god);
  sagas.update(f);
  heavens.tick();
  followWatched();
  lastFaiths = f.faiths;
  feedFx(f, rate);
  renderWager($("wager"), f.wager, f.year, (id) => pickChronicleId(id));
  if (tint !== "realm" && (f.year % 10 === 0 || f.owner)) renderTintKey();
  f.volcanoes.forEach((v, i) => {
    const wv = world.volcanoes[i];
    wv.state = v.state as typeof wv.state;
    wv.heat = v.heat;
    const ch = world.chains[wv.chainId];
    ch.flight.nextYear = v.nextFlight;
    ch.flight.period = v.period;
  });
  for (const fl of f.flights) {
    view.flashFlight(fl.chain, fl.n);
    const chain = world.chains[fl.chain];
    const v = chain ? world.volcanoes[chain.volcanoes[0]] : undefined;
    if (chain) view.fx.flight(chain.flight.tiles, fl.n, dragonColor(v?.climate));
  }
  const tot = f.totals;
  $("stats").innerHTML =
    `<span><b>${tot.pop.toLocaleString()}</b> people</span>` +
    `<span><b>${tot.towns}</b> settlements</span>` +
    `<span><b>${f.factions.length}</b> realm${f.factions.length === 1 ? "" : "s"}</span>` +
    `<span><b>${tot.houses}</b> Houses</span>` +
    `<span><b>${tot.notables.toLocaleString()}</b> notables</span>` +
    `<span><b>${f.dragons.alive}</b> dragons</span>` +
    (f.dragons.riders ? `<span><b>${f.dragons.riders}</b> riders</span>` : "") +
    (f.darkYears > 0 ? `<span class="warn">Dark years: ${f.darkYears}</span>` : "") +
    (f.climate.age ? `<span class="${f.climate.anom < 0 ? "cold" : "warm"}" title="Global temperature ${f.climate.anom >= 0 ? "+" : ""}${(f.climate.anom * 100).toFixed(1)}° · sea ${f.climate.sea >= 0 ? "+" : ""}${(f.climate.sea * 100).toFixed(1)}">${f.climate.age}</span>` : "") +
    (speed > 0 ? `<span class="hint">${speed < 1 ? speedText(speed) : `${Math.round(rate)} yrs/s`}</span>` : `<span class="hint">Paused · Space to play</span>`);
  scheduleInspectorRefresh();
  codex.realms = f.factions.map((x) => ({ id: x.id, name: x.name, pop: x.pop })).sort((a, b) => b.pop - a.pop);
  codex.tick();
  // toasts for world-changing discoveries only: the first anywhere, or an epochal art (§33.5)
  for (const e of f.chronicle) if (e.type === "tech" && cityId < 0 && (e.text.includes("No people in the world") || (e.imp >= 5 && speed <= 25))) toast(e.text);
}

// ---- "As they see it" (A3) ----------------------------------------------------------

/** paper and ink of each people's maps */
const MAP_STYLE: Record<string, { paper: number; ink: number; label: string }> = {
  HUMAN: { paper: 0xd9c39a, ink: 0x5a3b1c, label: "sepia vellum" },
  ELF: { paper: 0xc9d8b4, ink: 0x2f5a3a, label: "leaf-green silk" },
  HALF_ELF: { paper: 0xd2d3ac, ink: 0x3e5434, label: "pale linen" },
  DWARF: { paper: 0xbdb6a8, ink: 0x3a3530, label: "slate and rune-ink" },
  ORC: { paper: 0xc29a82, ink: 0x6a1f14, label: "stretched hide" },
  ORC_MAN: { paper: 0xc8a68a, ink: 0x5a2a18, label: "tanned hide" },
  GOBLIN: { paper: 0xaaa588, ink: 0x3b3a1a, label: "greasy scraps" },
};
let seenBy: CultureMap | null = null;
let seenAt = 0;
async function seeAs(cultureId: number, announce = true) {
  seenAt = performance.now();
  const m = await sim.cultureMap(cultureId);
  if (!m) return unsee();
  const first = !seenBy || seenBy.culture !== m.culture;
  seenBy = m;
  const ms = SPECIES[m.species]?.mapStyle;
  const st = MAP_STYLE[m.species] ?? (ms ? { paper: parseInt(ms.paper.slice(1), 16), ink: parseInt(ms.ink.slice(1), 16), label: ms.label } : MAP_STYLE.HUMAN);
  view.setKnown({ known: m.known, ink: st.ink, paper: st.paper });
  if (first || announce) {
    const el = $("seenby");
    el.innerHTML = `<span>The world as the <b>${esc(m.name)}</b> know it · ${Math.round(m.share * 100)}% · drawn on ${st.label}</span><button title="Back to the true map (Esc)">✕</button>`;
    el.classList.remove("hidden");
  }
  const share = $("seenby").querySelector("span");
  if (share) share.innerHTML = `The world as the <b>${esc(m.name)}</b> know it · ${Math.round(m.share * 100)}% · drawn on ${st.label}`;
}
function unsee() {
  if (!seenBy) return;
  seenBy = null;
  view.setKnown(null);
  $("seenby").classList.add("hidden");
}

// ---- city view (§33.1 level 3) ---------------------------------------------------

let cityId = -1;
let cityTimer = 0;
async function enterCity(townId: number) {
  const info = await sim.city(townId);
  if (!info) return;
  cityId = townId;
  view.showCity(true);
  document.body.classList.add("in-city");
  const { w, h } = view.screenSize;
  view.city.open(info, kits.kit(info.culture), w, h);
  renderCityBar(info);
  clearInterval(cityTimer);
  cityTimer = window.setInterval(async () => {
    if (cityId < 0) return;
    const next = await sim.city(cityId);
    if (cityId < 0) return;
    if (!next) return exitCity();
    view.city.update(next, kits.kit(next.culture));
    renderCityBar(next);
  }, 1000);
}
function exitCity() {
  if (cityId < 0) return;
  const t = towns.find((x) => x.id === cityId);
  cityId = -1;
  clearInterval(cityTimer);
  view.showCity(false);
  document.body.classList.remove("in-city");
  $("citybar").classList.add("hidden");
  $("citytip").classList.add("hidden");
  if (t) view.focusTile(t.tile, 3);
}
function renderCityBar(i: CityInfo) {
  const el = $("citybar");
  el.classList.remove("hidden");
  const mat = ERA_MATERIALS[String(Math.max(1, Math.min(6, i.era)))];
  const realm = `<a class="ref" data-ref="faction:${i.faction}"><span class="swatch" style="background:#${i.factionColor.toString(16).padStart(6, "0")}"></span>${i.factionName}</a>`;
  el.innerHTML =
    `<button class="back-map" title="Back to the map (Esc)">◂ Map</button>` +
    `<div class="cb-title"><b>${i.name}</b><span class="sub">${i.alive ? (i.capital ? "Capital of " : "A town of ") + realm : "Fallen"}</span></div>` +
    `<span><b>${i.pop.toLocaleString()}</b> people</span>` +
    `<span>Built of ${mat?.name ?? "timber"}</span>` +
    `<span><b>${i.known.length}</b> arts known${i.lost.length ? `, <b class="warn">${i.lost.length}</b> lost` : ""}</span>` +
    (i.plague ? `<span class="warn">Plague</span>` : "") +
    (i.dragons.length ? `<span><b>${i.dragons.length}</b> dragon${i.dragons.length > 1 ? "s" : ""}</span>` : "") +
    `<a class="ref" data-ref="settlement:${i.id}">Ledger ▸</a>`;
}

// ---- inspector -------------------------------------------------------------------

let refreshAt = 0;
function scheduleInspectorRefresh() {
  if (!open || open.kind === "tile") return;
  const now = performance.now();
  if (now < refreshAt) return;
  refreshAt = now + 900;
  void showEntity(open.kind as Ref["kind"], open.id, false);
}

async function showEntity(kind: Ref["kind"], id: number, push = true) {
  if (push) visit({ kind, id });
  open = { kind, id };
  const info = await sim.inspect(kind, id);
  if (!open || open.kind !== kind || open.id !== id) return; // something else was opened meanwhile
  const el = $("inspector");
  if (!info) {
    closeInspector();
    return;
  }
  const cur = hist[hIdx];
  if (cur && cur.kind === kind && cur.id === id) cur.label = "name" in info && typeof info.name === "string" ? info.name : kind;
  // the Ledger's choices survive the inspector's regular refresh
  const keep = [...el.querySelectorAll<HTMLSelectElement>(".ledger select")].map((x) => [x.dataset.paramFor, x.value]);
  const more = !!el.querySelector<HTMLDetailsElement>(".ledger details.more")?.open;
  renderEntity(el, info, navOf(), year);
  el.insertAdjacentHTML("beforeend", powers.ledger(kind, id));
  el.insertAdjacentHTML("beforeend", sagas.followButtons(kind, id, "name" in info && typeof info.name === "string" ? info.name : kind));
  for (const [k, v] of keep) {
    const x = el.querySelector<HTMLSelectElement>(`.ledger select[data-param-for="${k}"]`);
    if (x && v !== undefined) x.value = v;
  }
  if (more) el.querySelector<HTMLDetailsElement>(".ledger details.more")?.setAttribute("open", "");
  if (push) {
    const tile = info.kind === "settlement" || info.kind === "volcano" ? info.tile : -1;
    if (tile >= 0) view.selectTile(tile);
    view.highlightFlight(info.kind === "volcano" ? world.volcanoes[info.id].chainId : -1);
  }
}

function showTile(tile: number, push = true) {
  if (push) visit({ kind: "tile", id: tile, label: "a place" });
  open = { kind: "tile", id: tile };
  const vid = world.tiles.volcano[tile];
  view.highlightFlight(vid >= 0 ? world.volcanoes[vid].chainId : -1);
  renderInspector($("inspector"), world, tile, flightsByTile, (id) => view.chainColorCss(id));
  const owner = lastOwner?.[tile] ?? -1;
  const f = owner >= 0 ? factions.get(owner) : undefined;
  if (f) {
    const h = $("inspector").querySelector("h2");
    h?.insertAdjacentHTML("afterend", `<div class="sub">Held by <a class="ref" data-ref="faction:${f.id}">${f.name}</a></div>`);
  }
  $("inspector").insertAdjacentHTML("beforeend", powers.ledger("tile", tile));
}

function closeInspector() {
  open = null;
  $("inspector").classList.add("hidden");
  view.selectTile(-1);
  view.highlightFlight(-1);
}

function onSelectTile(tile: number) {
  if (godbar.armed && tile >= 0) return void godbar.castAt(tile);
  if (powers.pending && tile >= 0) return void powers.castAtTile(tile);
  if (tile < 0) return closeInspector();
  open = null;
  const t = townByTile.get(tile);
  view.highlightFlight(-1);
  const vid = world.tiles.volcano[tile];
  const ruin = !t ? lastRuins.find((r) => r.tile === tile) : undefined;
  if (t) void showEntity("settlement", t.id);
  else if (ruin) void showEntity("settlement", ruin.settlement);
  else if (vid >= 0 && world.volcanoes[vid].tile === tile) void showEntity("volcano", vid);
  else showTile(tile);
}

function bindInspector() {
  $("tintkey").addEventListener("click", (ev) => {
    const a = (ev.target as HTMLElement).closest("a.ref") as HTMLElement | null;
    if (!a?.dataset.ref) return;
    const [kind, id] = a.dataset.ref.split(":");
    void showEntity(kind as Ref["kind"], Number(id));
  });
  const el = $("inspector");
  el.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement;
    if (sagas.handleClick(ev)) return;
    if (powers.handleInspectorClick(ev)) return;
    if (target.closest(".close")) return closeInspector();
    if (target.closest(".back")) return goHistory(hIdx - 1);
    if (target.closest(".forward")) return goHistory(hIdx + 1);
    const crumb = target.closest("[data-crumb]") as HTMLElement | null;
    if (crumb) return goHistory(Number(crumb.dataset.crumb));
    const see = target.closest("[data-seeas]") as HTMLElement | null;
    if (see) return void seeAs(Number(see.dataset.seeas));
    const ft = target.closest("[data-ftree]") as HTMLElement | null;
    if (ft) return void ftree.show(Number(ft.dataset.ftree), "new", ft.dataset.focus ? Number(ft.dataset.focus) : undefined);
    const tree = target.closest("[data-tree]") as HTMLElement | null;
    if (tree) return codex.showTree(Number(tree.dataset.tree));
    const enter = target.closest("[data-city]") as HTMLElement | null;
    if (enter) return void enterCity(Number(enter.dataset.city));
    const a = target.closest("a.ref") as HTMLElement | null;
    if (a?.dataset.ref) {
      const [kind, id] = a.dataset.ref.split(":");
      void showEntity(kind as Ref["kind"], Number(id));
      if (kind === "settlement" && cityId < 0) {
        const t = towns.find((x) => x.id === Number(id));
        if (t) view.focusTile(t.tile);
      }
    }
  });
}

function pickChronicleId(id: number) {
  const e = chronicle.byId(id);
  if (e) pickChronicle(e);
}
function pickChronicle(e: ChronicleEntry) {
  if (e.tile >= 0) {
    view.focusTile(e.tile);
    view.selectTile(e.tile);
  }
  open = null;
  if (e.chars?.length) void showEntity("character", e.chars[0]);
  else if (e.settlements?.length) void showEntity("settlement", e.settlements[0]);
  else if (e.houses?.length) void showEntity("house", e.houses[0]);
  else if (e.factions?.length) void showEntity("faction", e.factions[0]);
  else if (e.tile >= 0) onSelectTile(e.tile);
}

// ---- time -------------------------------------------------------------------------

function setSpeed(v: number) {
  speed = v;
  if (v > 0) lastSpeed = v;
  sim.setSpeed(v);
  $("play").textContent = v > 0 ? "❚❚" : "▶";
  $("play").setAttribute("aria-label", v > 0 ? "Pause" : "Play");
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
    b.setAttribute("aria-pressed", String(speedOf(b.dataset.speed) === v));
  }
  view.live.timeScale = v === 0 ? 0 : 1;
}

function buildToolbar() {
  const modes = $("modes");
  for (const [id, label] of MODES) {
    const b = document.createElement("button");
    b.textContent = label;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-pressed", String(id === mode));
    b.onclick = async () => {
      if (mode === id) return;
      mode = id;
      for (const el of modes.children) el.setAttribute("aria-pressed", String(el === b));
      setLoading(true, "Redrawing the map…");
      await nextFrame();
      view.setMode(mode);
      renderLegend($("legend"), mode, world);
      setLoading(false);
    };
    modes.appendChild(b);
  }
  const layers = $("layers");
  for (const [id, label] of LAYERS) {
    const b = document.createElement("button");
    b.textContent = label;
    b.setAttribute("aria-pressed", String(view.layers[id]));
    b.onclick = () => {
      const on = !view.layers[id];
      view.setLayers({ [id]: on });
      b.setAttribute("aria-pressed", String(on));
    };
    layers.appendChild(b);
  }
  const tintRow = document.createElement("div");
  tintRow.className = "tint";
  tintRow.innerHTML = `<span class="k">Colour realms by</span>`;
  for (const [id, label] of [["realm", "Realm"], ["faith", "Faith"], ["people", "People"], ["era", "Era"]] as [Tint, string][]) {
    const b = document.createElement("button");
    b.textContent = label;
    b.setAttribute("aria-pressed", String(id === tint));
    b.onclick = () => {
      tint = id;
      for (const el of tintRow.querySelectorAll("button")) el.setAttribute("aria-pressed", String(el === b));
      tintKey = "";
      redrawRealms();
      renderTintKey();
    };
    tintRow.appendChild(b);
  }
  layers.appendChild(tintRow);
  const seedInput = $("seed") as HTMLInputElement;
  $("regen").onclick = () => newWorld(parseSeed(seedInput.value));
  seedInput.onkeydown = (e) => {
    if (e.key === "Enter") newWorld(parseSeed(seedInput.value));
  };
  // UI only; the sim stays seeded
  $("random").onclick = async () => {
    setSpeed(0);
    void begin(await openSetup($("setup"), { ...setup, seed: Math.floor(Math.random() * 1_000_000) }, () => Math.floor(Math.random() * 1_000_000)));
  };

  $("play").onclick = () => setSpeed(speed > 0 ? 0 : lastSpeed);
  $("step").onclick = () => {
    setSpeed(0);
    sim.step(1);
  };
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
    b.onclick = () => setSpeed(speedOf(b.dataset.speed));
  }
  window.addEventListener("keydown", (e) => {
    if ((e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "SELECT") return;
    if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      return goHistory(hIdx + (e.key === "ArrowLeft" ? -1 : 1));
    }
    if (e.key === " ") {
      e.preventDefault();
      setSpeed(speed > 0 ? 0 : lastSpeed);
    } else if (e.key === "Escape") {
      if (powers.cancelTarget()) return;
      if (heavens.open && !open) return heavens.toggle(false);
      if (seenBy && !open && cityId < 0) unsee();
      else if (cityId >= 0 && !open) exitCity();
      else closeInspector();
    }
    else if (e.key === "h" && !e.ctrlKey && !e.metaKey) heavens.toggle();
    else if (e.key === "g" && !e.ctrlKey && !e.metaKey) sagas.toggle();
    else if (e.key === "l" && !e.ctrlKey && !e.metaKey) toggleLifeFeed();
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && hotkeys[e.key]) hotkeys[e.key]();
    else if (e.key === ".") {
      setSpeed(0);
      sim.step(1);
    } else if ("1234567".includes(e.key) && e.key.length === 1) {
      setSpeed(SPEED_LADDER[Number(e.key) - 1]);
    }
  });
}

/** single-key shortcuts for the panels (A7 keyboard navigation), filled in as the panels are built */
const hotkeys: Record<string, () => void> = {};

/** Accessibility and animation settings (A7). */
const settings = loadSettings();
let uiScale = 1;
function applySettings(st: Settings) {
  uiScale = st.ui;
  setTooltips(st.tooltips !== false);
  setAutoFullscreen(st.fullscreen !== false);
  document.documentElement.style.setProperty("--ui", String(st.ui));
  document.body.classList.toggle("reduced-motion", st.reducedMotion);
  view.fx.reduced = view.city.reduced = st.reducedMotion;
  Object.assign(view.fx.enabled, st.fx);
  view.city.dayNight = st.dayNight;
  heavens?.setReduced(st.reducedMotion);
  if (duel) duel.reduced = st.reducedMotion;
  if (scene) scene.reduced = st.reducedMotion;
  if (atlas) atlas.reduced = st.reducedMotion;
  music.setVolumes(st.music, st.ambient);
  if (st.palette !== paletteMode) {
    setPaletteMode(st.palette);
    if (world) {
      view.refreshPalette();
      renderLegend($("legend"), mode, world);
    }
    tintKey = "";
    redrawRealms();
    renderTintKey();
  }
  window.dispatchEvent(new Event("resize"));
}

/** A short notice that fades (new buildings, lost arts, §33.4). */
// ---- Life nearby (§41.2): the meetings of the folk on screen ----------------------------------------------------
const lifeLog: { e: Encounter; tile: number }[] = [];
let lifeOnlyNotable = false;
let lifeClosed = false;
let lifeDirty = false;
let lifeCount = 0;
function lifeFeedInit() {
  view.live.onEncounter = (e, tile) => {
    lifeCount++;
    lifeLog.unshift({ e, tile });
    if (lifeLog.length > 80) lifeLog.pop();
    lifeDirty = true;
  };
  $("life-close").onclick = () => {
    lifeClosed = true;
    $("lifefeed").classList.add("hidden");
  };
  $("life-filter").onclick = () => {
    lifeOnlyNotable = !lifeOnlyNotable;
    $("life-filter").textContent = lifeOnlyNotable ? "Notable" : "All";
    lifeDirty = true;
  };
  $("lifelist").onclick = (ev) => {
    const li = (ev.target as HTMLElement).closest("li[data-tile]") as HTMLElement | null;
    if (li) view.focusTile(Number(li.dataset.tile));
  };
  window.setInterval(() => {
    const show = !lifeClosed && view.live.enabled && view.zoomLevel >= 1.4 && lifeLog.length > 0;
    $("lifefeed").classList.toggle("hidden", !show);
    if (!show || !lifeDirty) return;
    lifeDirty = false;
    const list = lifeOnlyNotable ? lifeLog.filter((x) => x.e.imp >= 1) : lifeLog;
    $("lifecount").textContent = `${lifeCount.toLocaleString()} meetings seen`;
    $("lifelist").innerHTML = list.slice(0, 30).map(({ e, tile }) => `<li class="imp${e.imp} ${e.tone}" data-tile="${tile}" data-tip="${esc(`${e.intent.replace(/_/g, " ")} · ${e.manner} · ${e.response.replace(/_/g, " ")} · ${e.outcome}. Click to look.`)}"><span class="ic">${e.icon}</span>${esc(e.text)}</li>`).join("");
  }, 400);
}
function toggleLifeFeed() {
  lifeClosed = !lifeClosed;
  lifeDirty = true;
}

function toast(text: string) {
  const host = $("toasts");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = text;
  host.appendChild(el);
  while (host.children.length > 4) host.firstElementChild?.remove();
  setTimeout(() => el.classList.add("out"), 4200);
  setTimeout(() => el.remove(), 5000);
}

/** Global search over everything (§33.5). */
function bindGlobalSearch() {
  const input = $("gsearch") as HTMLInputElement;
  const out = $("gresults");
  let seq = 0;
  const tabs: [CodexTab, string][] = [["realms", "Realm"], ["settlements", "Town"], ["characters", "Figure"], ["houses", "House"], ["faiths", "Faith"], ["cultures", "Culture"], ["dragons", "Dragon"], ["volcanoes", "Volcano"]];
  const run = async () => {
    const q = input.value.trim();
    const my = ++seq;
    if (q.length < 2) return out.classList.add("hidden");
    const res = await Promise.all(tabs.map(([tab]) => sim.codex({ tab, q, show: "all", sort: "size", limit: 5 })));
    if (my !== seq) return;
    const items = res.flatMap((r, i) => r.rows.map((row) => ({ row, kind: tabs[i][1] })));
    out.innerHTML = items.length
      ? items.slice(0, 24).map(({ row, kind }) => `<button role="option" data-ref="${row.kind}:${row.id}" class="${row.alive ? "" : "gone"}"><span class="k">${kind}</span>${esc(row.name)}<span class="sub">${esc(row.sub)}</span></button>`).join("")
      : `<div class="sub">Nothing called that.</div>`;
    out.classList.remove("hidden");
  };
  input.addEventListener("input", () => void run());
  input.addEventListener("focus", () => void run());
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      input.value = "";
      out.classList.add("hidden");
      input.blur();
    } else if (e.key === "Enter") (out.querySelector("button[data-ref]") as HTMLButtonElement | null)?.click();
  });
  out.addEventListener("mousedown", (e) => {
    const b = (e.target as HTMLElement).closest("button[data-ref]") as HTMLElement | null;
    if (!b) return;
    e.preventDefault();
    const [kind, id] = b.dataset.ref!.split(":");
    out.classList.add("hidden");
    input.blur();
    void showEntity(kind as Ref["kind"], Number(id));
    const t = kind === "settlement" ? towns.find((x) => x.id === Number(id)) : undefined;
    if (t && cityId < 0) view.focusTile(t.tile);
  });
  input.addEventListener("blur", () => setTimeout(() => out.classList.add("hidden"), 150));
}

function parseSeed(s: string): number {
  const n = Number(s.trim());
  if (Number.isFinite(n) && s.trim() !== "") return Math.abs(Math.floor(n));
  let h = 0;
  for (const ch of s) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return h % 1_000_000_000;
}

async function main() {
  await view.init($("map"));
  setDragonColors(Object.fromEntries(Object.entries(DRAGON_SPECIES).map(([id, d]) => [id, parseInt(((d as unknown as { color?: string }).color ?? "#c8503a").slice(1), 16)])));
  view.onPickUnit = (ref) => void showEntity(ref.kind as Ref["kind"], ref.id);
  // keep side panels clear of the top bar, however it wraps
  const tb = $("topbar");
  new ResizeObserver(() => document.documentElement.style.setProperty("--top", `${tb.offsetTop + tb.offsetHeight}px`)).observe(tb);
  chronicle = new ChroniclePanel($("chronicle"));
  heavens = new HeavensPanel(() => sim.heavens());
  heavens.onPick = (id) => void showEntity("god", id);
  {
    const b = document.createElement("button");
    b.id = "heavens-btn";
    b.className = "group";
    b.title = "The Heavens: the gods and their realms (H)";
    b.textContent = "☁ Heavens";
    b.onclick = () => heavens.toggle();
    document.getElementById("layers-menu")!.after(b);
  }
  powers = new PowersUI(sim, {
    toast,
    refresh: () => {
      if (open?.kind === "tile") showTile(open.id, false);
      else if (open) void showEntity(open.kind as Ref["kind"], open.id, false);
    },
    current: () => (open ? { kind: open.kind, id: open.id } : null),
    focusTile: (t) => view.focusTile(t),
    pickChar: (id) => void showEntity("character", id),
    undone: (lastId) => chronicle.truncate(lastId),
    watch: (id) => {
      watching = watching === id ? -1 : id;
      watchTile = -1;
      if (watching >= 0) toast("Watching: the map will follow them. Press F again to stop.");
      return watching >= 0;
    },
    watching: () => watching,
  });
  godbar = new GodBar(sim, {
    toast,
    setAiming: (on, brush) => {
      view.aiming = on;
      view.brush = brush;
      document.body.classList.toggle("aiming", on);
    },
    undone: () => {},
    focus: (t) => view.focusTile(t),
    life: (power, tile) => {
      // the living folk are drawn only close up: bring the view down to them first
      if (view.zoomLevel < 1.4) {
        view.focusTile(tile, 2.2);
        window.setTimeout(() => toast(view.live.lifePower(power, tile).msg), 900);
        return { ok: true, msg: "" };
      }
      return view.live.lifePower(power, tile);
    },
  });
  view.onBrush = (t) => void godbar.castAt(t, true);
  duel = new DuelScene();
  scene = new EventScene();
  scene.reduced = settings.reducedMotion;
  scene.ctx = {
    realmColor: (id) => factions.get(id)?.color ?? 0xcccccc,
    faithColor: (id) => factions.get(id)?.faithColor ?? 0xf1c75b,
    placeName: (e) => towns.find((t) => t.id === e.settlements?.[0])?.name ?? "",
  };
  duel.onPick = (kind, id) => void showEntity(kind, id);
  sagas = new SagaUI(sim, {
    duel: (m) => duel.play(m),
    scene: (m) => scene.play({ id: -1 - m.id, year: m.year, type: m.kind, imp: m.imp, text: m.text ?? "", tile: m.tile, settlements: m.refs.settlements, factions: m.refs.factions, dragons: m.refs.dragons }),
    toast,
    pick: (kind, id) => void showEntity(kind, id),
    pickEntry: (e) => pickChronicle(e),
    focusTile: (t) => view.focusTile(t),
    resume: () => (heldResume > 0 ? setSpeed(heldResume) : sim.step(1)),
    glimpse: () => void powers.glimpse(),
    familyTree: (h) => void ftree.show(h),
    atlas: (factions, title) => {
      setSpeed(0);
      void atlas.toggle(true, { factions, title });
    },
  });
  {
    const b = document.createElement("button");
    b.id = "sagas-btn";
    b.className = "group";
    b.title = "Sagas: the stories you follow, and the Moments that wait for you (G)";
    b.textContent = "📜 Sagas";
    b.onclick = () => sagas.toggle();
    document.getElementById("heavens-btn")!.after(b);
  }
  ftree = new FamilyTreePanel(sim);
  ftree.onOpen = (kind, id) => void showEntity(kind, id);
  atlas = new AtlasPanel(sim);
  atlas.world = world;
  atlas.reduced = settings.reducedMotion;
  {
    const b = document.createElement("button");
    b.id = "atlas-btn";
    b.className = "group";
    b.title = "Atlas: the whole history of the map, replayed decade by decade (A)";
    b.textContent = "🗺 Atlas";
    b.onclick = () => {
      if (!atlas.open) setSpeed(0);
      void atlas.toggle();
    };
    document.getElementById("sagas-btn")!.after(b);
  }
  const saves = new SavesPanel({
    save: (name) => sim.save(name),
    load: async (file, header) => {
      setSpeed(0);
      await newWorld(header.setup as Partial<SimSetup>, file);
      toast(`📂 Took up “${header.name}” at Year ${header.year}.`);
      // a world made with other mods may not play on the same (§30)
      const now = globalThis.__arkMods?.report.applied ?? [];
      const then = header.mods ?? [];
      if (then.join() !== now.join()) toast(`🧩 This world was made with ${then.length ? then.join(", ") : "no mods"}; now loaded: ${now.length ? now.join(", ") : "none"}. Its history may differ.`);
    },
    defaultName: () => `${(setup.startMode ?? "WRECK").replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}, seed ${setup.seed ?? 1}, Y${year}`,
    toast,
  });
  {
    const b = document.createElement("button");
    b.id = "saves-btn";
    b.className = "group";
    b.title = "Save this world, or take up a saved one (S)";
    b.textContent = "💾 Saves";
    b.onclick = () => {
      if (!saves.open) setSpeed(0);
      saves.toggle();
    };
    document.getElementById("atlas-btn")!.after(b);
  }
  const worldTitle = worldName;
  achievements = new Achievements(toast);
  tutorial = new Tutorial({ mode: () => mode, speed: () => speed, setSpeed, focusTile: (t) => view.focusTile(t) });
  const legendsPanel = new LegendsPanel({
    legends: () => sim.legends(),
    wiki: (title) => sim.wiki(title),
    snapshot: (y, f, t, w, fresh) => atlas.snapshot(y, f, t, w, fresh),
    jump: (y, factions, title) => {
      setSpeed(0);
      void legendsPanel.toggle(false);
      void atlas.toggle(true, { factions, title }, y);
    },
    pick: (kind, id) => {
      if (kind === "war") return;
      void legendsPanel.toggle(false);
      void showEntity(kind as Ref["kind"], id);
    },
    title: worldTitle,
    achievements: () => achievements?.toggle(true),
    toast,
  });
  const catalog = new CatalogPanel(sim, (kind, id) => void showEntity(kind, id));
  {
    const b = document.createElement("button");
    b.id = "catalog-btn";
    b.className = "group";
    b.title = "Catalog: every face, armoury, weapon and creature this world can make (Y)";
    b.textContent = "📚 Catalog";
    b.onclick = () => void catalog.toggle();
    document.getElementById("atlas-btn")!.after(b);
  }
  hotkeys.y = () => void catalog.toggle();
  hotkeys.a = () => document.getElementById("atlas-btn")?.click();
  hotkeys.l = () => document.getElementById("legends-btn")?.click();
  hotkeys.s = () => document.getElementById("saves-btn")?.click();
  hotkeys.k = () => achievements?.toggle();
  {
    const b = document.createElement("button");
    b.id = "legends-btn";
    b.className = "group";
    b.title = "Legends: the greatest stories of this world so far, and the wiki export (L)";
    b.textContent = "📖 Legends";
    b.onclick = () => {
      if (!legendsPanel.open) setSpeed(0);
      void legendsPanel.toggle();
    };
    document.getElementById("atlas-btn")!.after(b);
  }
  // Faction Mode (§2.6): the ruler's desk, shown only when the player leads a people
  rule = new RulePanel({ cast: (p, t, param) => sim.cast(p, t, param), toast, pick: (id) => void showEntity("faction", id) });
  {
    const b = document.createElement("button");
    b.id = "rule-btn";
    b.className = "group hidden";
    b.title = "Rule: your realm's policies, wars and research (R)";
    b.textContent = "👑 Rule";
    b.onclick = () => rule!.toggle();
    document.getElementById("atlas-btn")!.before(b);
  }
  hotkeys.r = () => {
    const b = document.getElementById("rule-btn");
    if (b && !b.classList.contains("hidden")) b.click();
  };
  // time stops for a Decisive Moment (§34.3)
  sim.onHeld = (ids) => {
    heldResume = speed;
    setSpeed(0);
    sagas.onHeld(ids);
  };
  codex = new CodexPanel($("codex"), sim);
  codex.onPick = (kind, id) => void showEntity(kind, id);
  codex.onHeavens = () => heavens.toggle(true);
  bindGlobalSearch();
  buildSettings($("settings"), settings, applySettings);
  installTooltips();
  lifeFeedInit();
  installFullscreen(document.getElementById("btn-fullscreen") as HTMLButtonElement | null, settings.fullscreen !== false);
  {
    const mods = new ModsPanel(toast);
    $("settings").addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-tutorial]")) {
        ($("settings") as HTMLDetailsElement).open = false;
        return void begin({ tutorial: true });
      }
      if (!(e.target as HTMLElement).closest("[data-mods]")) return;
      ($("settings") as HTMLDetailsElement).open = false;
      mods.toggle(true);
    });
  }
  applySettings(settings);
  $("seenby").addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("button")) unsee();
  });
  chronicle.onPick = pickChronicle;
  chronicle.onScene = (e) => scene.play(e);
  buildToolbar();
  bindInspector();
  view.onSelect = onSelectTile;
  view.onHover = () => {};
  view.onEnterCity = (tile) => {
    const t = townByTile.get(tile);
    if (t) void enterCity(t.id);
  };
  view.onExitCity = exitCity;
  view.city.onPick = (r) => void showEntity(r.kind, r.id);
  view.city.onToast = (text) => toast(text);
  const tip = $("citytip");
  view.city.onHover = (label) => {
    tip.textContent = label;
    tip.classList.toggle("hidden", !label);
  };
  $("map").addEventListener("pointermove", (e) => {
    tip.style.left = `${(e.clientX + 14) / uiScale}px`;
    tip.style.top = `${(e.clientY + 12) / uiScale}px`;
  });
  $("citybar").addEventListener("click", (ev) => {
    const t = ev.target as HTMLElement;
    if (t.closest(".back-map")) return exitCity();
    const a = t.closest("a.ref") as HTMLElement | null;
    if (a?.dataset.ref) {
      const [kind, id] = a.dataset.ref.split(":");
      void showEntity(kind as Ref["kind"], Number(id));
    }
  });
  sim.onFrame = onFrame;
  sim.onClock = (y, d) => {
    clockDay = d;
    view.live.day = d;
    view.live.year = y;
    if (y === year) $("year").textContent = dateText(y, d);
  };
  if (import.meta.env.DEV) {
    // Test hook for automated screenshots.
    Object.assign(window, {
      __ark: { newWorld, heavens: () => heavens, sagas: () => sagas, enterCity, exitCity, seeAs, unsee, view, getWorld: () => world, select: onSelectTile, sim, setSpeed, showEntity, year: () => year, towns: () => towns, duel: () => duel, scene: () => scene, atlas: () => atlas, ftree: () => ftree, saves: () => saves, music: () => music },
    });
  }
  const fromHash = /seed=(\d+)/.exec(location.hash);
  const code = /[&#]s=([A-Za-z0-9+/]+)/.exec(location.hash);
  const shared = code ? decodeSetup(code[1]) : null;
  const first: Partial<SimSetup> = { ...(shared ?? {}), seed: fromHash ? Number(fromHash[1]) : 1 };
  // a shared link starts straight away; a fresh visit opens the setup screen over the default world
  await newWorld(first);
  if (!fromHash) {
    // the title screen over the world, slowly turning, then the way in (§37.6)
    setSpeed(3);
    const t = await showTitle(settings.reducedMotion);
    const rand = () => Math.floor(Math.random() * 1_000_000);
    if (t === "quick") {
      await begin({ ...first, seed: rand() });
      setSpeed(SPEED_STEPS.day);
      toast("A new world. Pick a power from the bar below and click the map, or just watch.");
    }
    else if (t === "tutorial") void begin({ tutorial: true });
    else if (t === "load") {
      setSpeed(0);
      document.getElementById("saves-btn")?.click();
    } else {
      setSpeed(0);
      void begin(await openSetup($("setup"), first, rand));
    }
  }
}

main();
