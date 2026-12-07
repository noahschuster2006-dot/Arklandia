// Notable characters, Houses, marriage, births, deaths, roles, succession (§8, §20 F2, F7).
import { emit } from "../chronicle";
import { momentEmit, onMoment, openMoment } from "../moments";
import { openDuel } from "./duels";
import { soulDeparts } from "./afterlife";
import { SPECIES, TUNING } from "../content";
import { houseName, personName } from "../culture";
import type { Rng } from "../rng";
import type { Character, Faction, House, Settlement, SimState, SpeciesId, Traits } from "../state";
import { CF, T } from "../state";
import { clamp01, meanTraits } from "../util";
import { hybridOf } from "./peoples";

export function lifespanMean(sp: SpeciesId): number {
  const l = SPECIES[sp].lifespan;
  return (l[0] + l[1]) / 2;
}

export function age(state: SimState, c: Character): number {
  return state.year - c.born;
}

export function newHouse(state: SimState, rng: Rng, culture: number, founder: number, seat: number, isFounding = false, name?: string): House {
  const c = state.cultures[culture];
  const h: House = {
    id: state.nextId.house++,
    name: name ?? houseName(rng, c),
    founder,
    founded: state.year,
    isFounding,
    seat,
    members: [],
    living: 0,
    extinct: -1,
    isBloodline: false,
    culture,
    species: c.species,
    deeds: [],
    blessed: 0,
    cursed: 0,
  };
  state.houses.push(h);
  return h;
}

export interface NewCharOpts {
  house: number;
  species: SpeciesId;
  culture: number;
  sex?: 0 | 1;
  born: number;
  settlement: number;
  faction: number;
  traits: Traits;
  father?: number;
  mother?: number;
  role?: string;
  variant?: string;
}

export function newCharacter(state: SimState, rng: Rng, o: NewCharOpts): Character {
  const culture = state.cultures[o.culture];
  const sex = o.sex ?? (rng.chance(0.5) ? 1 : 0);
  const c: Character = {
    id: state.nextId.character++,
    name: personName(rng, culture, sex),
    house: o.house,
    species: o.species,
    variant: o.variant ?? "",
    culture: o.culture,
    sex,
    born: o.born,
    died: -1,
    deathCause: "",
    father: o.father ?? -1,
    mother: o.mother ?? -1,
    spouse: -1,
    children: [],
    traits: o.traits,
    role: o.role ?? "",
    settlement: o.settlement,
    faction: o.faction,
    titles: [],
    deeds: [],
    flags: 0,
    element: "",
    magicRank: 0,
    dragon: -1,
    questKind: "",
    questTarget: -1,
    patronGod: -1,
  };
  state.characters.push(c);
  state.living.push(c.id);
  const h = state.houses[o.house];
  if (h) {
    h.members.push(c.id);
    h.living++;
  }
  return c;
}

/** Promote a commoner of a settlement into a notable with a brand-new House (§2.5 "Raise from the crowd"). */
export function raiseCommoner(state: SimState, rng: Rng, s: Settlement, role = "", minAge = 18): Character {
  const g = s.pops.reduce((a, b) => (b.count > a.count ? b : a), s.pops[0]);
  const sp = SPECIES[g?.species ?? "HUMAN"];
  const traits = (g?.traits ?? sp.traits).map((m) => clamp01(m + rng.normal() * sp.traitSpread));
  const h = newHouse(state, rng, s.culture, -1, s.id);
  const c = newCharacter(state, rng, {
    house: h.id,
    species: g?.species ?? "HUMAN",
    variant: g?.variant ?? "",
    culture: s.culture,
    born: state.year - rng.int(minAge, Math.max(minAge + 1, Math.round(lifespanMean(sp.id) * 0.5))),
    settlement: s.id,
    faction: s.faction,
    traits,
    role,
  });
  h.founder = c.id;
  return c;
}

/** Notables marry their own kind, or across the hybrid peoples once those exist (§9.6). */
function canWed(state: SimState, a: Character, b: Character): boolean {
  if (a.species === b.species) return true;
  const h = hybridOf(a.species, b.species);
  return !!h && (`hybrid_${h}` in state.firsts);
}
function childSpecies(c: Character, partner: Character | null): SpeciesId {
  if (!partner || partner.species === c.species) return c.species;
  return hybridOf(c.species, partner.species) ?? c.species;
}

function sharesRecentAncestor(state: SimState, a: Character, b: Character): boolean {
  const anc = (c: Character, depth: number, out: Set<number>) => {
    if (depth === 0) return;
    for (const p of [c.father, c.mother]) {
      if (p < 0) continue;
      out.add(p);
      anc(state.characters[p], depth - 1, out);
    }
  };
  const sa = new Set<number>();
  const sb = new Set<number>();
  anc(a, 3, sa);
  anc(b, 3, sb);
  for (const x of sa) if (sb.has(x)) return true;
  return false;
}

export function killCharacter(state: SimState, c: Character, cause: string): void {
  if (c.died >= 0) return;
  c.died = state.year;
  c.deathCause = cause;
  soulDeparts(state, c, cause);
  const h = state.houses[c.house];
  if (h) {
    h.living--;
    if (h.living <= 0 && h.extinct < 0) {
      h.extinct = state.year;
      if (h.isFounding || h.isBloodline || h.members.length > 8) {
        emit(state, {
          type: "house_extinct",
          imp: h.isFounding ? 4 : h.isBloodline ? 3 : 2,
          text: `${c.name} died (${cause}), the last of House ${h.name}. ${h.isFounding ? `A founding line, it had endured ${state.year - h.founded} years.` : `The House is no more.`}`,
          tile: state.settlements[c.settlement]?.tile ?? -1,
          chars: [c.id],
          houses: [h.id],
          thread: `house:${h.id}`,
        });
      }
    }
  }
  if (c.spouse >= 0) {
    const sp = state.characters[c.spouse];
    if (sp && sp.spouse === c.id) sp.spouse = -1;
  }
  // Mark the living list dirty; it is compacted once per tick.
  state.ext.livingDirty = true;
}

function mortality(state: SimState, c: Character): number {
  const a = age(state, c);
  const L = lifespanMean(c.species) * (c.flags & CF.BLESSED ? 1.25 : 1) * (c.flags & CF.CHAMPION ? 1.3 : 1) * (c.flags & CF.CURSED ? 0.6 : 1) * (c.magicRank >= 5 ? 1.5 : 1);
  let p = 0.003 + 0.1 * Math.exp((a - L) / (L * 0.1));
  if (a < 5) p += 0.02;
  if (c.flags & CF.CURSED) p *= 2;
  return Math.min(1, p);
}

const ROLE_WEIGHTS: Record<string, (t: Traits) => number> = {
  scribe: (t) => t[T.CURIOSITY] * 1.4 + t[T.PIETY] * 0.4,
  smith: (t) => t[T.CURIOSITY] * 0.6 + t[T.COURAGE] * 0.4 + 0.3,
  priest: (t) => t[T.PIETY] * 1.6,
  general: (t) => t[T.COURAGE] * 1.0 + t[T.LEADERSHIP] * 0.8,
  explorer: (t) => t[T.CURIOSITY] * 0.8 + t[T.COURAGE] * 0.8,
  hunter: (t) => t[T.COURAGE] * 1.0 + t[T.ANIMAL] * 0.8,
  merchant: (t) => t[T.CUNNING] * 0.9 + t[T.EMPATHY] * 0.4,
  steward: (t) => t[T.LEADERSHIP] * 0.8 + t[T.EMPATHY] * 0.5,
};

export function pickRole(rng: Rng, t: Traits): string {
  const roles = Object.keys(ROLE_WEIGHTS);
  return rng.weighted(roles, roles.map((r) => ROLE_WEIGHTS[r](t) ** 3));
}

/** Annual births, marriages and deaths of notables. */
/** How many notables the world "wants" for its population (F7 cap applies on top). */
export function notableTarget(state: SimState): number {
  let pop = 0;
  for (const st of state.settlements) if (st.alive) for (const g of st.pops) pop += g.count;
  return Math.min(TUNING.NOTABLE_CAP, 80 + Math.sqrt(pop) * 3.2);
}

export function lifeCycle(state: SimState, rng: Rng): void {
  const liveCount = state.living.length;
  const target = notableTarget(state);
  const want = liveCount / target;
  // below target almost every child of a notable is notable; above it the share falls off
  const notableShare = want < 1 ? 0.9 : Math.max(0.05, 0.45 / want);
  for (let idx = 0; idx < state.living.length; idx++) {
    const c = state.characters[state.living[idx]];
    if (c.died >= 0) continue;
    const s = state.settlements[c.settlement];
    if (!s || !s.alive) {
      // Settlement gone: the notable flees to the faction capital, or dies with it.
      const f = state.factions[c.faction];
      const cap = f && state.settlements[f.capital];
      if (cap && cap.alive) c.settlement = cap.id;
      else {
        killCharacter(state, c, "lost with their home");
        continue;
      }
    }
    if (rng.next() < mortality(state, c)) {
      killCharacter(state, c, age(state, c) < 5 ? "childhood illness" : age(state, c) > lifespanMean(c.species) * 0.8 ? "old age" : rng.pick(["fever", "an accident", "a wasting sickness", "a fall", "a winter cough"]));
      continue;
    }
    const sp = SPECIES[c.species];
    const a = age(state, c);
    if (a === sp.maturity && !c.role) c.role = pickRole(rng, c.traits);
    // Cadet branches: a large House sheds younger lines that take a name of their own.
    if (a === sp.maturity && c.sex === 1) {
      const h = state.houses[c.house];
      if (h && h.living > 24 && rng.chance(Math.min(0.5, (h.living - 24) / 60))) {
        const nh = newHouse(state, rng, s.culture, c.id, s.id);
        nh.parentHouse = h.id;
        nh.species = c.species;
        h.living--;
        c.house = nh.id;
        nh.members.push(c.id);
        nh.living++;
      }
    }

    // Marriage
    if (c.spouse === -1 && a >= sp.maturity && a < sp.fertileUntil && rng.chance(0.22)) {
      let partner: Character | null = null;
      for (let tries = 0; tries < 6; tries++) {
        const o = state.characters[state.living[rng.int(0, state.living.length - 1)]];
        if (o.died < 0 && o.id !== c.id && o.sex !== c.sex && o.spouse === -1 && o.house !== c.house && canWed(state, c, o) &&
          age(state, o) >= SPECIES[o.species].maturity && age(state, o) < SPECIES[o.species].fertileUntil &&
          state.settlements[o.settlement]?.faction === s.faction) {
          partner = o;
          break;
        }
      }
      if (partner) {
        c.spouse = partner.id;
        partner.spouse = c.id;
        if (partner.settlement !== c.settlement && c.sex === 0) c.settlement = partner.settlement;
      } else if (rng.chance(0.35)) {
        c.spouse = -2; // married a commoner
      }
    }

    // Births (counted on the mother, or on a notable father with a commoner wife)
    const isMother = c.sex === 0 && c.spouse !== -1;
    const isFatherOfCommonerWife = c.sex === 1 && c.spouse === -2;
    if ((isMother || isFatherOfCommonerWife) && a >= sp.maturity && a <= sp.fertileUntil) {
      const partner = c.spouse >= 0 ? state.characters[c.spouse] : null;
      const inbred = partner ? sharesRecentAncestor(state, c, partner) : false;
      const houseRef = state.houses[c.house];
      let fert = Math.min(0.32, sp.r * 7.5);
      if (inbred) fert *= 0.7;
      if (houseRef?.blessed) fert *= 1.5;
      if (houseRef?.cursed) fert *= 0.4;
      if (rng.chance(fert)) {
        const father = c.sex === 1 ? c : partner;
        const mother = c.sex === 0 ? c : null;
        const house = father && father.died < 0 ? father.house : c.house;
        const h = state.houses[house];
        const mean = meanTraits(s.pops);
        const pa = father ? father.traits : mean;
        const pb = mother ? mother.traits : mean;
        const noise = sp.traitSpread * 0.45 * (inbred ? 2 : 1);
        const traits = pa.map((v, i) => clamp01((v + pb[i]) / 2 * 0.9 + mean[i] * 0.1 + rng.normal() * noise));
        const capRoom = 1 - liveCount / TUNING.NOTABLE_CAP;
        const notable = h.living < 3 || rng.chance(notableShare);
        if (notable && capRoom > 0) {
          const child = newCharacter(state, rng, {
            house, species: childSpecies(c, partner), variant: partner && partner.species !== c.species ? "" : c.variant, culture: s.culture, born: state.year, settlement: s.id,
            faction: s.faction, traits, father: father ? father.id : -1, mother: mother ? mother.id : -1,
          });
          c.children.push(child.id);
          if (partner) partner.children.push(child.id);
        }
      }
    }
    if (a >= sp.maturity && (state.year + c.id) % 15 === 0 && !["ruler", "rider"].includes(c.role)) {
      c.role = pickRole(rng, c.traits);
    }
  }
  if (state.ext.livingDirty) {
    state.living = state.living.filter((id) => state.characters[id].died < 0);
    state.ext.livingDirty = false;
  }
  // New families rise from the common people when the notable class is thin (§8.1).
  if (want < 0.75) {
    const towns = state.settlements.filter((x) => x.alive);
    const raises = Math.min(4, Math.ceil((0.75 - want) * 6));
    for (let k = 0; k < raises && towns.length; k++) {
      if (!rng.chance(0.5)) continue;
      const t = rng.weighted(towns, towns.map((x) => Math.sqrt(x.pops.reduce((a, g) => a + g.count, 0))));
      const c = raiseCommoner(state, rng, t, "", 16);
      c.born = state.year - rng.int(16, 30);
    }
  }
}

/** Make sure every faction has a living ruler; handle succession and new dynasties. */
export function successions(state: SimState, rng: Rng): void {
  for (const f of state.factions) {
    if (!f.alive) continue;
    const ruler = state.characters[f.ruler];
    if (ruler && ruler.died < 0 && ruler.faction === f.id) continue;
    const adults = (c: Character) => c.died < 0 && c.faction === f.id && age(state, c) >= SPECIES[c.species].maturity;
    let heir: Character | undefined;
    if (ruler) heir = ruler.children.map((id) => state.characters[id]).filter(adults).sort((a, b) => a.born - b.born)[0];
    if (!heir) {
      const cands = state.living.map((id) => state.characters[id]).filter((c) => adults(c));
      const house = cands.filter((c) => c.house === f.rulingHouse);
      const pool = house.length ? house : cands;
      heir = pool.sort((a, b) => b.traits[T.LEADERSHIP] + b.traits[T.AMBITION] - (a.traits[T.LEADERSHIP] + a.traits[T.AMBITION]))[0];
    }
    if (!heir) {
      const cap = state.settlements[f.capital];
      if (!cap?.alive) continue;
      heir = raiseCommoner(state, rng, cap, "ruler", 25);
    }
    const prev = ruler;
    heir.role = "ruler";
    f.ruler = heir.id;
    if (heir.house !== f.rulingHouse) {
      const old = state.houses[f.rulingHouse];
      f.rulingHouse = heir.house;
      f.dynasties.push({ house: heir.house, from: state.year });
      const crisis = (state.ext.crisis as Record<number, number>) ?? (state.ext.crisis = {});
      if (old) crisis[f.id] = state.year; // a new dynasty: a time of doubtful loyalty (§11.1)
      emit(state, {
        type: "new_dynasty",
        imp: 3,
        text: `${heir.name} of House ${state.houses[heir.house].name} took the rule of ${f.name}${old ? `, ending the line of House ${old.name}` : ""}.`,
        tile: state.settlements[f.capital]?.tile ?? -1,
        chars: [heir.id],
        houses: [heir.house],
        factions: [f.id],
      });
    } else if (prev) {
      emit(state, {
        type: "succession",
        imp: 2,
        text: `${prev.name} of ${f.name} died; ${heir.name} succeeded.`,
        tile: state.settlements[f.capital]?.tile ?? -1,
        chars: [heir.id, prev.id],
        factions: [f.id],
      });
    }
    if (prev) contest(state, rng, f, heir, adults);
  }
}

// ---- the succession crisis as a Decisive Moment (§34.3) -------------------------------------------------
const claim = (c: Character) => c.traits[T.LEADERSHIP] + c.traits[T.AMBITION] + c.traits[T.CUNNING] * 0.5;
/** An ambitious rival may contest a new ruler's throne; who keeps it waits for the turn of the year. */
function contest(state: SimState, rng: Rng, f: Faction, heir: Character, adults: (c: Character) => boolean): void {
  const rivals = state.living.map((id) => state.characters[id])
    .filter((c) => c.id !== heir.id && adults(c) && c.traits[T.AMBITION] > 0.72 && claim(c) > claim(heir) + 0.15);
  if (!rivals.length || !rng.chance(0.45)) return;
  const rival = rivals.sort((a, b) => claim(b) - claim(a))[0];
  // a trial by combat settles some claims (§35.8)
  if (heir.traits[T.COURAGE] > 0.55 && rival.traits[T.COURAGE] > 0.55 && rng.chance(0.3)) {
    const capS = state.settlements[f.capital];
    openDuel(state, { kind: "character", id: heir.id }, { kind: "character", id: rival.id }, "throne", {
      place: capS?.name ?? f.name, tile: capS?.tile ?? -1, faction: f.id, stakes: `The throne of ${f.name}; the loser dies.`,
    });
    return;
  }
  const kin = rival.house === heir.house;
  const p = Math.max(0.1, Math.min(0.7, 0.2 + (claim(rival) - claim(heir)) * 0.4 + (age(state, heir) < SPECIES[heir.species].maturity + 4 ? 0.1 : 0)));
  const cap = state.settlements[f.capital];
  const house = (c: Character) => state.houses[c.house]?.name;
  openMoment(state, {
    kind: "succession", imp: f.pop > 50000 || state.year - f.founded > 300 ? 4 : 3, tile: cap?.tile ?? -1, place: cap?.name ?? f.name,
    title: kin ? `${heir.name} and ${rival.name}: one throne` : `${rival.name} reaches for the throne of ${f.name}`,
    stakes: `The rule of ${f.name}${!kin && house(rival) ? `; if ${rival.name} wins, House ${house(rival)} takes it` : ""}.`,
    sides: [heir.name, rival.name],
    refs: { chars: [heir.id, rival.id], factions: [f.id], houses: [...new Set([heir.house, rival.house])].filter((h) => h >= 0), settlements: cap ? [cap.id] : [] },
    outcomes: [{ id: "heir", p: 1 - p, side: 0 }, { id: "usurper", p, side: 1 }],
    data: { faction: f.id, heir: heir.id, rival: rival.id },
  });
}

onMoment("succession", {
  valid: (state, m) => {
    const f = state.factions[m.data.faction as number];
    const heir = state.characters[m.data.heir as number], rival = state.characters[m.data.rival as number];
    return !!f?.alive && f.ruler === heir?.id && heir.died < 0 && rival?.died < 0 && rival.faction === f.id;
  },
  resolve: (state, rng, m, outcome) => {
    const f = state.factions[m.data.faction as number];
    const heir = state.characters[m.data.heir as number], rival = state.characters[m.data.rival as number];
    const tile = state.settlements[f.capital]?.tile ?? -1;
    if (outcome === "heir") {
      const killed = rng.chance(0.4);
      if (killed) killCharacter(state, rival, `executed for reaching for the throne of ${f.name}`);
      momentEmit(state, m, { type: "succession_crisis", imp: 3, tile, chars: [heir.id, rival.id], factions: [f.id],
        text: killed ? `${rival.name} rose against ${heir.name} for the throne of ${f.name}, and lost; ${rival.name} was put to death.`
          : `${rival.name} contested ${heir.name}'s claim to ${f.name}, but the lords held to ${heir.name}, and ${rival.name} bent the knee.` });
      return;
    }
    const fate = rng.chance(0.5);
    if (fate) killCharacter(state, heir, `killed by ${rival.name}, who took the throne`);
    else heir.role = "";
    rival.role = "ruler";
    f.ruler = rival.id;
    let dyn = "";
    if (rival.house !== f.rulingHouse && rival.house >= 0) {
      f.rulingHouse = rival.house;
      f.dynasties.push({ house: rival.house, from: state.year });
      ((state.ext.crisis as Record<number, number>) ??= {})[f.id] = state.year;
      dyn = ` House ${state.houses[rival.house].name} ruled now.`;
    }
    momentEmit(state, m, { type: "usurpation", imp: 4, tile, chars: [rival.id, heir.id], factions: [f.id], houses: rival.house >= 0 ? [rival.house] : [],
      text: `${rival.name} seized the throne of ${f.name} from ${heir.name}${fate ? `, who was killed` : `, who fled into exile`}.${dyn}` });
  },
});
