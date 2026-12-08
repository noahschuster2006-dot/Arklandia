// The Catalog (§36.5): what this world can make, counted, and what each of its cultures wears and carries.
import arms from "../data/arms.json";
import creatures from "../data/creatures.json";
import pantheons from "../data/pantheons.json";
import type { SimState } from "./state";
import { CF } from "./state";
import { SPECIES } from "./content";
import { ARCANE_COUNT, ARMS_PER_ERA, KINDS_BY_ID, cultureArms } from "./systems/arms";
import { ARCHETYPES, worldKinds } from "./systems/creatures";
import { LOOK_SPACE } from "./lookCode";
import { portraitSeed, type PortraitSeed } from "./view";

export interface CatalogCulture {
  id: number;
  name: string;
  species: string;
  people: number;
  motif: string;
  schools: string[];
  /** era → its signature arms */
  signature: { era: number; name: string; kind: string }[];
  materials: string[];
  /** two of its people shown in war gear and in state */
  warrior?: PortraitSeed;
  sovereign?: PortraitSeed;
}
export interface CatalogView {
  counts: [string, string, string][];
  cultures: CatalogCulture[];
  creatures: { id: string; name: string; danger: number; world: boolean; desc: string; biomes: string[] }[];
  faces: PortraitSeed[];
}

const fmt = (n: number | bigint) => n.toLocaleString("en-US");

export function catalogView(state: SimState): CatalogView {
  const heir = (arms as unknown as { heirloom: { first: string[]; second: string[] } }).heirloom;
  const kinds = Object.keys(KINDS_BY_ID).length;
  const armsMade = Object.values(ARMS_PER_ERA).reduce((a, b) => a + b, 0);
  const wk = worldKinds(state);
  const beasts = Object.values(creatures.beasts as Record<string, string[]>).reduce((n, l) => n + l.length, 0);
  const myths = Object.values(pantheons.myths as Record<string, string[]>).reduce((n, l) => n + l.length, 0);
  const counts: [string, string, string][] = [
    ["Faces", fmt(LOOK_SPACE), "distinct looks; no two people in a world share one"],
    ["Weapon kinds", fmt(kinds), "across six eras, from club to rifle"],
    ["Mundane arms", fmt(armsMade), "kind × material × make × finish × quality"],
    ["Arcane arms", fmt(ARCANE_COUNT), "element × form × material, named for the greatest mages"],
    ["Heirloom names", fmt(heir.first.length * heir.second.length), "plus names in each culture's own tongue"],
    ["Creature kinds", `${ARCHETYPES.length} + ${wk.length}`, "the known ones, and those born of this world alone"],
    ["Beasts", fmt(beasts), "ordinary animals by land"],
    ["Pantheon styles", fmt(pantheons.styles.length), `${pantheons.domains.length} domains, ${myths} myth shapes`],
  ];
  // the cultures alive now, with a warrior and a sovereign each
  const people = new Map<number, number>();
  const pick = new Map<number, { w?: number; s?: number; any?: number }>();
  for (const c of state.characters) {
    if (!c || c.died >= 0) continue;
    people.set(c.culture, (people.get(c.culture) ?? 0) + 1);
    const p = pick.get(c.culture) ?? {};
    if (c.role === "general" || c.flags & CF.CHAMPION) p.w ??= c.id;
    if (c.role === "ruler") p.s ??= c.id;
    p.any ??= c.id;
    pick.set(c.culture, p);
  }
  const cultures: CatalogCulture[] = [];
  for (const cul of state.cultures) {
    if (!cul || !people.get(cul.id)) continue;
    const sp = cul.species in SPECIES ? cul.species : "HUMAN";
    const ca = cultureArms(state, cul, sp);
    const pk = pick.get(cul.id)!;
    const seedOf = (id: number | undefined, role: string): PortraitSeed | undefined => {
      const ch = id !== undefined ? state.characters[id] : undefined;
      if (!ch) return undefined;
      return { ...portraitSeed(state, ch), role, died: -1 };
    };
    cultures.push({
      id: cul.id, name: cul.name, species: SPECIES[sp]?.name ?? sp, people: people.get(cul.id) ?? 0, motif: ca.motif, schools: ca.schools,
      signature: Object.entries(ca.sigName).map(([e, name]) => ({ era: +e, name, kind: KINDS_BY_ID[ca.signature[+e]]?.name ?? "" })),
      materials: [...new Set(Object.values(ca.materials).flat())].slice(0, 8),
      warrior: seedOf(pk.w ?? pk.any, "general"), sovereign: seedOf(pk.s ?? pk.any, "ruler"),
    });
  }
  cultures.sort((a, b) => b.people - a.people);
  const all = [...ARCHETYPES.map((a) => ({ a, world: false })), ...wk.map((a) => ({ a, world: true }))];
  // a sample of faces from the living
  const faces: PortraitSeed[] = [];
  for (let i = state.characters.length - 1; i >= 0 && faces.length < 60; i--) {
    const c = state.characters[i];
    if (c && c.died < 0) faces.push(portraitSeed(state, c));
  }
  return {
    counts, cultures: cultures.slice(0, 40), faces,
    creatures: all.map(({ a, world }) => ({ id: a.id, name: a.name, danger: a.danger, world, desc: a.desc, biomes: a.biomes })),
  };
}
