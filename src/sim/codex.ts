// The Codex (§33.5): sortable, searchable lists of everything in the world, and a realm's tech tree.
// Pure views of the sim state, built in the worker on request. No DOM.
import { DOMAIN_BY_ID, STAGE_NAMES, STYLE_BY_ID, TIER_NAMES, heavensOf } from "./systems/pantheons";
import { ELEMENT_BY_ID, learnedOf } from "./systems/magic";
import { climateOf } from "./systems/climate";
import { SPECIES, TECHS, VARIANTS } from "./content";
import { CF, type SimState, type StatsSample } from "./state";
import { DRAGON_SPECIES, dragonLabel } from "./systems/dragons";
import { maxEra, settlementPop } from "./util";
import { charRow, type PortraitSeed, type Ref } from "./view";
import { ruinsOf } from "./systems/ruins";
import { projectsOf, WORK_BY_ID } from "./systems/works";
import { ARCH_BY_ID, creaturesOf } from "./systems/creatures";

export type CodexTab = "works" | "ruins" | "realms" | "settlements" | "peoples" | "cultures" | "faiths" | "houses" | "characters" | "dragons" | "volcanoes" | "knowledge" | "magic" | "schools" | "gods" | "pantheons" | "myths" | "creatures" | "bestiaries";
export type CodexSort = "size" | "year" | "name";

export interface CodexQuery {
  tab: CodexTab;
  q: string;
  /** "alive" | "dead" | "all" */
  show: "alive" | "dead" | "all";
  sort: CodexSort;
  /** characters only: "all" | "rulers" | "riders" | "gifted" | "founders" */
  filter?: string;
  limit?: number;
}

export interface CodexRow {
  kind: Ref["kind"] | "tech" | "species";
  id: number;
  name: string;
  sub: string;
  alive: boolean;
  /** main number shown on the right (population, members, kills…) */
  n: number;
  nLabel: string;
  year: number;
  color?: number;
  /** a coat of arms to draw: seed and people */
  arms?: { seed: number; species: string; color?: number; rider: boolean };
  portrait?: PortraitSeed;
}

export interface CodexResult {
  tab: CodexTab;
  rows: CodexRow[];
  total: number;
}

const hexOf = (s: string) => parseInt(s.replace("#", ""), 16);

export function codexList(state: SimState, query: CodexQuery): CodexResult {
  const rows = buildRows(state, query);
  const q = query.q.trim().toLowerCase();
  let out = rows.filter((r) => (query.show === "all" || (query.show === "alive") === r.alive) && (!q || r.name.toLowerCase().includes(q) || r.sub.toLowerCase().includes(q)));
  const total = out.length;
  if (query.sort === "name") out.sort((a, b) => a.name.localeCompare(b.name));
  else if (query.sort === "year") out.sort((a, b) => a.year - b.year);
  else out.sort((a, b) => b.n - a.n);
  out = out.slice(0, query.limit ?? 250);
  // portraits only for the rows that are sent (they cost a little)
  return { tab: query.tab, rows: out, total };
}

function buildRows(state: SimState, query: CodexQuery): CodexRow[] {
  const y = state.year;
  switch (query.tab) {
    case "realms":
      return state.factions.map((f) => {
        const ruler = state.characters[f.ruler];
        const towns = state.settlements.filter((s) => s.alive && s.faction === f.id).length;
        return {
          kind: "faction", id: f.id, name: f.name, alive: f.alive, n: f.alive ? Math.round(f.pop) : 0, nLabel: f.alive ? "people" : "",
          sub: f.alive ? `${SPECIES[f.species]?.name ?? f.species} · ${f.government.toLowerCase()} · ${towns} town${towns === 1 ? "" : "s"} · era ${maxEra(f)}${ruler && ruler.died < 0 ? ` · ${ruler.name}` : ""}` : `Y${f.founded}–${f.fell}`,
          year: f.founded, color: f.color, arms: { seed: f.id + 100000, species: f.species, color: f.color, rider: false },
        };
      });
    case "settlements":
      return state.settlements.map((s) => {
        const f = state.factions[s.faction];
        const pop = s.alive ? settlementPop(s) : 0;
        return {
          kind: "settlement", id: s.id, name: s.name, alive: s.alive, n: Math.round(pop), nLabel: s.alive ? "people" : "",
          sub: s.alive ? `${f?.capital === s.id ? "capital of " : ""}${f?.name ?? "free"}${s.burned ? ` · burned ×${s.burned}` : ""}` : `fell Y${s.fell}${s.fellCause ? `, ${s.fellCause}` : ""}`,
          year: s.founded, color: f?.color,
        };
      });
    case "works":
      return projectsOf(state).map((p) => {
        const s = state.settlements[p.settlement];
        const w = WORK_BY_ID[p.work];
        const name = (w?.name ?? p.work).replace(/^the /, "");
        return {
          kind: "settlement", id: p.settlement, name: `${name[0].toUpperCase()}${name.slice(1)} of ${s?.name ?? "?"}`, alive: p.status === "done" || p.status === "building",
          n: Math.round(Math.min(1, p.progress) * 100), nLabel: "% built", year: p.started, color: state.factions[s?.faction ?? -1]?.color ?? 0xe8c26a,
          sub: p.status === "done" ? `stands since Y${p.ended}` : p.status === "building" ? `building since Y${p.started}` : p.status === "ruined" ? `fell with the town, Y${p.ended}` : `abandoned Y${p.ended}`,
        };
      });
    case "schools": {
      // every town that keeps a Codex of magic or trains learned mages (§21.4)
      const learned = learnedOf(state);
      const out: CodexRow[] = [];
      for (const s of state.settlements) {
        const codices = s.records.filter((r) => r.kind === "CODEX" && ELEMENT_BY_ID[r.subject]);
        const l = Object.entries(learned[s.id] ?? {}).filter(([, n]) => (n ?? 0) >= 1);
        if (!codices.length && !l.length) continue;
        const n = Math.round(l.reduce((a, [, x]) => a + (x ?? 0), 0));
        const first = codices[0] ? ELEMENT_BY_ID[codices[0].subject] : ELEMENT_BY_ID[l[0][0]];
        out.push({
          kind: "settlement", id: s.id, name: s.name, alive: s.alive, n, nLabel: "learned mages", year: (state.ext.schools as Record<string, number> | undefined)?.[`${s.id}:${first.id}`] ?? s.founded, color: parseInt(first.color.slice(1), 16),
          sub: `${codices.length ? `Codex of ${codices.map((r) => `${ELEMENT_BY_ID[r.subject].name}${r.integrity < 0.3 ? " (crumbling)" : ""}`).join(", ")}` : "no Codex"}${l.length ? ` · teaches ${l.map(([el]) => ELEMENT_BY_ID[el].name).join(", ")}` : ""}${s.buildings.includes("gw_academy") ? " · Academy" : ""}${s.alive ? "" : " · in ruins"}`,
        });
      }
      return out;
    }
    case "ruins":
      return ruinsOf(state).map((r) => ({
        kind: "settlement", id: r.settlement, name: `Ruins of ${r.name ?? state.settlements[r.settlement]?.name ?? "?"}`, alive: !r.found,
        n: Math.round(r.buried * 100), nLabel: "% buried", year: r.year, color: 0x9a948c,
        sub: `fell Y${r.year} (${r.cause})${r.found ? ` · dug Y${r.dugYear}${r.dugBy !== undefined ? ` by ${state.settlements[r.dugBy]?.name}` : ""}` : " · unexcavated"}`,
      }));
    case "peoples": {
      // one row per people and per variant, counted from every town
      const counts = new Map<string, number>();
      for (const s of state.settlements) {
        if (!s.alive) continue;
        for (const g of s.pops) {
          counts.set(g.species, (counts.get(g.species) ?? 0) + g.count);
          if (g.variant) counts.set(`${g.species}/${g.variant}`, (counts.get(`${g.species}/${g.variant}`) ?? 0) + g.count);
        }
      }
      const out: CodexRow[] = [];
      let i = 0;
      for (const sp of Object.values(SPECIES)) {
        const n = counts.get(sp.id) ?? 0;
        const first = (state.ext.firstYears as Record<string, number> | undefined)?.[`species_${sp.id}`];
        const extinct = (state.ext.firstYears as Record<string, number> | undefined)?.[`extinct_${sp.id}`];
        if (!n && first === undefined && extinct === undefined) { i++; continue; }
        out.push({ kind: "species", id: i++, name: sp.plural, sub: n ? `${Object.values(VARIANTS).filter((v) => v.species === sp.id && counts.get(`${sp.id}/${v.id}`)).map((v) => v.name).join(", ") || sp.name}` : extinct !== undefined ? `extinct since Y${extinct}` : "none living", alive: n > 0, n, nLabel: "living", year: first ?? 0, color: hexOf(sp.color) });
      }
      return out;
    }
    case "cultures":
      return state.cultures.map((c) => {
        let n = 0;
        for (const s of state.settlements) if (s.alive) for (const g of s.pops) if (g.culture === c.id) n += g.count;
        const parent = state.cultures[c.parent];
        return {
          kind: "culture", id: c.id, name: c.name, alive: n > 0, n, nLabel: n ? "people" : "",
          sub: `${SPECIES[c.species]?.name ?? c.species}${c.archetype ? ` · ${c.archetype.toLowerCase()}` : ""}${parent && parent.id !== c.id ? ` · from ${parent.name}` : ""}`,
          year: c.founded, color: hexOf(SPECIES[c.species]?.color ?? "#cccccc"),
        };
      });
    case "faiths":
      return state.faiths.map((f) => ({
        kind: "faith", id: f.id, name: f.name, alive: f.alive, n: f.alive ? f.followers : 0, nLabel: f.alive ? "faithful" : "",
        sub: f.alive ? `${f.realms} realm${f.realms === 1 ? "" : "s"}${f.parent >= 0 ? ` · from ${state.faiths[f.parent]?.name}` : ""} · dragons: ${f.dragonStance.toLowerCase()}` : `Y${f.founded}–${f.died}`,
        year: f.founded, color: f.color,
      }));
    case "creatures":
      return creaturesOf(state).list.map((c) => {
        const a = ARCH_BY_ID[c.arch];
        return {
          kind: "creature", id: c.id, name: c.name.replace(/^the /, "The "), alive: c.died < 0, n: c.kills, nLabel: "killed",
          sub: `${a?.name ?? c.arch}${c.legendary ? " · legendary" : ""} · ${c.origin === "god" ? "set by a god" : "born of the land"}${state.settlements[c.home] ? ` · near ${state.settlements[c.home].name}` : ""}${c.died >= 0 ? ` · d. Y${c.died}, ${c.deathCause}` : ""}`,
          year: c.born, color: c.legendary ? 0xe8c264 : 0x9a8f80,
        };
      });
    case "bestiaries": {
      // every culture and faith keeps a bestiary (§35.4): open one to read it
      const rows: CodexRow[] = [];
      for (const c of state.cultures) rows.push({ kind: "culture", id: c.id, name: `${c.name} bestiary`, alive: true, n: 0, nLabel: "", sub: `${SPECIES[c.species]?.name ?? c.species} · creatures, legends and beasts`, year: c.founded, color: hexOf(SPECIES[c.species]?.color ?? "#cccccc") });
      for (const f of state.faiths) rows.push({ kind: "faith", id: f.id, name: `${f.name.replace(/^the /, "").replace(/^./, (x) => x.toUpperCase())} bestiary`, alive: f.alive, n: 0, nLabel: "", sub: "a faith's creatures, legends and beasts", year: f.founded, color: f.color });
      return rows;
    }
    case "houses":
      return state.houses.map((h) => {
        const seat = state.settlements[h.seat];
        return {
          kind: "house", id: h.id, name: `House ${h.name}`, alive: h.extinct < 0, n: h.extinct < 0 ? h.living : h.members.length, nLabel: h.extinct < 0 ? "living" : "ever",
          sub: `${SPECIES[h.species]?.name ?? h.species}${h.isBloodline ? " · rider line" : ""}${seat ? ` · ${seat.name}` : ""}${h.extinct >= 0 ? ` · ended Y${h.extinct}` : ""}`,
          year: h.founded, arms: { seed: h.id, species: h.species, rider: h.isBloodline },
        };
      });
    case "characters":
    case "magic": {
      const f = query.tab === "magic" ? "gifted" : query.filter ?? "all";
      const want = (flags: number, role: string) =>
        f === "all" ? true : f === "rulers" ? role === "ruler" : f === "riders" ? !!(flags & CF.RIDER) : f === "gifted" ? !!(flags & (CF.GIFTED | CF.LEARNED_MAGE | CF.HIDDEN_GIFT)) : f === "founders" ? !!(flags & CF.FOUNDER) : true;
      const out: CodexRow[] = [];
      const q = query.q.trim().toLowerCase();
      const pool = query.show === "alive" ? state.living.map((i) => state.characters[i]) : state.characters;
      for (const c of pool) {
        if (!c || !want(c.flags, c.role)) continue;
        if (query.show === "dead" && c.died < 0) continue;
        if (q && !c.name.toLowerCase().includes(q) && !(state.houses[c.house]?.name.toLowerCase().includes(q))) continue;
        const renown = c.deeds.length * 3 + (c.role === "ruler" ? 10 : 0) + (c.flags & CF.RIDER ? 8 : 0) + c.children.length;
        const r = charRow(state, c);
        const el = f === "gifted" ? ELEMENT_BY_ID[c.element] : undefined;
        out.push({ kind: "character", id: c.id, name: r.label, sub: el ? `${el.name} · rank ${c.magicRank} · ${c.flags & CF.LEARNED_MAGE ? "learned" : "gifted"} · ${r.sub}` : r.sub, alive: c.died < 0,
          n: el ? c.magicRank : renown, nLabel: el ? "rank" : "renown", year: c.born, color: el ? parseInt(el.color.slice(1), 16) : undefined });
      }
      // portraits for the best few only, filled in after sorting by codexList's caller
      return out;
    }
    case "dragons":
      return state.dragons.map((d) => ({
        kind: "dragon", id: d.id, name: dragonLabel(state, d), alive: d.died < 0, n: d.kills, nLabel: "kills",
        sub: `${DRAGON_SPECIES[d.species].name}${d.rider >= 0 ? ` · ridden by ${state.characters[d.rider]?.name ?? "?"}` : ""}${d.died >= 0 ? ` · d. Y${d.died}${d.deathCause ? `, ${d.deathCause}` : ""}` : ` · ${y - d.born} yrs`}`,
        year: d.born, color: hexOf(DRAGON_SPECIES[d.species].color),
      }));
    case "volcanoes":
      return state.world.volcanoes.map((v) => ({
        kind: "volcano", id: v.id, name: v.name, alive: v.state !== "EXTINCT", n: v.residents.length, nLabel: "dragons",
        sub: `${v.state.toLowerCase()} · ${v.climate.toLowerCase()}${v.isIsland ? " · island" : ""} · size ${v.sizeTier}`, year: 0,
      }));
    case "gods": {
      const H = heavensOf(state);
      return H.gods.map((g) => {
        const p = H.pantheons[g.pantheon];
        return {
          kind: "god", id: g.id, name: `${g.name}, ${g.epithet}`, alive: g.faded < 0, n: g.belief, nLabel: "belief", year: g.born,
          sub: `${TIER_NAMES[g.tier]} of ${g.domains.map((d) => DOMAIN_BY_ID[d]?.name.toLowerCase()).join(", ")} · ${p?.name ?? ""}${g.demoted ? ` · ${g.demoted}` : ""} · ${g.stance.toLowerCase()}`,
          color: hexOf(DOMAIN_BY_ID[g.domains[0]]?.color ?? "#cccccc"),
        };
      });
    }
    case "pantheons": {
      const H = heavensOf(state);
      return H.pantheons.map((p) => ({
        kind: "god", id: p.head >= 0 ? p.head : H.gods.findIndex((g) => g.pantheon === p.id), name: p.name, alive: p.faded < 0, n: p.worshippers, nLabel: "worshippers", year: p.born,
        sub: `${STYLE_BY_ID[p.style]?.name ?? STAGE_NAMES[p.stage]}${p.reform ? ` · ${p.reform.toLowerCase()}` : ""} · ${H.gods.filter((g) => g.pantheon === p.id && g.faded < 0).length} gods${p.head >= 0 ? ` · ruled by ${H.gods[p.head].name}` : ""}`,
      }));
    }
    case "myths": {
      const H = heavensOf(state);
      return H.myths.map((m) => ({
        kind: "god", id: m.god, name: m.title, alive: true, n: m.year - m.sourceYear, nLabel: "years after", year: m.year,
        sub: `of ${H.gods[m.god]?.name ?? "?"} · from what happened in Y${m.sourceYear} · told by ${H.pantheons[m.pantheon]?.name ?? ""}`,
      }));
    }
    case "knowledge": {
      // every art: how many living realms practise it, how many lost it, and when it was first known
      const fy = (state.ext.techFirst ?? {}) as Record<string, number>;
      return TECHS.map((t) => {
        let knowN = 0, lostN = 0;
        for (const f of state.factions) {
          if (!f.alive) continue;
          if (f.tech.known[t.index]) knowN++;
          else if (f.tech.everKnown[t.index]) lostN++;
        }
        const first = fy[t.id] ?? (t.index >= 0 && state.factions.some((f) => f.tech.everKnown[t.index]) ? 0 : undefined);
        return {
          kind: "tech", id: t.index, name: t.name, alive: knowN > 0, n: knowN, nLabel: "realms",
          sub: `era ${t.era} · ${t.line.toLowerCase()}${lostN ? ` · lost by ${lostN}` : ""}${first ? ` · first Y${first}` : first === 0 ? " · known from the start" : knowN ? "" : " · unknown"}`,
          year: first ?? 99999,
        };
      });
    }
  }
}

/** Fill portraits for character rows that will be shown. */
export function withPortraits(state: SimState, res: CodexResult): CodexResult {
  for (const r of res.rows) if (r.kind === "character") r.portrait = charRow(state, state.characters[r.id]).portrait;
  return res;
}

export interface TechNode { id: string; name: string; era: number; line: string; state: "known" | "lost" | "research" | "open" | "locked"; progress: number; prereqs: string[] }
export interface TechTree { faction: number; name: string; color: number; nodes: TechNode[]; target: string }

/** A realm's tech tree, by era (§33.5, §33.4). */
export function techTree(state: SimState, factionId: number): TechTree | null {
  const f = state.factions[factionId];
  if (!f) return null;
  const nodes: TechNode[] = TECHS.map((t) => {
    const known = !!f.tech.known[t.index];
    const lost = !known && !!f.tech.everKnown[t.index];
    const open = t.prereqIdx.every((p) => f.tech.known[p]);
    const prog = f.tech.progress[t.index] ?? 0;
    return {
      id: t.id, name: t.name, era: t.era, line: t.line, prereqs: t.prereqs, progress: t.cost ? Math.min(1, prog / t.cost) : 0,
      state: known ? "known" : lost ? "lost" : f.tech.target === t.index ? "research" : open ? "open" : "locked",
    };
  });
  return { faction: f.id, name: f.name, color: f.color, nodes, target: f.tech.target >= 0 ? TECHS[f.tech.target].id : "" };
}

/** World overview: population by people over time (from the stats samples) and the present totals. */
export interface WorldOverview {
  year: number;
  samples: StatsSample[];
  firsts: { key: string; year: number }[];
  /** §23: the temperature curve and what the sea has done */
  climate: { anom: number; sea: number; age: string; history: [number, number][]; flooded: number; bridges: number };
}
export function worldOverview(state: SimState): WorldOverview {
  // thin the history to at most 200 points
  const s = state.stats;
  const step = Math.max(1, Math.ceil(s.length / 200));
  const samples = s.filter((_, i) => i % step === 0 || i === s.length - 1);
  const fy = (state.ext.firstYears ?? {}) as Record<string, number>;
  const firsts = Object.entries(fy).map(([key, year]) => ({ key, year })).sort((a, b) => a.year - b.year);
  const c = climateOf(state);
  return { year: state.year, samples, firsts, climate: { anom: c.anom, sea: c.sea, age: c.age, history: c.history, flooded: Object.keys(c.flooded).length, bridges: c.bridges.length } };
}
