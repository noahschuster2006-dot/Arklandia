// THE WRECK start mode (§3.2) and the Lost Homeland (§3.3).
import { emit } from "../chronicle";
import { SPECIES, TECH_INDEX, tech } from "../content";
import { SPECIES_BY_CLIMATE } from "../systems/dragons";
import { createCulture, placeName } from "../culture";
import type { Rng } from "../rng";
import type { Culture, PopGroup, SimState, SpeciesId } from "../state";
import { T } from "../state";
import { addRecord } from "../systems/knowledge";
import { newFaith } from "../systems/faith";
import { placeNatives } from "./natives";
import { newCharacter, newHouse } from "../systems/characters";
import { newFaction } from "../systems/factions";
import { baseCapacity, newSettlement, recomputeCatchments } from "../systems/settlements";
import { Biome, Resource } from "../types";
import { clamp01 } from "../util";

interface WreckSpec {
  count: number;
  houses: number;
  homelandKind: string;
  why: string;
  known: string[];
  stock: Record<string, number>;
  books: string[];
  medium: "SCROLL" | "RUNE" | "ELVEN" | "ORAL" | "TALLY";
  scripture: string;
  faith: string;
  dragonStance: "WORSHIP" | "SLAY" | "INDIFFERENT";
  mix?: Partial<Record<SpeciesId, number>>;
}

const BASE_KNOWN = ["AGRICULTURE", "HUSBANDRY", "FISHING", "COPPER", "MASONRY", "ORAL_LORE"];
const EMPIRE_BOOKS = ["IRON_WORKING", "BRONZE", "WRITING", "SAILING", "MASTER_SMITHING", "LIBRARIES", "COINAGE", "OCEAN_HULLS", "RIDING", "BALLISTA", "CLAY_TABLETS"];

export const WRECK_SPECS: Partial<Record<SpeciesId | "MIXED", WreckSpec>> = {
  HUMAN: {
    count: 100, houses: 15, homelandKind: "Empire", why: "a collapsing empire",
    known: [...BASE_KNOWN, "CLAY_TABLETS", "WRITING", "BRONZE", "IRON_WORKING"],
    stock: { IRON_WORKING: 34, BRONZE: 34 }, books: EMPIRE_BOOKS, medium: "SCROLL", scripture: "Hearth Book", faith: "the Hearthfaith", dragonStance: "INDIFFERENT",
  },
  DWARF: {
    count: 60, houses: 8, homelandKind: "Hold", why: "a hold that dug too deep and woke a volcano",
    known: [...BASE_KNOWN, "CLAY_TABLETS", "WRITING", "BRONZE", "IRON_WORKING", "MASTER_SMITHING", "DEEP_MINING"],
    stock: { IRON_WORKING: 90, BRONZE: 90, MASTER_SMITHING: 60 }, books: [...EMPIRE_BOOKS, "DEEP_MINING", "FUNGUS_FARMING", "DRAGONBANE"], medium: "RUNE", scripture: "Anvil Oaths", faith: "the Anvil Creed", dragonStance: "SLAY",
  },
  ELF: {
    count: 40, houses: 5, homelandKind: "Realm", why: "a sundered realm, after a civil war",
    known: [...BASE_KNOWN, "CLAY_TABLETS", "WRITING", "LIBRARIES", "SAILING"],
    stock: { LIBRARIES: 400, SAILING: 10 }, books: [...EMPIRE_BOOKS, "NAVIGATION", "PRINTING"], medium: "ELVEN", scripture: "Song of the First Stars", faith: "the Starsong", dragonStance: "INDIFFERENT",
  },
  ORC: {
    count: 150, houses: 6, homelandKind: "Horde", why: "a horde broken by dragons",
    known: [...BASE_KNOWN, "BRONZE", "IRON_WORKING", "RIDING"],
    stock: { IRON_WORKING: 25, BRONZE: 25 }, books: ["IRON_WORKING", "RIDING"], medium: "TALLY", scripture: "Blood Tallies", faith: "the Blood Path", dragonStance: "SLAY",
  },
  GOBLIN: {
    count: 200, houses: 10, homelandKind: "Warrens", why: "a collapse underground",
    known: [...BASE_KNOWN, "BRONZE", "DEEP_MINING"],
    stock: { BRONZE: 20 }, books: ["GUNPOWDER", "DEEP_MINING", "SIEGE_ENGINES"], medium: "ORAL", scripture: "Sayings of the Big Boom", faith: "the Big Boom", dragonStance: "WORSHIP",
  },
  MIXED: {
    count: 100, houses: 15, homelandKind: "Free Port", why: "a many-peopled port city falling to war",
    known: [...BASE_KNOWN, "CLAY_TABLETS", "WRITING", "BRONZE", "IRON_WORKING"],
    stock: { IRON_WORKING: 34, BRONZE: 34 }, books: EMPIRE_BOOKS, medium: "SCROLL", scripture: "Charter of the Many", faith: "the Many Ways", dragonStance: "INDIFFERENT",
    mix: { HUMAN: 60, DWARF: 20, ELF: 15, ORC: 5, GOBLIN: 0 },
  },
};

/** The Wreck of any people: the classic five have their own, the 100 possible peoples build theirs from
 * their data (§39): survivors scaled by how fast they breed, their own homeland, faith and book. */
export function wreckSpec(founders: SpeciesId | "MIXED"): WreckSpec {
  const own = WRECK_SPECS[founders];
  if (own) return own;
  const def = SPECIES[founders];
  const w = def?.wreck;
  if (!def || !w) return WRECK_SPECS.HUMAN!;
  // slow-breeding peoples bring more survivors, as the Dwarves and Elves have their sealed egg and libraries to lean on
  const count = Math.round(Math.max(def.r < 0.012 ? 90 : 60, Math.min(200, def.r * 5000)));
  const lore = (def.lineBonus.lore ?? 1) >= 1.4;
  const medium: WreckSpec["medium"] = def.craftMedium?.medium === "RUNE" ? "RUNE" : def.oralMedium === "TALLY" ? "TALLY" : lore ? "SCROLL" : "ORAL";
  const known = [...BASE_KNOWN, "BRONZE", ...(medium === "SCROLL" || medium === "RUNE" ? ["CLAY_TABLETS", "WRITING"] : []), ...(def.nativeTech ?? []).filter((t) => !BASE_KNOWN.includes(t))];
  const fav = (def.faithBias ?? [1, 1, 2]) as number[];
  const stance = (["WORSHIP", "SLAY", "INDIFFERENT"] as const)[fav.indexOf(Math.max(...fav))];
  return {
    count, houses: Math.max(4, Math.round(count / 12)), homelandKind: w.homelandKind, why: w.why,
    known: [...new Set(known)], stock: { BRONZE: 30 }, books: lore ? EMPIRE_BOOKS : ["BRONZE", "IRON_WORKING", "RIDING"],
    medium, scripture: w.scripture, faith: w.faith, dragonStance: stance,
  };
}

/** A temperate, fertile coast within sight of a volcanic ridge (the Hopestrand situation). */
export function chooseLandingSite(state: SimState, rng: Rng, species: SpeciesId): number {
  const { grid, tiles } = state.world;
  const baseK = baseCapacity(state);
  const flightTiles = new Set<number>();
  for (const c of state.world.chains) {
    if (c.volcanoes.some((v) => state.world.volcanoes[v].state !== "EXTINCT")) for (const t of c.flight.tiles) flightTiles.add(t);
  }
  const volcTiles = state.world.volcanoes.filter((v) => v.state !== "EXTINCT").map((v) => v.tile);
  const vDist = grid.bfsDistance(volcTiles, () => true, 12);
  const fDist = grid.bfsDistance([...flightTiles], () => true, 8);
  const aff = SPECIES[species].biomeAffinity;
  let best = -1;
  let bestScore = -Infinity;
  for (let i = 0; i < grid.count; i++) {
    if (!tiles.land[i] || tiles.continent[i] < 0) continue;
    let coastal = false;
    for (let k = 0; k < 6; k++) {
      const n = grid.neighbors[i * 6 + k];
      if (n >= 0 && !tiles.land[n]) coastal = true;
    }
    if (!coastal || tiles.biome[i] === Biome.VOLCANIC_CALDERA) continue;
    const t = tiles.temperature[i];
    if (t < 0.35 || t > 0.85) continue;
    let k = 0;
    for (const h of grid.within(i, 1)) k += baseK[h] * aff[tiles.biome[h]];
    const v = vDist[i];
    const fd = fDist[i];
    let score = k;
    score -= Math.abs(v - 5) * 0.25; // near enough to see the fire mountains
    if (fd === 0) score -= 1.5; // not under a flight path
    else if (fd <= 3) score += 0.4; // but close enough to fear one
    if (v > 10) score -= 2;
    if (tiles.resources[i] & Resource.CLAY || tiles.riverFlow[i] > 0) score += 0.5;
    score += rng.next() * 0.6;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

function homelandSite(state: SimState, rng: Rng, exclude: number): { tile: number; continent: number } {
  const { tiles, grid } = state.world;
  const options = state.world.continents.filter((c) => c.id !== exclude && c.area > 80 && Math.abs(c.climateBias) < 0.9);
  const cont = options.length ? rng.pick(options) : state.world.continents.find((c) => c.id !== exclude)!;
  let best = -1;
  let bestK = -1;
  const baseK = baseCapacity(state);
  for (let i = 0; i < grid.count; i++) {
    if (tiles.continent[i] !== cont.id) continue;
    let coastal = false;
    for (let k = 0; k < 6; k++) {
      const n = grid.neighbors[i * 6 + k];
      if (n >= 0 && !tiles.land[n]) coastal = true;
    }
    const s = baseK[i] * (coastal ? 1.5 : 1) + rng.next() * 0.2;
    if (s > bestK) {
      bestK = s;
      best = i;
    }
  }
  return { tile: best, continent: cont.id };
}

export function startWreck(state: SimState, rng: Rng): void {
  const founders = state.setup.founders;
  const spec = wreckSpec(founders);
  const mainSpecies: SpeciesId = founders === "MIXED" || !SPECIES[founders] ? "HUMAN" : founders;
  const site = chooseLandingSite(state, rng, mainSpecies);
  const culture = createCulture(state, rng, mainSpecies, mainSpecies === "HUMAN" ? "Maritime Archipelagans" : undefined);

  // Population groups (all founders of one culture; mixed crews get one culture per species).
  const groups: PopGroup[] = [];
  const cultureBySpecies: Partial<Record<SpeciesId, Culture>> = { [mainSpecies]: culture };
  const mix = spec.mix ?? ({ [mainSpecies]: spec.count } as Record<SpeciesId, number>);
  for (const [sp, n] of Object.entries(mix) as [SpeciesId, number][]) {
    if (!n) continue;
    const cul = cultureBySpecies[sp] ?? (cultureBySpecies[sp] = createCulture(state, rng, sp));
    groups.push({
      species: sp, variant: "", culture: cul.id, count: n,
      traits: SPECIES[sp].traits.map((t) => clamp01(t + rng.normal() * 0.03)), layer: 0, exposure: {},
    });
  }
  const town = newSettlement(state, site, -1, culture.id, placeName(rng, culture), groups);
  const faction = newFaction(state, rng, town);
  for (const id of spec.known) faction.tech.known[TECH_INDEX[id]] = faction.tech.everKnown[TECH_INDEX[id]] = 1;
  for (const [id, years] of Object.entries(spec.stock)) faction.tech.toolStock[TECH_INDEX[id]] = years + rng.int(-4, 4);
  recomputeCatchments(state);

  // Founding Houses and notables.
  const houseCount = spec.houses;
  let made = 0;
  const heads: number[] = [];
  for (let h = 0; h < houseCount; h++) {
    const sp: SpeciesId = founders === "MIXED" ? (h < 9 ? "HUMAN" : h < 12 ? "DWARF" : h < 14 ? "ELF" : "ORC") : mainSpecies;
    const cul = cultureBySpecies[sp] ?? culture;
    const house = newHouse(state, rng, cul.id, -1, town.id, true);
    const def = SPECIES[sp];
    const t = () => def.traits.map((m) => clamp01(m + rng.normal() * def.traitSpread));
    const L = (def.lifespan[0] + def.lifespan[1]) / 2;
    const head = newCharacter(state, rng, {
      house: house.id, species: sp, culture: cul.id, born: 1 - rng.int(def.maturity + 4, Math.round(L * 0.6)),
      settlement: town.id, faction: faction.id, traits: t(),
    });
    head.flags |= 256; // founder
    house.founder = head.id;
    heads.push(head.id);
    made++;
    // spouse (a commoner from the crew) and children
    head.spouse = -2;
    const kids = rng.int(0, 3);
    for (let k = 0; k < kids; k++) {
      const child = newCharacter(state, rng, {
        house: house.id, species: sp, culture: cul.id, born: 1 - rng.int(0, def.maturity - 1),
        settlement: town.id, faction: faction.id, traits: t(), father: head.sex === 1 ? head.id : -1, mother: head.sex === 0 ? head.id : -1,
      });
      child.flags |= 256;
      head.children.push(child.id);
      made++;
    }
  }
  for (const id of state.living) {
    const c = state.characters[id];
    if (state.year - c.born >= SPECIES[c.species].maturity) c.role ||= "steward";
  }
  // The captain: highest leadership + piety; the scribe: highest curiosity.
  const byScore = (k: number[]) => (a: number, b: number) =>
    k.reduce((s, i) => s + state.characters[b].traits[i], 0) - k.reduce((s, i) => s + state.characters[a].traits[i], 0);
  const leader = state.characters[[...heads].sort(byScore([T.LEADERSHIP, T.PIETY]))[0]];
  leader.role = "ruler";
  leader.titles.push("Captain of the Wreck");
  leader.traits[T.PIETY] = Math.max(leader.traits[T.PIETY], 0.7);
  faction.ruler = leader.id;
  faction.rulingHouse = leader.house;
  faction.dynasties.push({ house: leader.house, from: 1 });
  const scribe = state.characters[[...heads].filter((h) => h !== leader.id).sort(byScore([T.CURIOSITY]))[0]];
  if (scribe) scribe.role = "scribe";

  // The chest of books and the holy text.
  for (const b of spec.books) addRecord(state, town, { kind: "TECH", subject: b, medium: spec.medium, integrity: 0.9 + rng.next() * 0.1 });
  const scriptureId = `founding-${culture.id}`;
  addRecord(state, town, { kind: "SCRIPTURE", subject: scriptureId, medium: spec.medium, integrity: 1 });
  addRecord(state, town, { kind: "HISTORY", subject: "homeland", medium: spec.medium, integrity: 1 });
  state.ext.scriptureNames = { ...(state.ext.scriptureNames as object), [scriptureId]: `the ${spec.scripture}` };
  // The founders' faith, written in their scripture (§12.1). Every people of the crew shares it at first.
  const faith = newFaith(state, { name: spec.faith, culture: culture.id, scripture: scriptureId, dragonStance: spec.dragonStance, holySite: town.id, founder: leader.id });
  for (const c of Object.values(cultureBySpecies)) if (c) c.faith = faith.id;
  state.ext.founderCultures = Object.values(cultureBySpecies).filter((c) => c).map((c) => c!.id);
  faction.faith = faith.id;

  // The Lost Homeland across the sea.
  const home = homelandSite(state, rng, state.world.tiles.continent[site]);
  const homeName = `${spec.homelandKind} of ${placeName(rng, culture)}`;
  state.homeland = {
    name: homeName,
    continent: home.continent,
    tile: home.tile,
    species: mainSpecies,
    pop: 2_000_000,
    collapsed: -1,
    collapseCause: "",
    discovered: -1,
    techs: [...spec.books],
    survivors: 0,
  };
  // Collapse within ~200 years; the founders won't know (§3.3).
  state.ext.homelandCollapseYear = rng.int(20, 200);
  state.ext.homelandCollapseCause = rng.weighted(["plague", "dragons", "eruption", "civil war"], [5, 2, 1, 2]);

  const contName = state.world.continents[state.world.tiles.continent[site]]?.name ?? "an unknown shore";
  emit(state, {
    type: "wreck",
    imp: 5,
    text: `Year 1. A ship fleeing ${spec.why} — the ${homeName} — was broken by a giant seaworm off ${contName}. ` +
      `${spec.count} survivors in ${houseCount} families came ashore and founded ${town.name}. ` +
      `${leader.name} of House ${state.houses[leader.house].name} led them, and they carried ${spec.books.length ? `a chest of ${spec.books.length * 4} books and ` : ""}the ${spec.scripture}.`,
    tile: site,
    chars: [leader.id],
    settlements: [town.id],
    factions: [faction.id],
    thread: "wreck",
  });
  void made;
  // Race extras (§3.2): the dwarves' sealed egg (an early rider is possible), the goblins' half-known powder.
  if (mainSpecies === "DWARF") {
    const vols = state.world.volcanoes.filter((v) => v.state !== "EXTINCT" && SPECIES_BY_CLIMATE[v.climate]);
    const v = vols.sort((a, b) => state.world.grid.distance(a.tile, site) - state.world.grid.distance(b.tile, site))[0];
    if (v) {
      const keeper = state.characters[heads.find((h) => h !== leader.id) ?? leader.id];
      state.eggs.push(Object.assign({ id: state.nextId.egg++, species: SPECIES_BY_CLIMATE[v.climate], mother: -1, volcano: -1, heldBy: town.id, laid: -rng.int(5, 40), hatchAt: 9999 },
        { holder: keeper.id, stolen: 25 }));
      ((state.ext.eggFailures as Record<number, number>) ??= {})[culture.id] = 10; // the hold's old lore of failed eggs
    }
  }
  if (mainSpecies === "GOBLIN") faction.tech.progress[TECH_INDEX.GUNPOWDER] = Math.round(tech("GUNPOWDER").cost * 0.6);
  placeNatives(state, rng, Object.keys(mix).filter((k) => mix[k as SpeciesId]) as SpeciesId[], site);
}

/** Cheap background sim of the homeland (§3.3). */
export function homelandStep(state: SimState): void {
  const h = state.homeland;
  if (!h || h.collapsed >= 0) return;
  h.pop *= 1.002;
  if (state.year >= (state.ext.homelandCollapseYear as number)) {
    h.collapsed = state.year;
    h.collapseCause = state.ext.homelandCollapseCause as string;
    h.survivors = 60 + Math.round((state.year * 7) % 80);
    h.pop = 0;
    // Hidden from the founders: low importance and flagged secret until discovered.
    emit(state, {
      type: "homeland_collapse",
      imp: 1,
      text: `Far across the sea, unknown to anyone in the new land, the ${h.name} fell to ${h.collapseCause}. Its cities emptied; a few hundred clung on among the ruins.`,
      tile: h.tile,
      thread: "homeland",
    });
  }
}
