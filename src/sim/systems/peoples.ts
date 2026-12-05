// Peoples (§9.5–9.7, §10, §12.3): sub-variant drift, hybrids born of calm contact, migration between towns,
// multi-race tension (emigration, pogroms, breakaway revolts), cultural divergence, the Iron-Slayer exiles of
// fallen holds, and Seaworm hunting. Also caches each realm's people-derived modifiers for other systems.
import { realmMagic } from "./magic";
import { emit, first, grim } from "../chronicle";
import { HYBRIDS, SPECIES, TECH_INDEX, VARIANTS, variantsOf, type VariantDef } from "../content";
import { createCulture, placeName } from "../culture";
import type { Rng } from "../rng";
import type { Character, Faction, PopGroup, Settlement, SimState, SpeciesId } from "../state";
import { T } from "../state";
import { Biome } from "../types";
import { clamp01, factionSettlements, meanTraits, settlementPop, techSum } from "../util";
import { newCharacter, newHouse, lifespanMean } from "./characters";
import { killPeople } from "./dragons";
import { forkFaith } from "./faith";
import { atWar, contacts, declareWar, rel, setupBreakaway, shiftRel } from "./politics";
import { findColonySite, newSettlement } from "./settlements";

// ---- realm modifiers from the peoples living in it ------------------------------------------------
export interface PeopleMods {
  military: number;
  fracture: number;
  forge: number;
  beastTamer: boolean;
  seawormImmune: boolean;
  dragonDefense: number;
  research: Record<string, number>;
  noIndustry: boolean;
  /** 0 (one people) .. ~0.8 (many): the mixed-city research and trade bonus (§9.7) */
  diversity: number;
}
const NO_MODS: PeopleMods = { military: 1, fracture: 1, forge: 1, beastTamer: false, seawormImmune: false, dragonDefense: 0, research: {}, noIndustry: false, diversity: 0 };

export function peopleMods(state: SimState, f: Faction | undefined): PeopleMods {
  if (!f) return NO_MODS;
  return (state.ext.peopleMods as Record<number, PeopleMods> | undefined)?.[f.id] ?? NO_MODS;
}

/** Research multiplier for a tech line: species profile × variant profile × diversity bonus. */
export function lineMultiplier(state: SimState, f: Faction, line: string): number {
  const m = peopleMods(state, f);
  return (SPECIES[f.species].lineBonus[line] ?? 1) * (m.research[line] ?? 1);
}

export function groupR(g: PopGroup): number {
  return SPECIES[g.species].r * (VARIANTS[g.variant]?.effects.r ?? 1);
}
export function groupPlagueResist(g: PopGroup): number {
  return clamp01(SPECIES[g.species].plagueResist + (VARIANTS[g.variant]?.effects.plagueResist ?? 0));
}

function updateMods(state: SimState) {
  const out: Record<number, PeopleMods> = {};
  const acc: Record<number, { total: number; groups: Map<string, number>; species: Map<string, number> }> = {};
  for (const s of state.settlements) {
    if (!s.alive) continue;
    const a = (acc[s.faction] ??= { total: 0, groups: new Map(), species: new Map() });
    for (const g of s.pops) {
      a.total += g.count;
      if (g.variant) a.groups.set(g.variant, (a.groups.get(g.variant) ?? 0) + g.count);
      a.species.set(g.species, (a.species.get(g.species) ?? 0) + g.count);
    }
  }
  for (const k in acc) {
    const a = acc[k];
    if (!a.total) continue;
    const m: PeopleMods = { ...NO_MODS, research: {} };
    let mil = 1, fr = 1, dd = 0;
    const lines: Record<string, number> = {};
    for (const [vid, n] of a.groups) {
      const w = n / a.total;
      const e = VARIANTS[vid]?.effects;
      if (!e) continue;
      mil += w * ((e.military ?? 1) - 1);
      fr += w * ((e.fracture ?? 1) - 1);
      dd += w * (e.dragonDefense ?? 0);
      if (w > 0.15 && (e.forge ?? 1) > m.forge) m.forge = e.forge!;
      if (e.beastTamer && w > 0.3) m.beastTamer = true;
      if (e.seawormImmune && w > 0.4) m.seawormImmune = true;
      if (e.noIndustry && w > 0.5) m.noIndustry = true;
      for (const [line, x] of Object.entries(e.research ?? {})) lines[line] = (lines[line] ?? 1) + w * (x - 1);
    }
    let simpson = 0;
    for (const n of a.species.values()) simpson += (n / a.total) ** 2;
    m.military = mil;
    m.fracture = fr;
    m.dragonDefense = dd;
    m.research = lines;
    m.diversity = 1 - simpson;
    out[+k] = m;
  }
  state.ext.peopleMods = out;
}

// ---- terrain helpers --------------------------------------------------------------------------------
function volcanoDistance(state: SimState): Uint8Array {
  const cache = state.ext.volcDist as { year: number; d: Uint8Array } | undefined;
  if (cache && state.year - cache.year < 100) return cache.d;
  const src = state.world.volcanoes.filter((v) => v.state !== "EXTINCT").map((v) => v.tile);
  const d = state.world.grid.bfsDistance(src, () => true, 8);
  state.ext.volcDist = { year: state.year, d };
  return d;
}

function catchmentShare(state: SimState, s: Settlement, biomes: Biome[]): number {
  if (!s.catchment.length) return 0;
  let n = 0;
  for (const t of s.catchment) if (biomes.includes(state.world.tiles.biome[t])) n++;
  return n / s.catchment.length;
}

function coastal(state: SimState, s: Settlement): boolean {
  const { tiles } = state.world;
  return s.catchment.some((t) => tiles.biome[t] === Biome.COAST) || state.world.grid.within(s.tile, 1).some((t) => !tiles.land[t]);
}

const knows = (f: Faction | undefined, id: string) => !!f?.tech.known[TECH_INDEX[id]];

const CONDITIONS: Record<string, (state: SimState, s: Settlement, f: Faction | undefined) => boolean> = {
  library_forest: (st, s, f) => knows(f, "LIBRARIES") && catchmentShare(st, s, [Biome.FOREST, Biome.COAST, Biome.DEEP_FOREST]) > 0.4,
  deep_forest: (st, s) => catchmentShare(st, s, [Biome.DEEP_FOREST]) > 0.45,
  fire_or_deep: (st, s) => volcanoDistance(st)[s.tile] <= 3 || st.world.tiles.underground[s.tile] > 0.6,
  coast_sailing: (st, s, f) => knows(f, "SAILING") && coastal(st, s),
  mountain: (st, s) => catchmentShare(st, s, [Biome.HIGH_MOUNTAINS]) > 0.35,
  hills: (st, s) => catchmentShare(st, s, [Biome.HILLS]) > 0.4,
  under_volcano: (st, s) => volcanoDistance(st)[s.tile] <= 3,
  iron_discipline: (st, _s, f) => knows(f, "IRON_WORKING") && (st.characters[f?.ruler ?? -1]?.traits[T.LEADERSHIP] ?? 0) > 0.7,
  mountain_rare: (st, s) => s.id % 9 === 0 && catchmentShare(st, s, [Biome.HIGH_MOUNTAINS, Biome.HILLS]) > 0.5,
  event: () => false,
};

const TRAIT_KEYS: Record<string, number> = {
  courage: T.COURAGE, cunning: T.CUNNING, animal: T.ANIMAL, curiosity: T.CURIOSITY,
  ambition: T.AMBITION, leadership: T.LEADERSHIP, piety: T.PIETY, empathy: T.EMPATHY,
};

function applyVariant(state: SimState, s: Settlement, g: PopGroup, v: VariantDef) {
  g.variant = v.id;
  for (const [k, d] of Object.entries(v.effects.traits ?? {})) g.traits[TRAIT_KEYS[k]] = clamp01(g.traits[TRAIT_KEYS[k]] + d);
  for (const id of state.living) {
    const c = state.characters[id];
    if (c.settlement === s.id && c.species === g.species && !c.variant) c.variant = v.id;
  }
}

/** Groups living in qualifying conditions drift into a sub-variant after N generations (§9.6). */
function variantDrift(state: SimState, _rng: Rng, s: Settlement, f: Faction | undefined, step: number) {
  for (const g of s.pops) {
    if (g.variant || g.count < 20) continue;
    for (const v of variantsOf(g.species)) {
      if (!v.generations) continue;
      const cond = CONDITIONS[v.condition];
      if (!cond?.(state, s, f)) {
        if (g.exposure[v.id]) g.exposure[v.id] = Math.max(0, g.exposure[v.id] - step);
        continue;
      }
      g.exposure[v.id] = (g.exposure[v.id] ?? 0) + step;
      if (g.exposure[v.id] < v.generations * SPECIES[g.species].generation) continue;
      applyVariant(state, s, g, v);
      first(state, `variant_${v.id}`, {
        type: "variant", imp: 4, tile: s.tile, settlements: [s.id], factions: f ? [f.id] : [],
        text: `The ${SPECIES[g.species].plural.toLowerCase()} of ${s.name} had lived ${g.exposure[v.id]} years ${variantWhy(v)}. They were no longer quite like their kin: men began to speak of the ${v.name}.`,
      });
      break;
    }
  }
}

function variantWhy(v: VariantDef): string {
  switch (v.condition) {
    case "library_forest": return "among their libraries in the old woods";
    case "deep_forest": return "in the deep forest, far from fields and forges";
    case "fire_or_deep": return "in the heat and dark beneath the fire mountains";
    case "coast_sailing": return "on the sea and its shores";
    case "mountain": return "in the high mountains";
    case "hills": return "in the green hills, trading with all comers";
    case "under_volcano": return "under a living volcano, at war with its dragons";
    case "iron_discipline": return "under iron-handed war-chiefs";
    case "mountain_rare": return "alone in the high crags";
    default: return "apart";
  }
}

// ---- hybrids (§9.6) ---------------------------------------------------------------------------------------
export function hybridOf(a: SpeciesId, b: SpeciesId): SpeciesId | null {
  for (const h of HYBRIDS()) {
    const [p, q] = h.hybrid!.parents;
    if ((a === p && b === q) || (a === q && b === p)) return h.id;
    if ((a === h.id && (b === p || b === q)) || (b === h.id && (a === p || a === q))) return h.id;
  }
  return null;
}

function speciesCount(s: Settlement, sp: SpeciesId): number {
  let n = 0;
  for (const g of s.pops) if (g.species === sp) n += g.count;
  return n;
}

export function addToGroup(s: Settlement, g: PopGroup): void {
  const m = s.pops.find((x) => x.species === g.species && x.variant === g.variant && x.culture === g.culture);
  if (m) {
    const w = g.count / (m.count + g.count);
    m.traits = m.traits.map((t, i) => t * (1 - w) + g.traits[i] * w);
    m.count += g.count;
  } else s.pops.push(g);
}

/** Make a notable out of a particular population group (a commoner of that people). */
function raiseFromGroup(state: SimState, rng: Rng, s: Settlement, g: PopGroup, role = ""): Character {
  const sp = SPECIES[g.species];
  const h = newHouse(state, rng, g.culture, -1, s.id);
  h.species = g.species;
  const c = newCharacter(state, rng, {
    house: h.id, species: g.species, variant: g.variant, culture: g.culture,
    born: state.year - rng.int(sp.maturity + 2, Math.max(sp.maturity + 3, Math.round(lifespanMean(g.species) * 0.45))),
    settlement: s.id, faction: s.faction, traits: g.traits.map((m) => clamp01(m + rng.normal() * sp.traitSpread)), role,
  });
  h.founder = c.id;
  return c;
}

function hybrids(state: SimState, rng: Rng, s: Settlement, f: Faction | undefined, step: number) {
  if (s.pops.length < 2) return;
  const calm = (state.ext.hybridCalm as Record<string, number>) ?? (state.ext.hybridCalm = {});
  for (const h of HYBRIDS()) {
    const [p, q] = h.hybrid!.parents;
    const a = speciesCount(s, p), b = speciesCount(s, q);
    const lo = Math.min(a, b);
    const key = `${s.id}:${h.id}`;
    if (lo < 10 || lo / (a + b) < 0.03) continue;
    // war or strife in the town pauses the counter
    if (s.tension < 0.45 && !(f && f.wars.length)) calm[key] = (calm[key] ?? 0) + step;
    if ((calm[key] ?? 0) < h.hybrid!.calmYears) continue;
    const born = lo * 0.004 * step * (0.6 + rng.next() * 0.8);
    if (born < 1) continue;
    const existing = s.pops.find((g) => g.species === h.id);
    const mean = meanTraits(s.pops.filter((g) => g.species === p || g.species === q));
    const traits = h.traits.map((t, i) => clamp01(t * 0.6 + mean[i] * 0.4));
    if (existing) {
      existing.count += born;
      continue;
    }
    const g: PopGroup = { species: h.id, variant: "", culture: s.culture, count: Math.max(2, born), traits, layer: 0, exposure: {} };
    s.pops.push(g);
    const c = raiseFromGroup(state, rng, s, g);
    const ps = SPECIES[p].plural, qs = SPECIES[q].plural;
    const base = {
      type: "hybrid", tile: s.tile, settlements: [s.id], factions: f ? [f.id] : [], chars: [c.id],
      text: `After ${calm[key]} years of peace between ${ps} and ${qs} in ${s.name}, children of both peoples were born there in numbers: the ${h.plural}. Neither people quite claimed them. ${c.name} was one of the first.`,
    };
    if (!first(state, `hybrid_${h.id}`, { ...base, imp: 5 })) emit(state, { ...base, imp: 2 });
  }
}

// ---- migration (§12.3) ------------------------------------------------------------------------------------
function migration(state: SimState, rng: Rng, s: Settlement) {
  const total = settlementPop(s);
  if (total < 200 || total < s.K * 0.6 || !rng.chance(0.3)) return;
  const g = s.pops.reduce((a, b) => (b.count > a.count ? b : a));
  const sp = SPECIES[g.species];
  const { grid, tiles } = state.world;
  const opts: Settlement[] = [];
  for (const t of grid.within(s.tile, 5)) {
    const id = state.tileSettlement[t];
    if (id < 0 || id === s.id) continue;
    const o = state.settlements[id];
    if (!o.alive || settlementPop(o) > o.K * 0.85) continue;
    if (sp.biomeAffinity[tiles.biome[o.tile]] < 0.5) continue;
    if (o.faction !== s.faction) {
      const fa = state.factions[s.faction], fb = state.factions[o.faction];
      if (!fa || !fb || rel(fa, fb.id) < -0.2 || atWar(state, fa.id, fb.id)) continue;
    }
    opts.push(o);
  }
  if (!opts.length) return;
  // trade towns of other peoples draw more migrants (the mixed-city pattern)
  const dest = rng.weighted(opts, opts.map((o) => (o.pops.some((x) => x.species === g.species) ? 1 : 2) * Math.sqrt(settlementPop(o) + 50)));
  // slow-breeding peoples rarely leave their homes
  const n = Math.min(300, g.count * rng.range(0.004, 0.015) * Math.min(1, sp.r / 0.02));
  if (n < 2) return;
  g.count -= n;
  addToGroup(dest, { ...g, count: n, traits: [...g.traits], exposure: { ...g.exposure } });
}

// ---- multi-race tension (§9.7) -----------------------------------------------------------------------------
function speciesShares(s: Settlement): Map<SpeciesId, number> {
  const m = new Map<SpeciesId, number>();
  const tot = settlementPop(s) || 1;
  for (const g of s.pops) m.set(g.species, (m.get(g.species) ?? 0) + g.count / tot);
  return m;
}

function tension(state: SimState, rng: Rng, s: Settlement, f: Faction | undefined) {
  const shares = speciesShares(s);
  if (shares.size < 2 || !f) {
    s.tension *= 0.5;
    return;
  }
  let dom: SpeciesId = f.species;
  let domShare = 0;
  for (const [sp, x] of shares) if (x > domShare) { dom = sp; domShare = x; }
  const minority = 1 - domShare;
  const emp = meanTraits(s.pops)[T.EMPATHY];
  const hunger = s.food < 0.2 ? 1.5 : 1;
  const ruledByOthers = dom !== f.species && !hybridOf(dom, f.species) ? 1.4 : 1;
  // half-breeds are distrusted in strongly single-race towns
  let half = 0;
  for (const [sp, x] of shares) if (SPECIES[sp].hybrid && domShare > 0.8 && x > 0.01) half = 0.1;
  const target = clamp01(minority * 2 * (1.1 - emp) * hunger * ruledByOthers + half);
  s.tension = s.tension * 0.6 + target * 0.4;
  const calmUntil = (state.ext.strifeCooldown as Record<number, number>) ?? (state.ext.strifeCooldown = {});
  if (s.tension < 0.35 || (calmUntil[s.id] ?? 0) > state.year || !rng.chance((s.tension - 0.35) * 0.15)) return;
  calmUntil[s.id] = state.year + rng.int(30, 80);

  const ruler = state.characters[f.ruler];
  const cruelty = ruler ? 1 - ruler.traits[T.EMPATHY] : 0.5;
  // the people at odds with the town: the largest group that is not of the ruling people
  const out = s.pops.filter((g) => g.species !== f.species).sort((a, b) => b.count - a.count)[0]
    ?? s.pops.filter((g) => g.species !== dom).sort((a, b) => b.count - a.count)[0];
  if (!out || out.count < 20) return;
  const outShare = (shares.get(out.species) ?? 0);
  const towns = factionSettlements(state, f);
  const kinds = ["emigrate", "pogrom", "revolt"];
  const w = [1.2, out.species !== f.species ? cruelty * 0.6 : 0, outShare > 0.35 && dom === out.species && towns.length > 1 ? 1 : 0];
  const kind = rng.weighted(kinds, w);
  const pl = SPECIES[out.species].plural;
  if (kind === "pogrom") {
    const dead = killPeopleOf(s, out, out.count * rng.range(0.15, 0.5));
    s.tension = 0.15;
    for (const o of state.factions) if (o.alive && o.species === out.species && o.id !== f.id) shiftRel(state, f.id, o.id, -0.25);
    emit(state, {
      type: "pogrom", imp: dead > 5000 ? 4 : 3, tile: s.tile, settlements: [s.id], factions: [f.id], chars: ruler ? [ruler.id] : [], deaths: dead,
      text: grim(state,
        `The ${pl} of ${s.name} were blamed for ${s.food < 0.2 ? "the hunger" : rng.pick(["a murdered child", "a fire in the market", "a fever", "the failing harvests", "a dragon attack"])}. Mobs went through their quarter for three days${ruler ? ` while ${ruler.name} looked away` : ""}; ${dead.toLocaleString()} were killed.`,
        `${dead.toLocaleString()} ${pl} were killed in riots in ${s.name}.`),
    });
    return;
  }
  if (kind === "revolt") {
    const leader = state.living.map((id) => state.characters[id]).find((c) => c.settlement === s.id && c.species === out.species && c.role !== "ruler")
      ?? raiseFromGroup(state, rng, s, out, "ruler");
    s.culture = out.culture;
    const parentName = f.name;
    const nf = setupBreakaway(state, rng, f, s, leader, [s]);
    nf.faith = state.cultures[out.culture].faith >= 0 ? state.cultures[out.culture].faith : f.faith;
    s.tension = 0.2;
    const war = ruler && rng.chance(0.4 + cruelty * 0.3);
    if (war) declareWar(state, f, nf, "civil war", "a rising of the " + pl, rng);
    emit(state, {
      type: "revolt", imp: settlementPop(s) > 15000 ? 4 : 3, tile: s.tile, settlements: [s.id], factions: [f.id, nf.id], chars: [leader.id],
      text: `The ${pl} of ${s.name}, long ruled by ${SPECIES[f.species].plural.toLowerCase()}, rose under ${leader.name} and threw off ${parentName}. They called their realm ${nf.name}.${war ? " It meant war." : ""}`,
    });
    return;
  }
  // emigration: to a town of their own people, or to new land
  const n = out.count * rng.range(0.2, 0.5);
  const { grid } = state.world;
  let dest: Settlement | null = null;
  let best = Infinity;
  for (const o of state.settlements) {
    if (!o.alive || o.id === s.id) continue;
    const d = grid.distance(s.tile, o.tile);
    if (d > 12 || d >= best) continue;
    const og = o.pops.reduce((a, b) => (b.count > a.count ? b : a), o.pops[0]);
    if (og?.species === out.species) { dest = o; best = d; }
  }
  if (!dest) {
    const site = findColonySite(state, rng, s, out.species, 10, false);
    if (site < 0) return;
    dest = newSettlement(state, site, f.id, out.culture, placeName(rng, state.cultures[out.culture]), []);
  }
  out.count -= n;
  addToGroup(dest, { ...out, count: n, traits: [...out.traits], exposure: { ...out.exposure } });
  s.tension *= 0.5;
  emit(state, {
    type: "emigration", imp: n > 2000 ? 3 : 2, tile: s.tile, settlements: [s.id, dest.id], factions: [f.id],
    text: `${Math.round(n).toLocaleString()} ${pl} left ${s.name}, where they were no longer welcome, for ${dest.name}.`,
  });
}

function killPeopleOf(_s: Settlement, g: PopGroup, n: number): number {
  const dead = Math.min(g.count, Math.round(n));
  g.count -= dead;
  return dead;
}

// ---- cultural divergence (§9.6, §26) -----------------------------------------------------------------------
function mutateVoice(rng: Rng, v: { onsets: string[]; vowels: string[]; codas: string[]; placeSuffixes: string[] }) {
  const shift: [RegExp, string][] = [[/th/g, "t"], [/sh/g, "s"], [/k/g, "ch"], [/a/g, "o"], [/e/g, "i"], [/o/g, "u"], [/r/g, "l"], [/d/g, "t"], [/w/g, "v"], [/u/g, "ou"], [/i/g, "y"], [/g/g, "gh"]];
  for (let i = 0; i < 3; i++) {
    const [re, to] = rng.pick(shift);
    const list = rng.pick([v.onsets, v.vowels, v.codas]);
    for (let k = 0; k < list.length; k++) if (rng.chance(0.6)) list[k] = list[k].replace(re, to);
  }
  // a new place-name ending made from the new sounds
  const suf = (rng.pick(v.onsets.filter((x) => x)) ?? "n") + rng.pick(v.vowels) + rng.pick(v.codas);
  v.placeSuffixes = [...v.placeSuffixes.slice(0, 4), suf.length > 1 ? suf : "en", ...v.placeSuffixes.slice(4)];
}

function divergence(state: SimState, rng: Rng) {
  const cs = contacts(state);
  const iso = (state.ext.isolation as Record<number, number>) ?? (state.ext.isolation = {});
  const byCulture = new Map<number, Faction[]>();
  for (const f of state.factions) if (f.alive) (byCulture.get(f.culture) ?? byCulture.set(f.culture, []).get(f.culture)!).push(f);
  const { grid } = state.world;
  for (const [cid, facs] of byCulture) {
    if (facs.length < 2) continue;
    const heart = facs.reduce((a, b) => (b.pop > a.pop ? b : a));
    const heartTile = state.settlements[heart.capital]?.tile ?? -1;
    for (const f of facs) {
      if (f === heart) continue;
      const kin = (cs[f.id] ?? []).some((o) => o !== f.id && state.factions[o]?.alive && state.factions[o].culture === cid && rel(f, o) > -0.5);
      const capTile = state.settlements[f.capital]?.tile ?? -1;
      const far = heartTile >= 0 && capTile >= 0 && grid.distance(heartTile, capTile) > 30;
      iso[f.id] = kin ? Math.max(0, (iso[f.id] ?? 0) - (far ? 0 : 50)) + (far ? 10 : 0) : (iso[f.id] ?? 0) + 25;
      const need = 300 * (SPECIES[f.species].generation / 25);
      if (iso[f.id] < need) continue;
      iso[f.id] = 0;
      const old = state.cultures[cid];
      const cap = state.settlements[f.capital];
      const nc = createCulture(state, rng, old.species, undefined, cid, cap ? state.world.tiles.biome[cap.tile] : undefined);
      mutateVoice(rng, nc.voice);
      if (f.tech.known[TECH_INDEX.FIREARMS]) nc.doctrine = "pike-and-shot";
      else if (f.tech.known[TECH_INDEX.OCEAN_HULLS] && cap && coastal(state, cap)) nc.doctrine = "navy";
      f.culture = nc.id;
      for (const s of factionSettlements(state, f)) {
        if (s.culture === cid) s.culture = nc.id;
        for (const g of s.pops) if (g.culture === cid) g.culture = nc.id;
      }
      const nfaith = forkFaith(state, rng, f, "divergence");
      nc.faith = nfaith ? nfaith.id : f.faith;
      const base = {
        type: "divergence", imp: 3, tile: cap?.tile ?? -1, factions: [f.id],
        text: `The people of ${f.name} no longer called themselves ${old.name}. Centuries apart had made them the ${nc.name}, with their own speech, their own ${nc.archetype.toLowerCase().includes("clan") ? "clans" : "customs"}${nfaith ? `, their own church (${nfaith.name})` : ""} and their own way of war (${nc.doctrine}).`,
      };
      if (!first(state, "first_divergence", { ...base, imp: 4 })) emit(state, base);
    }
  }
}

// ---- Iron-Slayers: exiles of a fallen hold (§9.6) -----------------------------------------------------------
interface Reclaim { faction: number; target: number; tile: number; since: number; name: string }

function holds(state: SimState, rng: Rng) {
  const watch = (state.ext.holdWatch as Record<number, number>) ?? (state.ext.holdWatch = {});
  const reclaims = (state.ext.reclaims as Reclaim[]) ?? (state.ext.reclaims = []);
  for (const s of state.settlements) {
    const prev = watch[s.id];
    const dwarves = s.alive ? speciesCount(s, "DWARF") : 0;
    const f = state.factions[s.faction];
    const ownedByDwarves = s.alive && f?.species === "DWARF";
    // a hold: a great dwarf town in the hills or mountains
    if (ownedByDwarves && dwarves > 1500 && catchmentShare(state, s, [Biome.HILLS, Biome.HIGH_MOUNTAINS]) > 0.3) watch[s.id] = Math.max(prev ?? 0, dwarves);
    if (prev === undefined || ownedByDwarves) continue;
    // the hold has fallen (conquered by others, or abandoned)
    delete watch[s.id];
    const exiles = Math.min(400, prev * 0.08);
    const refuge = nearestDwarfTown(state, s);
    if (!refuge) continue;
    const g: PopGroup = { species: "DWARF", variant: "IRON_SLAYER", culture: state.factions[refuge.faction].culture, count: exiles, traits: [...SPECIES.DWARF.traits], layer: 0, exposure: {} };
    for (const [k, d] of Object.entries(VARIANTS.IRON_SLAYER.effects.traits ?? {})) g.traits[TRAIT_KEYS[k]] = clamp01(g.traits[TRAIT_KEYS[k]] + d);
    addToGroup(refuge, g);
    const lead = raiseFromGroup(state, rng, refuge, g, "general");
    lead.titles.push(`Oathsworn of ${s.name}`);
    reclaims.push({ faction: refuge.faction, target: s.id, tile: s.tile, since: state.year, name: s.name });
    const enemy = s.alive ? state.factions[s.faction] : null;
    if (enemy) shiftRel(state, refuge.faction, enemy.id, -0.5);
    emit(state, {
      type: "iron_slayers", imp: 3, tile: s.tile, settlements: [s.id, refuge.id], chars: [lead.id], factions: [refuge.faction],
      text: `${s.name} was lost to the dwarves${enemy ? `, taken by ${enemy.name}` : ""}. ${Math.round(exiles)} survivors came to ${refuge.name} and swore under ${lead.name} never to rest until it was theirs again. Men called them Iron-Slayers.`,
    });
  }
  // the oath: retake the hold
  for (const r of reclaims) {
    if (r.since < 0 || state.year - r.since > 400) { r.since = -1; continue; }
    const f = state.factions[r.faction];
    if (!f?.alive) { r.since = -1; continue; }
    const s = state.settlements[r.target];
    if (s.alive && s.faction === f.id) { r.since = -1; continue; }
    if (s.alive) {
      const holder = state.factions[s.faction];
      if (holder && !atWar(state, f.id, holder.id) && (contacts(state)[f.id] ?? []).includes(holder.id) && rng.chance(0.08)) {
        declareWar(state, f, holder, "war", `to retake ${s.name}`, rng);
        emit(state, { type: "war", imp: 3, tile: s.tile, factions: [f.id, holder.id], settlements: [s.id],
          text: `The Iron-Slayers of ${f.name} marched to retake ${s.name} from ${holder.name}.` });
      }
    } else if (state.tileOwner[r.tile] < 0 && state.tileSettlement[r.tile] < 0 && rng.chance(0.06)) {
      const home = nearestDwarfTown(state, s, f.id);
      if (!home || settlementPop(home) < 400) continue;
      const moved = home.pops.filter((g) => g.species === "DWARF").map((g) => {
        const n = Math.min(g.count * 0.1, 200);
        g.count -= n;
        return { ...g, count: n, traits: [...g.traits], exposure: { ...g.exposure } };
      });
      const ns = newSettlement(state, r.tile, f.id, f.culture, r.name, moved);
      r.since = -1;
      emit(state, { type: "hold_retaken", imp: 4, tile: r.tile, settlements: [ns.id], factions: [f.id],
        text: `${state.year - s.fell} years after it fell, the Iron-Slayers of ${f.name} came home to ${r.name}, cleared its halls of the dead and lit its forges again.` });
    }
  }
  state.ext.reclaims = reclaims.filter((r) => r.since >= 0);
}

function nearestDwarfTown(state: SimState, s: Settlement, faction = -1): Settlement | null {
  let best: Settlement | null = null;
  let bd = Infinity;
  for (const o of state.settlements) {
    if (!o.alive || o.id === s.id) continue;
    const f = state.factions[o.faction];
    if (!f || f.species !== "DWARF" || (faction >= 0 && f.id !== faction)) continue;
    const d = state.world.grid.distance(s.tile, o.tile);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// ---- Seaworm hunting (§10) ------------------------------------------------------------------------------------
function seawormHunts(state: SimState) {
  const { tiles, grid } = state.world;
  for (const f of state.factions) {
    if (!f.alive || !f.tech.known[TECH_INDEX.HARPOON_GUNS]) continue;
    const power = f.tech.known[TECH_INDEX.IRONCLADS] ? 0.06 : 0.03;
    let hunted = 0;
    for (const s of factionSettlements(state, f)) {
      if (!coastal(state, s) || settlementPop(s) < 2000) continue;
      for (const t of grid.within(s.tile, 6)) {
        if (tiles.land[t] || tiles.seaworm[t] <= 0.05) continue;
        tiles.seaworm[t] = Math.max(0.05, tiles.seaworm[t] * (1 - power));
        hunted++;
      }
      s.wealth += 2;
    }
    if (hunted) {
      const cap = state.settlements[f.capital];
      first(state, "first_seaworm_hunt", { type: "seaworm_hunt", imp: 4, tile: cap?.tile ?? -1, factions: [f.id],
        text: `Whalers of ${f.name} killed a giant seaworm with harpoon guns and towed it ashore. Its oil lit lamps for a year; the deep sea had begun to change hands.` });
    }
  }
}

/** Chance a ship is lost crossing the deep from `port` (§10). */
export function seawormLoss(state: SimState, f: Faction, port: Settlement): number {
  if (peopleMods(state, f).seawormImmune) return 0.02;
  const { tiles, grid } = state.world;
  let sum = 0, n = 0;
  for (const t of grid.within(port.tile, 6)) if (!tiles.land[t]) { sum += tiles.seaworm[t]; n++; }
  const local = n ? sum / n : 0.6;
  // Wind mages speed ships past the deep; Water mages calm the Seaworms (§21.2)
  const calm = 1 + (realmMagic(state, f, "WIND") + realmMagic(state, f, "WATER")) * 0.1;
  return Math.max(0.04, Math.min(0.85, 0.55 * state.setup.seawormDensity * (0.4 + local) - techSum(f, "seaworm")) / calm);
}

// ---- the system ---------------------------------------------------------------------------------------------
export function peoplesStep(state: SimState, rng: Rng): void {
  const STEP = 5;
  if (state.year % STEP !== 0) return;
  for (const s of state.settlements) {
    if (!s.alive) continue;
    const f = state.factions[s.faction];
    variantDrift(state, rng, s, f, STEP);
    hybrids(state, rng, s, f, STEP);
    migration(state, rng, s);
    tension(state, rng, s, f);
    s.pops = s.pops.filter((g) => g.count >= 1);
  }
  holds(state, rng);
  updateMods(state);
  if (state.year % 25 === 0) divergence(state, rng);
  if (state.year % 10 === 0) seawormHunts(state);
  void killPeople;
}
