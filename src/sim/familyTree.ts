// Family tree of one House (A4): every member by generation, who they married (and from which people), the
// cadet branches that split off, and the dragons the line has ridden. Pure view code: reads the state only.
import type { SimState, Character } from "./state";
import { CF } from "./state";
import { SPECIES } from "./content";
import { portraitSeed, type PortraitSeed } from "./view";
import { dragonLabel } from "./systems/dragons";

export interface TreeSpouse {
  id: number;
  name: string;
  house: number;
  houseName: string;
  species: string;
  culture: string;
  /** married across peoples: another species or another culture */
  foreign: boolean;
}

export interface TreeNode {
  id: number;
  name: string;
  sex: number;
  born: number;
  died: number;
  species: string;
  role: string;
  title: string;
  /** in-House parent (tree parent), -1 for the founder or someone who married in on the founder's side */
  parent: number;
  children: number[];
  spouse: TreeSpouse | null;
  /** this member founded a cadet branch: its House id and name (the subtree continues there) */
  branch: { id: number; name: string } | null;
  dragon: { id: number; name: string } | null;
  rider: boolean;
  mage: boolean;
  champion: boolean;
  /** on a line that leads to someone alive today (or, for an extinct House, to its last member) */
  lives: boolean;
  portrait: PortraitSeed;
}

export interface FamilyTree {
  house: { id: number; name: string; founded: number; extinct: number; species: string; speciesId: string; bloodline: boolean; parent: { id: number; name: string } | null };
  roots: number[];
  nodes: Record<number, TreeNode>;
  generations: number;
  living: number;
  marriagesAcross: number;
  branches: { id: number; name: string; founded: number; extinct: number; living: number }[];
  dragons: { id: number; name: string; rider: number; riderName: string; alive: boolean }[];
}

export function familyTree(state: SimState, houseId: number): FamilyTree | null {
  const h = state.houses[houseId];
  if (!h) return null;
  const chars = state.characters;
  const inTree = new Set<number>(h.members);
  // the founder of a cadet branch shows here as a stub; their own children belong to the branch
  const isBranchFounder = (c: Character) => c.house !== h.id;
  const treeParent = (c: Character): number => {
    for (const p of [c.father, c.mother]) if (p >= 0 && inTree.has(p) && chars[p].house === h.id) return p;
    return -1;
  };
  const nodes: Record<number, TreeNode> = {};
  const roots: number[] = [];
  let living = 0;
  let across = 0;
  const dragons = new Map<number, FamilyTree["dragons"][number]>();
  for (const id of h.members) {
    const c = chars[id];
    if (!c) continue;
    const sp = c.spouse >= 0 ? chars[c.spouse] : undefined;
    const spouse: TreeSpouse | null = sp ? {
      id: sp.id, name: sp.name, house: sp.house, houseName: state.houses[sp.house]?.name ?? "",
      species: SPECIES[sp.species]?.name ?? sp.species, culture: state.cultures[sp.culture]?.name ?? "",
      foreign: sp.species !== c.species || sp.culture !== c.culture,
    } : null;
    if (spouse?.foreign) across++;
    const bh = isBranchFounder(c) ? state.houses[c.house] : undefined;
    const d = c.dragon >= 0 ? state.dragons[c.dragon] : undefined;
    if (d) dragons.set(d.id, { id: d.id, name: dragonLabel(state, d), rider: c.id, riderName: c.name, alive: d.died < 0 });
    if (c.died < 0 && !bh) living++;
    const parent = treeParent(c);
    nodes[id] = {
      id, name: c.name, sex: c.sex, born: c.born, died: c.died, species: SPECIES[c.species]?.name ?? c.species,
      role: c.role, title: c.titles[c.titles.length - 1] ?? "", parent, children: [], spouse,
      branch: bh ? { id: bh.id, name: bh.name } : null,
      dragon: d ? { id: d.id, name: dragonLabel(state, d) } : null,
      rider: !!(c.flags & CF.RIDER), mage: !!c.element || c.magicRank > 0, champion: !!(c.flags & CF.CHAMPION),
      lives: false, portrait: portraitSeed(state, c),
    };
    if (parent < 0) roots.push(id);
  }
  for (const id of h.members) {
    const n = nodes[id];
    if (n && n.parent >= 0) nodes[n.parent]?.children.push(id);
  }
  for (const n of Object.values(nodes)) n.children.sort((a, b) => nodes[a].born - nodes[b].born);
  roots.sort((a, b) => nodes[a].born - nodes[b].born);

  // mark the lines that lead somewhere: to the living, to a cadet branch, or (extinct) to the last to die
  const mark = (id: number) => { for (let n = nodes[id]; n && !n.lives; n = nodes[n.parent]) n.lives = true; };
  let last = -1;
  for (const n of Object.values(nodes)) {
    if ((n.died < 0 && !n.branch) || n.branch) mark(n.id);
    if (last < 0 || n.died > nodes[last].died) last = n.id;
  }
  if (living === 0 && last >= 0) mark(last);

  let generations = 0;
  const depth = (id: number, d: number) => { generations = Math.max(generations, d + 1); for (const k of nodes[id].children) depth(k, d + 1); };
  for (const r of roots) depth(r, 0);

  const branches = state.houses.filter((b) => b.parentHouse === h.id)
    .map((b) => ({ id: b.id, name: b.name, founded: b.founded, extinct: b.extinct, living: b.living }));
  const ph = h.parentHouse !== undefined && h.parentHouse >= 0 ? state.houses[h.parentHouse] : undefined;
  return {
    house: { id: h.id, name: h.name, founded: h.founded, extinct: h.extinct, species: SPECIES[h.species]?.name ?? h.species, speciesId: h.species, bloodline: h.isBloodline, parent: ph ? { id: ph.id, name: ph.name } : null },
    roots, nodes, generations, living, marriagesAcross: across, branches, dragons: [...dragons.values()],
  };
}
