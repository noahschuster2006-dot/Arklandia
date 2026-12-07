// The setup screen (§3.1): start mode, peoples, world, run length, seed and the Wager (§2.2).
import { SPECIES, SPECIES_IDS } from "../sim/content";
import { MODES, MODE_INDEX } from "../sim/start/modes";
import { DEFAULT_SETUP, type SimSetup, type SpeciesId } from "../sim/state";
import { WAGER_KINDS } from "../sim/wager";

const PEOPLES = SPECIES_IDS.filter((s) => !SPECIES[s].hybrid);
const FOUNDERS: [SimSetup["founders"], string][] = [
  ["HUMAN", "Humans (100)"], ["DWARF", "Dwarves (60, a sealed egg)"], ["ELF", "Elves (40, the libraries)"],
  ["ORC", "Orcs (150)"], ["GOBLIN", "Goblins (200, half-known powder)"], ["MIXED", "Mixed crew"],
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Encode only what differs from the defaults, for share links. */
export function encodeSetup(s: Partial<SimSetup>): string {
  const diff: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) if (JSON.stringify(v) !== JSON.stringify((DEFAULT_SETUP as unknown as Record<string, unknown>)[k])) diff[k] = v;
  return btoa(unescape(encodeURIComponent(JSON.stringify(diff)))).replace(/=+$/, "");
}
export function decodeSetup(code: string): Partial<SimSetup> | null {
  try {
    return JSON.parse(decodeURIComponent(escape(atob(code))));
  } catch {
    return null;
  }
}

/** what the setup screen returns: a setup, or a request for the tutorial (§31) */
export type SetupChoice = Partial<SimSetup> & { tutorial?: boolean };
export function openSetup(root: HTMLElement, prev: Partial<SimSetup>, randomSeed: () => number): Promise<SetupChoice> {
  const s: SimSetup = { ...DEFAULT_SETUP, ...prev };
  const peoples = new Set<SpeciesId>(s.nativeRaces ?? PEOPLES);
  const wager = [...(s.wager ?? [])];
  root.classList.remove("hidden");
  root.innerHTML = `
    <div class="setup panel" role="dialog" aria-modal="true" aria-labelledby="setup-title">
      <header><h1 id="setup-title">A new world</h1><p class="muted">Choose how history begins, then watch it unfold.</p></header>
      <div class="cols">
        <section class="modes" aria-label="Start mode"></section>
        <section class="opts">
          <h3>Play as</h3>
          <div class="row"><div class="chips" id="su-role"></div></div>
          <div class="row" id="su-lead-row"><span>People</span><div class="chips" id="su-lead"></div></div>
          <label class="check" id="su-chosen-row"><input type="checkbox" id="su-chosen"> A Chosen People: Whispers still reach you</label>
          <div class="founders"><h3>Founders</h3><div class="chips" id="su-founders"></div></div>
          <h3>Peoples</h3><div class="chips" id="su-peoples"></div>
          <label class="check" id="su-natives-row"><input type="checkbox" id="su-natives"> Other peoples live here as native tribes</label>
          <h3>World</h3>
          <div class="row"><span>Size</span><div class="chips" id="su-size"></div></div>
          ${slider("volcanoDensity", "Volcanoes", 0.4, 2, 0.1)}
          ${slider("dragonAbundance", "Dragons", 0.2, 3, 0.1)}
          ${slider("seawormDensity", "Seaworms", 0, 2, 0.1)}
          ${slider("runLength", "Run length (years)", 1000, 10000, 500)}
          <div class="row"><span>Chronicle</span><div class="chips" id="su-tone"></div></div>
          <div class="row"><span>Divinity</span><div class="chips" id="su-div"></div></div>
          <div class="row"><span title="Griffins, wights, golems and krakens: born of the land or set in the world by gods">Mythic creatures</span><div class="chips" id="su-myth"></div></div>
          <div class="row"><span title="How fast knowledge grows: slow ages linger in bronze and iron; fast ones reach steam and lightning sooner">Era pace</span><div class="chips" id="su-pace"></div></div>
          <div class="row"><span>Seed</span><input id="su-seed" type="text" spellcheck="false"><button id="su-rand" title="Random seed">⟳</button></div>
          <h3>The Wager</h3>
          <ul class="wager" id="su-wager"></ul>
          <div class="row wadd">
            <select id="su-wk">${Object.entries(WAGER_KINDS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("")}</select>
            <span id="su-wv"></span>
            <label class="conf">Confidence <input id="su-wc" type="range" min="0.1" max="1" step="0.1" value="0.5"></label>
            <button id="su-wadd">Add</button>
          </div>
        </section>
      </div>
      <footer><span class="muted" id="su-share"></span><button id="su-tut" title="A guided first 500 years on a fixed world">🎓 Learn to play</button><button class="primary" id="su-go">Begin</button></footer>
    </div>`;
  const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;

  function slider(key: keyof SimSetup, label: string, min: number, max: number, step: number) {
    return `<div class="row"><span>${label}</span><input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}"><output data-o="${key}"></output></div>`;
  }
  const syncSliders = () => {
    for (const el of root.querySelectorAll<HTMLInputElement>("input[data-k]")) {
      const k = el.dataset.k as keyof SimSetup;
      el.value = String(s[k]);
      q(`output[data-o="${k}"]`).textContent = k === "runLength" ? Number(s[k]).toLocaleString() : `×${Number(s[k]).toFixed(1)}`;
    }
  };
  for (const el of root.querySelectorAll<HTMLInputElement>("input[data-k]")) {
    el.oninput = () => {
      (s as unknown as Record<string, number>)[el.dataset.k!] = Number(el.value);
      syncSliders();
    };
  }

  const chips = <T extends string>(id: string, opts: [T, string][], get: () => T, set: (v: T) => void) => {
    const box = q(id);
    box.innerHTML = "";
    for (const [v, label] of opts) {
      const b = document.createElement("button");
      b.textContent = label;
      b.setAttribute("aria-pressed", String(get() === v));
      b.onclick = () => {
        set(v);
        for (const x of box.querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
      };
      box.appendChild(b);
    }
  };

  const renderModes = () => {
    const box = q(".modes");
    const groups = [...new Set(MODES.map((m) => m.group))];
    box.innerHTML = groups.map((g) => `<h3>${esc(g)}</h3><div class="cards">${MODES.filter((m) => m.group === g).map((m) =>
      `<button class="card" data-mode="${m.id}" aria-pressed="${m.id === s.startMode}"><b>${esc(m.name)}</b><span>${esc(m.blurb)}</span></button>`).join("")}</div>`).join("");
    for (const b of box.querySelectorAll<HTMLButtonElement>("[data-mode]")) {
      b.onclick = () => {
        s.startMode = b.dataset.mode!;
        const m = MODE_INDEX[s.startMode];
        // the mode's defaults reset the dials it cares about
        s.dragonAbundance = m.defaults?.dragonAbundance ?? 1;
        s.seawormDensity = m.defaults?.seawormDensity ?? 1;
        s.natives = !!m.wreck;
        renderModes();
        renderOpts();
      };
    }
  };

  const renderPeoples = () => {
    const box = q("#su-peoples");
    box.innerHTML = "";
    for (const sp of PEOPLES) {
      const b = document.createElement("button");
      b.innerHTML = `<i class="sw" style="background:${SPECIES[sp].color}"></i>${esc(SPECIES[sp].plural)}`;
      b.setAttribute("aria-pressed", String(peoples.has(sp)));
      b.onclick = () => {
        if (peoples.has(sp)) peoples.delete(sp);
        else peoples.add(sp);
        b.setAttribute("aria-pressed", String(peoples.has(sp)));
      };
      box.appendChild(b);
    }
  };

  const renderOpts = () => {
    const m = MODE_INDEX[s.startMode];
    q(".founders").classList.toggle("hidden", !m?.wreck);
    q("#su-natives-row").classList.toggle("hidden", !m?.wreck);
    (q("#su-natives") as HTMLInputElement).checked = s.natives;
    chips("#su-founders", FOUNDERS, () => s.founders, (v) => (s.founders = v));
    renderPeoples();
    // Play as (§2.6): the god, or the ruler of one people
    chips("#su-role", [["GOD", "The god"], ["FACTION", "A people's ruler"]], () => (s.player ? "FACTION" : "GOD"), (v) => {
      s.player = v === "FACTION" ? { species: s.player?.species ?? (s.founders !== "MIXED" ? s.founders : "HUMAN"), chosen: s.player?.chosen } : undefined;
      renderOpts();
    });
    q("#su-lead-row").classList.toggle("hidden", !s.player);
    q("#su-chosen-row").classList.toggle("hidden", !s.player);
    if (s.player) {
      chips("#su-lead", PEOPLES.map((p) => [p, SPECIES[p].plural] as [SpeciesId, string]), () => s.player!.species, (v) => (s.player = { ...s.player!, species: v }));
      (q("#su-chosen") as HTMLInputElement).checked = !!s.player.chosen;
      (q("#su-chosen") as HTMLInputElement).onchange = (e) => (s.player = { ...s.player!, chosen: (e.target as HTMLInputElement).checked });
    }
    chips("#su-size", [["SMALL", "Small"], ["STANDARD", "Standard"], ["LARGE", "Large"]], () => s.worldSize, (v) => (s.worldSize = v));
    chips("#su-tone", [["UNFLINCHING", "Unflinching"], ["RESTRAINED", "Restrained"]], () => s.chronicleIntensity, (v) => (s.chronicleIntensity = v));
    chips("#su-div", [["TRUE_GOD", "True God"], ["FALSE_IDOLS", "False Idols"], ["MIXED", "Mixed"]], () => s.divinity, (v) => (s.divinity = v));
    chips("#su-myth", [["OFF", "Off"], ["RARE", "Rare"], ["COMMON", "Common"]], () => s.mythic ?? "RARE", (v) => (s.mythic = v));
    chips("#su-pace", [["0.5", "Slow"], ["1", "Normal"], ["1.6", "Fast"]], () => String(s.eraPace ?? 1), (v) => (s.eraPace = Number(v)));
    syncSliders();
  };

  const renderWager = () => {
    const ul = q("#su-wager");
    ul.innerHTML = wager.length ? "" : `<li class="muted">No predictions yet. A wager is optional.</li>`;
    wager.forEach((w, i) => {
      const li = document.createElement("li");
      const label = WAGER_KINDS[w.kind as keyof typeof WAGER_KINDS]?.label ?? w.kind;
      const v = typeof w.value === "string" && SPECIES[w.value as SpeciesId] ? SPECIES[w.value as SpeciesId].plural : w.value;
      li.innerHTML = `<span>${esc(label)} <b>${esc(String(v === "yes" ? "" : v === "no" ? "(never)" : v))}</b></span><span class="muted">${Math.round(w.confidence * 100)}%</span>`;
      const x = document.createElement("button");
      x.textContent = "✕";
      x.title = "Remove";
      x.onclick = () => {
        wager.splice(i, 1);
        renderWager();
      };
      li.appendChild(x);
      ul.appendChild(li);
    });
  };
  const renderWagerValue = () => {
    const kind = (q("#su-wk") as HTMLSelectElement).value as keyof typeof WAGER_KINDS;
    const t = WAGER_KINDS[kind].value;
    q("#su-wv").innerHTML = t === "year" ? `<input id="su-wval" type="number" min="1" max="10000" value="1000">`
      : t === "species" ? `<select id="su-wval">${PEOPLES.map((p) => `<option value="${p}">${esc(SPECIES[p].plural)}</option>`).join("")}</select>`
      : `<select id="su-wval"><option value="yes">will be burned</option><option value="no">will never be burned</option></select>`;
  };
  (q("#su-wk") as HTMLSelectElement).onchange = renderWagerValue;
  q("#su-wadd").onclick = () => {
    const kind = (q("#su-wk") as HTMLSelectElement).value as keyof typeof WAGER_KINDS;
    const raw = (q("#su-wval") as HTMLInputElement).value;
    const value = WAGER_KINDS[kind].value === "year" ? Math.max(1, Number(raw) || 1) : raw;
    wager.push({ kind, value, confidence: Number((q("#su-wc") as HTMLInputElement).value) });
    renderWager();
  };

  const seed = q("#su-seed") as HTMLInputElement;
  seed.value = String(s.seed);
  q("#su-rand").onclick = () => (seed.value = String(randomSeed()));
  (q("#su-natives") as HTMLInputElement).onchange = (e) => (s.natives = (e.target as HTMLInputElement).checked);

  renderModes();
  renderOpts();
  renderWager();
  renderWagerValue();

  return new Promise((resolve) => {
    q("#su-tut").onclick = () => {
      root.classList.add("hidden");
      root.innerHTML = "";
      resolve({ tutorial: true });
    };
    q("#su-go").onclick = () => {
      const n = Number(seed.value.trim());
      s.seed = Number.isFinite(n) && seed.value.trim() !== "" ? Math.abs(Math.floor(n)) : [...seed.value].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 0) % 1e9;
      const all = PEOPLES.every((p) => peoples.has(p));
      const out: Partial<SimSetup> = { ...s, wager, nativeRaces: all ? undefined : [...peoples] };
      if (all) delete out.nativeRaces;
      root.classList.add("hidden");
      root.innerHTML = "";
      resolve(out);
    };
  });
}
