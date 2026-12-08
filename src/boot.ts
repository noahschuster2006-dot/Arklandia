// The page starts here: the mods (§30) are merged into the content first, then the game itself is loaded, so that
// every module builds its tables from the modded data.
import "@fontsource/cinzel/500.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import { applyMods, loadModList, type ModEntry, type ModFile, type ModReport } from "./mods";

declare global {
  // eslint-disable-next-line no-var
  var __arkMods: { list: ModEntry[]; active: ModFile[]; report: ModReport } | undefined;
}

void (async () => {
  let list: ModEntry[] = [];
  try {
    list = await loadModList();
  } catch {
    list = [];
  }
  const active = list.filter((e) => e.enabled).map((e) => e.mod);
  const report = applyMods(active);
  if (report.errors.length) console.warn("[mods]", report.errors);
  globalThis.__arkMods = { list, active, report };
  await import("./main");
})();
