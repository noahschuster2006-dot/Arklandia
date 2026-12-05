// Sound changes for name drift (§26). Pure string rules, no imports, so names can use them anywhere.
import type { Culture } from "./state";

export interface SoundChange { id: string; desc: string; apply: (w: string) => string }

const V = "aeiouyáéíóúâêîôûäëïöüåæø";
const isV = (c: string) => V.includes(c.toLowerCase());

/** The sound changes a culture can undergo (data-like; a mod could add more). */
export const SOUND_CHANGES: SoundChange[] = [
  { id: "h_drop", desc: "dropped the h at the start of words", apply: (w) => (/^h[aeiouy]/i.test(w) ? w.slice(1) : w) },
  { id: "doubles", desc: "stopped saying double letters", apply: (w) => w.replace(new RegExp(`([^${V}])\\1`, "gi"), "$1") },
  { id: "clusters", desc: "softened its consonant clusters", apply: (w) => w.replace(new RegExp(`([^${V}\\s-])([^${V}\\s-])([^${V}\\s-])`, "gi"), "$1$3") },
  { id: "final_vowel", desc: "swallowed the ends of its words", apply: (w) => (w.length > 5 && isV(w[w.length - 1]) && !isV(w[w.length - 2]) ? w.slice(0, -1) : w) },
  { id: "a_o", desc: "rounded its a into o", apply: (w) => w.replace(/a(?=[^aeiouy]|$)/g, "o") },
  { id: "e_i", desc: "raised its e towards i", apply: (w) => w.replace(/e(?=[^aeiouy])/g, "i") },
  { id: "o_u", desc: "turned o into u", apply: (w) => w.replace(/o(?=[^aeiouy]|$)/g, "u") },
  { id: "th_t", desc: "hardened th into t", apply: (w) => w.replace(/th/gi, (m) => (m[0] === "T" ? "T" : "t")) },
  { id: "sh_s", desc: "turned sh into s", apply: (w) => w.replace(/sh/gi, (m) => (m[0] === "S" ? "S" : "s")) },
  { id: "d_t", desc: "devoiced its final d", apply: (w) => w.replace(/d$/, "t") },
  { id: "p_b", desc: "softened p between vowels into b", apply: (w) => w.replace(new RegExp(`([${V}])p([${V}])`, "g"), "$1b$2") },
  { id: "k_ch", desc: "turned k before e and i into ch", apply: (w) => w.replace(/k(?=[ei])/g, "ch") },
  { id: "w_v", desc: "turned w into v", apply: (w) => w.replace(/w/g, "v").replace(/^W/, "V") },
  { id: "g_gh", desc: "breathed its g into gh", apply: (w) => w.replace(/g(?=[aou])/g, "gh") },
  { id: "short_vowels", desc: "shortened its long vowels", apply: (w) => w.replace(/([aeiou])\1/g, "$1").replace(/ea/g, "e").replace(/ou/g, "u") },
];
const BY_ID = Object.fromEntries(SOUND_CHANGES.map((r) => [r.id, r]));

/** Apply one change word by word (hyphenated parts too), keeping capitals and a sane length. */
export function shift(name: string, rule: SoundChange): string {
  const out = name.replace(/[^\s-]+/g, (word) => {
    if (word.length < 3 || /^(of|the|and|by)$/i.test(word)) return word;
    const capital = word[0] === word[0].toUpperCase();
    let w = rule.apply(word.toLowerCase());
    if (w.length < 3 || ![...w].some(isV)) return word;
    if (capital) w = w[0].toUpperCase() + w.slice(1);
    return w;
  });
  return out;
}

/** A name passed through every change the culture has undergone (used for new names). */
export function drift(c: Culture | undefined, name: string): string {
  if (!c?.rules?.length) return name;
  let n = name;
  for (const id of c.rules) if (BY_ID[id]) n = shift(n, BY_ID[id]);
  return n;
}

