// "As they see it" (A3, §33.6): the world as one culture knows it. What its people can reach on foot,
// by horse and by sea, the lands of the realms it deals with, and the paths of the Burning Flights it
// keeps calendars for. Places of other peoples carry its own names for them. Pure and deterministic.
import { mountsOf } from "./systems/mounts";
import { TECH_INDEX } from "./content";
import { placeName } from "./culture";
import { Rng, hashSeed } from "./rng";
import type { SimState } from "./state";

export interface CultureMap {
  culture: number;
  name: string;
  species: string;
  /** 1 = known, per tile */
  known: Uint8Array;
  /** settlement id → this culture's name for it (only where it differs) */
  names: Record<number, string>;
  /** how many tiles of the world are known, 0..1 */
  share: number;
}

export function cultureMap(state: SimState, cultureId: number): CultureMap | null {
  const c = state.cultures[cultureId];
  if (!c) return null;
  const { grid, tiles } = state.world;
  const known = new Uint8Array(grid.count);
  const homes: number[] = [];
  const realms = new Set<number>();
  for (const s of state.settlements) {
    if (!s.alive) continue;
    if (s.culture === cultureId || s.pops.some((g) => g.culture === cultureId && g.count > 0)) {
      homes.push(s.tile);
      realms.add(s.faction);
    }
  }
  // what the culture's realms can do decides how far it sees
  const has = (id: string) => [...realms].some((f) => state.factions[f]?.tech.known[TECH_INDEX[id]]);
  const landR = 3 + (has("RIDING") || [...realms].some((r) => mountsOf(state)[r]) ? 2 : 0) + (has("RAIL") ? 4 : 0);
  const seaR = has("NAVIGATION") ? 16 : has("OCEAN_HULLS") ? 9 : has("SAILING") ? 4 : has("FISHING") ? 1 : 0;
  const spread = (from: number[], r: number, sea: boolean) => {
    const dist = new Map<number, number>();
    let frontier = from.filter((t) => t >= 0);
    for (const t of frontier) dist.set(t, 0);
    for (let d = 1; d <= r && frontier.length; d++) {
      const next: number[] = [];
      for (const t of frontier) {
        for (let k = 0; k < 6; k++) {
          const n = grid.neighbors[t * 6 + k];
          if (n < 0 || dist.has(n)) continue;
          // on foot over land (seeing the water's edge); by ship over water (seeing the shores it reaches)
          dist.set(n, d);
          if (sea ? !tiles.land[n] : !!tiles.land[n]) next.push(n);
        }
      }
      frontier = next;
    }
    for (const t of dist.keys()) known[t] = 1;
  };
  spread(homes, landR, false);
  if (seaR) spread(homes.filter((t) => grid.neighbors.subarray(t * 6, t * 6 + 6).some((n) => n >= 0 && !tiles.land[n])), seaR, true);
  // shores seen from the sea are known a little way inland
  const shore: number[] = [];
  for (let i = 0; i < grid.count; i++) if (known[i] && tiles.land[i]) shore.push(i);
  spread(shore, 1, false);
  // the realms it deals with (neighbours, enemies, overlords) are known around their capitals
  const contacts = new Set<number>();
  for (const f of realms) {
    const fac = state.factions[f];
    if (!fac) continue;
    // only realms they truly deal with: strong friendship or enmity
    for (const [other, rel] of Object.entries(fac.relations)) if (Math.abs(rel) > 0.35) contacts.add(Number(other));
    for (const w of fac.wars) contacts.add(w);
  }
  const capitals: number[] = [];
  for (const f of contacts) {
    const fac = state.factions[f];
    const cap = fac?.alive ? state.settlements[fac.capital] : undefined;
    if (cap?.alive) capitals.push(cap.tile);
  }
  spread(capitals, 1, false);
  // the Burning Flights whose calendars it keeps
  for (const s of state.settlements) {
    if (!s.alive || !homes.includes(s.tile)) continue;
    for (const chain of s.calendars) for (const t of state.world.chains[chain]?.flight.tiles ?? []) known[t] = 1;
  }
  // pockets surrounded by known land are known too
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < grid.count; i++) {
      if (known[i]) continue;
      let k = 0;
      for (let j = 0; j < 6; j++) {
        const n = grid.neighbors[i * 6 + j];
        if (n < 0 || known[n]) k++;
      }
      if (k >= 4) known[i] = 1;
    }
  }
  // its own names for other peoples' towns
  const names: Record<number, string> = {};
  for (const s of state.settlements) {
    if (!s.alive || !known[s.tile] || s.culture === cultureId) continue;
    const sc = state.cultures[s.culture];
    // close kin keep the name; strangers make their own
    if (sc && (sc.parent === cultureId || c.parent === sc.id || (sc.parent === c.parent && sc.parent >= 0))) continue;
    names[s.id] = placeName(new Rng(hashSeed(cultureId, s.id, 7177)), c);
  }
  let n = 0;
  for (let i = 0; i < known.length; i++) n += known[i];
  return { culture: cultureId, name: c.name, species: c.species, known, names, share: n / known.length };
}
