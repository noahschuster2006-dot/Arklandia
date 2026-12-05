// Cultures and their names (§6.7, §26). Each culture owns a phoneme set that drifts over time.
import { SPECIES } from "./content";
import type { Rng } from "./rng";
import type { Culture, SimState, SpeciesId } from "./state";

const ARCHETYPES: Record<SpeciesId, string[]> = {
  HUMAN: ["Maritime Archipelagans", "River-Valley Agrarians", "Steppe Nomads", "Desert Caravaners", "Boreal Clans", "Highland Clans"],
  ELF: ["Sylvan Court", "Wild Kindred", "Ashen Kin", "Tide Kindred"],
  DWARF: ["Clan-Hold", "Hill Folk", "Forge Kin"],
  ORC: ["Steppe Horde", "Bog Clans", "Mountain Tribes"],
  GOBLIN: ["Warren Swarm", "Bog Swarm"],
};
const DOCTRINES: Record<string, string> = {
  "Maritime Archipelagans": "navy",
  "River-Valley Agrarians": "shield-wall",
  "Steppe Nomads": "horse archers",
  "Desert Caravaners": "camel raiders",
  "Boreal Clans": "skirmishers",
  "Highland Clans": "pike columns",
};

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

export function createCulture(state: SimState, rng: Rng, species: SpeciesId, archetype?: string, parent = -1): Culture {
  const base = parent >= 0 ? state.cultures[parent].voice : SPECIES[species].voice;
  const voice = {
    onsets: [...base.onsets],
    vowels: [...base.vowels],
    codas: [...base.codas],
    placeSuffixes: [...base.placeSuffixes],
    houseStyle: base.houseStyle,
  };
  const arch = archetype ?? rng.pick(ARCHETYPES[species]);
  const c: Culture = {
    id: state.nextId.culture++,
    name: "",
    species,
    parent,
    founded: state.year,
    voice,
    soundChanges: 0,
    archetype: arch,
    doctrine: DOCTRINES[arch] ?? rng.pick(["shield-wall", "skirmishers", "raiders", "spear levy"]),
    isolation: 0,
    pantheon: -1,
  };
  c.name = cap(syllables(rng, voice, 1, 2)).replace(/[aeiouy]+$/, "") + rng.pick(["ish", "ic", "ar", "ene", "i", "an", "ese"]);
  state.cultures.push(c);
  return c;
}

export function personName(rng: Rng, c: Culture, sex: 0 | 1): string {
  let n = cap(syllables(rng, c.voice, 1, 3));
  if (c.species === "HUMAN" || c.species === "ELF") {
    if (sex === 0 && rng.chance(0.6)) n = n.replace(/[^aeiouy]$/, "") + rng.pick(["a", "a", "e", "y", "ia", "wen", "elle"]);
  }
  return n.length < 2 ? n + "a" : n;
}

const SURNAME_TAILS = ["", "", "s", "son", "er", "ley", "well", "wright", "ard", "en", "ham", "by"];

export function houseName(rng: Rng, c: Culture): string {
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
    default:
      return root;
  }
}

export function placeName(rng: Rng, c: Culture): string {
  const root = cap(syllables(rng, c.voice, 1, 2));
  if (rng.chance(0.55)) {
    const suf = rng.pick(c.voice.placeSuffixes);
    return suf.startsWith("-") ? root + suf : root.replace(/[aeiou]$/, "") + suf;
  }
  return root;
}

export function factionName(rng: Rng, c: Culture, capitalName: string): string {
  const forms: Record<string, string[]> = {
    HUMAN: ["Kingdom of {c}", "Realm of {c}", "{c} League", "Free Towns of {c}"],
    ELF: ["Court of {c}", "{c} Kindred", "Realm of {c}"],
    DWARF: ["Hold of {c}", "{c} Clans", "Throne of {c}"],
    ORC: ["{c} Horde", "Clans of {c}", "{c} Warband"],
    GOBLIN: ["{c} Warrens", "Swarm of {c}"],
  };
  return rng.pick(forms[c.species]).replace("{c}", capitalName);
}
