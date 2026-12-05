// Natives (§3.2): the other peoples start as scattered Era I tribes, a few on the founders' continent and
// more on the others. Toggle with setup.natives / setup.nativeRaces.
import { SPECIES, SPECIES_IDS, TECH_INDEX } from "../content";
import { createCulture, factionName, placeName } from "../culture";
import type { Rng } from "../rng";
import type { Culture, SimState, SpeciesId } from "../state";
import { raiseCommoner } from "../systems/characters";
import { newFaction } from "../systems/factions";
import { nativeFaith } from "../systems/faith";
import { baseCapacity, newSettlement, recomputeCatchments } from "../systems/settlements";
import { Biome } from "../types";
import { clamp01 } from "../util";
import { flightTiles } from "./modes";

const NATIVE_TECH: Record<string, string[]> = {
  HUMAN: ["AGRICULTURE", "HUSBANDRY", "FISHING", "ORAL_LORE"],
  ELF: ["AGRICULTURE", "FISHING", "ORAL_LORE"],
  DWARF: ["MASONRY", "COPPER", "ORAL_LORE", "HUSBANDRY"],
  ORC: ["HUSBANDRY", "COPPER", "ORAL_LORE"],
  GOBLIN: ["MASONRY", "ORAL_LORE", "HUSBANDRY"],
};

export function placeNatives(state: SimState, rng: Rng, founders: SpeciesId[], landing: number): void {
  if (!state.setup.natives) return;
  const races = (state.setup.nativeRaces ?? SPECIES_IDS.filter((s) => !SPECIES[s].hybrid && !founders.includes(s)))
    .filter((s) => SPECIES[s] && !SPECIES[s].hybrid && !founders.includes(s));
  const { tiles, grid } = state.world;
  const baseK = baseCapacity(state);
  const home = state.world.tiles.continent[landing];
  const homelandCont = state.homeland?.continent ?? -99;
  const conts = state.world.continents.filter((c) => c.area > 40 && c.id !== homelandCont);
  const cultures = new Map<string, Culture>();
  const placed: number[] = [landing];
  const claimed = new Set<number>();
  const flight = flightTiles(state);
  const vDist = grid.bfsDistance(state.world.volcanoes.filter((v) => v.state !== "EXTINCT").map((v) => v.tile), () => true, 4);
  for (const sp of races) {
    const def = SPECIES[sp];
    // each people has one homeland continent (preferring one no other people has claimed yet), plus
    // sometimes a lone tribe on the founders' shore
    const free = conts.filter((c) => c.id !== home && !claimed.has(c.id));
    const pool = free.length ? free : conts.filter((c) => c.id !== home);
    if (!pool.length) continue;
    const main = rng.weighted(pool, pool.map((c) => c.area));
    claimed.add(main.id);
    const tribes = rng.int(2, 3);
    const onHome = rng.chance(0.35);
    for (let k = 0; k < tribes + (onHome ? 1 : 0); k++) {
      const cont = k === tribes ? conts.find((c) => c.id === home) : main;
      if (!cont) continue;
      let best = -1;
      let bestScore = 0;
      for (let tries = 0; tries < 500; tries++) {
        const t = rng.int(0, grid.count - 1);
        if (tiles.continent[t] !== cont.id || !tiles.land[t] || tiles.biome[t] === Biome.VOLCANIC_CALDERA || state.tileOwner[t] >= 0) continue;
        if (placed.some((p) => grid.distance(p, t) < (p === landing ? 14 : 6))) continue;
        // tribes that survived long enough to be found live off the flight paths and off the fire mountains' slopes
        if ((flight[t] || vDist[t] < 3) && tries < 400) continue;
        let sc = 0;
        for (const h of grid.within(t, 1)) sc += baseK[h] * def.biomeAffinity[tiles.biome[h]] + (def.underground ? tiles.underground[h] * 0.3 : 0);
        sc *= 0.8 + rng.next() * 0.4;
        if (sc > bestScore) {
          bestScore = sc;
          best = t;
        }
      }
      if (best < 0) continue;
      placed.push(best);
      const key = `${sp}:${cont.id}`;
      let culture = cultures.get(key);
      if (!culture) {
        culture = createCulture(state, rng, sp, undefined, -1, tiles.biome[best]);
        cultures.set(key, culture);
      }
      const count = rng.int(def.nativeTribe[0], def.nativeTribe[1]);
      const town = newSettlement(state, best, -1, culture.id, placeName(rng, culture), [{
        species: sp, variant: "", culture: culture.id, count,
        traits: def.traits.map((t) => clamp01(t + rng.normal() * 0.04)), layer: def.underground ? 1 : 0, exposure: {},
      }]);
      town.food = 0.8;
      const f = newFaction(state, rng, town, { name: factionName(rng, culture, town.name, true), government: "Camp" });
      for (const id of NATIVE_TECH[sp] ?? NATIVE_TECH.HUMAN) f.tech.known[TECH_INDEX[id]] = f.tech.everKnown[TECH_INDEX[id]] = 1;
      if (culture.faith < 0) nativeFaith(state, rng, culture, town.id, false);
      f.faith = culture.faith;
      recomputeCatchments(state);
      const chief = raiseCommoner(state, rng, town, "ruler", Math.max(18, def.maturity + 4));
      chief.titles.push(rng.pick(["Chieftain", "Elder", "Speaker", "War-Chief", "Matriarch"]));
      f.ruler = chief.id;
      f.rulingHouse = chief.house;
      f.dynasties.push({ house: chief.house, from: state.year });
      for (let n = rng.int(1, 2); n > 0; n--) raiseCommoner(state, rng, town, "", def.maturity);
    }
  }
  recomputeCatchments(state);
}
