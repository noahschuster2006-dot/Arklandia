// Achievements (§30): unlocked ones are kept in the browser across worlds; a toast greets each new one, and the
// list shows them all, earned or not (the secret of how is in each description).
import { ACHIEVEMENTS } from "../sim/achievements";

const KEY = "arklandia.achievements";
interface Got { at: string; world: string; year: number }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export class Achievements {
  readonly el: HTMLElement;
  private got: Record<string, Got> = {};

  constructor(private toast: (msg: string) => void) {
    try {
      this.got = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    } catch {
      this.got = {};
    }
    this.el = document.createElement("div");
    this.el.id = "achievements";
    this.el.className = "panel hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "Achievements");
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-close]")) this.toggle(false);
    });
    document.addEventListener("keydown", (e) => {
      if (this.open && e.key === "Escape") this.toggle(false);
    });
  }

  get open(): boolean {
    return !this.el.classList.contains("hidden");
  }
  get count(): number {
    return ACHIEVEMENTS.filter((a) => this.got[a.id]).length;
  }

  unlock(ids: string[], world: string, year: number): void {
    let fresh = 0;
    for (const id of ids) {
      if (this.got[id]) continue;
      const a = ACHIEVEMENTS.find((x) => x.id === id);
      if (!a) continue;
      this.got[id] = { at: new Date().toISOString().slice(0, 10), world, year };
      if (fresh++ < 3) this.toast(`🏆 ${a.name}: ${a.desc}`);
    }
    if (fresh) {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.got));
      } catch {
        /* private mode: kept for this session only */
      }
      if (this.open) this.render();
    }
  }

  toggle(on = !this.open): void {
    this.el.classList.toggle("hidden", !on);
    if (on) this.render();
  }

  private render(): void {
    const groups: [string, string][] = [["watch", "The world"], ["god", "The god"], ["faction", "Faction Mode"]];
    this.el.innerHTML = `<button class="close" data-close aria-label="Close">✕</button>
      <h2>Achievements <small>${this.count} of ${ACHIEVEMENTS.length}</small></h2>
      ${groups.map(([g, label]) => {
        const list = ACHIEVEMENTS.filter((a) => a.group === g);
        if (!list.length) return "";
        return `<h3>${label}</h3><ul class="ach-list">${list.map((a) => {
          const got = this.got[a.id];
          return `<li class="${got ? "got" : ""}"><span class="ach-icon" aria-hidden="true">${got ? "🏆" : "·"}</span>
            <div><b>${esc(a.name)}</b><div class="muted">${esc(a.desc)}</div>${got ? `<div class="ach-when">${esc(got.world)}, Y${got.year} · ${got.at}</div>` : ""}</div></li>`;
        }).join("")}</ul>`;
      }).join("")}`;
  }
}
