// Settings (A7 accessibility basics, §33.7): interface size, colour-blind palettes, reduced motion and
// which kinds of animation play. Saved in the browser between visits.
import { FX_CATEGORIES } from "../render/fx";

export interface Settings {
  ui: number;
  palette: "standard" | "cvd";
  reducedMotion: boolean;
  fx: Record<string, boolean>;
  dayNight: boolean;
  /** event scenes for the greatest moments (A2) */
  scenes: boolean;
  /** music and ambient sound volumes, 0..1 (§31) */
  music: number;
  ambient: number;
  /** enter full screen on the first click (§40.1) */
  fullscreen: boolean;
  /** hover tooltips on buttons and controls (§40.2) */
  tooltips: boolean;
}

const KEY = "arklandia.settings";
const FX_LABELS: Record<string, string> = {
  ambient: "Ambient life (smoke, ships, clouds)", war: "War and sieges", dragons: "Dragons and flights", disasters: "Eruptions and disasters",
  society: "Crowds, successions and strife", knowledge: "Discoveries", faith: "Faith and miracles", sea: "The sea",
};

export function loadSettings(): Settings {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const def: Settings = { ui: 1, palette: "standard", reducedMotion: reduce, fx: Object.fromEntries(FX_CATEGORIES.map((c) => [c, true])), dayNight: true, scenes: true, music: 0.5, ambient: 0.5, fullscreen: true, tooltips: true };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return def;
    const s = JSON.parse(raw) as Partial<Settings>;
    return { ...def, ...s, fx: { ...def.fx, ...(s.fx ?? {}) } };
  } catch {
    return def;
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: settings last for this visit only */
  }
}

/** Build the settings menu into a <details> element; apply() is called on every change. */
export function buildSettings(root: HTMLElement, s: Settings, apply: (s: Settings) => void): void {
  root.innerHTML = `<summary title="Settings">⚙ Settings</summary>
    <div class="menu settings" role="group" aria-label="Settings">
      <label class="set-row">Interface size
        <select name="ui">${[[0.85, "Small"], [1, "Normal"], [1.15, "Large"], [1.3, "Larger"], [1.5, "Largest"]].map(([v, l]) => `<option value="${v}" ${Number(v) === s.ui ? "selected" : ""}>${l}</option>`).join("")}</select>
      </label>
      <label class="set-row" data-tip="Browsers allow full screen only after a click: the first click in the game enters it. F or the ⛶ button toggles it."><input type="checkbox" name="fullscreen" ${s.fullscreen !== false ? "checked" : ""}/> Full screen on start</label>
      <label class="set-row" data-tip="Show a short explanation when the cursor rests on a button"><input type="checkbox" name="tooltips" ${s.tooltips !== false ? "checked" : ""}/> Tooltips</label>
      <label class="set-row"><input type="checkbox" name="cvd" ${s.palette === "cvd" ? "checked" : ""}/> Colour-blind safe map colours</label>
      <label class="set-row"><input type="checkbox" name="reduced" ${s.reducedMotion ? "checked" : ""}/> Reduce motion</label>
      <label class="set-row"><input type="checkbox" name="daynight" ${s.dayNight ? "checked" : ""}/> Day and night in towns</label>
      <label class="set-row"><input type="checkbox" name="scenes" ${s.scenes !== false ? "checked" : ""}/> Scenes for the greatest moments</label>
      <div class="set-head">Sound</div>
      <label class="set-row">Music <input type="range" name="music" min="0" max="1" step="0.05" value="${s.music}" aria-label="Music volume"/></label>
      <label class="set-row">Ambient <input type="range" name="ambient" min="0" max="1" step="0.05" value="${s.ambient}" aria-label="Ambient sound volume"/></label>
      <button type="button" class="set-row set-mods" data-mods>🧩 Mods…</button>
      <button type="button" class="set-row set-mods" data-tutorial>🎓 Start the tutorial</button>
      <div class="set-head">Animations</div>
      ${FX_CATEGORIES.map((c) => `<label class="set-row"><input type="checkbox" name="fx:${c}" ${s.fx[c] !== false ? "checked" : ""}/> ${FX_LABELS[c] ?? c}</label>`).join("")}
    </div>`;
  root.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement & HTMLSelectElement;
    if (t.name === "ui") s.ui = Number(t.value);
    else if (t.name === "cvd") s.palette = t.checked ? "cvd" : "standard";
    else if (t.name === "reduced") s.reducedMotion = t.checked;
    else if (t.name === "fullscreen") s.fullscreen = t.checked;
    else if (t.name === "tooltips") s.tooltips = t.checked;
    else if (t.name === "daynight") s.dayNight = t.checked;
    else if (t.name === "scenes") s.scenes = t.checked;
    else if (t.name === "music") s.music = Number(t.value);
    else if (t.name === "ambient") s.ambient = Number(t.value);
    else if (t.name.startsWith("fx:")) s.fx[t.name.slice(3)] = t.checked;
    saveSettings(s);
    apply(s);
  });
}
