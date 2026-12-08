// Bestiaries (§35.4): every culture and faith has its book of creatures, legends and beasts, 100+ of each. Real
// things come first: creatures that live or lived near its towns, and the deeds its people remember (a duel, a
// creature slain, a dragon's raid). The rest are told from data with a seeded grammar in the culture's own words.
// Pure view: cosmetic randomness only (hashSeed), never the sim's streams.
import data from "../data/creatures.json";
import { Rng, hashSeed } from "./rng";
import type { Culture, SimState } from "./state";
import { Biome } from "./types";
import { personName, placeName } from "./culture";
import { allArchetypes, archOf, creaturesOf } from "./systems/creatures";
import { heavensOf } from "./systems/pantheons";
import { SPECIES } from "./content";

export interface BestiaryEntry {
  name: string;
  text: string;
  /** a creature that is (or was) real in this world */
  real?: { kind: "creature"; id: number; label: string };
  year?: number;
  /** shared by the whole race */
  shared?: boolean;
}
export interface Bestiary {
  creatures: BestiaryEntry[];
  legends: BestiaryEntry[];
  beasts: BestiaryEntry[];
}

const LORE = data.lore as Record<string, string[]>;
const LEG = data.legends as { kinds: string[]; titles: Record<string, string[]>; morals: string[] };
const BEASTS = data.beasts as Record<string, string[]>;
const BIOME_NAME = (b: number) => Biome[b] as string;
const SMALL = new Set(["of", "the", "a", "an", "and", "in", "at"]);
const title = (s: string) => s.replace(/(^|[ -])(\w+)/g, (m, p, w, i) => (i > 0 && SMALL.has(w) ? m : p + w[0].toUpperCase() + w.slice(1)));
const fill = (rng: Rng, t: string, v: Record<string, string>) =>
  t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? (LORE[k] ? rng.pick(LORE[k]) : k));
const word = (rng: Rng, c: Culture) => placeName(rng, c).split(/[ -]/)[0];

/** where a group of cultures lives: their towns, and the biomes around them */
function homeland(state: SimState, cultures: Set<number>) {
  const towns = state.settlements.filter((s) => cultures.has(s.culture));
  const biomes: Record<string, number> = {};
  for (const s of towns) {
    const b = BIOME_NAME(state.world.tiles.biome[s.tile]);
    biomes[b] = (biomes[b] ?? 0) + 1;
  }
  return { towns, biomes };
}

export function bestiaryOf(state: SimState, scope: "culture" | "faith", id: number): Bestiary | null {
  const cultures = new Set<number>();
  let main: Culture | undefined;
  if (scope === "culture") {
    main = state.cultures[id];
    if (main) cultures.add(id);
  } else {
    const f = state.faiths[id];
    if (!f) return null;
    main = state.cultures[f.culture];
    for (const c of state.cultures) if (c.faith === id) cultures.add(c.id);
    if (main) cultures.add(main.id);
  }
  if (!main) return null;
  const { towns, biomes } = homeland(state, cultures);
  const townIds = new Set(towns.map((t) => t.id));
  const people = SPECIES[main.species]?.plural ?? "people";
  const rng = new Rng(hashSeed("bestiary", scope, id));
  const shared = new Rng(hashSeed("bestiary-race", main.species));
  // gods this people knows, for "sacred to" lines
  const H = heavensOf(state);
  const gods = H.gods.filter((g) => H.pantheons[g.pantheon]?.cultures?.some((c) => cultures.has(c)) || H.pantheons[g.pantheon]?.culture === main!.id);

  // ---- creatures ----
  const creatures: BestiaryEntry[] = [];
  for (const c of creaturesOf(state).list) {
    if (!townIds.has(c.home)) continue;
    const a = archOf(state, c.arch);
    creatures.push({
      name: title(c.name), year: c.born, real: { kind: "creature", id: c.id, label: c.name },
      text: `${a ? title(a.name) + ": " + a.desc + ". " : ""}${c.died < 0 ? `It lives still${c.kills ? `, and has killed ${c.kills}` : ""}.` : `It ${c.deathCause} in Year ${c.died}.`}`,
    });
  }
  const ARCHS = allArchetypes(state);
  const archW = (r: Rng) => r.weighted(ARCHS, ARCHS.map((a) => 1 + a.biomes.reduce((s, b) => s + (biomes[b] ?? 0), 0) * 0.5));
  const tell = (r: Rng, cul: Culture, isShared: boolean): BestiaryEntry => {
    const a = archW(r);
    const n = word(r, cul);
    const v = { p: isShared ? `all ${people}` : `the ${cul.name}`, n };
    let text = `${title(a.name)}: ${a.desc}. ${cap(fill(r, r.pick(LORE.creature), v))}.`;
    if (gods.length && r.chance(0.3)) text += ` It is sacred to ${r.pick(gods).name}.`;
    return { name: `The ${n}`, text, shared: isShared || undefined };
  };
  const raceCul = state.cultures.find((c) => c.species === main!.species) ?? main;
  for (let i = 0; i < 40; i++) creatures.push(tell(shared, raceCul, true));
  while (creatures.length < 120) creatures.push(tell(rng, main, false));

  // ---- legends ----
  const legends: BestiaryEntry[] = [];
  const realTypes: Record<string, string> = {
    duel: "The Duel at {place}", creature_legend: "The Terror of {place}", creature_death: "The Passing of the Beast", creature_divine: "The Gift of the Gods",
    raid: "The Burning of {place}", dragon_slain: "The Dragon's Fall", founding: "How {place} Was Founded", siege: "The Siege of {place}", afterlife_ghost: "The Ghost of {place}",
    afterlife_saint: "The Saint of {place}", god_battle: "The War in Heaven", plague: "The Grey Year",
  };
  const perType: Record<string, number> = {};
  for (let i = state.chronicle.length - 1; i >= 0 && legends.length < 40; i--) {
    const e = state.chronicle[i];
    if (e.imp < 3 || !e.settlements?.some((s) => townIds.has(s))) continue;
    const t = realTypes[e.type] ?? (e.imp >= 4 ? "The Tale of Year {year}" : "");
    if (!t || (perType[t] = (perType[t] ?? 0) + 1) > 6) continue;
    const place = state.settlements[e.settlements.find((s) => townIds.has(s))!]?.name ?? "";
    legends.push({ name: t.replace("{place}", place).replace("{year}", String(e.year)), text: e.text, year: e.year });
  }
  const placeNames = towns.map((t) => t.name);
  const cnames = creatures.slice(0, 60).map((c) => c.name.replace(/^The /, ""));
  while (legends.length < 120) {
    const k = rng.pick(LEG.kinds);
    const v = {
      h: personName(rng, main, rng.chance(0.5) ? 1 : 0), c: rng.pick(cnames), pl: placeNames.length && rng.chance(0.6) ? rng.pick(placeNames) : placeName(rng, main),
    };
    const name = fill(rng, rng.pick(LEG.titles[k]), v);
    legends.push({ name, text: `A ${k} tale of the ${main.name}${gods.length && rng.chance(0.25) ? `, told at the feasts of ${rng.pick(gods).name}` : ""}. It teaches that ${rng.pick(LEG.morals)}.` });
  }

  // ---- beasts ----
  const beasts: BestiaryEntry[] = [];
  const order = Object.keys(BEASTS).sort((x, y) => (biomes[y] ?? 0) - (biomes[x] ?? 0));
  const seen = new Set<string>();
  const ADJ = ["", "grey", "black", "white", "red", "old", "little", "great", "river", "hill", "night", "winter"];
  for (let pass = 0; beasts.length < 110 && pass < ADJ.length; pass++) {
    for (const b of order) for (const animal of BEASTS[b]) {
      if (beasts.length >= 110) break;
      const nm = (ADJ[pass] ? ADJ[pass] + " " : "") + animal;
      if (seen.has(nm) || (pass > 0 && !(biomes[b] ?? 0) && rng.chance(0.7))) continue;
      seen.add(nm);
      const n = word(rng, main);
      const home = biomes[b] ? "" : " They know it only from travellers' tales.";
      const saying = rng.pick([
        `The ${main.name} call it '${n}'.`, `To the ${main.name} it is '${n}', ${rng.pick(["a sign of luck", "an ill omen", "the souls of the drowned", "a messenger of the gods", "the first animal", "a trickster", "a symbol of kings", "food for the poor"])}.`,
        `Its ${rng.pick(LORE.part)} is used in their medicine.`, `They swear oaths by it.`, `Children are named for it.`, `It is never eaten.`, `Hunting it is a rite of adulthood.`,
      ]);
      beasts.push({ name: title(nm), text: `${saying}${home}` });
    }
  }
  return { creatures, legends, beasts };
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
