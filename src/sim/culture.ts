// Cultures and their names (§6.7, §26). Each culture owns a phoneme set that drifts over time.
import { SPECIES } from "./content";
import type { Rng } from "./rng";
import type { Culture, SimState, SpeciesId } from "./state";
import { Biome } from "./types";
import { drift } from "./soundChanges";

/** Pick a cultural archetype suited to the land a people lives on (species.json `archetypes`). */
export function archetypeFor(species: SpeciesId, biome: number | undefined, rng: Rng): { name: string; doctrine: string } {
  const list = SPECIES[species].archetypes;
  const bname = biome === undefined ? "" : Biome[biome];
  const fit = list.filter((a) => a.biomes.includes(bname));
  return rng.pick(fit.length ? fit : list);
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function syllables(rng: Rng, v: Culture["voice"], min: number, max: number): string {
  const n = rng.int(min, max);
  let out = "";
  for (let i = 0; i < n; i++) {
    out += rng.pick(v.onsets) + rng.pick(v.vowels);
    if (i === n - 1 || rng.chance(0.3)) out += rng.pick(v.codas);
  }
  // avoid ugly triple letters
  return out.replace(/(.)\1\1+/g, "$1$1");
}

export function createCulture(state: SimState, rng: Rng, species: SpeciesId, archetype?: string, parent = -1, biome?: number): Culture {
  const base = parent >= 0 ? state.cultures[parent].voice : SPECIES[species].voice;
  const voice = {
    onsets: [...base.onsets],
    vowels: [...base.vowels],
    codas: [...base.codas],
    placeSuffixes: [...base.placeSuffixes],
    houseStyle: base.houseStyle,
    houseTails: base.houseTails ? [...base.houseTails] : undefined,
  };
  const picked = archetypeFor(species, biome, rng);
  const known = SPECIES[species].archetypes.find((a) => a.name === archetype);
  const arch = archetype ?? picked.name;
  const c: Culture = {
    id: state.nextId.culture++,
    name: "",
    species,
    parent,
    founded: state.year,
    voice,
    soundChanges: 0,
    archetype: arch,
    doctrine: known?.doctrine ?? (archetype ? rng.pick(["shield-wall", "skirmishers", "raiders", "spear levy"]) : picked.doctrine),
    isolation: 0,
    pantheon: -1,
    faith: parent >= 0 ? state.cultures[parent].faith : -1,
    rules: parent >= 0 ? [...(state.cultures[parent].rules ?? [])] : [],
  };
  c.name = cap(syllables(rng, voice, 1, 2)).replace(/[aeiouy]+$/, "") + rng.pick(["ish", "ic", "ar", "ene", "i", "an", "ese"]);
  state.cultures.push(c);
  return c;
}

export function personName(rng: Rng, c: Culture, sex: 0 | 1): string {
  let n = cap(syllables(rng, c.voice, 1, 3));
  if (c.species === "HUMAN" || c.species === "ELF" || c.species === "HALF_ELF") {
    if (sex === 0 && rng.chance(0.6)) n = n.replace(/[^aeiouy]$/, "") + rng.pick(["a", "a", "e", "y", "ia", "wen", "elle"]);
  }
  return drift(c, n.length < 2 ? n + "a" : n);
}

const SURNAME_TAILS = ["", "", "s", "son", "er", "ley", "well", "wright", "ard", "en", "ham", "by"];

export function houseName(rng: Rng, c: Culture): string {
  return drift(c, rawHouseName(rng, c));
}
function rawHouseName(rng: Rng, c: Culture): string {
  const root = cap(syllables(rng, c.voice, 1, 2));
  switch (c.voice.houseStyle) {
    case "surname":
      return root.length <= 2 ? root : root + rng.pick(SURNAME_TAILS);
    case "clan":
      return root + rng.pick(["son", "kin", "hammer", "beard", "forge", "stone", "axe"]);
    case "warband":
      return root + rng.pick(["-skull", "-fang", "-tusk", " Bloodhand", "-maw"]);
    case "warren":
      return root + rng.pick(["-nik", "-snatch", " Grub", "-rot"]);
    case "tails": {
      // each of the newer peoples names its Houses with its own words (§39)
      const t = c.voice.houseTails?.length ? rng.pick(c.voice.houseTails) : "";
      return t ? root + (rng.chance(0.5) ? t : "-" + t) : root;
    }
    default:
      return root;
  }
}

export function placeName(rng: Rng, c: Culture): string {
  const root = cap(syllables(rng, c.voice, 1, 2));
  if (rng.chance(0.55)) {
    const suf = rng.pick(c.voice.placeSuffixes);
    return drift(c, suf.startsWith("-") ? root + suf : root.replace(/[aeiou]$/, "") + suf);
  }
  return drift(c, root);
}

export function factionName(rng: Rng, c: Culture, capitalName: string, tribe = false): string {
  const sp = SPECIES[c.species];
  return rng.pick(tribe ? sp.tribeForms : sp.factionForms).replace("{c}", capitalName);
}

/** a word in the culture's own tongue (for names of styles, weapons, beasts and gods' titles) */
export function cultureWord(rng: Rng, c: Culture, min = 1, max = 2): string {
  return cap(syllables(rng, c.voice, min, max));
}
