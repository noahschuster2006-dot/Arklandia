// Saga Mode (§34): the stories the god follows, and the Decisive Moments that wait for the god.
// The Saga panel lists followed sagas (stakes, latest event, how often time stops for them), their timelines,
// and stories worth watching. The Moment card shows a held Moment: its sides, stakes, odds, the hands already
// on the scale, and the nudges the god can lay on either side, each with how far it moves the odds.
import momentData from "../data/moments.json";
import powerData from "../data/powers.json";
import type { MomentView, SagaBrief, SagaMember, SagaStops, StoryHint } from "../sim/sagas";
import type { ChronicleEntry } from "../sim/state";
import type { Frame, GodView, Ref } from "../sim/view";
import { esc } from "./entityInspector";
import type { SimClient } from "./simClient";

const KINDS = momentData.kinds as Record<string, { name: string; outcomes: Record<string, string> }>;
const NUDGES = momentData.nudges as { id: string; name: string; tier: string; shift: number; visible: boolean; kinds: string[] }[];
const TIERS = powerData.tiers as Record<string, { name: string; cost: number }>;
const MAX_SHIFT = 2.5;
const STOPS: [SagaStops, string][] = [["decisive", "Decisive only"], ["turning", "Every turning point"], ["all", "Everything that touches it"], ["none", "Never stop"]];
const SAGA_KINDS = new Set(["character", "house", "faction", "dragon"]);

export interface SagaHooks {
  toast: (text: string) => void;
  pick: (kind: Ref["kind"], id: number) => void;
  pickEntry: (e: ChronicleEntry) => void;
  focusTile: (tile: number) => void;
  /** resume time after a held Moment */
  resume: () => void;
  /** the label of an entity, for the rivalry button */
  glimpse: () => void;
  /** play a watched duel (§35.8) */
  duel: (m: MomentView) => void;
  /** play the scene of a resolved Moment (A2) */
  scene?: (m: MomentView) => void;
  /** open a House's family tree (A4) */
  familyTree?: (house: number) => void;
  /** replay the atlas showing only these realms (A1) */
  atlas?: (factions: number[], title: string) => void;
}

interface Settings {
  on: boolean;
  great: boolean;
  auto: number;
}

export class SagaUI {
  readonly panel: HTMLElement;
  readonly card: HTMLElement;
  private sagas: SagaBrief[] = [];
  private pending: MomentView[] = [];
  private god: GodView | null = null;
  get godView() { return this.god; }
  private held: number[] = [];
  private shown = 0;
  private result: MomentView | null = null;
  private resultAt = 0;
  private detail = -1;
  private stories: StoryHint[] = [];
  private storiesAt = 0;
  /** the saga the camera follows */
  focus = -1;
  private focusTile = -1;
  private lastIds = new Map<number, number>();
  private autoTimer: ReturnType<typeof setTimeout> | null = null;
  private autoEnd = 0;
  /** the last two entities inspected, for "Follow their rivalry" */
  private recent: { kind: string; id: number; label: string }[] = [];
  settings: Settings;

  constructor(private sim: SimClient, private hooks: SagaHooks) {
    const saved = (() => {
      try {
        return JSON.parse(localStorage.getItem("ark.sagas") ?? "{}") as Partial<Settings>;
      } catch {
        return {};
      }
    })();
    this.settings = { on: saved.on ?? true, great: saved.great ?? false, auto: saved.auto ?? 0 };
    this.panel = document.createElement("aside");
    this.panel.id = "sagas";
    this.panel.className = "panel hidden";
    this.panel.setAttribute("aria-label", "Sagas");
    document.getElementById("inspector")!.after(this.panel);
    this.card = document.createElement("div");
    this.card.id = "moment";
    this.card.className = "panel hidden";
    this.card.setAttribute("role", "dialog");
    this.card.setAttribute("aria-live", "polite");
    document.body.appendChild(this.card);
    this.panel.addEventListener("click", (e) => this.onPanelClick(e));
    this.panel.addEventListener("change", (e) => this.onPanelChange(e));
    this.card.addEventListener("click", (e) => this.onCardClick(e));
    this.sendSettings();
  }

  get open(): boolean {
    return !this.panel.classList.contains("hidden");
  }
  toggle(on = !this.open): void {
    this.panel.classList.toggle("hidden", !on);
    if (on) {
      this.storiesAt = 0;
      this.render();
    }
  }
  reset(): void {
    this.sagas = [];
    this.pending = [];
    this.held = [];
    this.result = null;
    this.detail = -1;
    this.focus = -1;
    this.lastIds.clear();
    this.recent = [];
    this.hideCard();
    this.sendSettings();
  }
  private sendSettings(): void {
    this.sim.sagaMode(this.settings.on, this.settings.great);
    localStorage.setItem("ark.sagas", JSON.stringify(this.settings));
  }

  // ---- frames ----
  update(f: Frame): void {
    this.god = f.god;
    this.pending = f.moments ?? [];
    const before = this.sagas;
    this.sagas = f.sagas ?? [];
    // a saga that moved on flashes (and says so, when it is not the one in front)
    for (const s of this.sagas) {
      const prev = this.lastIds.get(s.id);
      if (s.last && prev !== undefined && s.last.id !== prev && s.id !== this.focus && !this.held.length && before.some((b) => b.id === s.id)) {
        this.hooks.toast(`📜 ${s.name}: ${s.last.text}`);
        this.flash.add(s.id);
      }
      if (s.last) this.lastIds.set(s.id, s.last.id);
    }
    // the focused saga keeps the camera
    const fs = this.sagas.find((s) => s.id === this.focus);
    if (fs && fs.tile >= 0 && fs.tile !== this.focusTile) {
      this.focusTile = fs.tile;
      this.hooks.focusTile(fs.tile);
    }
    if (this.focus >= 0 && (!fs || fs.ended >= 0)) {
      if (fs) this.hooks.toast(`📜 ${fs.name}: the tale has ended.`);
      this.focus = -1;
    }
    // a held Moment that resolved shows its outcome
    for (const r of f.resolved ?? []) {
      // a duel plays its scene when it is watched: followed in a saga, held for the god, or touched by its hand
      const watched = r.sagas.length > 0 || this.held.includes(r.id) || r.hands.some((h) => h.god === -1);
      if (r.duel && r.resolved && watched) this.hooks.duel(r);
      else if (!r.duel && r.resolved && watched && r.text) this.hooks.scene?.(r);
      if (this.held.includes(r.id) || r.hands.some((h) => h.god === -1)) {
        this.result = r;
        this.resultAt = performance.now();
      }
    }
    if (this.result && !this.held.some((id) => this.pending.some((p) => p.id === id))) {
      this.held = [];
      this.renderCard();
    } else if (this.held.length) this.renderCard();
    if (this.result && performance.now() - this.resultAt > 9000 && !this.held.length) {
      this.result = null;
      this.hideCard();
    }
    if (this.open) this.render();
  }
  private flash = new Set<number>();

  /** time stopped for these Moments */
  onHeld(ids: number[]): void {
    this.held = ids;
    this.shown = 0;
    this.renderCard();
    const m = this.pending.find((x) => x.id === ids[0]);
    if (m && m.tile >= 0) this.hooks.focusTile(m.tile);
  }

  /** open a waiting Moment's card by hand (from the panel) */
  show(id: number): void {
    this.held = [id];
    this.shown = 0;
    this.result = null;
    this.renderCard();
  }

  // ---- the inspector's Follow buttons ----
  followButtons(kind: string, id: number, label: string): string {
    if (!SAGA_KINDS.has(kind)) return "";
    const prev = this.recent.find((r) => !(r.kind === kind && r.id === id));
    if (!this.recent.length || this.recent[0].kind !== kind || this.recent[0].id !== id) {
      this.recent = [{ kind, id, label }, ...this.recent.filter((r) => !(r.kind === kind && r.id === id))].slice(0, 3);
    }
    const followed = this.sagas.find((s) => s.members.length === 1 && s.members[0].kind === kind && s.members[0].id === id);
    return `<div class="saga-follow">` +
      (followed ? `<button class="saga-btn on" data-unfollow="${followed.id}" title="Stop following">📜 Following</button>`
        : `<button class="saga-btn" data-follow="${kind}:${id}" title="Follow this story: its Moments wait for you (free, changes nothing in the world)">📜 Follow as saga</button>`) +
      (prev && SAGA_KINDS.has(prev.kind) ? `<button class="saga-btn" data-rivalry="${kind}:${id}|${prev.kind}:${prev.id}" title="Follow the story between them">⚔ Rivalry with ${esc(prev.label)}</button>` : "") +
      `</div>`;
  }
  /** clicks on Follow buttons in the inspector; true if handled */
  handleClick(ev: MouseEvent): boolean {
    const t = ev.target as HTMLElement;
    const f = t.closest("[data-follow]") as HTMLElement | null;
    if (f) {
      const [kind, id] = f.dataset.follow!.split(":");
      void this.follow([{ kind: kind as SagaMember["kind"], id: Number(id) }]);
      f.outerHTML = `<button class="saga-btn on" disabled>📜 Following</button>`;
      return true;
    }
    const r = t.closest("[data-rivalry]") as HTMLElement | null;
    if (r) {
      const members = r.dataset.rivalry!.split("|").map((x) => {
        const [kind, id] = x.split(":");
        return { kind: kind as SagaMember["kind"], id: Number(id) };
      });
      void this.follow(members);
      r.remove();
      return true;
    }
    const u = t.closest("[data-unfollow]") as HTMLElement | null;
    if (u) {
      this.sim.unfollow(Number(u.dataset.unfollow));
      u.outerHTML = `<button class="saga-btn" disabled>📜 Unfollowed</button>`;
      return true;
    }
    return false;
  }
  async follow(members: SagaMember[], name?: string, hook?: string): Promise<void> {
    const s = await this.sim.follow(members, name, hook);
    this.hooks.toast(`📜 You follow the saga of ${s.name}. Its Decisive Moments will wait for you.`);
    this.storiesAt = 0;
  }

  // ---- the Saga panel ----
  private render(): void {
    const now = performance.now();
    if (now - this.storiesAt > 5000) {
      this.storiesAt = now;
      void this.sim.stories().then((s) => {
        this.stories = s;
        if (this.open && this.detail < 0) this.renderBody();
      });
    }
    if (this.detail >= 0) return void this.renderDetail();
    this.renderBody();
  }
  private head(): string {
    const st = this.settings;
    return `<div class="sg-head"><h2>📜 Sagas</h2><button class="close" data-close aria-label="Close">×</button></div>` +
      `<div class="sg-settings">` +
      `<label><input type="checkbox" data-set="on" ${st.on ? "checked" : ""}> Saga Mode: Moments wait for you</label>` +
      `<label><input type="checkbox" data-set="great" ${st.great ? "checked" : ""} ${st.on ? "" : "disabled"}> Stop for every great Moment</label>` +
      `<label>Let a Moment unfold by itself after <select data-set="auto">${[[0, "never"], [8, "8 s"], [20, "20 s"], [45, "45 s"]].map(([v, n]) => `<option value="${v}" ${st.auto === v ? "selected" : ""}>${n}</option>`).join("")}</select></label>` +
      `</div>`;
  }
  private renderBody(): void {
    const scroll = this.panel.scrollTop;
    const list = this.sagas.length
      ? `<ul class="sg-list">${this.sagas.map((s) => this.sagaRow(s)).join("")}</ul>`
      : `<p class="sub">You follow no story yet. Open a person, a House, a realm or a dragon and press <b>📜 Follow as saga</b>, or pick one below.</p>`;
    const waiting = this.pending.filter((m) => m.sagas.length || m.imp >= 4).slice(0, 8);
    const wait = waiting.length
      ? `<h3>Waiting at the turn of the year</h3><ul class="sg-wait">${waiting.map((m) => `<li><a data-moment="${m.id}">${esc(m.title)}</a> <span class="sub">· ${this.oddsShort(m)}</span>${m.sagas.map((id) => this.dot(id)).join("")}</li>`).join("")}</ul>`
      : "";
    const stories = this.stories.length
      ? `<h3>Stories worth watching</h3><ul class="sg-stories">${this.stories.map((h, i) => `<li><div><b>${esc(h.name)}</b><div class="sub">${esc(h.hook)}</div></div><button data-story="${i}">Follow</button></li>`).join("")}</ul>`
      : "";
    this.panel.innerHTML = this.head() + list + wait + stories;
    this.panel.scrollTop = scroll;
    this.flash.clear();
  }
  private dot(id: number): string {
    const s = this.sagas.find((x) => x.id === id);
    return s ? `<span class="sg-dot" style="background:${s.color}" title="${esc(s.name)}"></span>` : "";
  }
  private sagaRow(s: SagaBrief): string {
    const ended = s.ended >= 0;
    return `<li class="sg-saga${ended ? " ended" : ""}${this.flash.has(s.id) ? " flash" : ""}${this.focus === s.id ? " focused" : ""}" style="--sc:${s.color}">` +
      `<div class="sg-title"><span class="sg-dot" style="background:${s.color}"></span><a data-detail="${s.id}"><b>${esc(s.name)}</b></a>${s.members.length > 1 ? ` <span class="sub">rivalry</span>` : ""}${ended ? ` <span class="sub">ended ${s.ended}</span>` : ""}</div>` +
      (s.hook ? `<div class="sub hook">${esc(s.hook)}</div>` : "") +
      `<div class="stakes">${esc(s.stakes)}</div>` +
      (s.last ? `<div class="last"><span class="sub">Y${s.last.year}</span> ${esc(s.last.text)}</div>` : "") +
      `<div class="sg-actions">` +
      (ended ? "" : `<button data-focus="${s.id}" class="${this.focus === s.id ? "on" : ""}" title="The camera follows this saga">${this.focus === s.id ? "In focus" : "Focus"}</button>`) +
      `<button data-detail="${s.id}">Timeline</button>` +
      (ended ? "" : `<select data-stops="${s.id}" title="When time stops for this saga">${STOPS.map(([v, n]) => `<option value="${v}" ${s.stops === v ? "selected" : ""}>${n}</option>`).join("")}</select>`) +
      `<button data-unfollow-saga="${s.id}" title="Stop following">✕</button></div></li>`;
  }
  private async renderDetail(): Promise<void> {
    const id = this.detail;
    const d = await this.sim.saga(id);
    if (this.detail !== id || !this.open) return;
    if (!d) {
      this.detail = -1;
      return this.renderBody();
    }
    const s = d.brief;
    const scroll = this.panel.scrollTop;
    const moments = d.moments.length
      ? `<h3>Decisive Moments</h3><ul class="sg-moments">${d.moments.map((m) => {
        const side = m.odds.find((o) => o.id === m.resolved)?.side ?? -1;
        const p = m.odds.find((o) => o.id === m.resolved)?.p ?? 0;
        return `<li><b>${esc(m.title)}</b> <span class="sub">Y${m.year}</span><div>${m.resolved ? `${esc(label(m, m.resolved))} <span class="sub">(${Math.round(p * 100)}%${side >= 0 ? `, for ${esc(m.sides[side])}` : ""})</span>` : `<span class="sub">it passed</span>`}${m.hands.some((h) => h.god === -1) ? ` <span class="divine" title="You laid a hand on it">✦</span>` : ""}</div></li>`;
      }).join("")}</ul>`
      : "";
    this.panel.innerHTML = `<div class="sg-head"><button data-back>‹ Sagas</button><button class="close" data-close aria-label="Close">×</button></div>` +
      `<div class="sg-detail" style="--sc:${s.color}"><h2><span class="sg-dot" style="background:${s.color}"></span>${esc(s.name)}</h2>` +
      (s.hook ? `<div class="sub hook">${esc(s.hook)}</div>` : "") +
      `<div class="stakes">${esc(s.stakes)}</div>` +
      `<div class="sg-members">${s.members.map((m) => `<a class="ref" data-member="${m.kind}:${m.id}">${m.kind === "war" ? "the war" : `open ${m.kind}`}</a>` +
        (m.kind === "house" && this.hooks.familyTree ? ` · <a class="ref" data-ftree-saga="${m.id}">family tree</a>` : "")).join(" · ")}` +
        (this.hooks.atlas && d.timeline.some((e) => e.factions?.length) ? ` · <a class="ref" data-saga-atlas>atlas</a>` : "") + `</div>` +
      moments +
      `<h3>Timeline</h3><ol class="sg-timeline">${d.timeline.slice().reverse().map((e) => `<li class="imp${e.imp}"><span class="yr">${e.year}</span><a data-entry="${e.id}">${e.divine ? `<span class="divine${e.divine === "hidden" ? " unseen" : ""}">${e.divine === "seen" ? "✦" : "✧"}</span>` : ""}${esc(e.text)}</a></li>`).join("") || `<li class="sub">Nothing has happened in this tale yet.</li>`}</ol></div>`;
    this.panel.scrollTop = scroll;
    this.timeline = d.timeline;
  }
  private timeline: ChronicleEntry[] = [];

  private onPanelClick(ev: MouseEvent): void {
    const t = ev.target as HTMLElement;
    const q = (sel: string) => t.closest(sel) as HTMLElement | null;
    if (q("[data-close]")) return this.toggle(false);
    if (q("[data-back]")) {
      this.detail = -1;
      return this.renderBody();
    }
    let el: HTMLElement | null;
    if ((el = q("[data-detail]"))) {
      this.detail = Number(el.dataset.detail);
      this.panel.scrollTop = 0;
      return void this.renderDetail();
    }
    if ((el = q("[data-focus]"))) {
      const id = Number(el.dataset.focus);
      this.focus = this.focus === id ? -1 : id;
      this.focusTile = -1;
      if (this.focus >= 0) this.hooks.toast("📜 In focus: the map follows this saga.");
      return this.renderBody();
    }
    if ((el = q("[data-unfollow-saga]"))) {
      const id = Number(el.dataset.unfollowSaga);
      this.sim.unfollow(id);
      if (this.focus === id) this.focus = -1;
      this.sagas = this.sagas.filter((s) => s.id !== id);
      return this.renderBody();
    }
    if ((el = q("[data-story]"))) {
      const h = this.stories[Number(el.dataset.story)];
      if (h) void this.follow(h.members, h.name, h.hook);
      this.stories = this.stories.filter((x) => x !== h);
      return this.renderBody();
    }
    if ((el = q("[data-moment]"))) return this.show(Number(el.dataset.moment));
    if ((el = q("[data-entry]"))) {
      const e = this.timeline.find((x) => x.id === Number(el!.dataset.entry));
      if (e) this.hooks.pickEntry(e);
      return;
    }
    if ((el = q("[data-ftree-saga]"))) return this.hooks.familyTree?.(Number(el.dataset.ftreeSaga));
    if (q("[data-saga-atlas]")) {
      // the realms this tale is about: those its timeline names most
      const n = new Map<number, number>();
      // (recent and important entries weigh more, so a tale's own realm outranks old enemies)
      const last = this.timeline.reduce((m, e) => Math.max(m, e.year), 0);
      for (const e of this.timeline) for (const f of e.factions ?? []) n.set(f, (n.get(f) ?? 0) + e.imp * (last - e.year < 100 ? 2 : 1));
      const top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([f]) => f);
      const s = this.sagas.find((x) => x.id === this.detail);
      return this.hooks.atlas?.(top, s?.name ?? "");
    }
    if ((el = q("[data-member]"))) {
      const [kind, id] = el.dataset.member!.split(":");
      if (kind === "war") {
        const s = this.sagas.find((x) => x.id === this.detail);
        if (s && s.tile >= 0) this.hooks.focusTile(s.tile);
      } else this.hooks.pick(kind as Ref["kind"], Number(id));
    }
  }
  private onPanelChange(ev: Event): void {
    const t = ev.target as HTMLInputElement | HTMLSelectElement;
    if (t.dataset.set) {
      const k = t.dataset.set as keyof Settings;
      if (k === "auto") this.settings.auto = Number(t.value);
      else (this.settings[k] as boolean) = (t as HTMLInputElement).checked;
      this.sendSettings();
      return this.renderBody();
    }
    if (t.dataset.stops) this.sim.sagaStops(Number(t.dataset.stops), t.value as SagaStops);
  }

  // ---- the Moment card ----
  private hideCard(): void {
    this.card.classList.add("hidden");
    if (this.autoTimer) clearTimeout(this.autoTimer);
    this.autoTimer = null;
  }
  private oddsShort(m: MomentView): string {
    const s0 = m.odds.filter((o) => o.side === 0).reduce((a, o) => a + o.p, 0);
    return `${esc(m.sides[0])} ${Math.round(s0 * 100)}%`;
  }
  /** the odds of each side if a nudge of this shift were laid on it */
  private preview(m: MomentView, side: number, shift: number): number {
    const cur = m.hands.filter((h) => h.side === side).reduce((a, h) => a + h.shift, 0);
    const k = Math.exp(Math.min(MAX_SHIFT, cur + shift) - Math.min(MAX_SHIFT, cur));
    let mine = 0, other = 0;
    for (const o of m.odds) {
      if (o.side === side) mine += o.p * k;
      else other += o.p;
    }
    return mine / (mine + other);
  }
  private renderCard(): void {
    const r = this.result;
    if (r && !this.held.some((id) => this.pending.some((p) => p.id === id))) {
      const o = r.odds.find((x) => x.id === r.resolved);
      const side = o?.side ?? -1;
      this.card.className = `panel resolved side${side}`;
      this.card.innerHTML = `<button class="close" data-x aria-label="Close">×</button>` +
        `<div class="mo-kind">${esc(KINDS[r.kind]?.name ?? r.kind)} · Year ${r.year}</div><h2>${esc(r.title)}</h2>` +
        (r.resolved ? `<div class="mo-outcome">${esc(cap(label(r, r.resolved)))}<span class="sub"> · it had ${Math.round((o?.p ?? 0) * 100)}% odds</span></div>` : `<div class="mo-outcome sub">The moment passed: its cause was gone before the year turned.</div>`) +
        (r.text ? `<p class="mo-text">${esc(r.text)}</p>` : "") +
        `<div class="mo-actions"><button data-x>Close</button></div>`;
      return;
    }
    const m = this.pending.find((p) => p.id === this.held[this.shown]) ?? this.pending.find((p) => this.held.includes(p.id));
    if (!m) return this.hideCard();
    const favor = Infinity; // almighty: no Favor to spend (§41.4)
    const bar = m.odds.map((o) => `<span class="mo-seg side${o.side}" style="flex:${Math.max(0.5, o.p * 100)}" title="${esc(label(m, o.id))}: ${Math.round(o.p * 100)}%"></span>`).join("");
    const legend = m.odds.map((o) => `<li class="side${o.side}"><span class="sw"></span>${esc(cap(label(m, o.id)))} <b>${o.p < 0.01 ? "<1" : Math.round(o.p * 100)}%</b></li>`).join("");
    const hands = m.hands.length
      ? `<ul class="mo-hands">${m.hands.map((h) => `<li class="side${h.side}">${h.god === -1 ? `<span class="divine">✦</span>` : h.god === -2 ? `<span class="mortal">⚔</span>` : `<span class="godhand">☁</span>`} ${esc(h.text)}</li>`).join("")}</ul>`
      : "";
    const nudges = NUDGES.filter((n) => n.kinds.includes(m.kind));
    const col = (side: 0 | 1) => {
      const now = m.odds.filter((o) => o.side === side).reduce((a, o) => a + o.p, 0);
      return `<div class="mo-col side${side}"><div class="mo-side"><b>${esc(m.sides[side])}</b> <span class="sub">${Math.round(now * 100)}%</span></div>` +
        nudges.map((n) => {
          const c = TIERS[n.tier]?.cost ?? 0;
          const laid = m.hands.some((h) => h.god === -1 && h.power === n.id && h.side === side);
          const after = this.preview(m, side, n.shift);
          return `<button class="mo-nudge${n.visible ? " seen" : ""}" data-nudge="${n.id}" data-side="${side}" ${laid || c > favor ? "disabled" : ""} title="${n.visible ? "A sign everyone sees: if it comes true, it is believed" : "Unseen: no one will know"}">` +
            `${esc(n.name)}<span class="delta">${laid ? "laid" : `→ ${Math.round(after * 100)}%`}</span><span class="cost">${c}</span></button>`;
        }).join("") + `</div>`;
    };
    const refs = [
      ...m.refs.chars.map((id) => ["character", id]), ...m.refs.factions.map((id) => ["faction", id]),
      ...m.refs.settlements.map((id) => ["settlement", id]), ...m.refs.dragons.slice(0, 3).map((id) => ["dragon", id]),
    ] as [Ref["kind"], number][];
    const queue = this.held.length > 1 ? `<span class="mo-queue"><button data-prev ${this.shown ? "" : "disabled"}>‹</button> ${this.shown + 1} of ${this.held.length} <button data-next ${this.shown < this.held.length - 1 ? "" : "disabled"}>›</button></span>` : "";
    // the last outcome stays in view a moment when time stops again at once
    const prev = r && performance.now() - this.resultAt < 9000 && r.resolved
      ? `<div class="mo-prev side${r.odds.find((x) => x.id === r.resolved)?.side ?? -1}"><b>${esc(r.title)}:</b> ${esc(cap(label(r, r.resolved)))}.${r.text ? ` <span class="sub">${esc(r.text)}</span>` : ""}</div>` : "";
    this.card.className = "panel";
    this.card.innerHTML = prev + `<button class="close" data-x aria-label="Close (the Moment still waits)">×</button>` +
      `<div class="mo-kind">${esc(KINDS[m.kind]?.name ?? m.kind)} · Year ${m.year} · ${m.sagas.map((id) => this.dot(id)).join("")}${queue}</div>` +
      `<h2>${esc(m.title)}</h2><div class="mo-stakes">${esc(m.stakes)}</div>` +
      `<div class="mo-vs"><span class="side0">${esc(m.sides[0])}</span> <i>against</i> <span class="side1">${esc(m.sides[1])}</span></div>` +
      `<div class="mo-bar">${bar}</div><ul class="mo-legend">${legend}</ul>` + hands +
      `<div class="mo-nudges">${col(0)}${col(1)}</div>` +
      `<div class="mo-refs">${refs.map(([k, id]) => `<a class="ref" data-mref="${k}:${id}">${k === "character" ? "person" : k === "settlement" ? "town" : k === "faction" ? "realm" : k}</a>`).join(" · ")} <span class="sub">· open them for greater powers</span></div>` +
      `<div class="mo-actions"><button class="primary" data-unfold>Let it unfold</button>${this.held.length > 1 ? `<button data-unfold>Resolve all</button>` : ""}<button data-glimpse title="The Oracle's Glimpse: fifty years ahead">Glimpse</button>${this.settings.auto ? `<span class="sub mo-auto"></span>` : ""}</div>`;
    this.card.classList.remove("hidden");
    this.armAuto();
  }
  private armAuto(): void {
    if (!this.settings.auto || !this.held.length) return;
    if (!this.autoTimer) {
      this.autoEnd = performance.now() + this.settings.auto * 1000;
      const tick = () => {
        const left = Math.ceil((this.autoEnd - performance.now()) / 1000);
        const el = this.card.querySelector(".mo-auto");
        if (el) el.textContent = `unfolds by itself in ${Math.max(0, left)} s`;
        if (left <= 0) {
          this.autoTimer = null;
          return this.unfold();
        }
        this.autoTimer = setTimeout(tick, 500);
      };
      tick();
    }
  }
  private unfold(): void {
    if (this.autoTimer) clearTimeout(this.autoTimer);
    this.autoTimer = null;
    this.hooks.resume();
  }
  private onCardClick(ev: MouseEvent): void {
    const t = ev.target as HTMLElement;
    const q = (sel: string) => t.closest(sel) as HTMLElement | null;
    let el: HTMLElement | null;
    if (q("[data-x]")) {
      this.result = null;
      this.held = [];
      return this.hideCard();
    }
    if (q("[data-unfold]")) return this.unfold();
    if (q("[data-glimpse]")) return this.hooks.glimpse();
    if (q("[data-prev]")) {
      this.shown = Math.max(0, this.shown - 1);
      return this.renderCard();
    }
    if (q("[data-next]")) {
      this.shown = Math.min(this.held.length - 1, this.shown + 1);
      return this.renderCard();
    }
    if ((el = q("[data-mref]"))) {
      const [k, id] = el.dataset.mref!.split(":");
      return this.hooks.pick(k as Ref["kind"], Number(id));
    }
    if ((el = q("[data-nudge]"))) {
      const m = this.pending.find((p) => p.id === this.held[this.shown]) ?? this.pending.find((p) => this.held.includes(p.id));
      if (!m) return;
      // a nudge stops the auto-resolve clock: the god is at work
      if (this.autoTimer) clearTimeout(this.autoTimer);
      this.autoTimer = null;
      void this.sim.cast(el.dataset.nudge!, m.id, el.dataset.side).then((res) => {
        this.hooks.toast(res.ok ? `✦ ${res.msg}` : res.msg);
      });
    }
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** an outcome's words, with the sides' names in them */
const label = (m: MomentView, id: string) => (KINDS[m.kind]?.outcomes[id] ?? id).replace(/\{a\}/g, m.sides[0]).replace(/\{b\}/g, m.sides[1]);
