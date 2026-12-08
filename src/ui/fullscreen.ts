// Full-screen play (§40.1): the game fills the whole screen by default. Browsers only allow full screen from a
// click or key press, so the first one anywhere (usually on the title screen) enters it. A setting turns this off;
// the ⛶ button and the F key toggle it at any time. Inside an embedding page (an iframe that cannot go full
// screen), the button opens the game in its own tab instead.
let wanted = true;
let armed = false;

const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
export const isFullscreen = () => !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
const canFullscreen = () => !!(document.fullscreenEnabled ?? (el.requestFullscreen || el.webkitRequestFullscreen));
const embedded = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

export async function enterFullscreen(): Promise<boolean> {
  if (isFullscreen()) return true;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else el.webkitRequestFullscreen?.();
    return isFullscreen();
  } catch {
    return false;
  }
}
export function exitFullscreen(): void {
  if (!isFullscreen()) return;
  if (doc.exitFullscreen) void doc.exitFullscreen().catch(() => {});
  else doc.webkitExitFullscreen?.();
}
/** Open the game, as it stands (seed and setup in the address), in a tab of its own. */
export function openOwnTab(): void {
  window.open(location.href, "_blank", "noopener");
}
export async function toggleFullscreen(): Promise<void> {
  if (isFullscreen()) return exitFullscreen();
  if (!(await enterFullscreen()) && embedded()) openOwnTab();
}

/** Whether to enter full screen on the first click (the setting). */
export function setAutoFullscreen(on: boolean): void {
  wanted = on;
}

/** Install the first-gesture entry, the F key and the toolbar button. */
export function installFullscreen(button: HTMLButtonElement | null, auto: boolean): void {
  wanted = auto;
  const sync = () => {
    if (!button) return;
    const on = isFullscreen();
    button.textContent = on ? "🗗" : "⛶";
    button.setAttribute("aria-pressed", String(on));
    button.dataset.tip = on ? "Leave full screen (F or Esc)" : canFullscreen() ? "Fill the whole screen (F)" : "Open the game in its own tab, to play full screen";
  };
  document.addEventListener("fullscreenchange", sync);
  document.addEventListener("webkitfullscreenchange", sync);
  sync();
  if (button) button.onclick = () => void toggleFullscreen().then(sync);
  // the first real gesture enters full screen (once per visit: leaving it with Esc is respected)
  const first = (e: Event) => {
    if (armed) return;
    if (e instanceof KeyboardEvent && (e.key === "Escape" || e.key === "f" || e.key === "F" || e.ctrlKey || e.metaKey || e.altKey)) return;
    if (e.target === button) return;
    armed = true;
    if (wanted && canFullscreen()) void enterFullscreen().then(sync);
  };
  window.addEventListener("pointerdown", first, true);
  window.addEventListener("keydown", first, true);
  window.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    if (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      void toggleFullscreen().then(sync);
    }
  });
}
