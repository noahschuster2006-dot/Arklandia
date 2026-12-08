// The Catalog (§36.5): a browser of everything this world can make — faces, each culture's armoury and signature
// arms, the creatures known and those born of this world alone — with counts.
import type { CatalogView } from "../sim/catalog";
import { ARMOUR, cultureGear, lookCount } from "../sim/lookCode";
import { drawPortrait } from "../render/portrait";
import type { SimClient } from "./simClient";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
type Tab = "faces" | "armouries" | "creatures" | "counts";

export class CatalogPanel {
  readonly el: HTMLElement;
  open = false;
  private tab: Tab = "faces";
  private data: CatalogView | null = null;
  private filter = "";

  constructor(private sim: SimClient, private pick: (kind: "character" | "culture", id: number) => void) {
    this.el = document.createElement("div");
    this.el.id = "catalog";
    this.el.className = "modal hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "Catalog");
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      const tab = t.closest<HTMLElement>("[data-tab]");
      if (tab) {
        this.tab = tab.dataset.tab as Tab;
        return this.render();
      }
      if (t.closest("[data-close]") || t === this.el) return void this.toggle(false);
      const ch = t.closest<HTMLElement>("[data-char]");
      if (ch) {
        void this.toggle(false);
        return this.pick("character", Number(ch.dataset.char));
      }
      const cu = t.closest<HTMLElement>("[data-cul]");
      if (cu) {
        void this.toggle(false);
        return this.pick("culture", Number(cu.dataset.cul));
      }
    });
    this.el.addEventListener("input", (e) => {
      const i = e.target as HTMLInputElement;
      if (i.dataset.filter !== undefined) {
        this.filter = i.value.toLowerCase();
        for (const card of this.el.querySelectorAll<HTMLElement>(".cat-creature")) card.classList.toggle("hidden", !!this.filter && !card.dataset.text!.includes(this.filter));
      }
    });
    window.addEventListener("keydown", (e) => {
      if (this.open && e.key === "Escape") {
        e.stopPropagation();
        void this.toggle(false);
      }
    }, true);
  }

  async toggle(on = !this.open): Promise<void> {
    this.open = on;
    this.el.classList.toggle("hidden", !on);
    if (!on) return;
    this.el.innerHTML = `<div class="modal-card cat-card"><div class="sub" style="padding:40px;text-align:center">Opening the Catalog…</div></div>`;
    this.data = await this.sim.catalog();
    this.render();
  }

  private render(): void {
    const d = this.data;
    if (!d) return;
    const tabs: [Tab, string][] = [["faces", "Faces"], ["armouries", "Armouries"], ["creatures", "Creatures"], ["counts", "Counts"]];
    this.el.innerHTML = `<div class="modal-card cat-card">
      <div class="cat-head"><div><div class="kicker">The Catalog</div><h2>Everything this world can make</h2></div><button data-close title="Close (Esc)">✕</button></div>
      <div class="cat-tabs" role="tablist">${tabs.map(([id, n]) => `<button role="tab" data-tab="${id}" aria-selected="${this.tab === id}">${n}</button>`).join("")}</div>
      <div class="cat-body">${this.body(d)}</div></div>`;
    for (const cv of this.el.querySelectorAll<HTMLCanvasElement>("canvas[data-p]")) {
      const [list, i, size] = cv.dataset.p!.split(":");
      const seed = list === "f" ? d.faces[+i] : list === "w" ? d.cultures[+i].warrior : d.cultures[+i].sovereign;
      if (seed) drawPortrait(cv, seed, +size);
    }
  }

  private body(d: CatalogView): string {
    if (this.tab === "faces")
      return `<p class="sub">Every person wears one of <b>${lookCount()}</b> looks: hair, beard or ornament, eyes, nose, mouth, brows, ear-rings, markings, jewelry and colouring, given out so that no two people of a world ever share one. Another world deals them out anew. Here are some of the living.</p>
        <div class="cat-faces">${d.faces.map((f, i) => `<button class="cat-face" data-char="${f.id}" title="Open"><canvas data-p="f:${i}:84"></canvas></button>`).join("")}</div>`;
    if (this.tab === "armouries")
      return `<p class="sub">Each culture forges in its own manner: its harness, helm, crown and favoured metals, and a signature weapon for every age. Its generals and champions wear it over their realm's colours.</p>` +
        d.cultures.map((c, i) => {
          const era = c.warrior?.era ?? 1;
          const g = cultureGear(c.id, c.warrior?.world ?? 0, era);
          return `<div class="cat-culture"><div class="cat-pair">${c.warrior ? `<canvas data-p="w:${i}:96"></canvas>` : ""}${c.sovereign ? `<canvas data-p="s:${i}:96"></canvas>` : ""}</div>
            <div class="cat-cinfo"><h3><a class="ref" data-cul="${c.id}">${esc(c.name)}</a> <span class="sub">${esc(c.species)} · ${c.people} known people</span></h3>
            <div class="sub">${esc(ARMOUR.metal[g.metal])} ${esc(ARMOUR.body[g.body])}, ${esc(ARMOUR.pauldron[g.pauldron])} pauldrons, ${esc(ARMOUR.helm[g.helm])} helms; ${esc(ARMOUR.crown[g.crown])} crowns. Their mark: ${esc(c.motif)}. Smiths ${c.schools.map(esc).join(", ")}.</div>
            <ul class="cat-sigs">${c.signature.map((s) => `<li><span class="era">Age ${s.era}</span> <b>${esc(s.name)}</b>${s.name.includes(s.kind) ? "" : ` <span class="sub">${esc(s.kind)}</span>`}</li>`).join("")}</ul>
            <div class="sub">Worked in ${c.materials.map(esc).join(", ")}.</div></div></div>`;
        }).join("");
    if (this.tab === "creatures")
      return `<p class="sub">${d.creatures.filter((c) => !c.world).length} kinds are known in every world; <b>${d.creatures.filter((c) => c.world).length}</b> were born of this one alone and will never be seen again.</p>
        <input class="cat-filter" data-filter placeholder="Find a creature…" value="${esc(this.filter)}" />
        <div class="cat-creatures">${[...d.creatures].sort((a, b) => Number(b.world) - Number(a.world)).map((c) => `<div class="cat-creature${c.world ? " world" : ""}${this.filter && !(c.name + " " + c.desc).toLowerCase().includes(this.filter) ? " hidden" : ""}" data-text="${esc((c.name + " " + c.desc).toLowerCase())}">
          <b>${esc(c.name)}</b>${c.world ? ` <span class="tag">this world</span>` : ""}<span class="danger" title="Danger">${"◆".repeat(Math.max(1, Math.min(5, Math.round(c.danger * 5))))}</span><div class="sub">${esc(c.desc)}</div></div>`).join("")}</div>`;
    return `<div class="cat-counts">${d.counts.map(([k, n, s]) => `<div class="cat-count"><div class="n">${esc(n)}</div><div class="k">${esc(k)}</div><div class="sub">${esc(s)}</div></div>`).join("")}</div>`;
  }
}
