// The tutorial (§31): a guided Wreck – Humans run on a fixed seed, about 500 years long. It follows the story as it
// happens (the books copied onto clay, iron lost, the first Burning Year, a scribe's calendar, the first split into
// rival realms, a stolen egg) and teaches the map modes, the Chronicle and inspectors, the powers, the Legends and
// Sagas along the way. Then it ends with "now play the rest yourself": the same world goes on freely.
import type { ChronicleEntry } from "../sim/state";
import type { Frame } from "../sim/view";

export interface TutorialHost {
  mode(): string;
  speed(): number;
  setSpeed(s: number): void;
  focusTile(tile: number): void;
}

interface Step {
  title: string;
  text: string;
  /** an element to point at */
  at?: string;
  /** the step is done when this holds (checked often); none = a Next button */
  done?: () => boolean;
  /** wait for a moment in history first: time runs until it comes, then stops for the lesson */
  wait?: (e: ChronicleEntry) => boolean;
  /** give up waiting at this year and teach anyway */
  by?: number;
  /** shown while waiting */
  waiting?: string;
  /** taught instead if the moment did not come by its year */
  fallback?: string;
}

export const TUTORIAL_SETUP = { seed: 1, startMode: "WRECK", founders: "HUMAN", runLength: 10000, sandbox: false } as const;

export class Tutorial {
  private el: HTMLElement;
  private i = -1;
  private steps: Step[];
  private year = 0;
  private arrived = false;
  private hit = false;
  private poll = 0;
  private hi: HTMLElement | null = null;
  active = false;

  constructor(private host: TutorialHost) {
    this.el = document.createElement("div");
    this.el.id = "tutorial";
    this.el.className = "panel hidden";
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-live", "polite");
    this.el.setAttribute("aria-label", "Tutorial");
    document.body.appendChild(this.el);
    this.el.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      if (t.closest("[data-next]")) this.next();
      else if (t.closest("[data-skip]")) this.stop();
    });
    const opened = (sel: string) => () => !!document.querySelector(sel);
    const modeWas = { v: "" };
    this.steps = [
      { title: "The Wreck", text: "Year 0. A fleet of human settlers has been wrecked on an unknown shore by the Seaworms, the great beasts of the deep sea. They saved some books, some tools, and each other. From here, history writes itself: you watch it, and you may touch it.", at: "#map" },
      { title: "Map modes", text: "The map can show the land in several ways. Try <b>Relief</b> or <b>Dragons</b> along the top bar.", at: "#modes", done: () => (modeWas.v ||= this.host.mode()) !== this.host.mode() },
      { title: "Let time run", text: "Press <b>▶</b> (or Space) to let time pass. At the start a second is a day, so a year takes about six minutes. The number keys 1–7 go from a day a second up to the fastest years.", at: "#play", done: () => this.host.speed() > 0 },
      { title: "Clay remembers", wait: (e) => e.type === "copy", by: 60, waiting: "Watch the Chronicle on the left: the settlers' first years.", fallback: "The settlers cannot make paper here. Scribes copy what the books say onto clay tablets before the pages rot, and what is not copied is forgotten. Everything that happens is written in the <b>Chronicle</b>.", text: "The settlers cannot make paper here. Scribes copy what the books say onto clay tablets before the pages rot, and what is not copied is forgotten. Everything that happens is written in the <b>Chronicle</b>.", at: "#chronicle" },
      { title: "Iron is lost", wait: (e) => e.type === "tech_lost" && /iron/i.test(e.text), by: 120, waiting: "Keep watching…", fallback: "Iron still holds here, for now: knowledge has to be kept alive by enough people and the right resources, or it fades. <b>Click an entry in the Chronicle</b> (or a town on the map) to open its inspector.", text: "Iron is lost: too few hands, and no ore at hand. Knowledge has to be kept alive by enough people and the right resources, or it fades. <b>Click an entry in the Chronicle</b> (or a town on the map) to open its inspector.", at: "#chronicle", done: opened("#inspector:not(.hidden)") },
      { title: "The Burning Year", wait: (e) => e.type === "burning_flight", by: 260, waiting: "Something stirs in the mountains…", fallback: "No flight has come yet, but every few decades the dragons of a volcanic ridge fly the same circle and burn everything under it: a <b>Burning Flight</b>. Switch to the <b>Dragons</b> map mode to see where they live and hunt.", text: "Every few decades the dragons of a volcanic ridge fly the same circle and burn everything under it: a <b>Burning Flight</b>. Switch to the <b>Dragons</b> map mode to see where they live and hunt.", at: "#modes", done: () => this.host.mode() === "dragons" },
      { title: "A scribe's calendar", wait: (e) => e.type === "calendar", by: 300, waiting: "Will anyone see the pattern?", fallback: "No one has yet worked out when the dragons fly. In time a scribe may read it from the records: a <b>Dragon Calendar</b>, which lets towns flee in time, and spreads with trade.", text: "A scribe has worked out from the records when the dragons fly: a <b>Dragon Calendar</b>. Towns that know it can flee in time. It spreads with trade and contact, and it can be wrong when a mountain changes its rhythm." },
      { title: "The first split", wait: (e) => e.type === "fracture" || e.type === "civil_war", by: 420, waiting: "The settlers will not stay one people forever…", fallback: "The settlers are still one people, but it will not last. Realms go to war, make peace, break apart and conquer. The tabs above the Chronicle list realms, towns, peoples, Houses and more.", text: "The settlers have split into rival realms. Realms go to war, make peace, break apart and conquer. The tabs above the Chronicle list realms, towns, peoples, Houses and more.", at: "#codex" },
      { title: "A stolen egg", wait: (e) => e.type === "egg_theft" || e.type === "egg_died" || e.type === "egg_theft_failed", by: 470, waiting: "Someone may dare the dragons' lairs…", fallback: "No one has dared the dragons' lairs yet. One day someone will steal an egg; stolen eggs die in hearths, again and again, until a people remembers enough failures to learn how to hatch one in a forge. That is how riders are born.", text: "Someone has dared to steal a dragon's egg. Stolen eggs die in hearths, again and again, until a people remembers enough failures to learn how to hatch one in a forge. That is how riders are born." },
      { title: "Your powers", text: "You are a god here. Open <b>✦</b> to see your powers, from quiet Whispers to world-shaking acts. You are almighty: every power is yours to use, as often as you will.", at: "#powers", done: () => !!(document.querySelector("#powers") as HTMLDetailsElement | null)?.open },
      { title: "Stories", text: "<b>📜 Sagas</b> (G) follow the stories you care about, and time stops for their Decisive Moments. <b>📖 Legends</b> (L) gathers the greatest stories so far; <b>🗺 Atlas</b> (A) replays the map. Open the Legends now.", at: "#legends-btn", done: opened("#legends:not(.hidden)") },
      { title: "Five hundred years", wait: () => this.year >= 500, by: 500, waiting: "Let the first five centuries pass.", text: "Five hundred years have passed. That is the tutorial: <b>now play the rest yourself</b>. This world goes on for ten thousand years, or start a new one from New world." },
    ];
  }

  start(): void {
    this.active = true;
    this.i = -1;
    this.year = 0;
    this.next();
    clearInterval(this.poll);
    this.poll = window.setInterval(() => this.check(), 300);
  }

  stop(): void {
    this.active = false;
    clearInterval(this.poll);
    this.el.classList.add("hidden");
    this.point(null);
  }

  onFrame(f: Frame): void {
    if (!this.active) return;
    this.year = f.year;
    const s = this.steps[this.i];
    if (!s?.wait || this.arrived) return;
    const hit = f.chronicle.find((e) => s.wait!(e));
    if (hit || (s.by !== undefined && f.year >= s.by)) {
      this.arrived = true;
      this.hit = !!hit;
      this.host.setSpeed(0);
      if (hit && hit.tile >= 0) this.host.focusTile(hit.tile);
      this.render();
    }
  }

  private check(): void {
    const s = this.steps[this.i];
    if (!s || (s.wait && !this.arrived)) return;
    if (s.done?.()) this.next();
  }

  private next(): void {
    this.i++;
    this.arrived = false;
    if (this.i >= this.steps.length) return this.stop();
    this.render();
  }

  private render(): void {
    const s = this.steps[this.i];
    const waiting = !!s.wait && !this.arrived;
    const last = this.i === this.steps.length - 1;
    this.el.classList.remove("hidden");
    this.el.innerHTML = `<div class="tut-step">Tutorial · ${this.i + 1} of ${this.steps.length}</div>
      <h3>${waiting ? "…" : s.title}</h3>
      <p>${waiting ? `${s.waiting ?? "Let time run."} <span class="muted">(press ▶ if time is stopped)</span>` : !this.hit && s.fallback && s.wait ? s.fallback : s.text}</p>
      <div class="tut-acts"><button data-skip>${last && !waiting ? "Close" : "End tutorial"}</button>
      ${!waiting && !s.done && !last ? `<button class="primary" data-next>Next</button>` : ""}
      ${!waiting && last ? `<button class="primary" data-skip>Play on</button>` : ""}</div>`;
    this.point(waiting ? null : s.at ?? null);
  }

  private point(sel: string | null): void {
    this.hi?.classList.remove("tut-hi");
    this.hi = sel ? document.querySelector<HTMLElement>(sel) : null;
    this.hi?.classList.add("tut-hi");
  }
}
