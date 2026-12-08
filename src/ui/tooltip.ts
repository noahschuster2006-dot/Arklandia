// Hover tooltips (§40.2): every button, chip and control explains itself when the cursor rests on it.
// One shared bubble follows the pointer. Text comes from, in order: data-tip, title (moved to data-tip so the
// browser's own slow tooltip does not double it), aria-label, or the TIPS table by id / data attribute for controls
// whose label is only an icon. Keyboard focus shows the same bubble, so it also serves keyboard players.

/** explanations for controls drawn by code that gives them no title (keyed by id, then by data-* value) */
if (typeof window !== "undefined") (window as unknown as { __tips: () => [Record<string, string>, Record<string, string>] }).__tips = () => [TIPS, TEXT_TIPS];
export const TIPS: Record<string, string> = {
  // the top bar and time controls
  play: "Play or pause the passage of years (Space)",
  pause: "Pause history (Space)",
  speed: "How many years pass each second",
  "btn-fullscreen": "Fill the whole screen with the world (F). Press again or Esc to leave",
  "su-go": "Generate this world and begin its history",
  "su-tut": "A guided first 500 years on a fixed world, explaining each step",
  "su-rand": "Roll a new random seed: a different world",
  "su-wadd": "Add this bet to your Wager: what you think history will do",
  // settings, by input name
  ui: "Make all panels and text smaller or larger",
  cvd: "Use map colours that people with colour-blindness can tell apart",
  reduced: "Calm the animations: fewer flashes, slower movement",
  daynight: "Let towns pass through day and night as you watch them",
  scenes: "Show a short illustrated scene when something momentous happens",
  music: "Music volume",
  ambient: "Volume of wind, sea, crowds and other ambient sound",
  mods: "Load, enable or disable mods: new peoples, dragons and rules from data files",
  tutorial: "Start the guided tutorial on a fixed world",
  "fx:ambient": "Smoke from chimneys, ships at sea, drifting clouds",
  "fx:war": "Armies marching, sieges and battles drawn on the map",
  "fx:dragons": "Dragons in flight, raids and Burning Flights",
  "fx:disasters": "Eruptions, floods, plagues and other disasters",
  "fx:society": "Crowds, coronations, successions and unrest",
  "fx:knowledge": "A flourish when a people discovers something new",
  "fx:faith": "Miracles, pilgrimages and holy fire",
  "fx:sea": "Waves, Seaworms and ships",
};

/** explanations by a control's visible text (map modes, layers, tints, title-screen buttons) */
export const TEXT_TIPS: Record<string, string> = {
  Biomes: "Map mode: colour the land by biome (forest, desert, tundra…)",
  Relief: "Map mode: show the height of the land, mountains to sea floor",
  Climate: "Map mode: colour the land by temperature",
  Rainfall: "Map mode: colour the land by how much rain falls",
  Continents: "Map mode: colour each continent and island apart",
  Dragons: "Map mode: where dragons nest, roam and raid",
  "Layers ▾": "Choose what is drawn over the map: realms, towns, rivers, labels…",
  Realms: "Show or hide the borders and colours of realms",
  Towns: "Show or hide towns and cities",
  Ruins: "Show or hide the ruins of fallen towns",
  Rivers: "Show or hide rivers",
  Volcanoes: "Show or hide volcanoes",
  Flights: "Show or hide dragon flight paths",
  Labels: "Show or hide place names",
  Hexes: "Show or hide the hex grid",
  Realm: "Colour realms by their own colours",
  Faith: "Colour realms by the faith they follow",
  People: "Colour realms by the people who rule them",
  Era: "Colour realms by how far their knowledge has come",
  "New world": "Open the setup screen to make a new world your way",
  "Quick start": "Jump straight into a random world and start playing",
  "Learn to play": "A guided first 500 years on a fixed world",
  "Load a save": "Continue a world you saved earlier",
  "⚙ Settings": "Interface size, colours, sound, full screen and tooltips",
};

let bubble: HTMLDivElement | null = null;
let current: HTMLElement | null = null;
let timer = 0;
let enabled = true;

/** Turn tooltips on or off (a setting). */
export function setTooltips(on: boolean): void {
  enabled = on;
  if (!on) hide();
}

function tipFor(el: HTMLElement): string {
  if (el.title) {
    el.dataset.tip = el.title;
    el.removeAttribute("title");
  }
  if (el.dataset.tip) return el.dataset.tip;
  if (el.id && TIPS[el.id]) return TIPS[el.id];
  const name = el.getAttribute("name");
  if (name && TIPS[name]) return TIPS[name];
  const text = (el.textContent ?? "").trim();
  if (text && TEXT_TIPS[text]) return TEXT_TIPS[text];
  for (const [k, v] of Object.entries(el.dataset)) if ((v && TIPS[v]) || TIPS[k]) return TIPS[v ?? ""] ?? TIPS[k];
  const aria = el.getAttribute("aria-label");
  if (aria) return aria;
  return "";
}

function target(e: Event): HTMLElement | null {
  let el = e.target as HTMLElement | null;
  while (el && el !== document.body) {
    if (el instanceof HTMLElement && (el.dataset.tip || el.title || (el.id && TIPS[el.id]) || (el.matches("button, [role=button], select, input, a.ref, summary, label.set-row") && tipFor(el)))) return el;
    el = el.parentElement;
  }
  return null;
}

function place(x: number, y: number): void {
  if (!bubble) return;
  const r = bubble.getBoundingClientRect();
  const W = window.innerWidth, H = window.innerHeight;
  let left = x + 14, top = y + 18;
  if (left + r.width > W - 6) left = Math.max(6, x - r.width - 10);
  if (top + r.height > H - 6) top = Math.max(6, y - r.height - 12);
  bubble.style.left = `${left}px`;
  bubble.style.top = `${top}px`;
}

function show(el: HTMLElement, x: number, y: number): void {
  const text = tipFor(el);
  if (!text || !enabled) return hide();
  bubble ??= Object.assign(document.createElement("div"), { className: "tooltip", role: "tooltip", id: "tooltip" });
  if (!bubble.isConnected) document.body.appendChild(bubble);
  bubble.textContent = text;
  bubble.classList.add("show");
  el.setAttribute("aria-describedby", "tooltip");
  place(x, y);
}

function hide(): void {
  clearTimeout(timer);
  bubble?.classList.remove("show");
  current?.removeAttribute("aria-describedby");
  current = null;
}

/** Install the shared tooltip once, for the whole page. */
export function installTooltips(): void {
  document.addEventListener("pointerover", (e) => {
    if ((e as PointerEvent).pointerType === "touch") return;
    const el = target(e);
    if (el === current) return;
    hide();
    if (!el) return;
    current = el;
    const { clientX: x, clientY: y } = e as PointerEvent;
    timer = window.setTimeout(() => current === el && show(el, x, y), 350);
  });
  document.addEventListener("pointermove", (e) => {
    if (current && bubble?.classList.contains("show")) place(e.clientX, e.clientY);
  });
  document.addEventListener("pointerdown", hide, true);
  document.addEventListener("keydown", (e) => e.key === "Escape" && hide());
  document.addEventListener("focusin", (e) => {
    const el = target(e);
    if (!el || !(el as HTMLElement).matches(":focus-visible")) return;
    current = el;
    const r = el.getBoundingClientRect();
    show(el, r.left, r.bottom - 10);
  });
  document.addEventListener("focusout", hide);
}
