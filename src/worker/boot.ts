// The simulation worker starts here: it waits for the page's mods (§30), merges them into the content, and only
// then loads the simulation, replaying any messages that arrived in the meantime.
import { applyMods, type ModFile } from "../mods";

const queue: MessageEvent[] = [];
let booting = false;
self.onmessage = (ev: MessageEvent) => {
  const m = ev.data as { type: string; mods?: ModFile[] };
  if (m?.type !== "mods" || booting) {
    queue.push(ev);
    return;
  }
  booting = true;
  const report = applyMods(m.mods ?? []);
  (globalThis as unknown as { __arkModsApplied: string[] }).__arkModsApplied = report.applied;
  void import("./simWorker").then(() => {
    const handler = self.onmessage as ((e: MessageEvent) => void) | null;
    for (const e of queue) handler?.call(self, e);
    queue.length = 0;
  });
};
