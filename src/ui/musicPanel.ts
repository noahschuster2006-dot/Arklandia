// The Songbook panel (§42.2): what is playing, the controls, and the catalogue of all 500 songs to search, filter,
// favourite and play. A chip in the bottom bar shows the song and opens the panel; M toggles it, N skips.
import type { Music } from "./music";
import { INSTRUMENT_NAMES, SONGS, SONG_BY_ID, STYLES, keyName, type SongDef } from "./songbook";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const describe = (s: SongDef) => `${STYLES[s.style]?.name ?? s.style} · ${keyName(s)} · ${s.bpm} bpm · ${s.meter} · ${INSTRUMENT_NAMES[s.lead] ?? s.lead}`;

export class MusicPanel {
  readonly el: HTMLElement;
  private chip: HTMLButtonElement;
  private filter = { q: "", style: "", fav: false };

  constructor(private music: Music, footer: HTMLElement) {
    this.chip = document.createElement("button");
    this.chip.id = "nowplaying";
    this.chip.dataset.tip = "The Songbook: what is playing. Click to see the player and all 500 songs (M). N skips to the next song.";
    footer.appendChild(this.chip);
    this.chip.onclick = () => this.toggle();

    this.el = document.createElement("section");
    this.el.id = "musicpanel";
    this.el.className = "panel hidden";
    this.el.setAttribute("aria-label", "The Songbook");
    document.body.appendChild(this.el);
    const counts: Record<string, number> = {};
    for (const s of SONGS) counts[s.style] = (counts[s.style] ?? 0) + 1;
    this.el.innerHTML = `
      <header><b>♫ The Songbook</b><span class="sub">${SONGS.length} songs</span><button class="mp-close" aria-label="Close the Songbook" data-tip="Close (M)">✕</button></header>
      <div class="mp-now">
        <div class="mp-title"></div>
        <div class="mp-sub sub"></div>
        <div class="mp-bar"><div></div></div>
        <div class="mp-time sub"></div>
        <div class="mp-ctrl">
          <button data-mp="prev" data-tip="Previous song (or back to the start of this one)">⏮</button>
          <button data-mp="play" class="primary" data-tip="Pause or play the music">⏸</button>
          <button data-mp="next" data-tip="Next song (N)">⏭</button>
          <button data-mp="shuffle" data-tip="Shuffle: a random pass through all 500 songs before any repeats. Off: in catalogue order.">🔀</button>
          <button data-mp="fav" data-tip="Add this song to your favourites (they come up twice as often)">♡</button>
        </div>
        <label class="mp-opt" data-tip="The shuffle leans to the world's mood: war brings marches and battle songs, dark years and plague bring laments and hymns, dragons in the air bring dragon epics, the coast brings shanties"><input type="checkbox" data-mp="follow"/> Follow the world's mood</label>
        <label class="mp-opt">Music <select data-mp="source" data-tip="The Songbook's 500 songs, or the adaptive world score that follows the camera">
          <option value="songbook">The Songbook (500 songs)</option><option value="world">World score (adaptive)</option></select></label>
        <div class="mp-heard sub"></div>
      </div>
      <div class="mp-find">
        <input type="search" data-mp="q" placeholder="Search songs…" aria-label="Search songs" spellcheck="false"/>
        <select data-mp="style" aria-label="Filter by style" data-tip="Show one style of song">
          <option value="">Every style</option>${Object.entries(STYLES).map(([k, v]) => `<option value="${k}">${esc(v.name)} (${counts[k] ?? 0})</option>`).join("")}
        </select>
        <button data-mp="favonly" aria-pressed="false" data-tip="Show only your favourites">♥</button>
      </div>
      <ol class="mp-list"></ol>`;
    this.el.addEventListener("click", (e) => this.onClick(e));
    this.el.addEventListener("input", (e) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.mp === "q") { this.filter.q = t.value.toLowerCase(); this.renderList(); }
    });
    this.el.addEventListener("change", (e) => {
      const t = e.target as HTMLInputElement & HTMLSelectElement;
      if (t.dataset.mp === "style") { this.filter.style = t.value; this.renderList(); }
      else if (t.dataset.mp === "follow") { this.music.book.follow = t.checked; this.music.book.save(); }
      else if (t.dataset.mp === "source") this.music.setSource(t.value as "songbook" | "world");
    });
    window.addEventListener("keydown", (e) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "m" || e.key === "M") this.toggle();
      else if (e.key === "n" || e.key === "N") this.music.next();
    });
    music.book.onChange = () => this.refresh();
    this.refresh();
    this.renderList();
    // the chip and the bar keep time
    window.setInterval(() => this.tickTime(), 500);
  }

  toggle(): void {
    const open = this.el.classList.toggle("hidden") === false;
    if (open) {
      this.refresh();
      this.el.querySelector(".mp-list li.on")?.scrollIntoView({ block: "center" });
    }
  }

  private onClick(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    if (t.closest(".mp-close")) return void this.el.classList.add("hidden");
    const b = t.closest<HTMLElement>("[data-mp]");
    const m = this.music, book = m.book;
    switch (b?.dataset.mp) {
      case "prev": return m.prev();
      case "next": return m.next();
      case "play": return m.togglePause();
      case "shuffle": book.shuffle = !book.shuffle; book.save(); return this.refresh();
      case "fav": if (book.current) book.toggleFav(book.current.id); return;
      case "favonly": this.filter.fav = !this.filter.fav; b.setAttribute("aria-pressed", String(this.filter.fav)); return this.renderList();
    }
    const heart = t.closest<HTMLElement>("[data-heart]");
    if (heart) {
      book.toggleFav(heart.dataset.heart!);
      heart.textContent = book.fav.has(heart.dataset.heart!) ? "♥" : "♡";
      return;
    }
    const li = t.closest<HTMLElement>("li[data-song]");
    if (li) m.playSong(SONG_BY_ID[li.dataset.song!]);
  }

  private refresh(): void {
    const m = this.music, book = m.book, s = book.current;
    const world = book.source === "world";
    this.chip.textContent = world ? "♫ World score" : s ? `♫ ${s.title}` : "♫ Songbook";
    this.chip.classList.toggle("paused", m.paused);
    const q = <T extends HTMLElement>(sel: string) => this.el.querySelector(sel) as T;
    q(".mp-title").textContent = world ? "The world score" : s ? `${s.n}. ${s.title}` : "Click anywhere to begin the music";
    q(".mp-sub").textContent = world ? "Adaptive music that follows the camera: its people, its era, war and plague." : s ? describe(s) : "";
    q<HTMLButtonElement>("[data-mp=play]").textContent = m.paused || !s ? "▶" : "⏸";
    q<HTMLButtonElement>("[data-mp=shuffle]").setAttribute("aria-pressed", String(book.shuffle));
    q<HTMLButtonElement>("[data-mp=fav]").textContent = s && book.fav.has(s.id) ? "♥" : "♡";
    q<HTMLInputElement>("[data-mp=follow]").checked = book.follow;
    q<HTMLSelectElement>("[data-mp=source]").value = book.source;
    q(".mp-heard").textContent = `Heard ${book.heard} of ${SONGS.length} this round · ${book.fav.size} favourite${book.fav.size === 1 ? "" : "s"}`;
    for (const li of this.el.querySelectorAll<HTMLElement>(".mp-list li.on")) li.classList.remove("on");
    if (s) this.el.querySelector(`.mp-list li[data-song="${s.id}"]`)?.classList.add("on");
    this.tickTime();
  }

  private tickTime(): void {
    const { pos, dur } = this.music.progress;
    if (this.el.classList.contains("hidden")) return;
    (this.el.querySelector(".mp-bar div") as HTMLElement).style.width = `${dur ? Math.min(100, (pos / dur) * 100) : 0}%`;
    this.el.querySelector(".mp-time")!.textContent = dur ? `${clock(pos)} / ${clock(dur)}` : "";
  }

  private renderList(): void {
    const f = this.filter, book = this.music.book;
    const list = SONGS.filter((s) => (!f.style || s.style === f.style) && (!f.fav || book.fav.has(s.id)) && (!f.q || s.title.toLowerCase().includes(f.q) || (STYLES[s.style]?.name ?? "").toLowerCase().includes(f.q)))
      .sort((a, b) => a.n - b.n);
    (this.el.querySelector(".mp-list") as HTMLElement).innerHTML = list.length
      ? list.map((s) => `<li data-song="${s.id}"${book.current?.id === s.id ? ' class="on"' : ""} data-tip="${esc(`Play: ${describe(s)}`)}"><span class="n">${s.n}</span><span class="t">${esc(s.title)}<span class="sub"> · ${esc(STYLES[s.style]?.name ?? s.style)}</span></span><button data-heart="${s.id}" aria-label="Favourite" data-tip="Favourite">${book.fav.has(s.id) ? "♥" : "♡"}</button></li>`).join("")
      : `<li class="sub">No songs match.</li>`;
  }
}
