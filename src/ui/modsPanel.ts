// The Mods panel (§30): the mods in the game's mods folder and those imported in the browser, each with an on/off
// switch and a load order; what was applied and any problems found when this page loaded. Changes apply on reload,
// because mods are merged before the game starts.
import { saveModList, validateMod, type ModEntry, type ModFile } from "../mods";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export class ModsPanel {
  readonly el: HTMLElement;
  private list: ModEntry[];
  private dirty = false;

  constructor(private toast: (m: string) => void) {
    this.list = [...(globalThis.__arkMods?.list ?? [])];
    this.el = document.createElement("div");
    this.el.id = "mods";
    this.el.className = "panel hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "Mods");
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => this.click(e));
    this.el.addEventListener("change", (e) => this.change(e));
    document.addEventListener("keydown", (e) => {
      if (this.open && e.key === "Escape") this.toggle(false);
    });
  }

  get open(): boolean {
    return !this.el.classList.contains("hidden");
  }
  toggle(on = !this.open): void {
    this.el.classList.toggle("hidden", !on);
    if (on) this.render();
  }

  private render(): void {
    const rep = globalThis.__arkMods?.report;
    const sorted = [...this.list].sort((a, b) => (a.mod.order ?? 100) - (b.mod.order ?? 100) || a.mod.id.localeCompare(b.mod.id));
    this.el.innerHTML = `<button class="close" data-close aria-label="Close">✕</button>
      <h2>Mods</h2>
      <p class="muted">A mod is a JSON file that adds to or changes the game's content: peoples, dragons, techs, powers,
      start modes and more. Put mods in the game's <code>mods</code> folder (and list them in <code>mods/index.json</code>),
      or import them here. Mods load in order, lowest first, and take effect when the game reloads.</p>
      ${sorted.length ? `<ul class="mod-list">${sorted.map((e) => `<li>
          <label><input type="checkbox" data-on="${esc(e.mod.id)}" ${e.enabled ? "checked" : ""}/>
          <b>${esc(e.mod.name ?? e.mod.id)}</b> ${e.mod.version ? `<small>v${esc(e.mod.version)}</small>` : ""}</label>
          <div class="muted">${esc(e.mod.description ?? Object.keys(e.mod.data).join(", "))} · ${e.source === "folder" ? "mods folder" : "imported"}</div>
          <div class="mod-acts">Order <input type="number" data-order="${esc(e.mod.id)}" value="${e.mod.order ?? 100}" ${e.source === "folder" ? "disabled" : ""} aria-label="Load order"/>
          ${e.source === "imported" ? `<button data-remove="${esc(e.mod.id)}">Remove</button>` : ""}</div></li>`).join("")}</ul>` : `<p>No mods yet.</p>`}
      <div class="mod-foot">
        <label class="mod-import">📂 Import a mod file… <input type="file" accept=".json,application/json" hidden data-import/></label>
        <button data-reload class="${this.dirty ? "primary" : ""}">Reload to apply</button>
      </div>
      ${rep?.applied.length ? `<p class="muted">Loaded now: ${rep.applied.map(esc).join(", ")}</p>` : ""}
      ${rep?.errors.length ? `<details open><summary>${rep.errors.length} problem${rep.errors.length > 1 ? "s" : ""} found</summary><ul class="mod-errors">${rep.errors.slice(0, 50).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}`;
  }

  private click(e: Event): void {
    const t = e.target as HTMLElement;
    if (t.closest("[data-close]")) return this.toggle(false);
    if (t.closest("[data-reload]")) return location.reload();
    const rm = t.closest("[data-remove]") as HTMLElement | null;
    if (rm) {
      this.list = this.list.filter((x) => x.mod.id !== rm.dataset.remove);
      this.commit();
    }
  }

  private change(e: Event): void {
    const t = e.target as HTMLInputElement;
    if (t.dataset.on) {
      const m = this.list.find((x) => x.mod.id === t.dataset.on);
      if (m) m.enabled = t.checked;
      this.commit();
    } else if (t.dataset.order) {
      const m = this.list.find((x) => x.mod.id === t.dataset.order);
      if (m) m.mod.order = Number(t.value) || 0;
      this.commit();
    } else if (t.dataset.import !== undefined && t.files?.[0]) {
      void t.files[0].text().then((txt) => {
        let mod: ModFile;
        try {
          mod = JSON.parse(txt);
        } catch {
          return this.toast("That file is not JSON.");
        }
        const bad = validateMod(mod);
        if (bad) return this.toast(`Not a mod: ${bad}.`);
        this.list = this.list.filter((x) => x.mod.id !== mod.id);
        this.list.push({ mod, enabled: true, source: "imported" });
        this.commit();
        this.toast(`🧩 ${mod.name ?? mod.id} added. Reload to apply.`);
      });
    }
  }

  private commit(): void {
    this.dirty = true;
    saveModList(this.list);
    this.render();
  }
}
