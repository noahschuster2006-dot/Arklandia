// The Legends page (§30, A6): the run's top stories, picked from the Chronicle after the fact. Each story is a chain
// of linked entries about one subject (a person, a House, a dragon, a realm, a town or a war), scored by how much
// mattered in it: importance, the dead, how long it ran, firsts and reversals. Read-only: it never changes the world.
// The same pass gives the wiki export (A6) its pages.
import type { ChronicleEntry, SimState } from "./state";
import { CF } from "./state";
import { SPECIES } from "./content";
import { DRAGON_SPECIES } from "./systems/dragons";
import { wars, type War } from "./systems/politics";
import { portraitSeed, type PortraitSeed } from "./view";
import { dragonDesign } from "./looks";
import type { Design } from "./design";

export type LegendKind = "character" | "house" | "dragon" | "faction" | "settlement" | "war";
export interface Legend {
  kind: LegendKind;
  id: number;
  title: string;
  /** a line under the title: who or what, and when */
  sub: string;
  /** the tale, a few sentences from its greatest moments, in order */
  story: string[];
  from: number;
  to: number;
  score: number;
  /** the year of its greatest moment, for the map snapshot and "jump to this year" */
  peak: number;
  tile: number;
  /** realms in the tale, most involved first (the snapshot tints these) */
  factions: number[];
  /** the people named in it, most involved first */
  people: { id: number; name: string }[];
  deaths: number;
}

const W = [0, 0, 1, 4, 12, 30];
/** entry types that turn a story around: falls, usurpations, deaths of the great, extinctions, firsts */
const REVERSAL = /usurp|fell|fall|sack|extinct|massacre|civil_war|rebel|lost|burn|weaponiz|schism|dark|exile|betray|crisis/;
const FIRST = /first|discover|found|hatch|invent|rediscover/;

interface Acc {
  score: number;
  entries: ChronicleEntry[];
  pts: [number, string][];
}
const key = (k: LegendKind, id: number) => `${k}:${id}`;

/** Score every subject the Chronicle names, in one pass. */
function gather(state: SimState): Map<string, Acc> {
  const acc = new Map<string, Acc>();
  const add = (k: LegendKind, id: number, e: ChronicleEntry, pts: number) => {
    const kk = key(k, id);
    let a = acc.get(kk);
    if (!a) acc.set(kk, (a = { score: 0, entries: [], pts: [] }));
    a.pts.push([pts, e.type]);
    a.entries.push(e);
  };
  for (const e of state.chronicle) {
    let pts = W[e.imp] ?? 0;
    if (!pts) continue;
    if (e.deaths) pts += Math.log10(e.deaths + 1) * 2;
    if (REVERSAL.test(e.type)) pts *= 1.4;
    if (FIRST.test(e.type)) pts *= 1.3;
    // the first two people named are the actors; the rest are bystanders
    e.chars?.slice(0, 2).forEach((c) => add("character", c, e, pts));
    e.houses?.slice(0, 2).forEach((h) => add("house", h, e, pts));
    e.dragons?.slice(0, 2).forEach((d) => add("dragon", d, e, pts));
    // realms and towns appear in a great many entries: count them a little less
    e.factions?.slice(0, 2).forEach((f) => add("faction", f, e, pts * 0.6));
    e.settlements?.slice(0, 1).forEach((s) => add("settlement", s, e, pts * 0.7));
    // a House takes part in the tales of its blood
    for (const c of e.chars?.slice(0, 2) ?? []) {
      const h = state.characters[c]?.house;
      if (h !== undefined && h >= 0 && !e.houses?.includes(h)) add("house", h, e, pts * 0.5);
    }
  }
  // a story is as great as its ten greatest moments, plus a little for how many there were: a realm that is named in
  // a thousand small entries should not outweigh a rider whose life was a handful of great ones
  for (const a of acc.values()) {
    // the same kind of moment over and over (a town burned by every flight) counts at most three times
    const per = new Map<string, number>();
    let score = 0, took = 0;
    for (const [p, t] of a.pts.sort((x, y) => y[0] - x[0])) {
      if (took >= 10) break;
      const n = per.get(t) ?? 0;
      if (n >= 3) continue;
      per.set(t, n + 1);
      score += p;
      took++;
    }
    a.score = score + Math.sqrt(a.pts.length) * 2;
    a.pts = [];
  }
  return acc;
}

function warEntries(state: SimState, w: War): ChronicleEntry[] {
  const end = w.end < 0 ? state.year : w.end;
  return state.chronicle.filter((e) => e.year >= w.start && e.year <= end && !!e.factions?.includes(w.a) && !!e.factions?.includes(w.b));
}

const yr = (y: number) => (y < 0 ? `${-y} before the Wreck` : `Y${y}`);
const span = (a: number, b: number) => (a === b ? yr(a) : `${yr(a)}–${b >= 0 ? yr(b) : "now"}`);

function describe(state: SimState, k: LegendKind, id: number, es: ChronicleEntry[]): Pick<Legend, "title" | "sub" | "from" | "to"> | null {
  void es;
  switch (k) {
    case "character": {
      const c = state.characters[id];
      if (!c) return null;
      const d = state.dragons[c.dragon];
      const f = state.factions[c.faction];
      const h = state.houses[c.house];
      const what = c.flags & CF.RIDER && d ? `rider of ${d.name || "a dragon"}` : c.element ? `the ${c.element.toLowerCase()}-gifted` : c.role === "ruler" && f ? `ruler of ${f.name}` : c.role || (h ? `of House ${h.name}` : SPECIES[c.species]?.name ?? "");
      return { title: `${c.name}, ${what}`, sub: `${SPECIES[c.species]?.name ?? c.species}${h ? `, House ${h.name}` : ""} · ${span(c.born, c.died)}${c.died >= 0 && c.deathCause ? ` · ${c.deathCause}` : ""}`, from: c.born, to: c.died };
    }
    case "house": {
      const h = state.houses[id];
      if (!h) return null;
      return { title: h.extinct >= 0 ? `The rise and fall of House ${h.name}` : `House ${h.name}`, sub: `${h.members.length.toLocaleString("en-US")} members · ${span(h.founded, h.extinct)}${h.isBloodline ? " · a rider bloodline" : ""}${h.isFounding ? " · a founding House" : ""}`, from: h.founded, to: h.extinct };
    }
    case "dragon": {
      const d = state.dragons[id];
      if (!d) return null;
      const sp = DRAGON_SPECIES[d.species]?.name ?? "dragon";
      return { title: `${d.name || `A nameless ${sp}`}${d.epithet ? `, ${d.epithet}` : ""}`, sub: `${sp}${d.legendary ? ", a legend" : ""} · ${d.kills.toLocaleString("en-US")} killed · ${span(d.born, d.died)}${d.died >= 0 && d.deathCause ? ` · ${d.deathCause}` : ""}`, from: d.born, to: d.died };
    }
    case "faction": {
      const f = state.factions[id];
      if (!f) return null;
      return { title: f.alive ? f.name : `The rise and fall of ${f.name}`, sub: `${SPECIES[f.species]?.name ?? f.species} realm · ${span(f.founded, f.alive ? -1 : f.fell)}`, from: f.founded, to: f.alive ? -1 : f.fell };
    }
    case "settlement": {
      const s = state.settlements[id];
      if (!s) return null;
      const names = [...new Set(s.nameHistory.map((n) => n.name).filter((n) => n !== s.name))];
      const old = names.length ? ` (once ${names.join(", ")})` : "";
      return { title: `The story of ${s.name}`, sub: `A town${old} · ${span(s.founded, s.alive ? -1 : s.fell)}${s.burned ? ` · burned ${s.burned} times` : ""}`, from: s.founded, to: s.alive ? -1 : s.fell };
    }
    case "war": {
      const w = wars(state)[id];
      if (!w) return null;
      const a = state.factions[w.a]?.name ?? "?", b = state.factions[w.b]?.name ?? "?";
      return { title: w.name, sub: `${a} against ${b}, for ${w.cause} · ${span(w.start, w.end)} · ${w.deaths.toLocaleString("en-US")} dead, ${w.taken.length} towns taken`, from: w.start, to: w.end };
    }
  }
}

function build(state: SimState, k: LegendKind, id: number, es: ChronicleEntry[], score: number): Legend | null {
  const d = describe(state, k, id, es);
  if (!d || !es.length) return null;
  // the tale: its greatest moments, kept in order
  // its greatest moments, no more than two of a kind, so a town's tale is not six burnings
  const per = new Map<string, number>();
  const top = [...es].sort((a, b) => b.imp - a.imp || (b.deaths ?? 0) - (a.deaths ?? 0) || a.year - b.year).filter((e) => {
    const n = per.get(e.type) ?? 0;
    per.set(e.type, n + 1);
    return n < 2;
  }).slice(0, 6);
  const peak = top[0];
  const story = top.sort((a, b) => a.year - b.year || a.id - b.id).map((e) => `${yr(e.year)}: ${e.text}`);
  const fCount = new Map<number, number>(), pCount = new Map<number, number>();
  let deaths = 0;
  for (const e of es) {
    deaths += e.deaths ?? 0;
    for (const f of e.factions ?? []) fCount.set(f, (fCount.get(f) ?? 0) + W[e.imp]);
    for (const c of e.chars ?? []) pCount.set(c, (pCount.get(c) ?? 0) + W[e.imp]);
  }
  if (k === "character") pCount.set(id, Infinity);
  const factions = [...fCount].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([f]) => f);
  if (k === "faction") factions.unshift(...(factions.includes(id) ? [] : [id]));
  const people = [...pCount].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => ({ id: c, name: state.characters[c]?.name ?? "?" }));
  return { kind: k, id, ...d, story, score: Math.round(score), peak: peak.year, tile: peak.tile, factions, people, deaths };
}

/** The run's top stories, most important first, with a spread of kinds so no single kind fills the page. */
export function legends(state: SimState, n = 50): Legend[] {
  const acc = gather(state);
  const cand: { k: LegendKind; id: number; score: number; es: ChronicleEntry[] }[] = [];
  for (const [kk, a] of acc) {
    const [k, id] = kk.split(":");
    // a story needs more than one moment, and a long one is worth more
    if (a.entries.length < 2) continue;
    const dur = a.entries[a.entries.length - 1].year - a.entries[0].year;
    cand.push({ k: k as LegendKind, id: Number(id), es: a.entries, score: a.score * (1 + Math.min(1, Math.sqrt(dur) / 40)) });
  }
  for (const w of wars(state)) {
    if (w.deaths < 500 && w.taken.length < 2) continue;
    const es = warEntries(state, w);
    if (es.length < 2) continue;
    const s = es.reduce((t, e) => t + (W[e.imp] ?? 0), 0) + Math.log10(w.deaths + 1) * 8 + w.taken.length * 3;
    cand.push({ k: "war", id: w.id, es, score: s });
  }
  cand.sort((a, b) => b.score - a.score);
  const cap: Record<LegendKind, number> = { character: 16, house: 9, dragon: 8, faction: 7, settlement: 5, war: 8 };
  const used: Record<LegendKind, number> = { character: 0, house: 0, dragon: 0, faction: 0, settlement: 0, war: 0 };
  const out: Legend[] = [];
  for (const c of cand) {
    if (out.length >= n) break;
    if (used[c.k] >= cap[c.k]) continue;
    const l = build(state, c.k, c.id, c.es, c.score);
    if (!l) continue;
    used[c.k]++;
    out.push(l);
  }
  // fill the page if the caps left room
  for (const c of cand) {
    if (out.length >= n) break;
    if (out.some((l) => l.kind === c.k && l.id === c.id)) continue;
    const l = build(state, c.k, c.id, c.es, c.score);
    if (l) out.push(l);
  }
  return out.sort((a, b) => b.score - a.score);
}

// ---- the wiki export (A6) ----------------------------------------------------------------------------------------
export type WikiKind = "person" | "house" | "dragon" | "realm" | "town" | "war" | "people" | "culture" | "faith";
export interface WikiLink { k: WikiKind; id: number; t: string }
export interface WikiPage {
  k: WikiKind;
  id: number;
  name: string;
  sub: string;
  facts: [string, string | WikiLink | WikiLink[]][];
  /** chronicle entry ids, in order */
  events: number[];
  /** for drawing: a portrait (person), arms (house, realm) or a dragon's species */
  portrait?: PortraitSeed;
  design?: Design;
  arms?: { seed: number; species: string; color?: number; rider: boolean };
}
export interface WikiData {
  title: string;
  year: number;
  seed: number;
  mode: string;
  legends: Legend[];
  pages: WikiPage[];
  entries: Record<number, { y: number; t: string; i: number; l: WikiLink[] }>;
}

/** Everything the wiki shows, as plain data: the UI draws the pictures and writes the HTML. */
export function wikiData(state: SimState, title: string): WikiData {
  const acc = gather(state);
  const sc = (k: LegendKind, id: number) => acc.get(key(k, id))?.score ?? 0;
  const ev = (k: LegendKind, id: number, lim = 40) => {
    const es = acc.get(key(k, id))?.entries ?? [];
    const keep = es.filter((e) => e.imp >= 3);
    return (keep.length >= 6 ? keep : es).slice(-lim).map((e) => e.id);
  };
  const top = <T,>(xs: T[], score: (x: T) => number, n: number) => xs.map((x) => [x, score(x)] as const).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(([x]) => x);
  const pages: WikiPage[] = [];
  const L = (k: WikiKind, id: number, t: string): WikiLink => ({ k, id, t });
  const ln = {
    person: (id: number) => { const c = state.characters[id]; return c ? L("person", id, c.name) : null; },
    house: (id: number) => { const h = state.houses[id]; return h ? L("house", id, `House ${h.name}`) : null; },
    realm: (id: number) => { const f = state.factions[id]; return f ? L("realm", id, f.name) : null; },
    town: (id: number) => { const s = state.settlements[id]; return s ? L("town", id, s.name) : null; },
    dragon: (id: number) => { const d = state.dragons[id]; return d ? L("dragon", id, d.name || "a nameless dragon") : null; },
    culture: (id: number) => { const c = state.cultures[id]; return c ? L("culture", id, c.name) : null; },
    faith: (id: number) => { const f = state.faiths[id]; return f ? L("faith", id, f.name) : null; },
  };
  type Fact = WikiPage["facts"][number];
  const fact = (label: string, v: string | WikiLink | WikiLink[] | null | undefined): Fact[] => (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length) ? [] : [[label, v]]);
  const links = (xs: (WikiLink | null)[]) => xs.filter((x): x is WikiLink => !!x);

  const people = top(state.characters, (c) => sc("character", c.id) + (c.flags & (CF.RIDER | CF.CHAMPION | CF.PROPHET) ? 20 : 0) + (c.element ? 15 : 0) + (c.role === "ruler" ? 8 : 0), 700);
  for (const c of people) {
    pages.push({
      k: "person", id: c.id, name: c.name,
      sub: `${SPECIES[c.species]?.name ?? c.species}${c.variant ? ` (${c.variant})` : ""} · ${span(c.born, c.died)}`,
      facts: [
        ...fact("House", ln.house(c.house)),
        ...fact("Role", c.role),
        ...fact("Realm", ln.realm(c.faction)),
        ...fact("Home", ln.town(c.settlement)),
        ...fact("Culture", ln.culture(c.culture)),
        ...fact("Father", ln.person(c.father)),
        ...fact("Mother", ln.person(c.mother)),
        ...fact("Spouse", ln.person(c.spouse)),
        ...fact("Children", links(c.children.slice(0, 12).map(ln.person))),
        ...fact("Dragon", ln.dragon(c.dragon)),
        ...fact("Gift", c.element ? `${c.element}${c.magicRank ? `, rank ${c.magicRank}` : ""}` : ""),
        ...fact("Titles", c.titles.join(", ")),
        ...fact("Died", c.died >= 0 ? `${yr(c.died)}${c.deathCause ? `, ${c.deathCause}` : ""}` : ""),
      ],
      events: ev("character", c.id),
      portrait: portraitSeed(state, c),
    });
  }
  for (const h of top(state.houses, (h) => sc("house", h.id) + (h.isFounding ? 30 : 0) + (h.isBloodline ? 20 : 0), 300)) {
    pages.push({
      k: "house", id: h.id, name: `House ${h.name}`,
      sub: `${SPECIES[h.species]?.name ?? h.species} · ${span(h.founded, h.extinct)} · ${h.members.length} members, ${h.living} living`,
      facts: [
        ...fact("Founder", ln.person(h.founder)),
        ...fact("Seat", ln.town(h.seat)),
        ...fact("Culture", ln.culture(h.culture)),
        ...fact("Branch of", h.parentHouse !== undefined && h.parentHouse >= 0 ? ln.house(h.parentHouse) : null),
        ...fact("Once named", h.oldNames?.join(", ")),
        ...fact("Known for", [h.isFounding ? "a founding House" : "", h.isBloodline ? "a rider bloodline" : ""].filter(Boolean).join(", ")),
        ...fact("Notable members", links(h.members.filter((m) => sc("character", m) > 10).slice(0, 16).map(ln.person))),
      ],
      events: ev("house", h.id),
      arms: { seed: h.id, species: h.species, rider: h.isBloodline },
    });
  }
  for (const d of top(state.dragons, (d) => sc("dragon", d.id) + (d.name ? 5 : 0) + d.kills / 50 + (d.legendary ? 30 : 0), 300)) {
    pages.push({
      k: "dragon", id: d.id, name: d.name || "A nameless dragon",
      sub: `${DRAGON_SPECIES[d.species]?.name ?? d.species}${d.epithet ? `, ${d.epithet}` : ""} · ${span(d.born, d.died)}`,
      facts: [
        ...fact("Kills", d.kills.toLocaleString("en-US")),
        ...fact("Raids", String(d.raids)),
        ...fact("Rider", ln.person(d.rider)),
        ...fact("Mother", ln.dragon(d.mother)),
        ...fact("Nature", d.personality),
        ...fact("Legend", d.legendary ? "yes" : ""),
        ...fact("Killed by", ln.realm(d.killedBy)),
        ...fact("Died", d.died >= 0 ? `${yr(d.died)}${d.deathCause ? `, ${d.deathCause}` : ""}` : ""),
      ],
      events: ev("dragon", d.id),
      design: dragonDesign(state, d),
    });
  }
  for (const f of top(state.factions, (f) => sc("faction", f.id) + f.pop / 20000 + 1, 300)) {
    pages.push({
      k: "realm", id: f.id, name: f.name,
      sub: `${SPECIES[f.species]?.name ?? f.species} realm · ${span(f.founded, f.alive ? -1 : f.fell)}${f.alive ? ` · ${Math.round(f.pop).toLocaleString("en-US")} people` : ""}`,
      facts: [
        ...fact("Capital", ln.town(f.capital)),
        ...fact("Government", f.government),
        ...fact("Ruler", f.alive ? ln.person(f.ruler) : null),
        ...fact("Dynasties", links(f.dynasties.slice(-10).map((d) => ln.house(d.house)))),
        ...fact("Broke away from", ln.realm(f.parent)),
        ...fact("Culture", ln.culture(f.culture)),
        ...fact("Faith", ln.faith(f.faith)),
        ...fact("Wars", links(f.wars.slice(-12).map((w) => { const x = wars(state)[w]; return x ? L("war", w, x.name) : null; }))),
      ],
      events: ev("faction", f.id),
      arms: { seed: f.id + 100000, species: f.species, color: f.color, rider: false },
    });
  }
  for (const s of top(state.settlements, (s) => sc("settlement", s.id) + s.peakPop / 5000 + 1, 400)) {
    pages.push({
      k: "town", id: s.id, name: s.name,
      sub: `${span(s.founded, s.alive ? -1 : s.fell)}${s.alive ? "" : s.fellCause ? ` · fell: ${s.fellCause}` : ""}`,
      facts: [
        ...fact("Realm", s.alive ? ln.realm(s.faction) : null),
        ...fact("Culture", ln.culture(s.culture)),
        ...fact("Once named", s.nameHistory.filter((n) => n.name !== s.name).map((n) => `${n.name} (to ${yr(n.year)})`).join(", ")),
        ...fact("Greatest size", Math.round(s.peakPop).toLocaleString("en-US")),
        ...fact("Founder", ln.person(s.founderChar)),
        ...fact("Burned by dragons", s.burned ? `${s.burned} times, ${s.dragonDeaths.toLocaleString("en-US")} dead` : ""),
        ...fact("Great buildings", s.buildings.join(", ")),
      ],
      events: ev("settlement", s.id),
    });
  }
  for (const w of [...wars(state)].sort((a, b) => b.deaths - a.deaths).slice(0, 250)) {
    pages.push({
      k: "war", id: w.id, name: w.name,
      sub: `${span(w.start, w.end)} · ${w.deaths.toLocaleString("en-US")} dead`,
      facts: [
        ...fact("Attacker", ln.realm(w.a)),
        ...fact("Defender", ln.realm(w.b)),
        ...fact("Kind", w.kind),
        ...fact("Cause", w.cause),
        ...fact("Towns taken", links(w.taken.slice(0, 20).map(ln.town))),
      ],
      events: warEntries(state, w).filter((e) => e.imp >= 3).slice(-30).map((e) => e.id),
    });
  }
  for (const c of state.cultures) {
    pages.push({
      k: "culture", id: c.id, name: c.name,
      sub: `${SPECIES[c.species]?.name ?? c.species} · since ${yr(c.founded)}`,
      facts: [
        ...fact("People", L("people", 0, SPECIES[c.species]?.name ?? c.species)),
        ...fact("Grew from", ln.culture(c.parent)),
        ...fact("Character", c.archetype),
        ...fact("Doctrine", c.doctrine),
        ...fact("Faith", ln.faith(c.faith)),
        ...fact("Sound changes", c.rules?.join("; ")),
        ...fact("Daughter cultures", links(state.cultures.filter((d) => d.parent === c.id).map((d) => ln.culture(d.id)))),
      ],
      events: [],
    });
  }
  for (const f of state.faiths) {
    pages.push({
      k: "faith", id: f.id, name: f.name,
      sub: `since ${yr(f.founded)}${f.alive ? ` · ${f.followers.toLocaleString("en-US")} faithful` : ` · gone ${yr(f.died)}`}`,
      facts: [
        ...fact("Born among", ln.culture(f.culture)),
        ...fact("Split from", ln.faith(f.parent)),
        ...fact("Over", f.cause),
        ...fact("Founder", ln.person(f.founder)),
        ...fact("Holy city", ln.town(f.holySite)),
        ...fact("Scripture", f.scripture),
        ...fact("On dragons", f.dragonStance.toLowerCase()),
        ...fact("On steering flights", f.flightStance.toLowerCase().replace("_", " ")),
        ...fact("Most faithful", f.peakFollowers.toLocaleString("en-US")),
      ],
      events: [],
    });
  }
  // the peoples: one page per species, its cultures and realms
  const species = [...new Set(state.cultures.map((c) => c.species))];
  species.forEach((sp, i) => {
    const def = SPECIES[sp];
    const pop = state.settlements.reduce((t, s) => t + (s.alive ? s.pops.filter((p) => p.species === sp).reduce((u, p) => u + p.count, 0) : 0), 0);
    pages.push({
      k: "people", id: i, name: def?.name ?? sp,
      sub: pop ? `${Math.round(pop).toLocaleString("en-US")} living` : "gone from the world",
      facts: [
        ...fact("Cultures", links(state.cultures.filter((c) => c.species === sp).map((c) => ln.culture(c.id)))),
        ...fact("Realms now", links(state.factions.filter((f) => f.alive && f.species === sp).sort((a, b) => b.pop - a.pop).slice(0, 20).map((f) => ln.realm(f.id)))),
      ],
      events: [],
    });
  });
  // fix the culture pages' links to their people
  for (const p of pages) for (const f of p.facts) if (p.k === "culture" && f[0] === "People") {
    const c = state.cultures[p.id];
    f[1] = L("people", species.indexOf(c.species), SPECIES[c.species]?.name ?? c.species);
  }
  // the entries the pages cite, with links to what they name (only to pages that exist)
  const exists = new Set(pages.map((p) => `${p.k}:${p.id}`));
  const lg = legends(state);
  const want = new Set<number>();
  for (const p of pages) for (const e of p.events) want.add(e);
  const entries: WikiData["entries"] = {};
  for (const e of state.chronicle) {
    if (!want.has(e.id)) continue;
    const l: WikiLink[] = [];
    const push = (k: WikiKind, x: WikiLink | null) => x && exists.has(`${k}:${x.id}`) && l.push(x);
    e.chars?.forEach((c) => push("person", ln.person(c)));
    e.houses?.forEach((h) => push("house", ln.house(h)));
    e.dragons?.forEach((d) => push("dragon", ln.dragon(d)));
    e.factions?.forEach((f) => push("realm", ln.realm(f)));
    e.settlements?.forEach((s) => push("town", ln.town(s)));
    entries[e.id] = { y: e.year, t: e.text, i: e.imp, l };
  }
  return { title, year: state.year, seed: state.setup.seed, mode: state.setup.startMode, legends: lg, pages, entries };
}
