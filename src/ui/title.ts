// The title screen (§37.6): the world behind drifts slowly, embers rise, and the name of the game comes up out of the
// dark. From here: a new world (the setup screen), a quick start as a god over a random world, the tutorial, or a save.
export type TitleChoice = "new" | "quick" | "tutorial" | "load";

export function showTitle(reduced: boolean): Promise<TitleChoice> {
  const el = document.createElement("div");
  el.id = "title";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Arklandia");
  const embers = reduced ? "" : Array.from({ length: 28 }, (_, i) => {
    const x = (i * 37) % 100, d = 6 + ((i * 53) % 9), delay = -((i * 71) % 12), size = 2 + (i % 3);
    return `<i style="left:${x}%;animation-duration:${d}s;animation-delay:${delay}s;width:${size}px;height:${size}px"></i>`;
  }).join("");
  el.innerHTML = `<div class="t-embers">${embers}</div>
    <div class="t-inner">
      <div class="t-kicker">Ten thousand years of history</div>
      <h1 class="t-name">ARKLANDIA</h1>
      <div class="t-rule"></div>
      <p class="t-tag">Raise peoples from a wreck. Watch kingdoms rise, dragons burn, gods be born and forgotten.<br>Every world is its own, and never comes again.</p>
      <div class="t-buttons">
        <button class="t-btn primary" data-t="new">New world</button>
        <button class="t-btn" data-t="quick">Quick start</button>
        <button class="t-btn" data-t="tutorial">Learn to play</button>
        <button class="t-btn" data-t="load">Load a save</button>
      </div>
      <div class="t-hint">Scroll to zoom · drag to look around · pick a power from the bar below and click the world</div>
    </div>`;
  document.body.appendChild(el);
  document.body.classList.add("titled");
  requestAnimationFrame(() => el.classList.add("in"));
  return new Promise((resolve) => {
    const done = (c: TitleChoice) => {
      el.classList.add("out");
      document.body.classList.remove("titled");
      window.removeEventListener("keydown", key, true);
      setTimeout(() => el.remove(), 700);
      resolve(c);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        done("new");
      }
    };
    window.addEventListener("keydown", key, true);
    el.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-t]");
      if (b) done(b.dataset.t as TitleChoice);
    });
  });
}
