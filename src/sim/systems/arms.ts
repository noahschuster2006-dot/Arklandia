// Arms (§35.2): what a person carries. A weapon is a kind from their realm's era (gated by the techs it knows
// and the people who make it) × a material × a make in their people's style × a finish of their culture × a
// quality fitted to the person. Great Houses keep a named heirloom that passes to whoever leads them; mages carry
// their element's arms. Cosmetic choice (hashSeed per person and era), but the bonus feeds duels.
import data from "../../data/arms.json";
import type { Character, SimState } from "../state";
import { CF } from "../state";
import { maxEra, knows } from "../util";
import { Rng, hashSeed } from "../rng";

interface Kind {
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
const MAKES = data.makes as Record<string, string[]>;
const FINISHES = data.finishes as string[];
const QUALITY = data.quality as [string, number][];
const HEIR = data.heirloom as { first: string[]; second: string[] };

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
}

/** how many distinct weapons each era's catalog holds */
export const ARMS_PER_ERA: Record<string, number> = Object.fromEntries(
  Object.entries(ERAS).map(([e, v]) => [e, v.kinds.length * v.materials.length * 8 * FINISHES.length * QUALITY.length]),
);

const an = (w: string) => (/^[aeiou]/i.test(w) ? "an " : "a ") + w;

export function armsOf(state: SimState, c: Character): Arm {
  const f = state.factions[c.faction];
  const era = f ? maxEra(f) : 1;
  const rng = new Rng(hashSeed("arm", c.id, era));
  const sp = c.species in MAKES ? c.species : "HUMAN";
  // the House heirloom, carried by its head or champion
  const h = state.houses[c.house];
  const leads = c.role === "ruler" || (c.flags & CF.CHAMPION) !== 0;
  if (h && leads && state.year - h.founded >= 60) {
    const hr = new Rng(hashSeed("heirloom", h.id));
    const name = hr.pick(HEIR.first) + hr.pick(HEIR.second);
    const kind = hr.pick(ERAS[String(Math.min(era, 3))].kinds.filter((k) => k.cls !== "ranged" && k.cls !== "gun"));
    return { name: `${name}, the ${kind.name} of House ${h.name}`, short: name, cls: kind.cls, era, heirloom: name, bonus: kind.bonus + 0.04 };
  }
  // mages carry their element's arms
  if (c.element && c.magicRank > 0 && ARCANE[c.element] && rng.chance(0.6)) {
    const k = rng.pick(ARCANE[c.element]);
    return { name: an(k), short: k, cls: "arcane", era, heirloom: "", bonus: 0.04 + 0.02 * c.magicRank };
  }
  let e = era;
  let kinds: Kind[] = [];
  while (e >= 1 && !kinds.length) {
    kinds = (ERAS[String(e)]?.kinds ?? []).filter((k) => (!k.needs || (f && knows(f, k.needs))) && (!k.species || k.species.includes(sp)));
    if (!kinds.length) e--;
  }
  const E = ERAS[String(Math.max(1, e))];
  if (!kinds.length) kinds = E.kinds;
  // the bold close in; the cunning keep their distance
  const courage = c.traits[0], cunning = c.traits[1];
  const kind = rng.weighted(kinds, kinds.map((k) => (k.cls === "ranged" || k.cls === "gun" ? 0.5 + cunning : k.cls === "blade" || k.cls === "axe" ? 0.5 + courage : 1) * (k.species ? 2 : 1)));
  const material = rng.pick(E.materials);
  const make = rng.pick(MAKES[sp]);
  // each culture favours a handful of finishes
  const cr = new Rng(hashSeed("finish", c.culture));
  const finish = rng.pick([0, 1, 2, 3].map(() => cr.pick(FINISHES)));
  const rank = c.role === "ruler" || c.role === "general" ? 3 : c.flags & CF.CHAMPION ? 4 : c.role === "heir" ? 2 : rng.int(0, 2);
  const [qual, qb] = QUALITY[Math.min(QUALITY.length - 1, rank + (rng.chance(0.15) ? 1 : 0))];
  const words = [qual === "common" ? "" : qual, make, material, kind.name].filter(Boolean).join(" ");
  return { name: `${an(words)}, ${finish}`, short: kind.name, cls: kind.cls, era: e, heirloom: "", bonus: kind.bonus + qb + (c.role === "general" || c.role === "ruler" ? 0.02 : 0) };
}
