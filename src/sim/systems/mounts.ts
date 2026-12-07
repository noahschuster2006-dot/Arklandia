// Mounts & beasts (§29). A realm whose people live among wild herds, and who know enough of animals,
// break them to the saddle: horses on the plains, war-wolves in the forests, great elk, cave lizards,
// mountain rams, and mammoths in the ice ages. Mounted realms fight harder and reach farther, and their
// people grow closer to animals over the generations, which feeds back into bonding with dragons.
import mountData from "../../data/mounts.json";
import { emit, first } from "../chronicle";
import { TECH_INDEX } from "../content";
import type { Rng } from "../rng";
import type { Faction, SimState } from "../state";
import { T } from "../state";
import { Biome } from "../types";
import { climateOf } from "./climate";

export interface MountDef {
  id: string;
  name: string;
  rider: string;
  who: string[];
  anyIn: string[];
  cold: boolean;
  biomes: string[];
  herds: number;
  tech: string;
  military: number;
  reach: number;
  affinity: number;
  doctrine: string[];
  color: string;
}
export const MOUNTS: MountDef[] = mountData.mounts as MountDef[];
export const MOUNT_BY_ID: Record<string, MountDef> = Object.fromEntries(MOUNTS.map((m) => [m.id, m]));
const BIOMES_OF: Record<string, Set<number>> = Object.fromEntries(
  MOUNTS.map((m) => [m.id, new Set(m.biomes.map((b) => Biome[b as keyof typeof Biome]))]),
);

export interface RealmMount {
  mount: string;
  since: number;
  doctrine: string;
}

export const mountsOf = (state: SimState): Record<number, RealmMount> => ((state.ext.mounts as Record<number, RealmMount>) ??= {});
/** which beast each culture has learned to ride */
export const cultureMounts = (state: SimState): Record<number, string> => ((state.ext.cultureMounts as Record<number, string>) ??= {});
export const mountOf = (state: SimState, f: Faction | undefined): MountDef | undefined => (f ? MOUNT_BY_ID[mountsOf(state)[f.id]?.mount] : undefined);
/** Field-strength multiplier from mounts. */
export const mountMilitary = (state: SimState, f: Faction): number => mountOf(state, f)?.military ?? 1;
/** Extra colonising range from mounts. */
export const mountReach = (state: SimState, f: Faction | undefined): number => mountOf(state, f)?.reach ?? 0;

/** Every 10 years: realms tame, keep or lose their mounts. */
export function mountsStep(state: SimState, rng: Rng): void {
  const held = mountsOf(state);
  const { tiles } = state.world;
  const cold = climateOf(state).anom < -0.02;
  // per realm: herd tiles by biome, and the peoples living there
  const herd: Record<number, Record<number, number>> = {};
  const peoples: Record<number, Set<string>> = {};
  const land: Record<number, number> = {};
  for (const s of state.settlements) {
    if (!s.alive) continue;
    const h = (herd[s.faction] ??= {});
    for (const t of s.catchment) if (tiles.land[t]) {
      h[tiles.biome[t]] = (h[tiles.biome[t]] ?? 0) + 1;
      land[s.faction] = (land[s.faction] ?? 0) + 1;
    }
    const p = (peoples[s.faction] ??= new Set());
    for (const g of s.pops) {
      if (g.count < 50) continue;
      p.add(g.species);
      if (g.variant) p.add(g.variant);
    }
  }
  const herdsOf = (fid: number, m: MountDef) => [...BIOMES_OF[m.id]].reduce((a, b) => a + (herd[fid]?.[b] ?? 0), 0);
  const riderAffinity = new Map<number, number>();
  for (const f of state.factions) {
    if (!f.alive) {
      delete held[f.id];
      continue;
    }
    const cur = held[f.id];
    if (cur) {
      const m = MOUNT_BY_ID[cur.mount];
      // the herds die out if their country is gone (climate, conquest) or the cold that kept mammoths ends
      if (!m || herdsOf(f.id, m) === 0 || (m.cold && !cold && !m.who.some((w) => peoples[f.id]?.has(w)) && rng.chance(0.3))) {
        delete held[f.id];
        if (f.pop > 20000) {
          emit(state, {
            type: "mount_lost", imp: 2, tile: state.settlements[f.capital]?.tile ?? -1, factions: [f.id],
            text: `The last ${m?.name.toLowerCase() ?? "mounts"} of ${f.name} died out; its ${m?.rider ?? "riders"} went on foot.`,
          });
        }
        continue;
      }
      // riding peoples grow closer to animals over the generations (§29): applied in one pass below
      riderAffinity.set(f.id, m.affinity);
      continue;
    }
    const options = MOUNTS.filter((m) => {
      if (!f.tech.known[TECH_INDEX[m.tech]]) return false;
      if (herdsOf(f.id, m) < m.herds) return false;
      if (m.who.some((w) => peoples[f.id]?.has(w))) return true;
      if (!m.anyIn.length || (m.cold && !cold)) return false;
      const there = m.anyIn.reduce((a, b) => a + (herd[f.id]?.[Biome[b as keyof typeof Biome]] ?? 0), 0);
      return there / Math.max(1, land[f.id] ?? 1) > 0.4;
    });
    if (!options.length) continue;
    // a people who already ride a beast bring it with them into every realm they found
    const known = cultureMounts(state)[f.culture];
    const kin = options.find((o) => o.id === known);
    if (kin) {
      if (herdsOf(f.id, kin) >= Math.ceil(kin.herds / 2)) held[f.id] = { mount: kin.id, since: state.year, doctrine: rng.pick(kin.doctrine) };
      continue;
    }
    const ruler = state.characters[f.ruler];
    const affinity = ruler && ruler.died < 0 ? ruler.traits[T.ANIMAL] : 0.4;
    if (!rng.chance(0.05 * (0.4 + affinity))) continue;
    const m = rng.weighted(options, options.map((o) => herdsOf(f.id, o)));
    const doctrine = rng.pick(m.doctrine);
    held[f.id] = { mount: m.id, since: state.year, doctrine };
    cultureMounts(state)[f.culture] = m.id;
    const cap = state.settlements[f.capital];
    const base = { tile: cap?.tile ?? -1, factions: [f.id], chars: ruler ? [ruler.id] : [] };
    const firstOfKind = first(state, `mount_${m.id}`, {
      ...base, type: "mount_tamed", imp: 4,
      text: `In the reign of ${ruler?.name ?? "a forgotten ruler"}, ${/^people of /i.test(f.name) ? `the ${f.name}` : `the people of ${f.name}`} broke the first ${m.name.toLowerCase()} to the saddle. No one had ridden them before; soon their ${m.rider} were feared as ${doctrine}.`,
    });
    if (!firstOfKind) {
      emit(state, {
        ...base, type: "mount_tamed", imp: 3,
        text: `${f.name} took up ${m.name.toLowerCase()}; its ${m.rider} rode as ${doctrine}.`,
      });
    }
  }
  if (riderAffinity.size) for (const id of state.living) {
    const c = state.characters[id];
    const a = riderAffinity.get(c.faction);
    if (a !== undefined) c.traits[T.ANIMAL] = Math.min(0.97, c.traits[T.ANIMAL] + a);
  }
}
