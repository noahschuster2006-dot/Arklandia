// Arklandia entry point: M1 (world generation and map).
import { type Layers, MapView } from "./render/mapView";
import type { MapMode } from "./render/palette";
import { generateWorld } from "./sim/worldgen";
import type { World } from "./sim/types";
import { renderInspector, tileFlightChains } from "./ui/inspector";
import { renderLegend } from "./ui/legend";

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
  ["rivers", "Rivers"],
  ["volcanoes", "Volcanoes"],
  ["flights", "Flights"],
  ["labels", "Labels"],
  ["grid", "Hexes"],
];

const view = new MapView();
let world: World;
let mode: MapMode = "biome";
let flightsByTile = new Map<number, number[]>();
let selected = -1;

function setLoading(on: boolean, text = "Shaping the world…") {
  $("loading-text").textContent = text;
  $("loading").classList.toggle("done", !on);
}

/** Let the browser paint the loading overlay before heavy work. */
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

async function newWorld(seed: number) {
  setLoading(true);
  await nextFrame();
  world = generateWorld({ seed });
  flightsByTile = tileFlightChains(world);
  view.setWorld(world);
  view.setMode(mode);
  selected = -1;
  view.highlightFlight(-1);
  renderInspector($("inspector"), world, -1, flightsByTile, (id) => view.chainColorCss(id));
  renderLegend($("legend"), mode, world);
  renderStatus();
  ($("seed") as HTMLInputElement).value = String(seed);
  history.replaceState(null, "", `#seed=${seed}`);
  setLoading(false);
}

function renderStatus() {
  const active = world.volcanoes.filter((v) => v.state === "ACTIVE").length;
  const nextFlight = Math.min(...world.chains.map((c) => c.flight.nextYear));
  $("status").innerHTML =
    `<span><b>${world.continents.length}</b> continents</span>` +
    `<span><b>${world.volcanoes.length}</b> volcanoes (${active} active)</span>` +
    `<span><b>${world.chains.length}</b> volcanic ridges</span>` +
    `<span>first Burning Flight: <b>Year ${nextFlight}</b></span>` +
    `<span class="hint">Drag to pan · scroll to zoom · click a tile to inspect</span>`;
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
  const seedInput = $("seed") as HTMLInputElement;
  $("regen").onclick = () => newWorld(parseSeed(seedInput.value));
  seedInput.onkeydown = (e) => {
    if (e.key === "Enter") newWorld(parseSeed(seedInput.value));
  };
  $("random").onclick = () => newWorld(Math.floor(Math.random() * 1_000_000)); // UI only; the sim stays seeded
}

function parseSeed(s: string): number {
  const n = Number(s.trim());
  if (Number.isFinite(n) && s.trim() !== "") return Math.abs(Math.floor(n));
  let h = 0;
  for (const ch of s) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return h % 1_000_000_000;
}

function select(tile: number) {
  selected = tile;
  const vid = tile >= 0 ? world.tiles.volcano[tile] : -1;
  view.highlightFlight(vid >= 0 ? world.volcanoes[vid].chainId : -1);
  renderInspector($("inspector"), world, tile, flightsByTile, (id) => view.chainColorCss(id));
  const close = $("inspector").querySelector(".close") as HTMLButtonElement | null;
  if (close) close.onclick = () => {
    view.selectTile(-1);
    select(-1);
  };
}

async function main() {
  await view.init($("map"));
  buildToolbar();
  view.onSelect = select;
  view.onHover = () => {};
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && selected >= 0) {
      view.selectTile(-1);
      select(-1);
    }
  });
  if (import.meta.env.DEV) {
    // Test hook for automated screenshots.
    Object.assign(window, { __ark: { view, getWorld: () => world, select } });
  }
  const fromHash = /seed=(\d+)/.exec(location.hash);
  await newWorld(fromHash ? Number(fromHash[1]) : 1);
}

main();
