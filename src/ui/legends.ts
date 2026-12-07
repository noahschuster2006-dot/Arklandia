// The Legends page (§30, A6): the run's top 50 stories, each with its tale, the people in it, a map still from its
// greatest moment and a jump to that year in the atlas; and the wiki export, the whole run as one browsable HTML
// file (people, Houses, dragons, realms, towns, wars, peoples, cultures and faiths, with portraits, arms and maps).
import type { Legend, LegendKind, WikiData, WikiLink, WikiPage } from "../sim/legends";
import { drawArmsThumb, drawPortrait } from "../render/portrait";
import { drawDesign } from "../render/creature";

export interface LegendsHost {
  legends(): Promise<Legend[]>;
  wiki(title: string): Promise<WikiData>;
  snapshot(year: number, factions: number[], tile: number, width?: number, fresh?: boolean): Promise<HTMLCanvasElement | null>;
  jump(year: number, factions: number[], title: string): void;
  pick(kind: LegendKind, id: number): void;
  title(): string;
  achievements(): void;
  toast(msg: string): void;
}

const KIND_LABEL: Record<LegendKind, string> = { character: "People", house: "Houses", dragon: "Dragons", faction: "Realms", settlement: "Towns", war: "Wars" };
const KIND_ICON: Record<LegendKind, string> = { character: "👤", house: "🛡", dragon: "🐉", faction: "👑", settlement: "🏰", war: "⚔" };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export class LegendsPanel {
  readonly el: HTMLElement;
  private list: Legend[] = [];
  private filter: LegendKind | "" = "";
  private obs: IntersectionObserver | null = null;

  constructor(private host: LegendsHost) {
    this.el = document.createElement("div");
    this.el.id = "legends";
    this.el.className = "hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "Legends");
    this.el.innerHTML = `<div class="lg-bar">
        <b>Legends</b><span class="lg-sub"></span>
        <span class="lg-chips" role="group" aria-label="Show"></span>
        <span class="spacer"></span>
        <button data-l="ach" title="Achievements (K)">🏆 Achievements</button>
        <button data-l="wiki" title="Save the whole history as a browsable web page (one HTML file)">Export wiki</button>
        <button data-l="close" title="Close (Esc)" aria-label="Close">✕</button>
      </div>
      <div class="lg-list" tabindex="0"></div>`;
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest("[data-l]") as HTMLElement | null;
      if (b?.dataset.l === "close") return this.toggle(false);
      if (b?.dataset.l === "wiki") return void this.exportWiki(b as HTMLButtonElement);
      if (b?.dataset.l === "ach") return this.host.achievements();
      const chip = t.closest("[data-kind]") as HTMLElement | null;
      if (chip) {
        this.filter = (chip.dataset.kind as LegendKind) || "";
        return this.render();
      }
      const pick = t.closest("[data-pick]") as HTMLElement | null;
      if (pick) {
        const [k, id] = pick.dataset.pick!.split(":");
        return this.host.pick(k as LegendKind, Number(id));
      }
      const jump = t.closest("[data-jump]") as HTMLElement | null;
      if (jump) {
        const l = this.list[Number(jump.dataset.jump)];
        if (l) this.host.jump(l.peak, l.factions, l.title);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (this.open && e.key === "Escape") this.toggle(false);
    });
  }

  get open(): boolean {
    return !this.el.classList.contains("hidden");
  }

  async toggle(on = !this.open): Promise<void> {
    this.el.classList.toggle("hidden", !on);
    if (!on) return;
    const listEl = this.el.querySelector(".lg-list")!;
    listEl.innerHTML = `<p class="muted">Reading the Chronicle…</p>`;
    this.list = await this.host.legends();
    // the map stills are drawn from fresh atlas data once per opening
    await this.host.snapshot(0, [], -1, 10, true);
    this.render();
  }

  private render(): void {
    const kinds = [...new Set(this.list.map((l) => l.kind))];
    this.el.querySelector(".lg-sub")!.textContent = ` · ${this.host.title()} · the ${this.list.length} greatest stories so far`;
    this.el.querySelector(".lg-chips")!.innerHTML = [`<button data-kind="" class="${this.filter ? "" : "on"}" aria-pressed="${!this.filter}">All</button>`,
      ...kinds.map((k) => `<button data-kind="${k}" class="${this.filter === k ? "on" : ""}" aria-pressed="${this.filter === k}">${KIND_ICON[k]} ${KIND_LABEL[k]}</button>`)].join("");
    const listEl = this.el.querySelector(".lg-list") as HTMLElement;
    if (!this.list.length) {
      listEl.innerHTML = `<p class="muted">No legends yet: let some history happen first.</p>`;
      return;
    }
    listEl.innerHTML = this.list.map((l, i) => (this.filter && l.kind !== this.filter ? "" : `<article class="lg-card">
        <div class="lg-map" data-snap="${i}" title="The world in the year ${l.peak}"></div>
        <div class="lg-body">
          <h3><span class="lg-rank">${i + 1}</span> ${KIND_ICON[l.kind]} ${l.kind === "war" ? esc(l.title) : `<a href="#" data-pick="${l.kind}:${l.id}">${esc(l.title)}</a>`}</h3>
          <div class="lg-meta">${esc(l.sub)}</div>
          <ol class="lg-story">${l.story.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
          <div class="lg-foot">${l.people.length ? `<span>Named: ${l.people.map((p) => `<a href="#" data-pick="character:${p.id}">${esc(p.name)}</a>`).join(", ")}</span>` : ""}
            <button data-jump="${i}" title="Open the atlas at the year ${l.peak}">Jump to Y${l.peak}</button></div>
        </div></article>`)).join("");
    // draw the map stills as they scroll into view
    this.obs?.disconnect();
    this.obs = new IntersectionObserver((ents) => {
      for (const en of ents) {
        if (!en.isIntersecting) continue;
        const box = en.target as HTMLElement;
        this.obs!.unobserve(box);
        const l = this.list[Number(box.dataset.snap)];
        void this.host.snapshot(l.peak, l.factions, l.tile, 240).then((cv) => cv && box.replaceChildren(cv));
      }
    }, { root: listEl, rootMargin: "300px" });
    listEl.querySelectorAll(".lg-map").forEach((b) => this.obs!.observe(b));
  }

  private async exportWiki(btn: HTMLButtonElement): Promise<void> {
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = "Writing the wiki…";
    try {
      const data = await this.host.wiki(this.host.title());
      const html = await wikiHtml(data, this.host);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
      a.download = `arklandia-${data.mode.toLowerCase()}-seed${data.seed}-Y${data.year}.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 20000);
      this.host.toast(`📖 Wiki saved: ${data.pages.length.toLocaleString()} pages.`);
    } catch (err) {
      this.host.toast(`The wiki could not be written: ${String(err)}`);
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }
}

// ---- the wiki file ------------------------------------------------------------------------------------------------
const KIND_TITLE: Record<WikiPage["k"], string> = { person: "People", house: "Houses", dragon: "Dragons", realm: "Realms", town: "Towns", war: "Wars", people: "Peoples", culture: "Cultures", faith: "Faiths" };
const LEG_TO_WIKI: Record<LegendKind, WikiPage["k"]> = { character: "person", house: "house", dragon: "dragon", faction: "realm", settlement: "town", war: "war" };

function picture(p: WikiPage): string {
  const cv = document.createElement("canvas");
  try {
    if (p.portrait) drawPortrait(cv, p.portrait, 96);
    else if (p.design) drawDesign(cv, p.design, 120);
    else if (p.arms) drawArmsThumb(cv, p.arms.seed, p.arms.species, p.arms.color, p.arms.rider, 64);
    else return "";
  } catch {
    return "";
  }
  return cv.toDataURL("image/webp", 0.85);
}

async function wikiHtml(d: WikiData, host: LegendsHost): Promise<string> {
  const exists = new Set(d.pages.map((p) => `${p.k}-${p.id}`));
  const a = (l: WikiLink) => (exists.has(`${l.k}-${l.id}`) ? `<a href="#${l.k}-${l.id}">${esc(l.t)}</a>` : esc(l.t));
  const val = (v: WikiPage["facts"][number][1]) => (typeof v === "string" ? esc(v) : Array.isArray(v) ? v.map(a).join(", ") : a(v));
  const entry = (id: number) => {
    const e = d.entries[id];
    if (!e) return "";
    let t = esc(e.t);
    // link the names the entry mentions
    for (const l of e.l) if (exists.has(`${l.k}-${l.id}`) && l.t.length > 2) t = t.replace(esc(l.t), `<a href="#${l.k}-${l.id}">${esc(l.t)}</a>`);
    return `<li class="i${e.i}"><b>Y${e.y}</b> ${t}</li>`;
  };
  const pics = new Map<string, string>();
  let n = 0;
  for (const p of d.pages) {
    const src = picture(p);
    if (src) pics.set(`${p.k}-${p.id}`, src);
    if (++n % 60 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  const world = await host.snapshot(d.year, [], -1, 900);
  const legendMaps: string[] = [];
  for (const l of d.legends) legendMaps.push((await host.snapshot(l.peak, l.factions, l.tile, 320))?.toDataURL("image/webp", 0.8) ?? "");

  const page = (p: WikiPage) => {
    const id = `${p.k}-${p.id}`;
    const pic = pics.get(id);
    return `<section id="${id}" class="page"><h2>${esc(p.name)}</h2><p class="sub">${esc(p.sub)} · <i>${KIND_TITLE[p.k].replace(/s$/, "")}</i></p>
      <div class="cols">${pic ? `<img class="art" src="${pic}" alt="">` : ""}<table>${p.facts.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${val(v)}</td></tr>`).join("")}</table></div>
      ${p.events.length ? `<h3>In the Chronicle</h3><ul class="ev">${p.events.map(entry).join("")}</ul>` : ""}</section>`;
  };
  const byKind = new Map<WikiPage["k"], WikiPage[]>();
  for (const p of d.pages) (byKind.get(p.k) ?? byKind.set(p.k, []).get(p.k)!).push(p);
  const index = [...byKind].map(([k, ps]) => `<section id="list-${k}" class="page"><h2>${KIND_TITLE[k]} (${ps.length})</h2><ul class="idx">${[...ps].sort((x, y) => x.name.localeCompare(y.name)).map((p) => `<li><a href="#${p.k}-${p.id}">${esc(p.name)}</a> <small>${esc(p.sub)}</small></li>`).join("")}</ul></section>`).join("");
  const legends = d.legends.map((l, i) => {
    const target = `${LEG_TO_WIKI[l.kind]}-${l.id}`;
    return `<article class="legend">${legendMaps[i] ? `<img src="${legendMaps[i]}" alt="The world in Y${l.peak}">` : ""}<div><h3>${i + 1}. ${exists.has(target) ? `<a href="#${target}">${esc(l.title)}</a>` : esc(l.title)}</h3><p class="sub">${esc(l.sub)}</p><ol>${l.story.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div></article>`;
  }).join("");
  const nav = [`<a href="#home">Legends</a>`, ...[...byKind.keys()].map((k) => `<a href="#list-${k}">${KIND_TITLE[k]}</a>`)].join("");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.title)} — Arklandia</title><style>
body{margin:0;background:#12100d;color:#e9dfcc;font:15px/1.5 Georgia,serif}a{color:#f0c987}
header{position:sticky;top:0;background:#1b1712;border-bottom:1px solid #3a3226;padding:8px 16px;display:flex;gap:14px;flex-wrap:wrap;align-items:center;z-index:2}
header b{font-size:1.2em}header nav{display:flex;gap:12px;flex-wrap:wrap}header input{margin-left:auto;background:#0d0b09;color:inherit;border:1px solid #4a3f30;padding:4px 8px;border-radius:4px}
main{max-width:980px;margin:0 auto;padding:16px}.page{display:none}.page:target,#home.page.show{display:block}
.sub{color:#b5a78f;margin-top:-8px}.cols{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap}.art{background:#2a241c;border-radius:6px;padding:6px}
table{border-collapse:collapse}th{text-align:left;color:#b5a78f;font-weight:normal;padding:3px 12px 3px 0;vertical-align:top}td{padding:3px 0}
.ev{padding-left:18px}.ev li{margin:3px 0}.ev .i5{font-weight:bold}.ev .i4{color:#f3e6cf}.ev .i2{color:#a99c86}
.legend{display:flex;gap:16px;border-top:1px solid #3a3226;padding:14px 0;flex-wrap:wrap}.legend img{width:320px;border-radius:4px;align-self:flex-start}.legend div{flex:1;min-width:280px}.legend h3{margin:0 0 6px}
.idx{columns:2;padding-left:18px}.idx small{color:#8f826c}.world{width:100%;border-radius:6px}
#hits{list-style:none;padding:0}@media(max-width:700px){.idx{columns:1}}
</style></head><body><header><b>${esc(d.title)}</b><span>Year ${d.year} · seed ${d.seed} · ${esc(d.mode.replace(/_/g, " ").toLowerCase())}</span><nav>${nav}</nav><input id="q" placeholder="Search names…" aria-label="Search"></header>
<main><section id="home" class="page show"><h2>The world in the year ${d.year}</h2>${world ? `<img class="world" src="${world.toDataURL("image/webp", 0.85)}" alt="The world map">` : ""}
<ul id="hits"></ul><h2>The ${d.legends.length} greatest stories</h2>${legends}</section>${index}${d.pages.map(page).join("")}</main>
<script>
const home=document.getElementById("home");function sync(){home.classList.toggle("show",!location.hash||location.hash==="#home");scrollTo(0,0)}addEventListener("hashchange",sync);sync();
const names=[...document.querySelectorAll("section.page[id]:not(#home):not([id^=list-])")].map(s=>[s.id,s.querySelector("h2").textContent]);
document.getElementById("q").addEventListener("input",e=>{const q=e.target.value.trim().toLowerCase();const h=document.getElementById("hits");location.hash="#home";
h.innerHTML=q.length<2?"":names.filter(n=>n[1].toLowerCase().includes(q)).slice(0,40).map(n=>'<li><a href="#'+n[0]+'">'+n[1].replace(/</g,"&lt;")+'</a> <small>'+n[0].split("-")[0]+'</small></li>').join("")});
</script></body></html>`;
}
