// The Codex (§33.5): one sidebar, a tab for everything. Each tab is a searchable, sortable list with
// portraits, arms or swatches; a row opens its inspector. Knowledge has a realm's tech tree, World has
// the graphs, Magic and the Heavens wait for what the world has not yet revealed.
import { SPECIES } from "../sim/content";
import type { CodexQuery, CodexResult, CodexRow, CodexTab, TechTree, WorldOverview } from "../sim/codex";
import type { Ref } from "../sim/view";
import { armsThumb, esc, flushDraws, portraitThumb, preferSubTab } from "./entityInspector";

type Tab = "chronicle" | "world" | "realms" | "settlements" | "peoples" | "faiths" | "houses" | "characters" | "dragons" | "knowledge" | "magic" | "heavens" | "bestiary";
const TABS: [Tab, string, string][] = [
  ["chronicle", "Chronicle", "What has happened"],
  ["world", "World", "The world at a glance, and its history in graphs"],
  ["realms", "Realms", "Every realm, living and fallen"],
  ["settlements", "Towns", "Every settlement, standing and fallen"],
  ["peoples", "Peoples", "Peoples and cultures"],
  ["faiths", "Faiths", "Faiths and churches"],
  ["houses", "Houses", "Noble Houses and bloodlines"],
  ["characters", "Figures", "Notable people"],
  ["dragons", "Dragons", "Dragons and volcanoes"],
  ["knowledge", "Knowledge", "The arts, and each realm's tree of knowledge"],
  ["magic", "Magic", "The gifted and the arts of magic"],
  ["heavens", "Heavens", "The gods and their doings"],
  ["bestiary", "Bestiary", "Mythical creatures, and each people's book of creatures, legends and beasts"],
];
const SUBS: Partial<Record<Tab, [CodexTab, string][]>> = {
  settlements: [["settlements", "Towns"], ["works", "Great Works"], ["ruins", "Ruins"]],
  peoples: [["peoples", "Peoples"], ["cultures", "Cultures"]],
  dragons: [["dragons", "Dragons"], ["volcanoes", "Volcanoes"]],
  knowledge: [["knowledge", "All arts"], ["realms", "A realm's tree"]],
  magic: [["magic", "Mages"], ["schools", "Schools & Codices"]],
  heavens: [["gods", "Gods"], ["pantheons", "Pantheons"], ["myths", "Myths"]],
  bestiary: [["creatures", "Creatures"], ["bestiaries", "Bestiaries"]],
};
const ERA_NAMES = ["", "Stone & bronze", "Iron", "Classical", "Medieval", "Gunpowder", "Industry"];
const STATE_LABEL: Record<string, string> = { known: "practised", lost: "lost", research: "being studied", open: "within reach", locked: "out of reach" };
const hex = (c: number) => "#" + (c >>> 0).toString(16).padStart(6, "0");

export interface CodexHost {
  codex(q: CodexQuery): Promise<CodexResult>;
  techTree(id: number): Promise<TechTree | null>;
  overview(): Promise<WorldOverview>;
}

export class CodexPanel {
  tab: Tab = "chronicle";
  private sub: Partial<Record<Tab, CodexTab>> = {};
  private q: Partial<Record<Tab, string>> = {};
  private show: Partial<Record<Tab, CodexQuery["show"]>> = {};
  private sort: Partial<Record<Tab, CodexQuery["sort"]>> = {};
  private filter = "all";
  private treeRealm = -1;
  private pane: HTMLElement;
  private chron: HTMLElement;
  private nav: HTMLElement;
  private busy = false;
  private lastRefresh = 0;
  onPick: (kind: Ref["kind"], id: number) => void = () => {};
  onHeavens: () => void = () => {};
  /** set by main.ts: the world has no false gods */
  trueGod = false;
  /** living realms, for the tree picker (set by main.ts each frame) */
  realms: { id: number; name: string; pop: number }[] = [];

  constructor(private root: HTMLElement, private host: CodexHost) {
    this.chron = root.querySelector("#chronicle")!;
    this.nav = document.createElement("nav");
    this.nav.className = "codex-tabs";
    this.nav.setAttribute("role", "tablist");
    this.nav.innerHTML = TABS.map(([id, label, title]) => `<button role="tab" data-tab="${id}" title="${title}" aria-selected="${id === this.tab}">${label}</button>`).join("");
    root.prepend(this.nav);
    this.pane = document.createElement("div");
    this.pane.className = "codex-pane hidden";
    this.pane.setAttribute("role", "tabpanel");
    root.appendChild(this.pane);
    this.nav.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button[data-tab]") as HTMLButtonElement | null;
      if (b) this.select(b.dataset.tab as Tab);
    });
    // keyboard: arrows move between tabs (A7)
    this.nav.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const i = TABS.findIndex(([id]) => id === this.tab);
      const n = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length][0];
      this.select(n);
      (this.nav.querySelector(`[data-tab="${n}"]`) as HTMLElement).focus();
    });
    this.pane.addEventListener("click", (e) => this.onClick(e));
    this.pane.addEventListener("input", (e) => {
      const t = e.target as HTMLInputElement;
      if (t.name === "q") {
        this.q[this.tab] = t.value;
        void this.refresh(true);
      }
    });
    this.pane.addEventListener("change", (e) => {
      const t = e.target as HTMLSelectElement;
      if (t.name === "show") this.show[this.tab] = t.value as CodexQuery["show"];
      else if (t.name === "sort") this.sort[this.tab] = t.value as CodexQuery["sort"];
      else if (t.name === "filter") this.filter = t.value;
      else if (t.name === "realm") this.treeRealm = Number(t.value);
      void this.refresh(true);
    });
  }

  select(tab: Tab): void {
    this.tab = tab;
    for (const b of this.nav.querySelectorAll("button")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
    this.chron.classList.toggle("hidden", tab !== "chronicle");
    this.pane.classList.toggle("hidden", tab === "chronicle");
    this.pane.innerHTML = "";
    this.root.classList.remove("collapsed");
    void this.refresh(true);
  }

  /** Show a realm's tree (from the realm inspector). */
  showTree(realm: number): void {
    this.treeRealm = realm;
    this.sub.knowledge = "realms";
    this.select("knowledge");
  }

  /** Called every frame; refreshes the open list now and then. */
  tick(): void {
    if (this.tab === "chronicle" || this.busy) return;
    const now = performance.now();
    if (now - this.lastRefresh < 2000) return;
    void this.refresh(false);
  }

  private async refresh(force: boolean): Promise<void> {
    if (this.tab === "chronicle") return;
    if (this.busy && !force) return;
    this.busy = true;
    this.lastRefresh = performance.now();
    try {
      const tab = this.tab;
      let body = "";
      if (tab === "world") body = this.world(await this.host.overview());
      else if (tab === "knowledge" && (this.sub.knowledge ?? "knowledge") === "realms") body = this.tree(await this.realmTree());
      else {
        const ct = (this.sub[tab] ?? SUBS[tab]?.[0][0] ?? tab) as CodexTab;
        const res = await this.host.codex({ tab: ct, q: this.q[tab] ?? "", show: this.show[tab] ?? (ct === "knowledge" ? "all" : "alive"), sort: this.sort[tab] ?? "size", filter: this.filter, limit: 200 });
        body = this.list(res, ct);
        if (tab === "heavens") body = `<div class="codex-note"><button class="tree-btn" data-heavens>Open the Heavens ▸</button> ${ct === "myths"
          ? "Over the centuries what happened becomes myth: told bigger, with the names drifting and a god behind every deed. Each god's card shows the myth beside what really happened."
          : "In the False Idols and Mixed modes every people invents its gods from what it lives through. Belief makes them real; they act where they are believed, and each sees you in its own way."}</div>` +
          (res.total ? body : `<div class="codex-empty"><p class="lead">The Heavens are quiet.</p><p>No idol has yet been raised in this world${this.trueGod ? ": in True God mode the peoples know only you. Choose False Idols or Mixed when you begin a world to see them invent their own gods" : ""}. When the gods stir, their pantheons, quarrels and myths will be kept here.</p></div>`);
        if (tab === "magic") body = `<div class="codex-note">${ct === "schools"
          ? "A gifted mage who studies long enough may write a Codex; with it a town can teach magic to people born without the gift. Codices are records: they are copied, burned, lost in ruins and found again."
          : "Magic is rare: about one birth in 500,000 is gifted, by luck alone, and the gift is never inherited. What becomes of a gifted child depends on what the local faith makes of magic."}</div>` + body;
      }
      if (tab !== this.tab) return;
      const list = this.pane.querySelector(".codex-list");
      const scroll = list?.scrollTop ?? 0;
      const focus = document.activeElement as HTMLInputElement | null;
      const hadFocus = focus?.name === "q" && this.pane.contains(focus);
      const caret = hadFocus ? focus!.selectionStart : null;
      this.pane.innerHTML = this.controls(tab) + body;
      flushDraws(this.pane);
      const nl = this.pane.querySelector(".codex-list");
      if (nl) nl.scrollTop = scroll;
      if (hadFocus) {
        const inp = this.pane.querySelector("input[name=q]") as HTMLInputElement;
        inp.focus();
        if (caret !== null) inp.setSelectionRange(caret, caret);
      }
      if (tab === "world") {
        this.drawGraphs();
        this.drawClimate();
      }
    } finally {
      this.busy = false;
    }
  }

  private async realmTree(): Promise<TechTree | null> {
    if (!this.realms.some((r) => r.id === this.treeRealm)) this.treeRealm = this.realms[0]?.id ?? -1;
    return this.treeRealm >= 0 ? this.host.techTree(this.treeRealm) : null;
  }

  private controls(tab: Tab): string {
    if (tab === "world") return "";
    const subs = SUBS[tab];
    const cur = this.sub[tab] ?? subs?.[0][0];
    const subRow = subs ? `<div class="codex-sub" role="group">${subs.map(([id, l]) => `<button data-sub="${id}" aria-pressed="${id === cur}">${l}</button>`).join("")}</div>` : "";
    if (tab === "knowledge" && cur === "realms") {
      const opts = this.realms.map((r) => `<option value="${r.id}" ${r.id === this.treeRealm ? "selected" : ""}>${esc(r.name)}</option>`).join("");
      return subRow + `<div class="codex-ctl"><select name="realm" aria-label="Realm">${opts}</select></div>`;
    }
    const show = this.show[tab] ?? (tab === "knowledge" ? "all" : "alive");
    const sort = this.sort[tab] ?? "size";
    const filter = tab === "characters"
      ? `<select name="filter" aria-label="Kind">${[["all", "Everyone"], ["rulers", "Rulers"], ["riders", "Riders"], ["gifted", "Gifted"], ["founders", "Founders"]].map(([v, l]) => `<option value="${v}" ${v === this.filter ? "selected" : ""}>${l}</option>`).join("")}</select>`
      : "";
    return subRow + `<div class="codex-ctl">
      <input name="q" type="search" placeholder="Search…" value="${esc(this.q[tab] ?? "")}" aria-label="Search" />
      ${filter}
      <select name="show" aria-label="Show">${[["alive", tab === "knowledge" ? "Practised" : "Living"], ["dead", tab === "knowledge" ? "Unknown" : "Gone"], ["all", "All"]].map(([v, l]) => `<option value="${v}" ${v === show ? "selected" : ""}>${l}</option>`).join("")}</select>
      <select name="sort" aria-label="Sort">${[["size", "Largest"], ["year", "Oldest"], ["name", "A–Z"]].map(([v, l]) => `<option value="${v}" ${v === sort ? "selected" : ""}>${l}</option>`).join("")}</select>
    </div>`;
  }

  private list(res: CodexResult, ct: CodexTab): string {
    if (!res.rows.length) return `<div class="codex-empty">Nothing here${this.q[this.tab] ? " matches" : " yet"}.</div>`;
    const rows = res.rows.map((r) => this.row(r)).join("");
    const more = res.total > res.rows.length ? `<li class="more">…and ${(res.total - res.rows.length).toLocaleString()} more. Search to narrow.</li>` : "";
    return `<div class="codex-count">${res.total.toLocaleString()} ${ct === "characters" || ct === "magic" ? "figures" : ct}</div><ul class="codex-list">${rows}${more}</ul>`;
  }

  private row(r: CodexRow): string {
    const thumb = r.portrait ? portraitThumb(r.portrait, 30)
      : r.arms ? armsThumb(r.arms.seed, r.arms.species, r.arms.color, r.arms.rider, 26)
      : `<span class="dot" style="background:${r.color !== undefined ? hex(r.color) : "#777"}"></span>`;
    const ref = r.kind === "tech" || r.kind === "species" ? `${r.kind}:${r.id}` : `${r.kind}:${r.id}`;
    return `<li class="${r.alive ? "" : "gone"}" data-row="${ref}" tabindex="0">${thumb}<span class="main"><span class="name">${esc(r.name)}</span><span class="sub">${esc(r.sub)}</span></span>${r.nLabel ? `<span class="n">${r.n.toLocaleString()}<small>${r.nLabel}</small></span>` : ""}</li>`;
  }

  private tree(t: TechTree | null): string {
    if (!t) return `<div class="codex-empty">No living realm.</div>`;
    const eras = [1, 2, 3, 4, 5, 6].map((e) => {
      const nodes = t.nodes.filter((n) => n.era === e);
      return `<h4>Era ${e} · ${ERA_NAMES[e]}</h4><div class="tech-grid">${nodes.map((n) =>
        `<span class="tech ${n.state}" title="${esc(n.name)}: ${STATE_LABEL[n.state]}${n.prereqs.length ? `. Needs ${n.prereqs.map((p) => esc(t.nodes.find((x) => x.id === p)?.name ?? p)).join(", ")}` : ""}">${esc(n.name)}${n.state === "research" || (n.progress > 0 && n.state !== "known") ? `<i style="width:${Math.round(n.progress * 100)}%"></i>` : ""}</span>`).join("")}</div>`;
    }).join("");
    const counts = { known: 0, lost: 0 };
    for (const n of t.nodes) if (n.state === "known") counts.known++; else if (n.state === "lost") counts.lost++;
    return `<div class="tree-head"><span class="dot" style="background:${hex(t.color)}"></span><a class="ref" data-ref="faction:${t.faction}">${esc(t.name)}</a><span class="sub">${counts.known} practised · ${counts.lost} lost${t.target ? ` · studying ${esc(t.nodes.find((n) => n.id === t.target)?.name ?? "")}` : ""}</span></div>
      <div class="tech-legend"><span class="tech known">practised</span><span class="tech research">studied</span><span class="tech open">in reach</span><span class="tech lost">lost</span><span class="tech locked">out of reach</span></div>
      <div class="codex-list tree">${eras}</div>`;
  }

  // ---- World overview: graphs from the history samples ----
  private overview: WorldOverview | null = null;
  private world(o: WorldOverview): string {
    this.overview = o;
    const last = o.samples[o.samples.length - 1];
    const pop = Math.round(last ? Object.values(last.popBySpecies).reduce((a, b) => a + b, 0) : 0);
    const firsts = o.firsts.slice(-14).reverse().map((f) => `<li><span class="sub">Y${f.year}</span> ${esc(prettyFirst(f.key))}</li>`).join("");
    return `<div class="codex-list world">
      <div class="kpis">
        <div><b>${pop.toLocaleString()}</b><span>people</span></div>
        <div><b>${last?.settlements ?? 0}</b><span>towns</span></div>
        <div><b>${last?.factions ?? 0}</b><span>realms</span></div>
        <div><b>${last?.dragons ?? 0}</b><span>dragons</span></div>
        <div><b>${last?.riders ?? 0}</b><span>riders</span></div>
        <div><b>${last?.maxEra ?? 1}</b><span>top era</span></div>
      </div>
      <h4>Peoples over time</h4><canvas class="graph" data-graph="peoples" width="680" height="260" role="img" aria-label="Population of each people over time"></canvas>
      <div class="graph-key">${Object.values(SPECIES).filter((s) => o.samples.some((x) => (x.popBySpecies[s.id] ?? 0) > 0)).map((s) => `<span><i style="background:${s.color}"></i>${s.plural}</span>`).join("")}</div>
      <h4>Realms, dragons and riders</h4><canvas class="graph" data-graph="counts" width="680" height="200" role="img" aria-label="Realms, dragons and riders over time"></canvas>
      <div class="graph-key"><span><i style="background:#e8c26a"></i>Realms</span><span><i style="background:#d9534f"></i>Dragons</span><span><i style="background:#5bc0de"></i>Riders</span><span><i style="background:#9a9a9a"></i>Towns ÷10</span></div>
      <h4>Climate${o.climate.age ? `: the ${esc(o.climate.age)}` : ""}</h4><canvas class="graph" data-graph="climate" width="680" height="140" role="img" aria-label="Global temperature over time"></canvas>
      <p class="sub climate-note">Now ${o.climate.anom >= 0 ? "warmer" : "colder"} than the first years by ${Math.abs(o.climate.anom * 100).toFixed(1)}°. ${o.climate.flooded ? `The sea has taken ${o.climate.flooded} stretches of coast. ` : ""}${o.climate.bridges ? `${o.climate.bridges} stretches of shallows lie dry as land bridges.` : ""}</p>
      <h4>Firsts</h4><ul class="firsts">${firsts || "<li class='sub'>Nothing has yet been done for the first time.</li>"}</ul>
    </div>`;
  }

  private drawGraphs(): void {
    const o = this.overview;
    if (!o || o.samples.length < 2) return;
    const ss = o.samples;
    const y0 = ss[0].year, y1 = ss[ss.length - 1].year;
    // stacked area of each people
    const cv = this.pane.querySelector("canvas[data-graph=peoples]") as HTMLCanvasElement | null;
    if (cv) {
      const g = cv.getContext("2d")!;
      const W = cv.width, H = cv.height, pad = 30;
      const ids = Object.values(SPECIES).map((s) => s.id);
      const tot = ss.map((s) => ids.reduce((a, id) => a + (s.popBySpecies[id] ?? 0), 0));
      const max = Math.max(1, ...tot);
      g.clearRect(0, 0, W, H);
      axes(g, W, H, pad, y0, y1, max);
      const base = ss.map(() => 0);
      for (const id of ids) {
        if (!ss.some((s) => (s.popBySpecies[id] ?? 0) > 0)) continue;
        g.beginPath();
        ss.forEach((s, i) => {
          const x = pad + ((s.year - y0) / Math.max(1, y1 - y0)) * (W - pad - 6);
          const y = H - 18 - ((base[i] + (s.popBySpecies[id] ?? 0)) / max) * (H - 28);
          if (i) g.lineTo(x, y); else g.moveTo(x, y);
        });
        for (let i = ss.length - 1; i >= 0; i--) {
          const x = pad + ((ss[i].year - y0) / Math.max(1, y1 - y0)) * (W - pad - 6);
          g.lineTo(x, H - 18 - (base[i] / max) * (H - 28));
        }
        g.closePath();
        g.fillStyle = SPECIES[id].color;
        g.globalAlpha = 0.85;
        g.fill();
        g.globalAlpha = 1;
        ss.forEach((s, i) => (base[i] += s.popBySpecies[id] ?? 0));
      }
    }
    const cv2 = this.pane.querySelector("canvas[data-graph=counts]") as HTMLCanvasElement | null;
    if (cv2) {
      const g = cv2.getContext("2d")!;
      const W = cv2.width, H = cv2.height, pad = 30;
      const series: [string, (s: (typeof ss)[number]) => number][] = [["#e8c26a", (s) => s.factions], ["#d9534f", (s) => s.dragons], ["#5bc0de", (s) => s.riders], ["#9a9a9a", (s) => s.settlements / 10]];
      const max = Math.max(1, ...ss.flatMap((s) => series.map(([, f]) => f(s))));
      g.clearRect(0, 0, W, H);
      axes(g, W, H, pad, y0, y1, max);
      for (const [c, f] of series) {
        g.beginPath();
        ss.forEach((s, i) => {
          const x = pad + ((s.year - y0) / Math.max(1, y1 - y0)) * (W - pad - 6);
          const y = H - 18 - (f(s) / max) * (H - 28);
          if (i) g.lineTo(x, y); else g.moveTo(x, y);
        });
        g.strokeStyle = c;
        g.lineWidth = 2;
        g.stroke();
      }
    }
  }

  private drawClimate(): void {
    const o = this.overview;
    const cv = this.pane.querySelector("canvas[data-graph=climate]") as HTMLCanvasElement | null;
    if (!o || !cv) return;
    const h = o.climate.history;
    const g = cv.getContext("2d")!;
    const W = cv.width, H = cv.height, pad = 30, mid = (H - 18) / 2 + 4;
    g.clearRect(0, 0, W, H);
    g.font = "11px system-ui";
    g.fillStyle = "#9a9a9a";
    g.fillText("warm", 2, 14);
    g.fillText("cold", 2, H - 22);
    g.strokeStyle = "rgba(255,255,255,0.18)";
    g.beginPath();
    g.moveTo(pad, mid);
    g.lineTo(W - 6, mid);
    g.stroke();
    if (h.length < 2) return;
    const y0 = 0, y1 = Math.max(o.year, h[h.length - 1][0]);
    const sx = (y: number) => pad + ((y - y0) / Math.max(1, y1 - y0)) * (W - pad - 6);
    const sy = (a: number) => mid - (a / 0.065) * (mid - 8);
    // warm above the line in amber, cold below in blue
    for (const [col, sign] of [["rgba(255,170,80,0.55)", 1], ["rgba(120,180,255,0.55)", -1]] as const) {
      g.beginPath();
      g.moveTo(sx(h[0][0]), mid);
      for (const [y, a] of h) g.lineTo(sx(y), sy(sign > 0 ? Math.max(0, a) : Math.min(0, a)));
      g.lineTo(sx(h[h.length - 1][0]), mid);
      g.closePath();
      g.fillStyle = col;
      g.fill();
    }
    g.fillStyle = "#9a9a9a";
    g.fillText(`Y${y1}`, W - 50, H - 4);
    g.fillText("Y0", pad, H - 4);
  }

  private onClick(e: Event): void {
    const t = e.target as HTMLElement;
    if (t.closest("[data-heavens]")) return this.onHeavens();
    const sub = t.closest("[data-sub]") as HTMLElement | null;
    if (sub) {
      this.sub[this.tab] = sub.dataset.sub as CodexTab;
      void this.refresh(true);
      return;
    }
    const a = t.closest("a.ref") as HTMLElement | null;
    if (a?.dataset.ref) {
      const [k, id] = a.dataset.ref.split(":");
      this.onPick(k as Ref["kind"], Number(id));
      return;
    }
    const li = t.closest("li[data-row]") as HTMLElement | null;
    if (!li) return;
    const [kind, id] = li.dataset.row!.split(":");
    if (kind === "species") {
      // a people: show its cultures
      const name = li.querySelector(".name")?.textContent ?? "";
      const sp = Object.values(SPECIES).find((s) => s.plural === name);
      this.sub.peoples = "cultures";
      this.q.peoples = sp?.name ?? "";
      void this.refresh(true);
    } else if (kind === "tech") {
      // an art: which realms practise it? open the largest realm's tree
      this.sub.knowledge = "realms";
      void this.refresh(true);
    } else {
      if (this.tab === "bestiary" && (kind === "culture" || kind === "faith")) preferSubTab(kind, "Bestiary");
      this.onPick(kind as Ref["kind"], Number(id));
    }
  }
}

function axes(g: CanvasRenderingContext2D, W: number, H: number, pad: number, y0: number, y1: number, max: number): void {
  g.strokeStyle = "rgba(255,255,255,0.15)";
  g.fillStyle = "rgba(255,255,255,0.55)";
  g.font = "11px system-ui, sans-serif";
  g.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {
    const y = H - 18 - (k / 4) * (H - 28);
    g.beginPath();
    g.moveTo(pad, y);
    g.lineTo(W - 6, y);
    g.stroke();
    if (k) g.fillText(short((max * k) / 4), 2, y + 4);
  }
  g.fillText(`Y${y0}`, pad, H - 4);
  const t = `Y${y1}`;
  g.fillText(t, W - 6 - g.measureText(t).width, H - 4);
}
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(Math.round(n)));

function prettyFirst(key: string): string {
  const k = key.replace(/^first_/, "").replace(/_/g, " ");
  if (key.startsWith("extinct_")) return `The ${(SPECIES as Record<string, { plural: string }>)[key.slice(8)]?.plural ?? key.slice(8)} died out`;
  if (key.startsWith("variant_")) return `A new kind of people: ${key.slice(8).replace(/_/g, " ").toLowerCase()}`;
  if (key.startsWith("hybrid_")) return `First child of two peoples: ${key.slice(7).replace(/_/g, " ").toLowerCase()}`;
  if (key.startsWith("last_")) return `Last of a dragon kind`;
  if (key.startsWith("mount_")) return `First to ride ${key.slice(6).replace(/_/g, " ").toLowerCase().replace(/^(.*)$/, (m) => (m.endsWith("s") ? m : `${m}s`)).replace("wolfs", "wolves").replace("elks", "elk")}`;
  if (key === "elder_rider") return "A wild elder dragon accepted a rider";
  return k[0].toUpperCase() + k.slice(1);
}
