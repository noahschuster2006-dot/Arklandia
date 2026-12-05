// Map legend per mode.
import {
  BIOME_COLORS,
  BIOME_NAMES,
  CATEGORICAL,
  DRAGON_SPECIES,
  type MapMode,
  RAIN_STOPS,
  RELIEF_STOPS,
  TEMP_STOPS,
} from "../render/palette";
import type { World } from "../sim/types";

const css = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const gradient = (stops: [number, string][]) =>
  `linear-gradient(90deg, ${stops.map(([p, c]) => `${c} ${p * 100}%`).join(", ")})`;
const item = (color: string, label: string) => `<div><span class="swatch" style="background:${color}"></span>${label}</div>`;

export function renderLegend(el: HTMLElement, mode: MapMode, world: World): void {
  let html = "";
  switch (mode) {
    case "biome":
      html = `<div class="title">Biomes</div><div class="items">${BIOME_NAMES.slice(1)
        .map((n, i) => item(css(BIOME_COLORS[i + 1]), n))
        .join("")}</div>`;
      break;
    case "relief":
      html = `<div class="title">Elevation</div><div class="gradient" style="background:${gradient(RELIEF_STOPS)}"></div><div class="ends"><span>Sea level</span><span>6,200 m</span></div>`;
      break;
    case "temperature":
      html = `<div class="title">Mean temperature</div><div class="gradient" style="background:${gradient(TEMP_STOPS)}"></div><div class="ends"><span>−18 °C</span><span>28 °C</span></div>`;
      break;
    case "rainfall":
      html = `<div class="title">Rainfall</div><div class="gradient" style="background:${gradient(RAIN_STOPS)}"></div><div class="ends"><span>Arid</span><span>2,400 mm/yr</span></div>`;
      break;
    case "continents":
      html = `<div class="title">Continents</div><div class="items">${world.continents
        .map((c) => item(CATEGORICAL[c.id % CATEGORICAL.length], c.name))
        .join("")}${item("#9AA0A6", "Isles")}</div>`;
      break;
    case "dragons": {
      const counts = new Map<string, number>();
      for (const v of world.volcanoes) if (v.state !== "EXTINCT") counts.set(v.climate, (counts.get(v.climate) ?? 0) + 1);
      html = `<div class="title">Dragon territories by species</div><div class="items" style="grid-template-columns:1fr">${DRAGON_SPECIES.map(
        (s) => item(s.color, `${s.name} <span style="color:var(--muted)">· ${counts.get(s.climate) ?? 0} lairs</span>`),
      ).join("")}</div>`;
      break;
    }
  }
  el.innerHTML = html;
}
