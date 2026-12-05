// The Wager (§2.2): predictions placed before the run, scored against the Chronicle as history happens.
import { first } from "./chronicle";
import { SPECIES } from "./content";
import type { SimState, SpeciesId } from "./state";

export const WAGER_KINDS = {
  DRAGONS_EXTINCT_BY: { label: "Dragons will be extinct by Year", value: "year" },
  FIRST_RIDER_BY: { label: "The first dragon rider appears by Year", value: "year" },
  MOST_NUMEROUS: { label: "Will be the most numerous people at the end", value: "species" },
  FOUNDING_CITY_BURNED: { label: "The founding city will be burned", value: "bool" },
  STEAM_BY: { label: "Steam power will appear by Year", value: "year" },
  RACE_EXTINCT: { label: "Will go extinct", value: "species" },
} as const;
export type WagerKind = keyof typeof WAGER_KINDS;

export interface WagerResult {
  kind: string;
  value: string | number;
  confidence: number;
  text: string;
  status: "pending" | "right" | "wrong";
  resolved: number;
  evidence: number[];
  score: number;
}

export interface WagerState {
  results: WagerResult[];
  score: number;
  /** Pure Watch (no god powers used) or Divine Hand */
  board: "PURE_WATCH" | "DIVINE_HAND";
}

function popBySpecies(state: SimState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of state.settlements) if (s.alive) for (const g of s.pops) out[g.species] = (out[g.species] ?? 0) + g.count;
  return out;
}

const firstYear = (state: SimState, key: string): number => {
  const id = state.firsts[key];
  if (id === undefined) return -1;
  if (key === "iron_lost") return id;
  return ((state.ext.firstYears as Record<string, number>) ?? {})[key] ?? state.chronicle.find((e) => e.id === id)?.year ?? -1;
};

function describe(kind: string, value: string | number): string {
  const sp = typeof value === "string" ? SPECIES[value as SpeciesId]?.plural ?? value : value;
  switch (kind) {
    case "DRAGONS_EXTINCT_BY": return `Dragons will be extinct by Year ${value}`;
    case "FIRST_RIDER_BY": return `The first dragon rider appears by Year ${value}`;
    case "MOST_NUMEROUS": return `${sp} will be the most numerous people at the end`;
    case "FOUNDING_CITY_BURNED": return value === "no" || value === 0 ? "The founding city will never be burned" : "The founding city will be burned";
    case "STEAM_BY": return `Steam power will appear by Year ${value}`;
    case "RACE_EXTINCT": return `${sp} will go extinct`;
  }
  return `${kind} ${value}`;
}

/** Track peoples dying out (also needed by the Wager). */
export function extinctions(state: SimState): void {
  const pop = popBySpecies(state);
  const seen = (state.ext.speciesSeen as Record<string, boolean>) ?? (state.ext.speciesSeen = {});
  for (const sp of Object.keys(pop)) if (pop[sp] >= 1) seen[sp] = true;
  for (const sp of Object.keys(seen)) {
    if ((pop[sp] ?? 0) >= 1 || `extinct_${sp}` in state.firsts) continue;
    const def = SPECIES[sp as SpeciesId];
    first(state, `extinct_${sp}`, { type: "people_extinct", imp: 5, tile: -1,
      text: `The last of the ${def?.plural ?? sp} died. No ${def?.name ?? sp} walked the world any more.` });
  }
  if (state.livingDragons.length === 0 && !("dragons_extinct" in state.firsts) && state.dragons.length) {
    first(state, "dragons_extinct", { type: "dragons_extinct", imp: 5, tile: -1, text: "The last dragon died. The fire mountains were empty." });
  }
}

export function evaluateWager(state: SimState, final = false): WagerState | null {
  const bets = state.setup.wager;
  if (!bets?.length) return null;
  const prev = (state.ext.wager as WagerState | undefined)?.results ?? [];
  const year = state.year;
  const end = final || year >= state.setup.runLength;
  const pop = popBySpecies(state);
  const results = bets.map((b, i): WagerResult => {
    const r: WagerResult = prev[i]?.status && prev[i].status !== "pending" ? prev[i]
      : { kind: b.kind, value: b.value, confidence: b.confidence, text: describe(b.kind, b.value), status: "pending", resolved: -1, evidence: [], score: 0 };
    if (r.status !== "pending") return r;
    const settle = (ok: boolean, ev?: string) => {
      r.status = ok ? "right" : "wrong";
      r.resolved = year;
      const id = ev ? state.firsts[ev] : undefined;
      if (id !== undefined && ev !== "iron_lost") r.evidence = [id];
    };
    const v = b.value;
    switch (b.kind) {
      case "DRAGONS_EXTINCT_BY": {
        const y = firstYear(state, "dragons_extinct");
        if (y >= 0) settle(y <= Number(v), "dragons_extinct");
        else if (year > Number(v) || end) settle(false);
        break;
      }
      case "FIRST_RIDER_BY": {
        let y = firstYear(state, "first_forge_hatching");
        if (y < 0 && state.dragons.some((d) => d.tamedAt >= 0 && d.born < 1)) y = 1; // a mode that begins with riders
        if (y >= 0) settle(y <= Number(v), "first_forge_hatching");
        else if (year > Number(v) || end) settle(false);
        break;
      }
      case "STEAM_BY": {
        const y = firstYear(state, "first_steam");
        if (y >= 0) settle(y <= Number(v), "first_steam");
        else if (year > Number(v) || end) settle(false);
        break;
      }
      case "FOUNDING_CITY_BURNED": {
        const burned = (state.settlements[0]?.burned ?? 0) > 0;
        const saysYes = !(v === "no" || v === 0);
        if (burned) settle(saysYes);
        else if (end) settle(!saysYes);
        break;
      }
      case "RACE_EXTINCT": {
        if (`extinct_${v}` in state.firsts) settle(true, `extinct_${v}`);
        else if (end) settle(false);
        break;
      }
      case "MOST_NUMEROUS": {
        if (end) {
          const top = Object.entries(pop).sort((a, b) => b[1] - a[1])[0]?.[0];
          settle(top === v);
        }
        break;
      }
    }
    if (r.status !== "pending") r.score = Math.round(100 * r.confidence) * (r.status === "right" ? 1 : -1);
    return r;
  });
  const ws: WagerState = {
    results,
    score: results.reduce((a, r) => a + r.score, 0),
    board: state.ext.godPowersUsed ? "DIVINE_HAND" : "PURE_WATCH",
  };
  state.ext.wager = ws;
  return ws;
}
