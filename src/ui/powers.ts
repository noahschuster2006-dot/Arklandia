// The Divine Ledger and the Powers menu (§2.5): the god's one-click acts on whatever the inspector shows,
// the whole catalogue by domain in the top bar with a Favor meter, tile targeting for acts on a place,
// hotkeys on the open character, Undo within the year, and the Glimpse of fifty years ahead.
import powerData from "../data/powers.json";
import creatureData from "../data/creatures.json";
import magicData from "../data/magic.json";
import speciesData from "../data/species.json";
import type { ChronicleEntry } from "../sim/state";
import type { GodView } from "../sim/view";
import { esc } from "./entityInspector";
import type { SimClient } from "./simClient";

export interface PowerDef {
  id: string;
  name: string;
  domain: string;
  tier: string;
  target: string;
  param?: string;
  kind: string;
  visible: boolean;
  hotkey?: string;
  desc: string;
}
export const POWERS = powerData.powers as PowerDef[];
export const BY_ID: Record<string, PowerDef> = Object.fromEntries(POWERS.map((p) => [p.id, p]));
export const TIERS = powerData.tiers as Record<string, { name: string; cost: number }>;
export const cost = (p: PowerDef) => TIERS[p.tier]?.cost ?? 0;
/** the Ledger's first row for each kind of target: the acts a god reaches for most */
const LEDGER: Record<string, string[]> = {
  character: ["champion", "prophet", "bless", "curse", "heal", "smite", "inspire", "dream"],
  settlement: ["harvest", "answer_prayer", "spare", "omen", "blight", "plague"],
  faction: ["golden_age", "bless_army", "spark", "unite", "discord", "panic"],
};

const TRAITS: [string, string][] = [["COURAGE", "Courage"], ["CUNNING", "Cunning"], ["ANIMAL", "Animal affinity"], ["CURIOSITY", "Curiosity"], ["AMBITION", "Ambition"], ["LEADERSHIP", "Leadership"], ["PIETY", "Piety"], ["EMPATHY", "Empathy"]];
/** the choices offered for each kind of parameter */
export const PARAMS: Record<string, [string, string][]> = {
  trait: TRAITS.flatMap(([id, n]) => [[`${id}:+`, `more ${n.toLowerCase()}`], [`${id}:-`, `less ${n.toLowerCase()}`]] as [string, string][]),
  element: (magicData.elements as { id: string; name: string }[]).map((e) => [e.id, e.name]),
  species: (speciesData.species as { id: string; name: string }[]).map((s) => [s.id, s.name]),
  sign: [["+", "warmer"], ["-", "colder"]],
  omen: [["comet", "a comet"], ["eclipse", "an eclipse"], ["blood", "a blood moon"], ["beasts", "beasts behaving strangely"]],
  role: [["", "anyone"], ["smith", "a smith"], ["scholar", "a scholar"], ["general", "a general"], ["priest", "a priest"], ["merchant", "a merchant"], ["explorer", "an explorer"]],
  creature: [["", "one that fits the land"], ...(creatureData.archetypes as { id: string; name: string }[]).map((a) => [a.id, a.name] as [string, string])],
  quest: [["", "no task"], ...(powerData.quests as { id: string; name: string }[]).map((q) => [q.id, q.name] as [string, string])],
};
/** the champion's optional task is chosen like a parameter */
export const paramOf = (p: PowerDef) => (p.id === "champion" ? "quest" : p.param);

export interface PowersHooks {
  toast: (text: string) => void;
  /** re-read whatever the inspector shows (after an act changed it) */
  refresh: () => void;
  /** the current open target, for hotkeys */
  current: () => { kind: string; id: number } | null;
  focusTile: (tile: number) => void;
  pickChar: (id: number) => void;
  /** drop chronicle entries an Undo took back */
  undone: (lastId: number) => void;
  /** follow a character on the map (free, §2.3 Sight); returns whether now watching */
  watch: (id: number) => boolean;
  watching: () => number;
}

export class PowersUI {
  god: GodView | null = null;
  /** a power waiting for the player to click a place on the map */
  pending: { power: string; param?: string } | null = null;
  private undoCount = 0;
  private menu: HTMLDetailsElement;
  private glimpseEl: HTMLElement;

  constructor(private sim: SimClient, private hooks: PowersHooks) {
    this.menu = document.createElement("details");
    this.menu.className = "group dropdown";
    this.menu.id = "powers";
    this.menu.innerHTML = `<summary title="Your powers as God (§2)"><span class="star">✦</span> <span class="favor">0</span></summary><div class="menu powers-menu"></div>`;
    document.getElementById("layers-menu")!.after(this.menu);
    this.menu.addEventListener("toggle", () => this.menu.open && this.renderMenu());
    this.menu.addEventListener("click", (e) => this.onClick(e));
    this.glimpseEl = document.createElement("div");
    this.glimpseEl.id = "glimpse";
    this.glimpseEl.className = "panel hidden";
    document.body.appendChild(this.glimpseEl);
    this.glimpseEl.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      if (t.closest(".close")) this.glimpseEl.classList.add("hidden");
    });
    window.addEventListener("keydown", (e) => this.onKey(e));
  }

  reset(): void {
    this.undoCount = 0;
    this.pending = null;
    document.body.classList.remove("targeting");
    this.glimpseEl.classList.add("hidden");
  }

  update(g: GodView): void {
    const prev = this.god?.favor ?? -1;
    this.god = g;
    const fav = this.menu.querySelector(".favor")!;
    fav.textContent = g.sandbox ? "∞" : String(g.favor);
    this.menu.classList.toggle("forgotten", g.forgotten);
    // Faction Mode (§2.6): a ruler is no god; a Chosen People still hear the Whispers
    this.menu.classList.toggle("hidden", g.ruler === "ruler");
    if (prev >= 0 && g.favor > prev) {
      // the meter pulses as belief pays in
      fav.classList.remove("pulse");
      void (fav as HTMLElement).offsetWidth;
      fav.classList.add("pulse");
    }
    if (this.menu.open && Math.floor(prev / 5) !== Math.floor(g.favor / 5)) this.renderMenu();
    // keep the Ledger's buttons honest about what can be afforded
    for (const b of document.querySelectorAll<HTMLButtonElement>("#inspector button[data-power]")) {
      const p = BY_ID[b.dataset.power!];
      if (p) b.disabled = !this.affordable(p);
    }
  }

  private affordable(p: PowerDef): boolean {
    const g = this.god;
    if (!g) return false;
    if (g.ruler === "ruler") return false;
    if (g.ruler === "chosen" && p.tier !== "W") return false;
    if (g.sandbox) return true;
    if (g.forgotten && p.tier !== "W") return false;
    if (p.id === "champion" && g.champions.length >= g.maxChampions) return false;
    return g.favor >= cost(p);
  }

  private button(p: PowerDef, target: number, withParam = true): string {
    const pk = paramOf(p);
    const sel = withParam && pk ? `<select data-param-for="${p.id}" title="Choose">${PARAMS[pk].map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join("")}</select>` : "";
    const hk = p.hotkey ? ` (${p.hotkey.toUpperCase()})` : "";
    return `<span class="pw-wrap"><button class="pw ${p.kind}" data-power="${p.id}" data-target="${target}" ${this.affordable(p) ? "" : "disabled"} title="${esc(p.desc)} · ${cost(p)} Favor${p.visible ? "" : " · unseen"}${hk}">${esc(p.name)}<span class="cost">${cost(p)}</span></button>${sel}</span>`;
  }

  /** The Divine Ledger card appended to an inspector (§2.5). */
  ledger(kind: string, id: number): string {
    const ruler = this.god?.ruler;
    const list = POWERS.filter((p) => p.target === kind && (!ruler || (ruler === "chosen" && p.tier === "W")));
    if (!list.length || !this.god) return "";
    const main = LEDGER[kind] ? LEDGER[kind].map((x) => BY_ID[x]).filter(Boolean) : list.slice(0, 6);
    const rest = list.filter((p) => !main.includes(p));
    const g = this.god;
    return `<div class="ledger" data-ledger="${kind}">` +
      `<div class="ledger-head"><span>✦ Divine Ledger</span><span class="sub">${g.sandbox ? "Sandbox: no cost" : `${g.favor} Favor`}${this.undoCount ? ` · <button class="undo" title="Undo your last act this year">Undo</button>` : ""}</span></div>` +
      `<div class="pw-row">${main.map((p) => this.button(p, id)).join("")}` +
      (kind === "character" ? `<button class="pw watch${this.hooks.watching() === id ? " on" : ""}" data-watch="${id}" title="Follow them on the map (F) · free">${this.hooks.watching() === id ? "Watching" : "Watch"}</button>` : "") +
      `</div>` +
      (rest.length ? `<details class="more"><summary data-tip="The rest of this domain's powers">More powers…</summary><div class="pw-row">${rest.map((p) => this.button(p, id)).join("")}</div></details>` : "") +
      `</div>`;
  }

  /** Clicks on Ledger buttons inside the inspector. Returns true if handled. */
  handleInspectorClick(ev: MouseEvent): boolean {
    const t = ev.target as HTMLElement;
    if (t.closest(".ledger .undo")) {
      void this.undo();
      return true;
    }
    const w = t.closest("button[data-watch]") as HTMLButtonElement | null;
    if (w) {
      const on = this.hooks.watch(Number(w.dataset.watch));
      w.classList.toggle("on", on);
      w.textContent = on ? "Watching" : "Watch";
      return true;
    }
    const b = t.closest("button[data-power]") as HTMLButtonElement | null;
    if (!b) return !!t.closest(".ledger");
    const sel = b.parentElement?.querySelector("select") as HTMLSelectElement | null;
    void this.cast(b.dataset.power!, Number(b.dataset.target), sel?.value || undefined, b);
    return true;
  }

  async cast(power: string, target: number, param?: string, from?: HTMLElement): Promise<void> {
    const res = await this.sim.cast(power, target, param);
    this.undoCount = res.undo;
    this.hooks.toast(res.ok ? `✦ ${res.msg}` : res.msg);
    if (from && res.ok) {
      from.classList.add("cast");
      setTimeout(() => from.classList.remove("cast"), 700);
    }
    if (res.ok) this.hooks.refresh();
  }

  async undo(): Promise<void> {
    const res = await this.sim.undo();
    this.undoCount = res.undo;
    if (res.ok && res.lastId !== undefined) this.hooks.undone(res.lastId);
    this.hooks.toast(res.msg);
    this.hooks.refresh();
    if (this.menu.open) this.renderMenu();
  }

  async glimpse(): Promise<void> {
    const res = await this.sim.glimpse();
    if (!res.ok) return this.hooks.toast(res.msg);
    this.showGlimpse(res.events);
  }

  private showGlimpse(events: ChronicleEntry[]): void {
    this.glimpseEl.innerHTML = `<button class="close" title="Close">✕</button><div class="kicker">Glimpse</div><h2>Fifty years ahead</h2>` +
      `<div class="sub">What would come to pass if you did nothing more. The future is not fixed: any act can change it.</div>` +
      (events.length
        ? `<ul class="events">${events.map((e) => `<li class="imp${e.imp}"><span class="yr">Y${e.year}</span> ${esc(e.text)}</li>`).join("")}</ul>`
        : `<div class="note">A quiet half-century: nothing great would happen.</div>`);
    this.glimpseEl.classList.remove("hidden");
  }

  /** Start tile targeting: the next click on the map receives the act. */
  target(power: string, param?: string): void {
    this.pending = { power, param };
    document.body.classList.add("targeting");
    this.menu.open = false;
    this.hooks.toast(`Choose a place for ${BY_ID[power]?.name ?? power}: click the map (Esc to cancel).`);
  }
  cancelTarget(): boolean {
    if (!this.pending) return false;
    this.pending = null;
    document.body.classList.remove("targeting");
    return true;
  }
  /** Called by the map's tile click while targeting. */
  async castAtTile(tile: number): Promise<void> {
    const p = this.pending;
    this.cancelTarget();
    if (p) await this.cast(p.power, tile, p.param);
  }

  private renderMenu(): void {
    const g = this.god;
    const host = this.menu.querySelector(".powers-menu") as HTMLElement;
    if (!g) return;
    const maxF = Math.max(400, g.favor);
    const domains = [...new Set(POWERS.map((p) => p.domain))];
    const targetName: Record<string, string> = { character: "a person", house: "a House", settlement: "a town", faction: "a realm", dragon: "a dragon", volcano: "a volcano", faith: "a faith", tile: "a place", world: "the world", god: "a god", moment: "a waiting Moment" };
    host.innerHTML =
      `<div class="favor-box"><div class="favor-line"><b>${g.sandbox ? "Sandbox" : `${g.favor} Favor`}</b><span class="sub">+${g.income.toFixed(1)} a year</span></div>` +
      (g.sandbox ? "" : `<div class="meter"><div style="width:${Math.min(100, (g.favor / maxF) * 100)}%"></div>${Object.entries(TIERS).map(([, t]) => `<i style="left:${(t.cost / maxF) * 100}%" title="${esc(t.name)}: ${t.cost}"></i>`).join("")}</div>`) +
      `<div class="sub">${g.forgotten ? "No one remembers you. Only Whispers remain until someone believes again." : g.believers ? `${g.believers.toLocaleString()} believe in you${g.cult ? `; your own faith is ${esc(g.cult)}` : ""}.` : "No one yet knows you exist. Act where mortals can see, and they will come to believe."}</div>` +
      (g.faiths.length ? `<ul class="beliefs">${g.faiths.map((f) => `<li><span>${esc(f.name)}</span><span class="sub">${esc(f.view)}</span></li>`).join("")}</ul>` : "") +
      `</div>` +
      `<div class="pw-tools"><button data-act="glimpse" ${this.affordable(BY_ID.glimpse) ? "" : "disabled"} title="${esc(BY_ID.glimpse.desc)}">Glimpse ahead (${cost(BY_ID.glimpse)})</button><button data-act="undo" ${this.undoCount ? "" : "disabled"} title="Undo your last act, within the same year">Undo</button></div>` +
      `<div class="champs"><b>Champions</b> <span class="sub">${g.champions.length}/${g.maxChampions}</span>` +
      (g.champions.length ? `<ul>${g.champions.map((c) => `<li><a class="ref" data-champ="${c.id}" data-tile="${c.tile}">${esc(c.name)}</a>${c.quest ? ` <span class="sub">· ${esc(c.quest)}</span>` : ""}</li>`).join("")}</ul>` : `<div class="sub">Choose a person and give them your sign (C).</div>`) +
      `</div>` +
      domains.map((d) => {
        const list = POWERS.filter((p) => p.domain === d);
        return `<details class="domain"><summary data-tip="${esc(`Show or hide the ${list.length} powers over ${d.toLowerCase()}`)}">${esc(d)} <span class="sub">${list.length}</span></summary><ul class="pw-list">${list.map((p) => {
          const direct = p.target === "world" || p.target === "tile";
          return `<li><div><b class="${p.kind}">${esc(p.name)}</b> <span class="sub">${cost(p)} · on ${targetName[p.target] ?? p.target}${p.visible ? "" : " · unseen"}</span><div class="sub">${esc(p.desc)}</div></div>` +
            (direct ? `<span class="pw-wrap">${paramOf(p) ? `<select data-param-for="${p.id}" data-tip="${esc(`Choose how ${p.name} is cast`)}">${PARAMS[paramOf(p)!].map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join("")}</select>` : ""}<button data-menu-power="${p.id}" ${this.affordable(p) ? "" : "disabled"} data-tip="${esc(`${p.target === "tile" ? "Aim" : "Cast"} ${p.name} (${cost(p)} favour): ${p.desc}`)}">${p.target === "tile" ? "Aim" : "Cast"}</button></span>` : `<span class="sub how">open ${targetName[p.target] ?? "it"}</span>`) +
            `</li>`;
        }).join("")}</ul></details>`;
      }).join("");
  }

  private onClick(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    const act = t.closest("[data-act]") as HTMLElement | null;
    if (act?.dataset.act === "glimpse") return void this.glimpse();
    if (act?.dataset.act === "undo") return void this.undo();
    const champ = t.closest("[data-champ]") as HTMLElement | null;
    if (champ) {
      this.menu.open = false;
      const tile = Number(champ.dataset.tile);
      if (tile >= 0) this.hooks.focusTile(tile);
      return this.hooks.pickChar(Number(champ.dataset.champ));
    }
    const b = t.closest("[data-menu-power]") as HTMLButtonElement | null;
    if (!b) return;
    const p = BY_ID[b.dataset.menuPower!];
    const sel = b.parentElement?.querySelector("select") as HTMLSelectElement | null;
    if (p.id === "glimpse") return void this.glimpse();
    if (p.target === "tile") return this.target(p.id, sel?.value || undefined);
    void this.cast(p.id, -1, sel?.value || undefined).then(() => this.menu.open && this.renderMenu());
  }

  /** Hotkeys act on the open character (§2.5): I inspire, C champion, B bless, X curse, S smite. */
  private onKey(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "z" && this.undoCount) return void this.undo();
    if (e.key === "/") {
      e.preventDefault();
      return (document.getElementById("gsearch") as HTMLInputElement | null)?.focus();
    }
    if (e.key === "f") {
      const cur = this.hooks.current();
      if (cur?.kind === "character") {
        const on = this.hooks.watch(cur.id);
        const w = document.querySelector<HTMLButtonElement>("#inspector button[data-watch]");
        if (w) {
          w.classList.toggle("on", on);
          w.textContent = on ? "Watching" : "Watch";
        }
      }
      return;
    }
    const p = POWERS.find((x) => x.hotkey === e.key.toLowerCase());
    if (!p) return;
    const cur = this.hooks.current();
    if (!cur || cur.kind !== p.target) return;
    e.preventDefault();
    const btn = document.querySelector<HTMLButtonElement>(`#inspector button[data-power="${p.id}"]`);
    const sel = btn?.parentElement?.querySelector("select") as HTMLSelectElement | null;
    void this.cast(p.id, cur.id, sel?.value || undefined, btn ?? undefined);
  }
}
