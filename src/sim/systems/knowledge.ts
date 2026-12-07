// Knowledge (§9.2–9.4): records and their media, copying, tech maintenance & loss, research and
// discoveries made by named people.
import { policyOf } from "../faction";
import { goldenAge } from "../god";
import { emit, first } from "../chronicle";
import { SPECIES, TECHS, TECH_COUNT, TECH_INDEX, TUNING } from "../content";
import type { Rng } from "../rng";
import type { Character, Faction, KRecord, Medium, Settlement, SimState } from "../state";
import { T } from "../state";
import { Resource } from "../types";
import { factionSettlements, meanTraits, settlementPop, techSum } from "../util";
import { diffusionBonus } from "./politics";
import { lineMultiplier, peopleMods } from "./peoples";

export const DECAY: Record<Medium, number> = {
  ORAL: 0.02,
  TALLY: 0.005,
  CLAY: 0.002,
  RUNE: 0.0005,
  SCROLL: 0.01,
  PRINT: 0.001,
  ELVEN: 0.0,
};
export const MEDIUM_NAMES: Record<Medium, string> = {
  ORAL: "oral lore",
  TALLY: "tally stones",
  CLAY: "clay tablets",
  RUNE: "rune-stones",
  SCROLL: "scrolls",
  PRINT: "printed books",
  ELVEN: "elven library",
};
export const READABLE = 0.25;

export function emptyTechState() {
  const z = () => new Array(TECH_COUNT).fill(0);
  return { known: z(), failYears: z(), toolStock: z(), progress: z(), target: -1, everKnown: z() };
}

/** Resources available to a faction (union of catchment tiles). */
export function factionResources(state: SimState, f: Faction): number {
  let mask = 0;
  const tiles = state.world.tiles;
  for (const s of factionSettlements(state, f)) for (const t of s.catchment) mask |= tiles.resources[t];
  // Coastal settlements can fish the shelf.
  return mask;
}

/** The most durable medium a settlement can write in. */
export function bestMedium(state: SimState, s: Settlement): Medium {
  const f = state.factions[s.faction];
  const known = (id: string) => !!f?.tech.known[TECH_INDEX[id]];
  const species = s.pops.length ? s.pops.reduce((a, b) => (b.count > a.count ? b : a)).species : undefined;
  const craft = species ? SPECIES[species].craftMedium : undefined;
  if (craft?.medium === "ELVEN" && known(craft.needs)) return "ELVEN";
  if (known("PRINTING")) return "PRINT";
  if (craft && known(craft.needs)) return craft.medium as Medium;
  const hasClay = s.catchment.some((t) => state.world.tiles.resources[t] & Resource.CLAY);
  if (known("CLAY_TABLETS") && hasClay) return "CLAY";
  if (known("WRITING")) return "SCROLL";
  if (species && SPECIES[species].oralMedium) return SPECIES[species].oralMedium as Medium;
  return "ORAL";
}

export function addRecord(state: SimState, s: Settlement, rec: Omit<KRecord, "created" | "copied" | "integrity" | "medium"> & { medium?: Medium; integrity?: number }): KRecord {
  const existing = s.records.find((r) => r.kind === rec.kind && r.subject === rec.subject);
  const medium = rec.medium ?? bestMedium(state, s);
  if (existing) {
    if (DECAY[medium] <= DECAY[existing.medium]) existing.medium = medium;
    existing.integrity = Math.max(existing.integrity, rec.integrity ?? 1);
    existing.copied = state.year;
    if (rec.period !== undefined) existing.period = rec.period;
    if (rec.phase !== undefined) existing.phase = rec.phase;
    return existing;
  }
  const r: KRecord = { ...rec, medium, integrity: rec.integrity ?? 1, created: state.year, copied: state.year };
  s.records.push(r);
  return r;
}

export function factionHasRecord(state: SimState, f: Faction, kind: string, subject: string): boolean {
  for (const s of factionSettlements(state, f)) {
    for (const r of s.records) if (r.kind === kind && r.subject === subject && r.integrity >= READABLE) return true;
  }
  return false;
}

/** Records fade; `years` lets the system run every few years with the same total decay. */
export function decayRecords(state: SimState, years = 1): void {
  for (const s of state.settlements) {
    if (!s.alive || !s.records.length) continue;
    const elves = s.pops.some((p) => p.species === "ELF" && p.count > 5);
    const lib = (s.buildings.includes("gw_great_library") ? 0.1 : 1) * years;
    const recs = s.records;
    let k = 0;
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      const d = (r.medium === "ELVEN" && !elves ? 0.01 : DECAY[r.medium]) * lib;
      r.integrity -= d;
      if (r.integrity > 0.05) recs[k++] = r;
    }
    recs.length = k;
  }
}

/** Scribes and priests copy failing records to the best medium (the Tim Ellis action). */
export function copyRecord(state: SimState, c: Character, s: Settlement): KRecord | null {
  const medium = bestMedium(state, s);
  let worst: KRecord | null = null;
  for (const r of s.records) {
    if (r.integrity < READABLE) continue;
    const upgrade = DECAY[medium] < DECAY[r.medium];
    const score = (1 - r.integrity) + (upgrade ? 0.6 : 0) + (r.kind === "SCRIPTURE" ? c.traits[T.PIETY] * 0.3 : 0);
    if (score < 0.12) continue;
    if (!worst || score > (1 - worst.integrity)) worst = r;
  }
  if (!worst) return null;
  const upgraded = DECAY[medium] < DECAY[worst.medium];
  const oldMedium = worst.medium;
  if (upgraded) worst.medium = medium;
  worst.integrity = 1;
  worst.copied = state.year;
  if (upgraded && (worst.kind === "SCRIPTURE" || state.year < 100)) {
    emit(state, {
      type: "copy",
      imp: state.year < 100 ? 3 : 2,
      text: `${c.name} copied ${recordTitle(state, worst)} from ${MEDIUM_NAMES[oldMedium]} onto ${MEDIUM_NAMES[medium]} in ${s.name}.`,
      tile: s.tile,
      chars: [c.id],
      settlements: [s.id],
    });
  }
  return worst;
}

export function recordTitle(state: SimState, r: KRecord): string {
  switch (r.kind) {
    case "TECH":
      return `the lore of ${TECHS[TECH_INDEX[r.subject]]?.name ?? r.subject}`;
    case "SCRIPTURE":
      return (state.ext.scriptureNames as Record<string, string>)?.[r.subject] ?? "the holy text";
    case "CALENDAR":
      return `the calendar of the ${(state.world.volcanoes[state.world.chains[Number(r.subject)]?.volcanoes[0]]?.name ?? r.subject).replace(/^the /i, "")} flights`;
    case "HISTORY":
      return "the old histories";
    case "CODEX":
      return `a Codex of ${r.subject.toLowerCase()} magic`;
  }
}

/** Faction population and network: the base for maintenance (§9.2). */
export function updateFactionPop(state: SimState): void {
  for (const f of state.factions) f.pop = 0;
  for (const s of state.settlements) if (s.alive && state.factions[s.faction]) state.factions[s.faction].pop += settlementPop(s);
}

function inventor(state: SimState, rng: Rng, f: Faction, line: string): Character | null {
  const pool: Character[] = [];
  const weights: number[] = [];
  for (const id of state.living) {
    const c = state.characters[id];
    if (c.faction !== f.id || state.year - c.born < SPECIES[c.species].maturity) continue;
    let w = c.traits[T.CURIOSITY] ** 3;
    if (c.role === "scribe") w *= 2;
    if (c.role === "smith" && (line === "metal" || line === "powder" || line === "war")) w *= 3;
    if (c.role === "merchant" && line === "trade") w *= 2;
    pool.push(c);
    weights.push(w);
  }
  return pool.length ? rng.weighted(pool, weights) : null;
}

const RES_WORDS: Record<string, string> = {
  ARABLE: "farmland", PASTURE: "pasture", COPPER_TIN: "copper and tin", IRON: "iron ore", TIMBER: "timber",
  FISH: "fishing grounds", CLAY: "clay pits", GOLD_MITHRIL: "gold", SULFUR: "sulfur", COAL: "coal",
};
function resBit(r: string): number {
  return (Resource as unknown as Record<string, number>)[r] ?? 0;
}

const FIRST_KEYS: Record<string, string> = {
  GUNPOWDER: "first_gunpowder",
  PRINTING: "first_printing",
  STEAM_ENGINE: "first_steam",
  ELECTRICITY: "first_electricity",
  OCEAN_HULLS: "first_ocean_hulls",
  LIBRARIES: "first_library",
  CANNON: "first_cannon",
};

/** One chronicle entry per realm and year for everything it lost; losses the whole world shares rank higher. */
function reportLosses(state: SimState, f: Faction, lost: { t: (typeof TECHS)[number]; why: string }[]) {
  const tile = state.settlements[f.capital]?.tile ?? -1;
  const iron = lost.find((l) => l.t.id === "IRON_WORKING");
  if (iron) {
    const firstLoss = !state.firsts.iron_lost;
    if (firstLoss) state.firsts.iron_lost = state.year;
    emit(state, { type: "tech_lost", imp: firstLoss ? 4 : 3, tile, factions: [f.id],
      text: `The last iron blade of ${f.name} broke and could not be remade: ${iron.why}. They went back to softer metals.` });
  }
  const rest = lost.filter((l) => l !== iron);
  if (!rest.length) return;
  const worldLost = rest.filter((l) => !state.factions.some((o) => o.alive && o.tech.known[l.t.index]));
  const era = Math.max(...rest.map((l) => l.t.era));
  const names = rest.map((l) => l.t.name);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const whys = [...new Set(rest.map((l) => l.why))];
  const imp = worldLost.length && era >= 3 ? 4 : era >= 4 && f.pop > 50000 ? 4 : era >= 2 ? 3 : 2;
  emit(state, {
    type: "tech_lost", imp, tile, factions: [f.id],
    text: `${f.name} lost the art${names.length > 1 ? "s" : ""} of ${list}: ${whys.length === 1 ? whys[0] : whys.slice(0, 2).join("; ")}.` +
      (worldLost.length ? ` No one in the world knew ${worldLost.length === 1 ? worldLost[0].t.name : "them"} any longer.` : ""),
  });
}

export function techStep(state: SimState, rng: Rng): void {
  for (const f of state.factions) {
    if (!f.alive) continue;
    const res = factionResources(state, f);
    const ts = f.tech;
    const caps = factionSettlements(state, f);
    if (!caps.length) continue;

    // ---- maintenance & loss ----
    const lost: { t: (typeof TECHS)[number]; why: string }[] = [];
    for (const t of TECHS) {
      const i = t.index;
      if (!ts.known[i]) continue;
      const ok = f.pop >= t.maint && (t.resMask & res) === t.resMask;
      if (ok) {
        ts.failYears[i] = 0;
        continue;
      }
      if (ts.toolStock[i] > 0) {
        ts.toolStock[i]--;
        if (ts.toolStock[i] === 0) ts.failYears[i] = TUNING.MAINT_FAIL_YEARS - 1;
        continue;
      }
      ts.failYears[i]++;
      if (ts.failYears[i] >= TUNING.MAINT_FAIL_YEARS) {
        ts.known[i] = 0;
        ts.failYears[i] = 0;
        const lostPre = t.prereqIdx.find((p) => !ts.known[p]);
        const why = f.pop < t.maint
          ? `too few hands to keep it (${Math.round(f.pop)} people)`
          : lostPre !== undefined
            ? `it rested on ${TECHS[lostPre].name}, which was already gone`
            : `they no longer held any ${t.res.filter((r) => !(res & resBit(r))).map((r) => RES_WORDS[r] ?? r.toLowerCase()).join(" or ")}`;
        lost.push({ t, why });
      }
    }
    if (lost.length) reportLosses(state, f, lost);

    // ---- research ----
    const traits = meanTraits(caps.flatMap((s) => s.pops));
    const sp = SPECIES[f.species];
    const literacy = 1 + techSum(f, "research");
    const diversity = peopleMods(state, f).diversity;
    const stall = (state.ext.researchStall as Record<number, number>)?.[f.id] ?? 0;
    const rp = TUNING.RESEARCH_SCALE * Math.sqrt(f.pop) * (0.5 + traits[T.CURIOSITY]) * literacy * sp.research *
      (1 + diversity * 0.4) * (1 - stall) * (goldenAge(state, f) ? 1.5 : 1) * ((state.ext.eraPace as number | undefined) ?? 1) + ((state.ext.studyPoints as Record<number, number>)?.[f.id] ?? 0);

    if (ts.target < 0 || ts.known[ts.target]) ts.target = chooseTarget(state, f, res, rng);
    if (ts.target < 0) continue;
    const t = TECHS[ts.target];
    const hasRec = factionHasRecord(state, f, "TECH", t.id);
    const lineMul = lineMultiplier(state, f, t.line);
    ts.progress[t.index] += rp * lineMul * (hasRec ? 5 : ts.everKnown[t.index] ? 2 : 1) * diffusionBonus(state, f, t.index);
    if (ts.progress[t.index] >= t.cost) {
      ts.progress[t.index] = 0;
      ts.known[t.index] = 1;
      ts.failYears[t.index] = 0;
      const again = ts.everKnown[t.index] === 1;
      ts.everKnown[t.index] = 1;
      ts.target = -1;
      const tf = (state.ext.techFirst ??= {}) as Record<string, number>;
      if (!(t.id in tf)) tf[t.id] = state.year;
      const who = inventor(state, rng, f, t.line);
      const home = who ? state.settlements[who.settlement] : state.settlements[f.capital];
      if (home?.alive) addRecord(state, home, { kind: "TECH", subject: t.id });
      const verb = again ? (hasRec ? "recovered from the old records" : "rediscovered") : "discovered";
      const text = who
        ? `${who.name} of House ${state.houses[who.house]?.name ?? "?"} ${verb} ${t.name} in ${home?.name ?? f.name}.`
        : `${f.name} ${verb} ${t.name}.`;
      const imp = t.era >= 5 ? 5 : t.era >= 4 ? 4 : t.era >= 3 ? 3 : again ? 2 : 3;
      const base = { type: "tech", imp, text, tile: home?.tile ?? -1, chars: who ? [who.id] : [], factions: [f.id], settlements: home ? [home.id] : [] };
      const key = FIRST_KEYS[t.id];
      if (!(key && !again && first(state, key, { ...base, text: `${text} No people in the world had known it before.` }))) emit(state, base);
    }
  }
  state.ext.studyPoints = {};
}

function chooseTarget(state: SimState, f: Faction, res: number, rng: Rng): number {
  const ts = f.tech;
  // the player's chosen art, while it can be learned (Faction Mode)
  const pol = policyOf(state, f.id);
  if (pol && pol.target >= 0) {
    const t = TECHS[pol.target];
    if (!ts.known[t.index] && t.prereqIdx.every((p) => ts.known[p])) return t.index;
    pol.target = -1;
  }
  let best = -1;
  let bestScore = 0;
  for (const t of TECHS) {
    if (ts.known[t.index]) continue;
    if (t.optional && !state.setup.eraSix) continue;
    if (!t.prereqIdx.every((p) => ts.known[p])) continue;
    if ((t.resMask & res) !== t.resMask) continue;
    if (f.pop < t.maint * 0.6) continue;
    // Wood Elves refuse industry (§9.6).
    if ((t.line === "steam" || t.line === "lightning") && (peopleMods(state, f).noIndustry || state.cultures[f.culture].archetype === "Wild Kindred")) continue;
    const rec = factionHasRecord(state, f, "TECH", t.id) ? 5 : ts.everKnown[t.index] ? 2 : 1;
    const favour = pol?.line && pol.line === t.line ? 4 : 1;
    const score = (rec * lineMultiplier(state, f, t.line) * diffusionBonus(state, f, t.index) * favour) / t.cost * (0.7 + rng.next() * 0.6);
    if (score > bestScore) {
      bestScore = score;
      best = t.index;
    }
  }
  return best;
}

/** Spreads records from each faction's capital to its other literate towns. */
export function spreadRecords(state: SimState, rng: Rng): void {
  for (const f of state.factions) {
    if (!f.alive) continue;
    const cap = state.settlements[f.capital];
    if (!cap?.alive || !cap.records.length) continue;
    for (const s of factionSettlements(state, f)) {
      if (s === cap || !rng.chance(0.03)) continue;
      const r = rng.pick(cap.records);
      if (r.integrity < READABLE) continue;
      addRecord(state, s, { kind: r.kind, subject: r.subject, period: r.period, phase: r.phase, integrity: r.integrity * 0.95 });
    }
  }
}

export { TECH_COUNT };
export const resourceNames = Resource;
