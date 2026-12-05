// The Wager chip in the status bar (§2.2): predictions, their state and the score.
import type { WagerState } from "../sim/wager";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
let lastKey = "";

export function renderWager(root: HTMLElement, w: WagerState | null, year: number, pick: (chronicleId: number) => void): void {
  const key = w ? JSON.stringify(w.results.map((r) => r.status)) + w.score : "";
  if (key === lastKey) return;
  lastKey = key;
  root.classList.toggle("hidden", !w);
  if (!w) return;
  const icon = { pending: "…", right: "✓", wrong: "✗" };
  root.innerHTML = `<summary>Wager <b class="${w.score >= 0 ? "pos" : "neg"}">${w.score >= 0 ? "+" : ""}${w.score}</b></summary>
    <div class="menu"><p class="muted">${w.board === "PURE_WATCH" ? "Pure Watch: no god powers used" : "Divine Hand: god powers were used"}</p>
    <ul>${w.results.map((r, i) => `<li class="${r.status}"><span class="st">${icon[r.status]}</span><span>${esc(r.text)}
      <small class="muted">${Math.round(r.confidence * 100)}% · ${r.status === "pending" ? "undecided" : `${r.status === "right" ? "right" : "wrong"} in Y${r.resolved} (${r.score >= 0 ? "+" : ""}${r.score})`}</small></span>
      ${r.evidence.length ? `<button data-ev="${i}" title="Show the proof in the Chronicle">↗</button>` : ""}</li>`).join("")}</ul></div>`;
  for (const b of root.querySelectorAll<HTMLButtonElement>("[data-ev]")) b.onclick = () => pick(w.results[Number(b.dataset.ev)].evidence[0]);
  void year;
}
