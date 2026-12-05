// The Chronicle (§14.2, §20 F6, §22): a named-entity history log with importance levels.
import type { ChronicleEntry, SimState } from "./state";

export type EmitInput = Omit<ChronicleEntry, "id" | "year"> & { year?: number };

export function emit(state: SimState, e: EmitInput): ChronicleEntry {
  const entry: ChronicleEntry = { ...e, id: state.nextId.chronicle++, year: e.year ?? state.year };
  state.chronicle.push(entry);
  for (const c of e.chars ?? []) state.characters[c]?.deeds.push(entry.id);
  for (const h of e.houses ?? []) state.houses[h]?.deeds.push(entry.id);
  return entry;
}

/** Records a world first (§15.2) once. Returns true if this was the first. */
export function first(state: SimState, key: string, e: EmitInput): boolean {
  if (key in state.firsts) return false;
  const entry = emit(state, { ...e, imp: Math.max(e.imp, 4) });
  state.firsts[key] = entry.id;
  ((state.ext.firstYears as Record<string, number>) ??= {})[key] = state.year;
  return true;
}

/** Restrained intensity summarises atrocities (§22). */
export function grim(state: SimState, frank: string, restrained: string): string {
  return state.setup.chronicleIntensity === "RESTRAINED" ? restrained : frank;
}

/** Compress old low-importance entries (§20 F6): keep level ≥4 forever, fold the rest after 500 years. */
export function compressChronicle(state: SimState): void {
  const cutoff = state.year - 500;
  if (state.chronicle.length < 4000) return;
  const keep: ChronicleEntry[] = [];
  let folded = 0;
  for (const e of state.chronicle) {
    if (e.year < cutoff && e.imp <= 2 && !e.thread) folded++;
    else keep.push(e);
  }
  if (folded) {
    state.chronicle = keep;
    state.counters.foldedEvents = (state.counters.foldedEvents ?? 0) + folded;
  }
}

export const fmt = {
  n: (x: number) => Math.round(x).toLocaleString("en-US"),
};
