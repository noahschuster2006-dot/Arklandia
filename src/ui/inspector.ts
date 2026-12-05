// Tile inspector panel (§14.2). Shows physical geography now; people, factions and dragons later.
import { BIOME_NAMES, SPECIES_BY_CLIMATE } from "../render/palette";
import { Biome, OceanDepth, RESOURCE_LIST, Resource, type World } from "../sim/types";

const RESOURCE_NAMES: Record<number, string> = {
  [Resource.TIMBER]: "Timber",
  [Resource.ARABLE]: "Arable land",
  [Resource.PASTURE]: "Pasture",
  [Resource.FISH]: "Fish",
  [Resource.COPPER_TIN]: "Copper & tin",
  [Resource.IRON]: "Iron ore",
  [Resource.COAL]: "Coal",
  [Resource.SULFUR]: "Sulfur",
  [Resource.GOLD_MITHRIL]: "Gold & mithril",
  [Resource.OBSIDIAN]: "Obsidian",
  [Resource.CLAY]: "Clay",
};
const DEPTH_NAMES = ["", "Shallow sea", "Open ocean", "Abyssal ocean"];
const STATE_NOTE: Record<string, string> = {
  ACTIVE: "Hot enough to hatch eggs.",
  DORMANT: "Cooling. Dragons slowly abandon dormant lairs.",
  EXTINCT: "Cold. No dragons can breed here until it wakes.",
  ERUPTING: "Erupting!",
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const row = (k: string, v: string) => `<div class="row"><span class="k">${k}</span><span class="v">${v}</span></div>`;
const bar = (v: number, color: string) =>
  `<div class="bar"><span style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%;background:${color}"></span></div>`;

/** Physical-unit readouts so numbers mean something to players. */
export const units = {
  metres: (e: number) => `${Math.round(((e - 0.35) / 0.65) * 6200).toLocaleString()} m`,
  celsius: (t: number) => `${Math.round(t * 46 - 18)} °C`,
  rain: (r: number) => `${Math.round(r * 2400).toLocaleString()} mm/yr`,
};

export function tileFlightChains(world: World): Map<number, number[]> {
  const map = new Map<number, number[]>();
  for (const c of world.chains) {
    for (const t of c.flight.tiles) {
      if (!map.has(t)) map.set(t, []);
      map.get(t)!.push(c.id);
    }
  }
  return map;
}

export function renderInspector(
  el: HTMLElement,
  world: World,
  tile: number,
  flightsByTile: Map<number, number[]>,
  chainColor: (id: number) => string,
): void {
  if (tile < 0) {
    el.classList.add("hidden");
    return;
  }
  el.classList.remove("hidden");
  const t = world.tiles;
  const g = world.grid;
  const land = t.land[tile] === 1;
  const cont = t.continent[tile];
  const where = cont >= 0 ? world.continents[cont].name : land ? "Outlying isles" : "Open sea";
  let html = `<button class="close" aria-label="Close">×</button>`;
  html += `<h2>${land ? BIOME_NAMES[t.biome[tile]] : DEPTH_NAMES[t.oceanDepth[tile]]}</h2>`;
  html += `<div class="sub">${esc(where)} · ${g.col(tile)}, ${g.row(tile)}</div>`;

  if (land) {
    html += row("Elevation", units.metres(t.elevation[tile]));
    html += row("Temperature", units.celsius(t.temperature[tile]));
    html += bar(t.temperature[tile], "#f4a582");
    html += row("Rainfall", units.rain(t.rainfall[tile]));
    html += bar(t.rainfall[tile], "#80cdc1");
    html += row("Fertility", `${t.fertility[tile].toFixed(2)} / 2`);
    html += bar(t.fertility[tile] / 2, "#a7b56b");
    if (t.riverFlow[tile] > 0) html += row("River", `flow ${t.riverFlow[tile].toFixed(1)}`);
    if (t.underground[tile] > 0) html += row("Underground", `${t.underground[tile]} layer${t.underground[tile] > 1 ? "s" : ""} for holds`);
  } else {
    html += row("Temperature", units.celsius(t.temperature[tile]));
    html += row("Seaworm density", `${Math.round(t.seaworm[tile] * 100)}%`);
    html += bar(t.seaworm[tile], "#5b8fd6");
    if (t.oceanDepth[tile] !== OceanDepth.SHALLOW) {
      html += `<div class="note">Ships crossing here risk the Seaworms. Coasts are safe.</div>`;
    }
  }

  const res = RESOURCE_LIST.filter((r) => t.resources[tile] & r);
  if (res.length) {
    html += `<h3>Resources</h3><div class="chips">${res.map((r) => `<span class="chip">${RESOURCE_NAMES[r]}</span>`).join("")}</div>`;
  }

  const vid = t.volcano[tile];
  if (vid >= 0) {
    const v = world.volcanoes[vid];
    const sp = SPECIES_BY_CLIMATE.get(v.climate)!;
    const chain = world.chains[v.chainId];
    html += `<h3>${t.biome[tile] === Biome.VOLCANIC_CALDERA ? "Volcano" : "Slopes of"}</h3>`;
    html += `<div class="volcano-name">${esc(v.name)}</div>`;
    html += row("State", v.state.charAt(0) + v.state.slice(1).toLowerCase());
    html += row("Heat", `${Math.round(v.heat * 100)}%`);
    html += bar(v.heat, "#ff7a2a");
    html += row("Lair size", `${v.sizeTier} adult dragon${v.sizeTier > 1 ? "s" : ""} max`);
    html += row("Dragon kin", `<span class="swatch" style="background:${sp.color}"></span>${sp.name}`);
    html += row("Ridge", chain.volcanoes.length > 1 ? `${chain.volcanoes.length} volcanoes fly together` : "Lone volcano");
    html += row("Burning Flight", `every ${chain.flight.period} years`);
    html += row("Next flight", `Year ${chain.flight.nextYear}`);
    html += `<div class="note">${STATE_NOTE[v.state]} The flight path is highlighted on the map.</div>`;
  }

  const flights = flightsByTile.get(tile);
  if (flights?.length && vid < 0) {
    html += `<h3>Under Burning Flights</h3>`;
    for (const cid of flights) {
      const c = world.chains[cid];
      const lead = world.volcanoes[c.volcanoes[0]];
      html += row(
        `<span class="swatch" style="background:${chainColor(cid)}"></span>${esc(lead.name)}`,
        `every ${c.flight.period} yrs · next Y${c.flight.nextYear}`,
      );
    }
  }
  el.innerHTML = html;
}
