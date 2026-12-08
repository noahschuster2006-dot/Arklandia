// Arms (§35.2, §36): what a person carries. A weapon is a kind from their realm's era (gated by the techs it knows
// and the people who make it) × a material × a make in their people's style or their culture's own school (named in
// its tongue) × a finish × a quality fitted to the person. Every culture has signature arms its elite carry, every
// realm marks its lords' weapons, great Houses keep a named heirloom, and mages carry arcane arms built from their
// element. Cosmetic choice (hashSeed per person and era), but the bonus feeds duels.
import data from "../../data/arms.json";
import type { Character, Culture, SimState } from "../state";
import { CF } from "../state";
import { maxEra, knows } from "../util";
import { Rng, hashSeed } from "../rng";
import { cultureWord } from "../culture";

export interface Kind {
  id: string;
  name: string;
  cls: string;
  bonus: number;
  needs?: string;
  species?: string[];
}
interface Era {
  name: string;
  materials: string[];
  kinds: Kind[];
}
const ERAS = data.eras as unknown as Record<string, Era>;
const ARCANE = data.arcane as Record<string, string[]>;
const ARC_FORMS = data.arcaneForms as string[];
const ARC_ADJ = data.arcaneAdj as Record<string, string[]>;
const ARC_MATS = data.arcaneMats as Record<string, string[]>;
const MAKES = data.makes as Record<string, string[]>;
const FINISHES = data.finishes as string[];
const QUALITY = data.quality as [string, number][];
const HEIR = data.heirloom as { first: string[]; second: string[] };
const SIG = data.signature as { suffix: string[]; motifs: string[] };

export interface Arm {
  /** "a fine rune-cut steel bearded axe, set with a river-stone" */
  name: string;
  /** the kind alone ("bearded axe"), for small labels */
  short: string;
  cls: string;
  era: number;
  heirloom: string;
  /** added to duel skill */
  bonus: number;
  /** for drawing (§36.3): the kind's id, its material, the culture's motif, a seed for its shape */
  kind: string;
  material: string;
  motif: string;
  seed: number;
  /** carried as a sign of rank: a culture's signature arms, a realm's mark, an heirloom or an arcane piece */
  signature: boolean;
  element?: string;
}

export const KINDS_BY_ID: Record<string, Kind> = {};
for (const e of Object.values(ERAS)) for (const k of e.kinds) KINDS_BY_ID[k.id] ??= k;

/** how many distinct ordinary weapons each era's catalog holds, per people (culture schools come on top) */
export const ARMS_PER_ERA: Record<string, number> = Object.fromEntries(
  Object.entries(ERAS).map(([e, v]) => [e, v.kinds.length * v.materials.length * 16 * FINISHES.length * QUALITY.length]),
);
/** arcane arms: element × epithet × form × material */
export const ARCANE_COUNT = Object.keys(ARC_ADJ).reduce((n, el) => n + ARC_ADJ[el].length * ARC_FORMS.length * (ARC_MATS[el]?.length ?? 1), 0);

const an = (w: string) => (/^[aeiou]/i.test(w) ? "an " : "a ") + w;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A culture's armoury (§36.3): its smithing schools named in its tongue, its motif, its signature arms by era. */
export interface CultureArms {
  schools: string[];
  motif: string;
  motif2: string;
  /** era → signature kind id */
  signature: Record<number, string>;
  sigName: Record<number, string>;
  finishes: string[];
  materials: Record<number, string[]>;
}
const cultureCache = new Map<string, CultureArms>();
export function cultureArms(state: SimState, cul: Culture | undefined, species: string): CultureArms {
  const key = `${state.setup.seed}:${cul?.id ?? -1}:${species}`;
  let ca = cultureCache.get(key);
  if (ca) return ca;
  const r = new Rng(hashSeed("culture-arms", state.setup.seed, cul?.id ?? -1));
  const w = () => (cul ? cultureWord(r, cul) : cap(r.pick(MAKES[species] ?? MAKES.HUMAN)));
  const schools = [`${w()}-forged`, `${w()}-style`, `of the ${w()} school`].map((s) => s.replace(/^(\w)/, (m) => m.toLowerCase()));
  const signature: Record<number, string> = {}, sigName: Record<number, string> = {}, materials: Record<number, string[]> = {};
  const word = w();
  for (const [e, E] of Object.entries(ERAS)) {
    const fit = E.kinds.filter((k) => (!k.species || k.species.includes(species)) && k.cls !== "gun" && k.cls !== "ranged");
    const k = r.pick(fit.length ? fit : E.kinds);
    signature[+e] = k.id;
    sigName[+e] = `${word} ${r.pick(SIG.suffix).replace("{kind}", k.name)}`;
    materials[+e] = [0, 1, 2].map(() => r.pick(E.materials));
  }
  ca = { schools, motif: r.pick(SIG.motifs), motif2: r.pick(SIG.motifs), signature, sigName, finishes: Array.from({ length: 6 }, () => r.pick(FINISHES)), materials };
  if (cultureCache.size > 4000) cultureCache.clear();
  cultureCache.set(key, ca);
  return ca;
}

function arcaneArm(state: SimState, c: Character, era: number, rng: Rng): Arm {
  const el = c.element!;
  const adj = rng.pick(ARC_ADJ[el] ?? ARCANE[el] ?? ["strange"]);
  const form = rng.pick(ARC_FORMS);
  const mat = rng.pick(ARC_MATS[el] ?? ["bone"]);
  const cul = state.cultures[c.culture];
  // the greatest mages' arms have names
  const named = c.magicRank >= 3 && cul;
  const title = named ? `${cultureWord(new Rng(hashSeed("arcane-name", c.id)), cul, 2, 3)}` : "";
  const name = named ? `${title}, ${an(`${adj} ${form} of ${mat}`)}` : an(`${adj} ${form} of ${mat}`);
  return { name, short: `${adj} ${form}`, cls: "arcane", era, heirloom: title, bonus: 0.04 + 0.02 * c.magicRank, kind: form, material: mat, motif: el, seed: hashSeed("arm-seed", c.id), signature: !!named, element: el };
}

export function armsOf(state: SimState, c: Character): Arm {
  const f = state.factions[c.faction];
  const era = f ? maxEra(f) : 1;
  const rng = new Rng(hashSeed("arm", c.id, era));
  const sp = c.species in MAKES ? c.species : "HUMAN";
  const cul = state.cultures[c.culture];
  const ca = cultureArms(state, cul, sp);
  const seed = hashSeed("arm-seed", c.id, era);
  // the House heirloom, carried by its head or champion
  const h = state.houses[c.house];
  const leads = c.role === "ruler" || (c.flags & CF.CHAMPION) !== 0;
  if (h && leads && state.year - h.founded >= 60) {
    const hr = new Rng(hashSeed("heirloom", h.id));
    // old Houses name their blades in their own tongue; younger ones in plain words
    const hc = state.cultures[h.culture ?? c.culture];
    const name = hc && hr.chance(0.4) ? cultureWord(hr, hc, 2, 3) : hr.pick(HEIR.first) + hr.pick(HEIR.second);
    const kind = hr.pick(ERAS[String(Math.min(era, 3))].kinds.filter((k) => k.cls !== "ranged" && k.cls !== "gun"));
    const mat = hr.pick(ERAS[String(Math.min(era, 3))].materials);
    return { name: `${name}, the ${mat} ${kind.name} of House ${h.name}`, short: name, cls: kind.cls, era, heirloom: name, bonus: kind.bonus + 0.04, kind: kind.id, material: mat, motif: ca.motif, seed: hashSeed("heirloom-seed", h.id), signature: true };
  }
  // mages carry their element's arms
  if (c.element && c.magicRank > 0 && rng.chance(0.6)) return arcaneArm(state, c, era, rng);
  let e = era;
  let kinds: Kind[] = [];
  while (e >= 1 && !kinds.length) {
    kinds = (ERAS[String(e)]?.kinds ?? []).filter((k) => (!k.needs || (f && knows(f, k.needs))) && (!k.species || k.species.includes(sp)));
    if (!kinds.length) e--;
  }
  const E = ERAS[String(Math.max(1, e))];
  if (!kinds.length) kinds = E.kinds;
  const elite = c.role === "ruler" || c.role === "general" || c.role === "heir" || (c.flags & (CF.CHAMPION | CF.RIDER)) !== 0;
  // the culture's elite carry its signature arms
  const sigKind = KINDS_BY_ID[ca.signature[Math.max(1, e)]];
  if (elite && sigKind && rng.chance(0.55)) {
    const mat = rng.pick(ca.materials[Math.max(1, e)] ?? E.materials);
    const realm = f && (c.role === "ruler" || c.role === "general") ? `, bearing the arms of ${f.name}` : "";
    const [qual, qb] = QUALITY[c.role === "ruler" ? 6 : 5];
    return { name: `${an(`${qual} ${mat} ${ca.sigName[Math.max(1, e)]}`)}, worked with ${ca.motif}${realm}`, short: ca.sigName[Math.max(1, e)], cls: sigKind.cls, era: e, heirloom: "", bonus: sigKind.bonus + qb + 0.02, kind: sigKind.id, material: mat, motif: ca.motif, seed, signature: true };
  }
  // the bold close in; the cunning keep their distance
  const courage = c.traits[0], cunning = c.traits[1];
  const kind = rng.weighted(kinds, kinds.map((k) => (k.cls === "ranged" || k.cls === "gun" ? 0.5 + cunning : k.cls === "blade" || k.cls === "axe" ? 0.5 + courage : 1) * (k.species ? 2 : 1)));
  // the culture favours its own materials, finishes and schools
  const material = rng.chance(0.5) ? rng.pick(ca.materials[Math.max(1, e)] ?? E.materials) : rng.pick(E.materials);
  const make = rng.chance(0.35) ? rng.pick(ca.schools) : rng.pick(MAKES[sp]);
  const finish = rng.chance(0.6) ? rng.pick(ca.finishes) : rng.pick(FINISHES);
  const rank = c.role === "ruler" || c.role === "general" ? 5 : c.flags & CF.CHAMPION ? 7 : c.role === "heir" ? 4 : rng.int(0, 3);
  const [qual, qb] = QUALITY[Math.min(QUALITY.length - 1, rank + (rng.chance(0.15) ? 1 : 0))];
  const school = make.startsWith("of the ");
  const words = [qual === "common" ? "" : qual, school ? "" : make, material, kind.name].filter(Boolean).join(" ");
  const realm = f && elite && rng.chance(0.5) ? `, marked for ${f.name}` : "";
  return { name: `${an(words)}${school ? ` ${make}` : ""}, ${finish}${realm}`, short: kind.name, cls: kind.cls, era: e, heirloom: "", bonus: kind.bonus + qb + (c.role === "general" || c.role === "ruler" ? 0.02 : 0), kind: kind.id, material, motif: ca.motif, seed, signature: false };
}
