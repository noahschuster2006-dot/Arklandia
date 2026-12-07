// The family-tree viewer (A4): a House's members by generation with portraits, who each married (marriages
// across peoples marked), the cadet branches that split away (each opens its own tree), and the dragons the
// line has ridden. Lines that died out can be hidden; any branch can be folded; a card opens the inspector.
import { drawArmsThumb, drawPortrait } from "../render/portrait";
import type { FamilyTree, TreeNode } from "../sim/familyTree";
import type { Ref } from "../sim/view";
import { esc } from "./entityInspector";

export interface TreeHost {
  familyTree(house: number): Promise<FamilyTree | null>;
}

const W = 150, H = 92, GX = 14, GY = 46;

export class FamilyTreePanel {
  readonly el: HTMLElement;
  private stage: HTMLElement;
  private tree: FamilyTree | null = null;
  private onlyLiving = true;
  private folded = new Set<number>();
  private zoom = 1;
  private observer: IntersectionObserver | null = null;
  private trail: number[] = [];
  onOpen: (kind: Ref["kind"], id: number) => void = () => {};

  constructor(private host: TreeHost) {
    this.el = document.createElement("div");
    this.el.id = "ftree";
    this.el.className = "hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "Family tree");
    this.el.innerHTML = `<div class="ft-bar"></div><div class="ft-body"><div class="ft-stage"></div><aside class="ft-side"></aside></div>`;
    this.stage = this.el.querySelector(".ft-stage")!;
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => this.click(e));
    this.el.addEventListener("change", (e) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.a === "living") {
        this.onlyLiving = t.checked;
        this.layout();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (this.el.classList.contains("hidden")) return;
      if (e.key === "Escape") this.close();
      else if (e.key === "+" || e.key === "=") this.setZoom(this.zoom * 1.2);
      else if (e.key === "-") this.setZoom(this.zoom / 1.2);
    });
    this.stage.addEventListener("wheel", (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      this.setZoom(this.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    }, { passive: false });
  }

  get open(): boolean {
    return !this.el.classList.contains("hidden");
  }

  /** open a House's tree: "new" starts fresh, "push" remembers the current tree for Back, "back" returns */
  async show(house: number, mode: "new" | "push" | "back" = "new", focus?: number): Promise<void> {
    const t = await this.host.familyTree(house);
    if (!t) return;
    if (mode === "new") this.trail = [];
    else if (mode === "push" && this.tree && this.open && this.tree.house.id !== house) this.trail.push(this.tree.house.id);
    this.tree = t;
    this.folded.clear();
    this.onlyLiving = Object.keys(t.nodes).length > 60 && !(focus !== undefined && t.nodes[focus] && !t.nodes[focus].lives);
    this.el.classList.remove("hidden");
    this.bar();
    this.side();
    this.layout();
    const focused = focus !== undefined ? this.stage.querySelector(`.ft-card[data-id="${focus}"]`) : null;
    const root = this.stage.querySelector(`.ft-card[data-id="${t.roots.find((r) => t.nodes[r].lives) ?? t.roots[0]}"]`);
    focused?.classList.add("focus");
    (focused ?? root)?.scrollIntoView({ block: focused ? "center" : "start", inline: "center" });
  }

  close(): void {
    this.el.classList.add("hidden");
    this.observer?.disconnect();
    this.stage.innerHTML = "";
    this.trail = [];
  }

  private click(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    const a = t.closest("[data-a]") as HTMLElement | null;
    if (a) {
      const act = a.dataset.a;
      if (act === "close") return this.close();
      if (act === "back") { const h = this.trail.pop(); if (h !== undefined) void this.show(h, "back"); return; }
      if (act === "zin") return this.setZoom(this.zoom * 1.2);
      if (act === "zout") return this.setZoom(this.zoom / 1.2);
      if (act === "fold") {
        const id = Number(a.dataset.id);
        if (this.folded.has(id)) this.folded.delete(id);
        else this.folded.add(id);
        e.stopPropagation();
        return this.layout();
      }
      if (act === "branch") return void this.show(Number(a.dataset.id), "push");
      if (act === "house") return this.onOpen("house", Number(a.dataset.id));
    }
    const ref = t.closest("[data-ref]") as HTMLElement | null;
    if (ref) {
      const [kind, id] = ref.dataset.ref!.split(":");
      this.onOpen(kind as Ref["kind"], Number(id));
    }
  }

  private setZoom(z: number): void {
    const st = this.stage;
    const cx = (st.scrollLeft + st.clientWidth / 2) / this.zoom, cy = (st.scrollTop + st.clientHeight / 2) / this.zoom;
    this.zoom = Math.max(0.3, Math.min(1.6, z));
    const inner = this.stage.querySelector<HTMLElement>(".ft-inner");
    if (inner) {
      inner.style.transform = `scale(${this.zoom})`;
      const sz = this.stage.querySelector<HTMLElement>(".ft-size")!;
      sz.style.width = `${Number(inner.dataset.w) * this.zoom}px`;
      sz.style.height = `${Number(inner.dataset.h) * this.zoom}px`;
      st.scrollLeft = cx * this.zoom - st.clientWidth / 2;
      st.scrollTop = cy * this.zoom - st.clientHeight / 2;
    }
  }

  private bar(): void {
    const t = this.tree!;
    const h = t.house;
    const n = Object.keys(t.nodes).length;
    const status = h.extinct >= 0 ? `extinct since Y${h.extinct}` : `${t.living} living`;
    this.el.querySelector(".ft-bar")!.innerHTML =
      (this.trail.length ? `<button data-a="back" title="Back to the House this branch came from">‹</button>` : "") +
      `<canvas class="ft-arms"></canvas><b><a data-a="house" data-id="${h.id}">House ${esc(h.name)}</a></b>` +
      `<span class="ft-sub">${esc(h.species)}${h.bloodline ? " · dragon bloodline" : ""} · founded Y${h.founded} · ${status} · ${n} members over ${t.generations} generations` +
      `${t.marriagesAcross ? ` · ${t.marriagesAcross} marriages across peoples` : ""}${h.parent ? ` · branch of <a data-a="branch" data-id="${h.parent.id}">${esc(h.parent.name)}</a>` : ""}</span>` +
      `<label title="Hide lines that died out without heirs or branches"><input type="checkbox" data-a="living" ${this.onlyLiving ? "checked" : ""}/> Only lines that go on</label>` +
      `<button data-a="zout" title="Zoom out (−)">−</button><button data-a="zin" title="Zoom in (+)">+</button>` +
      `<button data-a="close" title="Close (Esc)">✕</button>`;
    drawArmsThumb(this.el.querySelector<HTMLCanvasElement>(".ft-arms")!, h.id, h.speciesId, undefined, h.bloodline, 30);
  }

  private side(): void {
    const t = this.tree!;
    const dragons = t.dragons.length
      ? `<ul>${t.dragons.map((d) => `<li><a data-ref="dragon:${d.id}">${esc(d.name)}</a>${d.alive ? "" : " †"}<div class="ft-note">ridden by <a data-ref="character:${d.rider}">${esc(d.riderName)}</a></div></li>`).join("")}</ul>`
      : `<div class="ft-note">No dragon has been ridden by this line.</div>`;
    const branches = t.branches.length
      ? `<ul>${t.branches.slice(0, 80).map((b) => `<li><a data-a="branch" data-id="${b.id}">${esc(b.name)}</a><div class="ft-note">Y${b.founded} · ${b.extinct >= 0 ? `extinct Y${b.extinct}` : `${b.living} living`}</div></li>`).join("")}</ul>${t.branches.length > 80 ? `<div class="ft-note">…and ${t.branches.length - 80} more</div>` : ""}`
      : `<div class="ft-note">No cadet branches.</div>`;
    this.el.querySelector(".ft-side")!.innerHTML =
      `<h3>Dragons of the line</h3>${dragons}<h3>Cadet branches (${t.branches.length})</h3>${branches}` +
      `<h3>Key</h3><div class="ft-note">⚭ married · <span class="ft-across">⚭</span> across peoples · 🐉 rider · ✦ mage · ⚔ champion · ⤷ founded a branch · † dead. Ctrl+wheel or +/− to zoom.</div>`;
  }

  /** a simple tidy tree: leaves take the next slot, parents sit over their children */
  private layout(): void {
    const t = this.tree!;
    const nodes = t.nodes;
    const kids = (n: TreeNode) => (this.folded.has(n.id) ? [] : n.children.filter((k) => !this.onlyLiving || nodes[k].lives));
    const pos = new Map<number, { x: number; y: number }>();
    let slot = 0;
    let maxDepth = 0;
    const place = (id: number, d: number): number => {
      const n = nodes[id];
      maxDepth = Math.max(maxDepth, d);
      const ks = kids(n);
      let x: number;
      if (!ks.length) x = slot++;
      else {
        const xs = ks.map((k) => place(k, d + 1));
        x = (xs[0] + xs[xs.length - 1]) / 2;
      }
      pos.set(id, { x, y: d });
      return x;
    };
    const roots = t.roots.filter((r) => !this.onlyLiving || nodes[r].lives);
    for (const r of roots.length ? roots : t.roots) {
      place(r, 0);
      slot += 0.4;
    }
    const w = Math.max(1, slot) * (W + GX) + GX, h = (maxDepth + 1) * (H + GY) + GY;
    const px = (p: { x: number; y: number }) => ({ x: GX + p.x * (W + GX), y: GY / 2 + p.y * (H + GY) });
    let lines = "";
    let cards = "";
    for (const [id, p] of pos) {
      const n = nodes[id];
      const a = px(p);
      for (const k of kids(n)) {
        const b = px(pos.get(k)!);
        const midY = a.y + H + GY / 2;
        lines += `<path d="M${a.x + W / 2},${a.y + H} V${midY} H${b.x + W / 2} V${b.y}" class="${nodes[k].lives ? "" : "dim"}"/>`;
      }
      cards += this.card(n, a.x, a.y);
    }
    this.observer?.disconnect();
    this.stage.innerHTML = `<div class="ft-size" style="width:${w * this.zoom}px;height:${h * this.zoom}px"><div class="ft-inner" data-w="${w}" data-h="${h}" style="width:${w}px;height:${h}px;transform:scale(${this.zoom})">` +
      `<svg width="${w}" height="${h}">${lines}</svg>${cards}</div></div>`;
    // portraits are drawn as cards scroll into view: big Houses have hundreds
    this.observer = new IntersectionObserver((ents) => {
      for (const e of ents) {
        if (!e.isIntersecting) continue;
        const cv = e.target as HTMLCanvasElement;
        this.observer!.unobserve(cv);
        const n = nodes[Number(cv.dataset.id)];
        if (n) drawPortrait(cv, n.portrait, 40);
      }
    }, { root: this.stage, rootMargin: "200px" });
    for (const cv of this.stage.querySelectorAll("canvas.ft-face")) this.observer.observe(cv);
  }

  private card(n: TreeNode, x: number, y: number): string {
    const years = `${n.born}–${n.died >= 0 ? n.died : ""}`;
    const marks = (n.rider ? "🐉" : "") + (n.mage ? "✦" : "") + (n.champion ? "⚔" : "");
    const sp = n.spouse;
    const spouse = sp
      ? `<div class="ft-spouse">${sp.foreign ? `<span class="ft-across" title="Married across peoples">⚭</span>` : "⚭"} <a data-ref="character:${sp.id}">${esc(sp.name)}</a>` +
        `<span class="ft-of"> ${sp.foreign ? `${esc(sp.species)}${sp.culture ? `, ${esc(sp.culture)}` : ""}` : sp.houseName ? esc(sp.houseName) : ""}</span></div>`
      : "";
    const shown = n.children.filter((k) => !this.onlyLiving || this.tree!.nodes[k].lives).length;
    const fold = shown ? `<button class="ft-fold" data-a="fold" data-id="${n.id}" title="${this.folded.has(n.id) ? "Show" : "Fold"} descendants">${this.folded.has(n.id) ? `+${shown}` : "−"}</button>` : "";
    const branch = n.branch ? `<div class="ft-branch"><a data-a="branch" data-id="${n.branch.id}">⤷ House ${esc(n.branch.name)}</a></div>` : "";
    const sub = n.title || n.role || "";
    return `<div data-id="${n.id}" class="ft-card${n.died >= 0 ? " dead" : ""}${n.lives ? "" : " dim"}${n.sex === 0 ? " f" : " m"}" style="left:${x}px;top:${y}px">` +
      `<canvas class="ft-face" data-id="${n.id}" width="40" height="40"></canvas>` +
      `<div class="ft-txt"><a class="ft-name" data-ref="character:${n.id}">${esc(n.name)}${n.died >= 0 ? " †" : ""}</a>` +
      `<div class="ft-meta">${years}${marks ? ` <span class="ft-marks">${marks}</span>` : ""}</div>` +
      `${sub ? `<div class="ft-meta">${esc(sub)}</div>` : ""}${n.dragon ? `<div class="ft-meta"><a data-ref="dragon:${n.dragon.id}">🐉 ${esc(n.dragon.name)}</a></div>` : ""}</div>` +
      spouse + branch + fold + `</div>`;
  }
}
