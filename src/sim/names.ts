// Name generation. Each "voice" is a phoneme set; cultures get their own in later milestones (§26).
import type { Rng } from "./rng";

interface Voice {
  onsets: readonly string[];
  vowels: readonly string[];
  codas: readonly string[];
}

const EMBER_VOICE: Voice = {
  onsets: ["k", "kh", "v", "dr", "th", "g", "gr", "z", "r", "m", "sk", "n", "b", "t", "h", "vr", "ur", "a"],
  vowels: ["a", "o", "u", "ae", "ai", "e", "au", "ô", "û"],
  codas: ["r", "rn", "k", "th", "x", "n", "l", "sh", "g", "m", "", "", "z", "rk"],
};

const LAND_VOICE: Voice = {
  onsets: ["", "l", "m", "n", "s", "t", "v", "th", "c", "d", "f", "br", "el", "ar", "or", "y"],
  vowels: ["a", "e", "i", "o", "u", "ae", "ia", "ea", "y"],
  codas: ["", "", "n", "l", "r", "s", "th", "nd", "m"],
};

const CONTINENT_SUFFIXES = ["ia", "ar", "esh", "ond", "ura", "eth", "os", "ane", "il", "orra"];
const VOLCANO_ADJ = ["Ashen", "Burning", "Black", "Sullen", "Red", "Smoking", "Weeping", "Cinder", "Hollow", "Iron",
  "Grey", "Howling", "Bleeding", "Old", "Broken", "Bitter"];
const VOLCANO_NOUN = ["Maw", "Crown", "Forge", "Throne", "Anvil", "Brand", "Spire", "Hearth", "Tooth", "Cauldron",
  "Mother", "Furnace", "Horn", "Gate", "Tongue", "Chimney"];
const MOUNT_NOUN = ["Cinder", "Embers", "Sorrow", "Thunder", "Kindling", "Ash", "Smoke", "Pyre", "Slag", "Char"];

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function word(rng: Rng, voice: Voice, minSyl: number, maxSyl: number): string {
  const n = rng.int(minSyl, maxSyl);
  let out = "";
  for (let i = 0; i < n; i++) {
    out += rng.pick(voice.onsets) + rng.pick(voice.vowels);
    if (i === n - 1 || rng.chance(0.35)) out += rng.pick(voice.codas);
  }
  return capitalize(out);
}

export class NameRegistry {
  private used = new Set<string>();

  private unique(make: () => string): string {
    for (let tries = 0; tries < 50; tries++) {
      const n = make();
      if (n.length >= 3 && !this.used.has(n)) {
        this.used.add(n);
        return n;
      }
    }
    const n = make() + " " + this.used.size;
    this.used.add(n);
    return n;
  }

  continent(rng: Rng): string {
    return this.unique(() => {
      const base = word(rng, LAND_VOICE, 1, 2);
      return base.replace(/[aeiouy]+$/, "") + rng.pick(CONTINENT_SUFFIXES);
    });
  }

  volcano(rng: Rng): string {
    return this.unique(() => {
      const roll = rng.next();
      if (roll < 0.3) return `Mount ${word(rng, EMBER_VOICE, 1, 2)}`;
      if (roll < 0.5) return `The ${rng.pick(VOLCANO_ADJ)} ${rng.pick(VOLCANO_NOUN)}`;
      if (roll < 0.65) return `${word(rng, EMBER_VOICE, 1, 2)}'s ${rng.pick(["Throat", "Forge", "Pyre", "Crown", "Rest"])}`;
      if (roll < 0.8) return `Mount ${rng.pick(MOUNT_NOUN)}`;
      return `${word(rng, EMBER_VOICE, 2, 2)} ${rng.pick(["Peak", "Fell", "Crag", "Caldera", "Cone"])}`;
    });
  }
}
