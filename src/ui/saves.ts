// Saves (M9b): put a world away and take it up again. Slots live in the browser's IndexedDB; any save can also be
// exported as a .ark file and imported on another machine. The worker packs and unpacks the world itself.
import { readSaveHeader, type SaveHeader } from "../worker/saveFile";
import { esc } from "./entityInspector";

interface Slot {
  id: string;
  header: SaveHeader;
  file: Blob;
}

const DB = "arklandia";
const STORE = "saves";

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => {
    const r = f(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export interface SavesHost {
  save(name: string): Promise<Blob>;
  /** rebuild the UI and the worker from a save file */
  load(file: Blob, header: SaveHeader): Promise<void>;
  /** a default name for a new save */
  defaultName(): string;
  toast(text: string): void;
}

export class SavesPanel {
  readonly el: HTMLElement;
  private busy = false;

  constructor(private host: SavesHost) {
    this.el = document.createElement("div");
    this.el.id = "saves";
    this.el.className = "panel hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "Saved worlds");
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => void this.click(e));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.open) this.toggle(false);
    });
  }

  get open(): boolean {
    return !this.el.classList.contains("hidden");
  }

  toggle(on = !this.open): void {
    this.el.classList.toggle("hidden", !on);
    if (on) void this.render();
  }

  private async list(): Promise<Slot[]> {
    try {
      const all = await tx<Slot[]>("readonly", (s) => s.getAll() as IDBRequest<Slot[]>);
      return all.sort((a, b) => b.header.saved.localeCompare(a.header.saved));
    } catch {
      return [];
    }
  }

  private async render(): Promise<void> {
    const slots = await this.list();
    const rows = slots.map((s) => {
      const h = s.header;
      const when = new Date(h.saved).toLocaleString();
      return `<li><div><b>${esc(h.name)}</b><div class="sub">Year ${h.year} · ${esc(h.mode.replace(/_/g, " ").toLowerCase())} · seed ${h.seed} · ${(s.file.size / 1e6).toFixed(1)} MB · ${esc(when)}</div></div>` +
        `<span class="sv-acts"><button data-load="${s.id}">Load</button><button data-export="${s.id}" title="Download as a .ark file">Export</button><button data-del="${s.id}" title="Delete">✕</button></span></li>`;
    }).join("");
    this.el.innerHTML = `<button class="close" data-close aria-label="Close">✕</button><h2>Saved worlds</h2>` +
      `<div class="sv-new"><input type="text" id="sv-name" value="${esc(this.host.defaultName())}" aria-label="Name of the save"><button class="primary" data-save>Save this world</button></div>` +
      `<ul class="sv-list">${rows || `<li class="sub">No saves yet.</li>`}</ul>` +
      `<div class="sv-foot"><label class="sv-import">Import a .ark file… <input type="file" accept=".ark,application/octet-stream" hidden></label>` +
      `<span class="sub">Saves keep the whole world: every person, record and random thread, so history goes on exactly as it would have.</span></div>`;
    this.el.querySelector<HTMLInputElement>("input[type=file]")!.onchange = (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (f) void this.importFile(f);
    };
  }

  private async click(e: MouseEvent): Promise<void> {
    const t = e.target as HTMLElement;
    const q = (sel: string) => t.closest(sel) as HTMLElement | null;
    if (q("[data-close]")) return this.toggle(false);
    if (this.busy) return;
    let el: HTMLElement | null;
    if (q("[data-save]")) {
      const name = (this.el.querySelector<HTMLInputElement>("#sv-name")!.value || this.host.defaultName()).slice(0, 80);
      await this.work("Saving…", async () => {
        const file = await this.host.save(name);
        const header = await readSaveHeader(file);
        if (!header) throw new Error("The save could not be read back.");
        await tx("readwrite", (s) => s.put({ id: `${Date.now()}`, header, file }));
        this.host.toast(`💾 Saved “${name}” (Year ${header.year}).`);
      });
      return this.render();
    }
    if ((el = q("[data-load]"))) {
      const slot = await tx<Slot>("readonly", (s) => s.get(el!.dataset.load!) as IDBRequest<Slot>);
      if (slot) await this.work("Loading…", () => this.host.load(slot.file, slot.header));
      return this.toggle(false);
    }
    if ((el = q("[data-export]"))) {
      const slot = await tx<Slot>("readonly", (s) => s.get(el!.dataset.export!) as IDBRequest<Slot>);
      if (slot) download(slot.file, `${slot.header.name.replace(/[^\w\- ]+/g, "").trim() || "arklandia"} - Y${slot.header.year}.ark`);
      return;
    }
    if ((el = q("[data-del]"))) {
      await tx("readwrite", (s) => s.delete(el!.dataset.del!));
      return this.render();
    }
  }

  private async importFile(f: File): Promise<void> {
    const header = await readSaveHeader(f);
    if (!header) return this.host.toast("That file is not an Arklandia save.");
    await tx("readwrite", (s) => s.put({ id: `${Date.now()}`, header, file: f }));
    this.host.toast(`Imported “${header.name}”.`);
    await this.render();
  }

  private async work(label: string, f: () => Promise<void>): Promise<void> {
    this.busy = true;
    this.el.classList.add("busy");
    this.el.dataset.busy = label;
    try {
      await f();
    } catch (err) {
      this.host.toast(`Something went wrong: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.busy = false;
      this.el.classList.remove("busy");
    }
  }
}

function download(blob: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
