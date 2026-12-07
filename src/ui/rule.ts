// Faction Mode (§2.6): the ruler's desk. It shows the realm you lead and sets its policies; every order is an act
// ("rule:…") that the sim records, so a ruled world replays like a god's.
import type { PlayerView } from "../sim/faction";
import { SPECIES } from "../sim/content";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n.toLocaleString());

const POLICIES: { key: "war" | "expand" | "dragons" | "flights"; label: string; opts: [string, string][] }[] = [
  { key: "war", label: "War", opts: [["peaceful", "Peaceful"], ["defensive", "Defensive"], ["opportunist", "Opportunist"], ["aggressive", "Aggressive"]] },
  { key: "expand", label: "Settling", opts: [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]] },
  { key: "dragons", label: "Dragons", opts: [["leave", "Leave be"], ["normal", "As usual"], ["steal", "Steal eggs"], ["hunt", "Hunt"]] },
  { key: "flights", label: "Riders' flights", opts: [["forbid", "Forbid"], ["ruler", "Rider's choice"], ["order", "Order them"]] },
];

export interface RuleHooks {
  cast: (power: string, target: number, param?: string) => Promise<{ ok: boolean; msg: string }>;
  toast: (msg: string) => void;
  pick: (faction: number) => void;
}

export class RulePanel {
  readonly el: HTMLElement;
  private view: PlayerView | null = null;
  private key = "";
  private at = 0;

  constructor(private hooks: RuleHooks) {
    this.el = document.createElement("div");
    this.el.id = "rule";
    this.el.className = "panel hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "Rule your realm");
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => void this.onClick(e));
    this.el.addEventListener("change", (e) => void this.onChange(e));
    document.addEventListener("keydown", (e) => {
      if (this.open && e.key === "Escape") this.toggle(false);
    });
  }

  get open(): boolean {
    return !this.el.classList.contains("hidden");
  }

  toggle(on = !this.open): void {
    this.el.classList.toggle("hidden", !on);
    if (on) this.render(true);
  }

  update(v: PlayerView | null | undefined): void {
    this.view = v ?? null;
    if (this.open) this.render(false);
  }

  private render(force: boolean): void {
    const v = this.view;
    // don't rebuild while the player is using a select
    // don't rebuild under the player's hand, nor more than once a second
    if (!force && (this.el.matches(":hover") || this.el.contains(document.activeElement) || performance.now() - this.at < 1000)) return;
    this.at = performance.now();
    if (!v) {
      this.el.innerHTML = `<button class="close" data-close title="Close">✕</button><h2>No realm</h2><p class="note">Your people have no realm yet. Wait for them to found one: you will lead the first that rises.</p>`;
      return;
    }
    const key = JSON.stringify(v);
    if (!force && key === this.key) return;
    this.key = key;
    const sp = SPECIES[v.species];
    const pol = POLICIES.map((p) =>
      `<label class="rule-pol"><span>${p.label}</span><select data-policy="${p.key}">${p.opts.map(([k, n]) => `<option value="${k}"${v.policy[p.key] === k ? " selected" : ""}>${n}</option>`).join("")}</select></label>`).join("");
    const research = `<label class="rule-pol"><span>Research</span><select data-research>` +
      `<option value="">Let scholars choose</option>` +
      `<optgroup label="Favour a line">${v.research.lines.map((l) => `<option value="line:${l}"${v.policy.line === l ? " selected" : ""}>${esc(l[0].toUpperCase() + l.slice(1))}</option>`).join("")}</optgroup>` +
      `<optgroup label="Aim for">${v.research.next.map((t) => `<option value="${t.id}"${v.research.target === t.id ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</optgroup>` +
      `</select></label>`;
    const wars = v.wars.length
      ? `<ul class="rule-list">${v.wars.map((w) => `<li><span><b>${esc(w.name)}</b> against <a data-faction="${w.enemy}">${esc(w.enemyName)}</a></span><span class="sub">${w.years} yr · ${num(w.deaths)} dead · ${w.taken} towns taken${w.attacker ? " · you attacked" : ""}</span><button data-peace="${w.id}">Sue for peace</button></li>`).join("")}</ul>`
      : `<p class="note">At peace.</p>`;
    const nb = v.neighbours.length
      ? `<ul class="rule-list">${v.neighbours.map((n) => `<li><a data-faction="${n.id}">${esc(n.name)}</a><span class="sub">${num(n.pop)} people · ${n.strength >= 1.3 ? "stronger" : n.strength <= 0.7 ? "weaker" : "a match"} · ${n.relation > 0.3 ? "friendly" : n.relation < -0.3 ? "hostile" : "wary"}</span>${n.atWar ? `<span class="tag war">at war</span>` : `<button data-war="${n.id}" title="Declare war">⚔ War</button>`}</li>`).join("")}</ul>`
      : `<p class="note">No realm knows of yours yet.</p>`;
    const led = v.led.length > 1 ? `<h3>Realms you have led</h3><ol class="rule-led">${v.led.map((l) => `<li>${esc(l.name)} <span class="sub">from year ${l.from}</span></li>`).join("")}</ol>` : "";
    this.el.innerHTML = `<button class="close" data-close title="Close">✕</button>` +
      `<div class="kicker">You rule</div><h2><a data-faction="${v.faction}">${esc(v.name)}</a></h2>` +
      `<div class="sub">${esc(sp?.plural ?? v.species)} · ruled by ${esc(v.ruler)}${v.house ? ` of House ${esc(v.house)}` : ""}</div>` +
      `<div class="rule-stats"><span><b>${num(v.pop)}</b> people</span><span><b>${v.towns}</b> towns</span><span><b>${Math.round(v.stability * 100)}%</b> stable</span><span><b>${num(v.strength)}</b> strength</span><span><b>${v.riders}</b> riders</span><span><b>${v.research.known}</b> techs</span></div>` +
      `<h3>Policy</h3><div class="rule-pols">${pol}${research}</div>` +
      `<h3>Wars</h3>${wars}<h3>Neighbours</h3>${nb}${led}` +
      `<p class="note">Your realm still has a mind of its own: policies tilt its choices; they don't make them. If it falls, you lead its heir.</p>`;
  }

  private async onClick(e: Event): Promise<void> {
    const t = e.target as HTMLElement;
    if (t.closest("[data-close]")) return this.toggle(false);
    const f = t.closest<HTMLElement>("[data-faction]");
    if (f) return this.hooks.pick(Number(f.dataset.faction));
    const war = t.closest<HTMLElement>("[data-war]");
    if (war) return this.order("rule:war", Number(war.dataset.war));
    const peace = t.closest<HTMLElement>("[data-peace]");
    if (peace) return this.order("rule:peace", Number(peace.dataset.peace));
  }

  private async onChange(e: Event): Promise<void> {
    const s = e.target as HTMLSelectElement;
    if (s.dataset.policy) return this.order("rule:policy", -1, `${s.dataset.policy}=${s.value}`);
    if (s.dataset.research !== undefined) {
      if (s.value.startsWith("line:")) return this.order("rule:policy", -1, `line=${s.value.slice(5)}`);
      await this.order("rule:policy", -1, "line=");
      return this.order("rule:research", -1, s.value);
    }
  }

  private async order(power: string, target: number, param?: string): Promise<void> {
    const r = await this.hooks.cast(power, target, param);
    if (r.msg) this.hooks.toast(r.msg);
    this.key = "";
  }
}
