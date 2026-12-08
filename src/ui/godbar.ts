// The god bar (§37.3): the powers as big buttons along the bottom, in categories. Pick a power, then click the map:
// it falls on the nearest town, the realm or faith that holds the place, the nearest volcano or dragon, or the town's
// ruler, and the act plays out on the map. The tool stays in hand until Esc or a right-click; in a Sandbox world you
// can paint with it by dragging.
import barData from "../data/godbar.json";
import type { GodView } from "../sim/view";
import { BY_ID, PARAMS, TIER_NAME, paramOf, type PowerDef } from "./powers";
import type { SimClient } from "./simClient";
import { LIFE_BY_ID, LIFE_CATS, LIFE_POWERS } from "../render/live";

interface Cat { id: string; name: string; icon: string; powers: [string, string][] }
// the world's powers, then the god's hand on the living folk on screen (§41.4)
const CATS: Cat[] = [
  ...(barData.categories as unknown as Cat[]),
  ...LIFE_CATS.map((c) => ({ ...c, powers: LIFE_POWERS.filter((p) => p.cat === c.id).map((p) => [p.id, p.icon] as [string, string]) })),
];
/** a life power dressed as a power, for the buttons */
const LIFE_DEF: Record<string, PowerDef> = Object.fromEntries(LIFE_POWERS.map((p) => [p.id, { id: p.id, name: p.name, domain: "Life", tier: "W", target: "tile", kind: p.kind, visible: true, desc: p.desc } as PowerDef]));
const powerOf = (id: string): PowerDef | undefined => BY_ID[id] ?? LIFE_DEF[id];
const TARGET: Record<string, string> = { character: "a person (the town's ruler or most notable)", house: "the ruling House", settlement: "the nearest town", faction: "the realm there", dragon: "the nearest dragon", volcano: "the nearest volcano", faith: "the faith there", tile: "that place", world: "the whole world" };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export interface GodBarHooks {
  toast: (msg: string) => void;
  setAiming: (on: boolean, brush: boolean) => void;
  undone: () => void;
  focus: (tile: number) => void;
  /** a touch on the living folk near a tile (§41.4); runs on screen, not in the sim */
  life: (power: string, tile: number) => { ok: boolean; msg: string };
}

export class GodBar {
  readonly el: HTMLElement;
  private cat = "";
  armed: { power: string; param?: string; icon: string } | null = null;
  private god: GodView | null = null;
  private chip: HTMLElement;
  private busy = false;
  private lastBrush = -1;

  constructor(private sim: SimClient, private hooks: GodBarHooks) {
    this.el = document.createElement("div");
    this.el.id = "godbar";
    this.el.setAttribute("role", "toolbar");
    this.el.setAttribute("aria-label", "God powers");
    document.body.appendChild(this.el);
    this.chip = document.createElement("div");
    this.chip.id = "aim-chip";
    this.chip.className = "hidden";
    document.body.appendChild(this.chip);
    this.el.addEventListener("click", (e) => this.onClick(e));
    this.el.addEventListener("change", (e) => {
      const s = e.target as HTMLSelectElement;
      if (s.dataset.param && this.armed?.power === s.dataset.param) this.armed.param = s.value;
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.armed) {
        this.disarm();
        e.stopPropagation();
      }
    }, true);
    window.addEventListener("contextmenu", (e) => {
      if (this.armed) {
        e.preventDefault();
        this.disarm();
      }
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.armed) return;
      this.chip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 14}px)`;
    });
    this.render();
  }

  update(g: GodView): void {
    const prev = this.god;
    this.god = g;
    this.el.classList.toggle("hidden", g.ruler === "ruler");
    if (!prev || prev.sandbox !== g.sandbox || prev.forgotten !== g.forgotten) this.renderButtons();
  }

  private affordable(p: PowerDef): boolean {
    const g = this.god;
    if (!g) return false;
    if (g.ruler === "ruler") return false;
    if (g.ruler === "chosen" && p.tier !== "W") return false;
    if (g.sandbox) return true;
    if (p.id === "champion" && g.champions.length >= g.maxChampions) return false;
    return true;
  }

  private render(): void {
    this.el.innerHTML =
      `<div class="gb-flyout hidden" id="gb-flyout"></div>` +
      `<div class="gb-tabs">${CATS.map((c) => `<button class="gb-tab" data-cat="${c.id}" aria-pressed="false" title="${esc(c.name)}"><span class="gb-ico">${c.icon}</span><span class="gb-lbl">${esc(c.name)}</span></button>`).join("")}</div>`;
  }

  private renderButtons(): void {
    const fly = this.el.querySelector("#gb-flyout") as HTMLElement;
    const c = CATS.find((x) => x.id === this.cat);
    for (const b of this.el.querySelectorAll<HTMLElement>(".gb-tab")) b.setAttribute("aria-pressed", String(b.dataset.cat === this.cat));
    fly.classList.toggle("hidden", !c);
    if (!c) return;
    const g = this.god;
    const ap = this.armed ? powerOf(this.armed.power) : undefined;
    const apk = ap && c.powers.some(([id]) => id === ap.id) ? paramOf(ap) : undefined;
    const sel = ap && apk ? `<label class="gb-param">${esc(ap.name)}: <select data-param="${ap.id}">${PARAMS[apk].map(([v, n]) => `<option value="${esc(v)}"${this.armed?.param === v ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>` : "";
    fly.innerHTML = `<div class="gb-head"><b>${c.icon} ${esc(c.name)}</b>${sel}<span class="sub">${g ? (g.sandbox ? "Sandbox · drag to paint" : "Almighty: every power is yours") : ""}</span></div><div class="gb-row">` +
      c.powers.map(([id, icon]) => {
        const p = powerOf(id);
        if (!p) return "";
        const life = LIFE_BY_ID[id];
        const ok = this.affordable(p);
        const on = this.armed?.power === id;
        return `<div class="gb-cell${on ? " on" : ""}"><button class="gb-pw ${p.kind}" data-pw="${id}" data-icon="${icon}" ${ok ? "" : "disabled"} title="${esc(p.name)}: ${esc(p.desc)}\n${life ? `Falls on the living folk within ${life.radius} tiles of where you click${life.secs ? `, and stays ${life.secs} seconds` : ""}. Zoom in to watch.` : `Falls on ${TARGET[p.target] ?? p.target}. ${esc(TIER_NAME[p.tier] ?? "")}.`}">` +
          `<span class="gb-pi">${icon}</span><span class="gb-pn">${esc(p.name)}</span></button>` +
          `</div>`;
      }).join("") + `</div>`;
  }

  private onClick(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    const tab = t.closest<HTMLElement>("[data-cat]");
    if (tab) {
      this.cat = this.cat === tab.dataset.cat ? "" : tab.dataset.cat!;
      if (!this.cat) this.disarm();
      this.renderButtons();
      return;
    }
    const pw = t.closest<HTMLElement>("[data-pw]");
    if (pw) {
      const id = pw.dataset.pw!;
      if (this.armed?.power === id) return this.disarm();
      const p = powerOf(id)!;
      const pk = BY_ID[id] ? paramOf(p) : undefined;
      this.armed = { power: id, param: pk ? PARAMS[pk][0]?.[0] : undefined, icon: pw.dataset.icon ?? "✦" };
      // a power on the whole world needs no aim
      if (p.target === "world") {
        void this.castAt(0);
        this.disarm();
        return;
      }
      const lp = LIFE_BY_ID[id];
      const brush = !!this.god?.sandbox && (p.target === "tile" || p.target === "settlement") && !(lp && (lp.spawn || lp.kill));
      this.hooks.setAiming(true, brush);
      this.chip.innerHTML = `${this.armed.icon} <b>${esc(p.name)}</b> <span>click ${esc(TARGET[p.target] ?? "the map")}${brush ? " · drag to paint" : ""} · Esc to stop</span>`;
      this.chip.classList.remove("hidden");
      this.renderButtons();
    }
  }

  disarm(): void {
    if (!this.armed) return;
    this.armed = null;
    this.lastBrush = -1;
    this.hooks.setAiming(false, false);
    this.chip.classList.add("hidden");
    this.renderButtons();
  }

  /** a click (or a brush stroke) on the map while a power is in hand */
  async castAt(tile: number, brush = false): Promise<void> {
    const a = this.armed;
    if (!a || tile < 0 || this.busy) return;
    if (brush && tile === this.lastBrush) return;
    this.lastBrush = tile;
    const life = LIFE_BY_ID[a.power];
    if (life) {
      const r = this.hooks.life(a.power, tile);
      if ((!brush || !r.ok) && r.msg) this.hooks.toast(r.msg);
      return;
    }
    this.busy = true;
    try {
      const r = await this.sim.castAt(a.power, tile, a.param);
      if (!brush || !r.ok) this.hooks.toast(r.ok ? r.msg : `${BY_ID[a.power]?.name ?? "That"}: ${r.msg}`);
      const p = BY_ID[a.power];
      // a costly act is one at a time; keep the tool in hand only if it can be afforded again
      if (r.ok && p && !this.affordable(p)) this.disarm();
    } finally {
      this.busy = false;
    }
  }
}
