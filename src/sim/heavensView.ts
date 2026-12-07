import { godDesign, lookLine } from "./looks";
import type { Design } from "./design";
// What the UI sees of the Heavens (§32): a god's card, the Codex lists of gods, pantheons and myths, and the
// summary drawn by the Heavens view. Pure reads of the sim state; no DOM.
import { activeGodWars } from "./systems/godWars";
import type { ChronicleEntry, SimState } from "./state";
import { DOMAIN_BY_ID, STAGE_NAMES, STANCE_TEXT, STYLE_BY_ID, TIER_NAMES, godName, heavensOf, type Deity } from "./systems/pantheons";
import { godOf, godReputation } from "./god";
import type { Ref } from "./view";

export interface DeityInfo {
  kind: "god";
  id: number;
  name: string;
  epithet: string;
  alive: boolean;
  born: number;
  faded: number;
  tier: string;
  tierN: number;
  belief: number;
  peak: number;
  domains: { name: string; color: string; glyph: string }[];
  form: string;
  animal: string;
  sex: number;
  color: string;
  glyph: string;
  stance: string;
  stanceText: string;
  demoted: string;
  bound: number;
  pantheon: { id: number; name: string; style: string; styleDesc: string; inspired: string; realm: string; stage: string; reform: string; head: boolean };
  /** names in other cultures (cognates and syncretism) */
  otherNames: string[];
  holySite: Ref | null;
  source: Ref | null;
  sourceText: string;
  relations: { kind: string; ref: Ref }[];
  peoples: Ref[];
  demigods: Ref[];
  myths: { title: string; text: string; year: number; sourceYear: number; truth: string }[];
  traits: { name: string; value: number }[];
  acts: number;
  claimed: number;
  events: ChronicleEntry[];
  /** the god's body (§35.1) */
  design: Design;
  look: string;
}

const TRAITS = ["Courage", "Cunning", "Animal affinity", "Curiosity", "Ambition", "Leadership", "Piety", "Empathy"];
const godRef = (g: Deity): Ref => ({ kind: "god", id: g.id, label: `${g.name}, ${g.epithet}` });

export function deityInfo(state: SimState, id: number): DeityInfo | null {
  const H = heavensOf(state);
  const g = H.gods[id];
  if (!g) return null;
  const p = H.pantheons[g.pantheon];
  const style = STYLE_BY_ID[p?.style ?? ""];
  const d0 = DOMAIN_BY_ID[g.domains[0]];
  const s = state.settlements[g.holySite];
  const src = g.source.split("_");
  const srcRef: Ref | null =
    src[0] === "char" && state.characters[Number(src[1])] ? { kind: "character", id: Number(src[1]), label: state.characters[Number(src[1])].name }
    : src[0] === "dragon" && state.dragons[Number(src[1])] ? { kind: "dragon", id: Number(src[1]), label: state.dragons[Number(src[1])].name || "a dragon" }
    : src[0] === "god" && H.gods[Number(src[1])] ? godRef(H.gods[Number(src[1])]) : null;
  const sourceText = src[0] === "char" ? (g.epithet === "the Risen Champion" ? "a champion of the Hand who rose to godhood" : g.domains[0] === "ANCESTOR" ? "a founder, honoured as an ancestor" : "a ruler made a god")
    : src[0] === "dragon" ? "a legendary dragon, worshipped as a god" : src[0] === "god" ? "a conquered people's god, taken in under a new name" : "";
  const pyramid = p?.reach ?? [];
  return {
    kind: "god", id, name: g.name, epithet: g.epithet, alive: g.faded < 0, born: g.born, faded: g.faded,
    tier: TIER_NAMES[g.tier], tierN: g.tier, belief: g.belief, peak: g.peak,
    domains: g.domains.map((x) => DOMAIN_BY_ID[x]).filter(Boolean).map((x) => ({ name: x.name, color: x.color, glyph: x.glyph })),
    design: godDesign(state, g), look: lookLine(godDesign(state, g)),
    form: g.form, animal: g.animal, sex: g.sex, color: d0?.color ?? "#cccccc", glyph: d0?.glyph ?? "star",
    stance: g.stance, stanceText: STANCE_TEXT[g.stance] ?? "", demoted: g.demoted, bound: g.boundUntil > state.year ? g.boundUntil : -1,
    pantheon: p ? {
      id: p.id, name: p.name, style: style?.name ?? "", styleDesc: style?.desc ?? "", inspired: style?.inspired ?? "", realm: style?.realm ?? "",
      stage: STAGE_NAMES[p.stage] ?? "", reform: p.reform.toLowerCase(), head: p.head === g.id,
    } : { id: -1, name: "", style: "", styleDesc: "", inspired: "", realm: "", stage: "", reform: "", head: false },
    otherNames: [...new Set(Object.values(g.names))].filter((n) => n !== g.name),
    holySite: s ? { kind: "settlement", id: s.id, label: s.name } : null,
    source: srcRef, sourceText,
    relations: g.relations.filter((r) => H.gods[r.god]).map((r) => ({ kind: r.kind.toLowerCase(), ref: godRef(H.gods[r.god]) })),
    peoples: pyramid.map((fid) => state.factions[fid]).filter((f) => f?.alive).map((f) => ({ kind: "faction" as const, id: f.id, label: f.name })),
    demigods: state.characters.filter((c) => c.patronGod === id).slice(-8).map((c) => ({ kind: "character" as const, id: c.id, label: c.name })),
    myths: g.myths.map((m) => H.myths[m]).filter(Boolean).slice(-8).reverse().map((m) => {
      const e = state.chronicle.find((x) => x.id === m.source);
      return { title: m.title, text: m.text, year: m.year, sourceYear: m.sourceYear, truth: e?.text ?? "" };
    }),
    traits: g.traits.map((v, i) => ({ name: TRAITS[i], value: v })),
    acts: g.acts, claimed: g.claimed,
    events: state.chronicle.filter((e) => e.gods?.includes(id)).slice(-20).reverse(),
  };
}

/** The gods of a faith, for the faith card. */
export function faithGods(state: SimState, faithId: number): { pantheon: string; style: string; gods: Ref[] } | null {
  const H = heavensOf(state);
  const fa = state.faiths[faithId];
  const p = H.pantheons[state.cultures[fa?.culture ?? -1]?.pantheon ?? -1];
  if (!p) return null;
  const gods = H.gods.filter((g) => g.pantheon === p.id && g.faded < 0).sort((a, b) => b.belief - a.belief);
  return { pantheon: p.name, style: STYLE_BY_ID[p.style]?.name ?? STAGE_NAMES[p.stage], gods: gods.slice(0, 12).map(godRef) };
}

export interface HeavensGod {
  id: number;
  name: string;
  epithet: string;
  tier: number;
  color: string;
  glyph: string;
  form: string;
  stance: string;
  demoted: string;
  head: boolean;
  bound: boolean;
  belief: number;
  relations: { god: number; kind: string }[];
}
export interface HeavensSummary {
  active: boolean;
  divinity: string;
  favor: number;
  believers: number;
  war: number;
  /** wars between gods (§35.6) */
  godWars: { a: number; b: number; name: string; score: number }[];
  pantheons: { id: number; name: string; style: string; realm: string; stage: number; grandeur: number; worshippers: number; faded: boolean; servants: number; usurpers: number; gods: HeavensGod[] }[];
}

/** What the Heavens view draws (§32.8). */
export function heavensSummary(state: SimState): HeavensSummary {
  const H = heavensOf(state);
  const g0 = godOf(state);
  let believers = 0;
  for (const [fid, b] of Object.entries(g0.belief)) believers += (state.faiths[Number(fid)]?.followers ?? 0) * b;
  return {
    active: state.setup.divinity !== "TRUE_GOD", divinity: state.setup.divinity, favor: Math.floor(g0.favor), believers: Math.round(believers), war: H.war,
    godWars: activeGodWars(state).map((w) => ({ a: w.a, b: w.b, name: w.name, score: w.score })),
    pantheons: H.pantheons.filter((p) => p.stage >= 2 || p.faded >= 0).map((p) => {
      const gods = H.gods.filter((g) => g.pantheon === p.id && (g.faded < 0 || p.faded >= 0));
      return {
        id: p.id, name: p.name, style: STYLE_BY_ID[p.style]?.name ?? STAGE_NAMES[p.stage], realm: STYLE_BY_ID[p.style]?.realm ?? "spirit-wood",
        stage: p.stage, grandeur: p.grandeur, worshippers: p.worshippers, faded: p.faded >= 0,
        servants: gods.filter((g) => g.stance === "SERVANT").length, usurpers: gods.filter((g) => g.stance === "USURPER").length,
        gods: gods.sort((a, b) => b.belief - a.belief).slice(0, 14).map((g) => ({
          id: g.id, name: godName(g), epithet: g.epithet, tier: g.tier, color: DOMAIN_BY_ID[g.domains[0]]?.color ?? "#cccccc", glyph: DOMAIN_BY_ID[g.domains[0]]?.glyph ?? "star",
          form: g.form, stance: g.stance, demoted: g.demoted, head: p.head === g.id, bound: g.boundUntil > state.year, belief: g.belief,
          relations: g.relations.filter((r) => r.kind !== "CHILD"),
        })),
      };
    }).sort((a, b) => b.grandeur - a.grandeur).slice(0, 12),
  };
}

/** How the faiths that believe in the player see it (for the faith card). */
export const playerView = (state: SimState, faithId: number) => godReputation(state, faithId);
