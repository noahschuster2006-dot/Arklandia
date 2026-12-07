// The Chronicle panel (§14.3): a live, filterable history of the world.
import { sceneKindOf } from "./eventScene";
import type { ChronicleEntry } from "../sim/state";
import { esc } from "./entityInspector";

const MAX = 4000;

export class ChroniclePanel {
  private entries: ChronicleEntry[] = [];
  private minImp = 3;
  private list: HTMLElement;
  private dirty = false;
  onPick: (e: ChronicleEntry) => void = () => {};
  /** replay an event's scene (A2) */
  onScene: (e: ChronicleEntry) => void = () => {};
  byId(id: number): ChronicleEntry | undefined {
    return this.entries.find((e) => e.id === id);
  }

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="chron-head">
        <span class="title">Chronicle</span>
        <select id="chron-filter" aria-label="Filter chronicle">
          <option value="1">Everything</option>
          <option value="2">Most things</option>
          <option value="3" selected>Notable</option>
          <option value="4">Major</option>
          <option value="5">Epochal</option>
        </select>
        <button class="collapse" title="Collapse">–</button>
      </div>
      <ol class="chron-list"></ol>`;
    this.list = root.querySelector(".chron-list")!;
    (root.querySelector("#chron-filter") as HTMLSelectElement).onchange = (e) => {
      this.minImp = Number((e.target as HTMLSelectElement).value);
      this.rebuild();
    };
    (root.querySelector(".collapse") as HTMLButtonElement).onclick = () => root.classList.toggle("collapsed");
    this.list.addEventListener("click", (ev) => {
      const li = (ev.target as HTMLElement).closest("li[data-i]") as HTMLElement | null;
      if (!li) return;
      const e = this.entries.find((x) => x.id === Number(li.dataset.i));
      if (!e) return;
      if ((ev.target as HTMLElement).closest(".replay")) {
        ev.stopPropagation();
        return this.onScene(e);
      }
      this.onPick(e);
    });
  }

  reset(): void {
    this.entries = [];
    this.list.innerHTML = "";
  }

  add(entries: ChronicleEntry[]): void {
    if (!entries.length) return;
    this.entries.push(...entries);
    if (this.entries.length > MAX) this.entries.splice(0, this.entries.length - MAX);
    const atTop = this.list.scrollTop < 8;
    const html = entries.filter((e) => e.imp >= this.minImp).reverse().map(item).join("");
    if (html) {
      this.list.insertAdjacentHTML("afterbegin", html);
      this.dirty = true;
    }
    if (!atTop) this.list.scrollTop += 0; // keep the reader's place
    if (this.dirty && this.list.childElementCount > 600) {
      while (this.list.childElementCount > 500) this.list.lastElementChild!.remove();
      this.dirty = false;
    }
  }

  /** Forget entries after this id (an act was undone, §2.5). */
  truncate(lastId: number): void {
    const n = this.entries.length;
    this.entries = this.entries.filter((e) => e.id <= lastId);
    if (this.entries.length !== n) this.rebuild();
  }

  private rebuild(): void {
    const shown = this.entries.filter((e) => e.imp >= this.minImp).slice(-500).reverse();
    this.list.innerHTML = shown.map(item).join("");
  }
}

function item(e: ChronicleEntry): string {
  // the god's own acts carry a mark: ✦ where mortals saw it, ✧ where it went unseen (§2.5)
  const mark = e.divine ? `<span class="divine ${e.divine === "seen" ? "seen" : "unseen"}" title="${e.divine === "seen" ? "Your act, and seen as one" : "Your act, unseen by mortals"}">${e.divine === "seen" ? "✦" : "✧"}</span>` : "";
  const replay = e.imp >= 3 && sceneKindOf(e) ? `<button class="replay" title="Play this moment's scene" aria-label="Play scene">▶</button>` : "";
  return `<li class="imp${e.imp}${e.divine ? " divine-act" : ""}" data-i="${e.id}"><span class="yr">Year ${e.year}${replay}</span><span class="tx">${mark}${esc(e.text)}</span></li>`;
}
