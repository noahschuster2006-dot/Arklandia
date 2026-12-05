// Inspectors for settlements, characters, Houses and factions (§14.2, §2.5 Divine Ledger cards).
import type { ChronicleEntry } from "../sim/state";
import type { CharRow, CharacterInfo, DragonInfo, DragonRow, FactionInfo, HouseInfo, InspectInfo, Ref, SettlementInfo, VolcanoInfo } from "../sim/view";

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const row = (k: string, v: string) => `<div class="row"><span class="k">${k}</span><span class="v">${v}</span></div>`;
const num = (n: number) => Math.round(n).toLocaleString();
export const link = (r: Ref | null, text?: string) =>
  r ? `<a class="ref" data-ref="${r.kind}:${r.id}">${esc(text ?? r.label)}</a>` : "—";
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");

const SPECIES_NAMES: Record<string, string> = { HUMAN: "Humans", ELF: "Elves", DWARF: "Dwarves", ORC: "Orcs", GOBLIN: "Goblins" };

function charList(rows: CharRow[], empty = "None.") {
  if (!rows.length) return `<div class="note">${empty}</div>`;
  return `<ul class="people">${rows.map((r) => `<li>${link(r)}<span class="sub">${esc(r.sub)}</span></li>`).join("")}</ul>`;
}

export function eventList(events: ChronicleEntry[]) {
  if (!events.length) return `<div class="note">Nothing yet recorded.</div>`;
  return `<ul class="events">${events.map((e) => `<li class="imp${e.imp}"><span class="yr">Y${e.year}</span> ${esc(e.text)}</li>`).join("")}</ul>`;
}

function header(kicker: string, title: string, sub: string) {
  return `<button class="close" title="Close (Esc)">✕</button><div class="kicker">${kicker}</div><h2>${esc(title)}</h2><div class="sub">${sub}</div>`;
}

function settlement(i: SettlementInfo) {
  const status = i.alive
    ? `${i.capital ? "Capital of " : "A town of "}${link(i.faction)}`
    : `Fell in Y${i.fell}${i.fellCause ? ` (${esc(i.fellCause)})` : ""}`;
  const groups = i.groups.map((g) => `<span class="chip">${SPECIES_NAMES[g.species] ?? g.species}${g.variant ? ` · ${esc(g.variant)}` : ""} ${num(g.count)}</span>`).join("");
  const recs = i.records.length
    ? `<ul class="records">${i.records.map((r) => `<li class="${r.readable ? "" : "faded"}"><span>${esc(r.title)}</span><span class="medium">${esc(r.medium)} · ${Math.round(r.integrity * 100)}%</span></li>`).join("")}</ul>`
    : `<div class="note">No records are kept here.</div>`;
  return (
    header("Settlement", i.name, status) +
    row("Founded", `Year ${i.founded}`) +
    (i.oldNames.length ? row("Once called", esc(i.oldNames.join(", "))) : "") +
    row("Population", num(i.pop)) +
    row("Carrying capacity", num(i.K)) +
    row("Peak population", num(i.peakPop)) +
    row("Stores", `${i.food.toFixed(1)} years`) +
    (i.walls ? row("Walls", "▮".repeat(i.walls)) : "") +
    (i.burned ? row("Burned by dragons", `${i.burned}×`) : "") +
    (i.founder ? row("Founder", link(i.founder)) : "") +
    `<div class="chips" style="margin-top:6px">${groups}</div>` +
    (i.dragons.length ? `<h3>Ridden dragons</h3>${dragonList(i.dragons, "")}` : "") +
    (i.eggs ? row("Stolen eggs", String(i.eggs)) : "") +
    `<h3>Notable people</h3>${charList(i.notables, "No notable families live here.")}` +
    `<h3>Records</h3>${recs}` +
    `<h3>History</h3>${eventList(i.events)}`
  );
}

function character(i: CharacterInfo) {
  const alive = i.died < 0;
  const life = alive ? `${i.age} years old` : `Y${i.born}–Y${i.died}, ${esc(i.deathCause)}`;
  const flags = i.flagNames.map((f) => `<span class="chip flag">${esc(f)}</span>`).join("");
  const traits = i.traits
    .map((t) => `<div class="trait"><span>${t.name}</span><div class="bar"><span style="width:${Math.round(t.value * 100)}%"></span></div></div>`)
    .join("");
  return (
    header("Character", i.name, `${i.house ? link(i.house) : ""} · ${esc(i.species)} · ${life}`) +
    (flags ? `<div class="chips">${flags}</div>` : "") +
    row("Role", esc(i.role || "—")) +
    (i.titles.length ? row("Titles", esc(i.titles.join(", "))) : "") +
    row("Home", link(i.settlement)) +
    row("Realm", link(i.faction)) +
    row("Born", `Year ${i.born}`) +
    row("Father", link(i.father)) +
    row("Mother", link(i.mother)) +
    row("Spouse", i.spouse ? link(i.spouse) : i.spouseCommoner ? "a commoner" : "—") +
    (i.dragon ? row("Dragon", link(i.dragon)) : "") +
    (i.element ? row("Magic", esc(i.element)) : "") +
    `<h3>Traits</h3><div class="traits">${traits}</div>` +
    `<h3>Children</h3>${charList(i.children)}` +
    `<h3>Deeds</h3>${eventList(i.deeds)}`
  );
}

function house(i: HouseInfo) {
  const status = i.extinct >= 0 ? `Extinct since Y${i.extinct}` : `${i.living.length} living`;
  return (
    header(i.isFounding ? "Founding House" : "House", `House ${i.name}`, `${esc(i.species)} · ${status}`) +
    row("Founded", `Year ${i.founded}`) +
    (i.parent ? row("Branch of", link(i.parent)) : "") +
    row("Founder", link(i.founder)) +
    row("Seat", link(i.seat)) +
    row("Dead members", num(i.dead)) +
    (i.branches.length ? `<h3>Cadet branches</h3><div class="chips">${i.branches.map((b) => link(b)).join(" ")}</div>` : "") +
    `<h3>Living members</h3>${charList(i.living, "None. The line has ended.")}` +
    `<h3>History</h3>${eventList(i.events)}`
  );
}

function relWord(r: number) {
  return r < -0.6 ? "hatred" : r < -0.3 ? "hostile" : r < -0.1 ? "wary" : r < 0.15 ? "neutral" : r < 0.4 ? "friendly" : "allied in spirit";
}

function faction(i: FactionInfo) {
  const status = i.alive ? `${esc(i.government)} of ${SPECIES_NAMES[esc(i.species).toUpperCase()] ?? esc(i.species)}` : `Fell in Y${i.fell}`;
  const known = i.known.map((t) => `<span class="chip era${t.era}${t.failing ? " failing" : ""}" title="${t.failing ? "Failing: not enough hands or materials" : ""}">${esc(t.name)}</span>`).join("");
  const lost = i.lost.map((t) => `<span class="chip lost">${esc(t.name)}</span>`).join("");
  return (
    `<div class="faction-band" style="background:${hex(i.color)}"></div>` +
    header("Realm", i.name, status) +
    row("Founded", `Year ${i.founded}`) +
    row("Population", num(i.pop)) +
    row("Ruler", link(i.ruler)) +
    row("Ruling house", link(i.rulingHouse)) +
    row("Capital", link(i.capital)) +
    (i.parent ? row("Broke from", link(i.parent)) : "") +
    (i.pastWars ? row("Wars fought", String(i.pastWars)) : "") +
    (i.scale || i.bone ? row("Dragon scale / bone", `${i.scale} / ${i.bone}`) : "") +
    (i.researching ? row("Studying", `${esc(i.researching.name)} (${Math.round(i.researching.progress * 100)}%)`) : "") +
    `<h3>Known arts</h3><div class="chips">${known || '<span class="note">None.</span>'}</div>` +
    (lost ? `<h3>Lost arts</h3><div class="chips">${lost}</div>` : "") +
    `<h3>Settlements (${i.towns.length})</h3><ul class="people">${i.towns.map((t) => `<li>${link(t)}<span class="sub">${num(t.pop)}</span></li>`).join("")}</ul>` +
    (i.wars.length ? `<h3>At war</h3><ul class="people">${i.wars.map((w) => `<li><span>${esc(w.name)} — vs ${link(w.enemy)}</span><span class="sub">since Y${w.since}</span></li>`).join("")}</ul>` : "") +
    (i.neighbours.length ? `<h3>Neighbours</h3><ul class="people">${i.neighbours.map((n) => `<li>${link(n)}<span class="sub ${n.rel < -0.3 ? "bad" : ""}">${relWord(n.rel)}</span></li>`).join("")}</ul>` : "") +
    (i.dynasties.length ? `<h3>Dynasties</h3><ul class="people">${i.dynasties.map((d) => `<li>${link(d.house)}<span class="sub">from Y${d.from}</span></li>`).join("")}</ul>` : "")
  );
}

function dragonList(rows: DragonRow[], empty: string) {
  if (!rows.length) return `<div class="note">${empty}</div>`;
  return `<ul class="people">${rows.map((r) => `<li><span><span class="swatch" style="background:${r.color}"></span>${link(r)}</span><span class="sub">${esc(r.sub)}</span></li>`).join("")}</ul>`;
}

const STATE_NOTE: Record<string, string> = {
  ACTIVE: "Hot enough to hatch eggs.",
  DORMANT: "Cooling. Eggs will not hatch here, and dragons drift away.",
  EXTINCT: "Cold. No dragon can breed here unless it wakes.",
  ERUPTING: "Erupting!",
};

function volcano(i: VolcanoInfo, year: number) {
  const st = i.state.charAt(0) + i.state.slice(1).toLowerCase();
  const inYears = i.nextFlight - year;
  const cals = i.calendars.length
    ? `<ul class="people">${i.calendars.map((c) => `<li>${link(c)}<span class="sub">${c.age} yrs old · ${c.correct ? "right" : "<b class='bad'>wrong</b>"}</span></li>`).join("")}</ul>`
    : `<div class="note">No one has worked out when these dragons fly.</div>`;
  return (
    header("Volcano", i.name, `${st} · lair of the <span class="swatch" style="background:${i.color}"></span>${esc(i.species)}`) +
    row("Heat", `${Math.round(i.heat * 100)}%`) +
    `<div class="bar"><span style="width:${Math.round(i.heat * 100)}%;background:#ff7a2a"></span></div>` +
    row("Lair size", `${i.sizeTier} adult${i.sizeTier > 1 ? "s" : ""}`) +
    row("Burning Flight", `every ${i.period} years`) +
    row("Next flight", `Year ${i.nextFlight}${inYears >= 0 ? ` (in ${inYears})` : ""}`) +
    (i.ridge.length ? row("Flies with", i.ridge.map((r) => link(r)).join(", ")) : "") +
    `<div class="note">${STATE_NOTE[i.state] ?? ""}</div>` +
    `<h3>Dragons (${i.residents.length})</h3>${dragonList(i.residents, "The lair is empty.")}` +
    (i.eggs.length ? `<h3>Eggs</h3><div class="chips">${i.eggs.map((e) => `<span class="chip">laid Y${e.laid} · hatches ~Y${e.hatchAt}</span>`).join("")}</div>` : "") +
    `<h3>Calendars of this flight</h3>${cals}` +
    `<h3>History</h3>${eventList(i.events)}`
  );
}

function dragon(i: DragonInfo) {
  const alive = i.died < 0;
  const life = alive ? `${i.age} years old · ${i.stage}` : `Y${i.born}–Y${i.died}, ${esc(i.deathCause)}`;
  return (
    `<div class="faction-band" style="background:${i.color}"></div>` +
    header(i.legendary ? "Legendary dragon" : "Dragon", i.name, `${esc(i.species)} · ${esc(i.sex)} · ${life}`) +
    (i.personality ? row("Temper", esc(i.personality)) : "") +
    row("Breath", esc(i.element.toLowerCase())) +
    (i.rider ? row("Rider", link(i.rider)) : "") +
    (i.home ? row("Kept at", link(i.home)) : row("Lair", i.lair ? link(i.lair) : i.wandering ? "wandering" : "—")) +
    (i.mother ? row("Mother", link(i.mother)) : "") +
    row("Raids", i.raids.toLocaleString()) +
    row("People killed", i.kills.toLocaleString()) +
    (i.wounds ? row("Scars", "▮".repeat(Math.min(8, i.wounds))) : "") +
    (i.killedBy ? row("Slain by", link(i.killedBy)) : "") +
    (i.grudges.length ? `<h3>Remembers, and hates</h3><div class="chips">${i.grudges.map((g) => link(g)).join(" ")}</div>` : "") +
    `<h3>Deeds</h3>${eventList(i.events)}`
  );
}

export function renderEntity(el: HTMLElement, info: InspectInfo, back: boolean, year = 0): void {
  el.classList.remove("hidden");
  const body =
    info.kind === "settlement" ? settlement(info) :
    info.kind === "character" ? character(info) :
    info.kind === "house" ? house(info) :
    info.kind === "volcano" ? volcano(info, year) :
    info.kind === "dragon" ? dragon(info) : faction(info);
  const scroll = el.scrollTop;
  el.innerHTML = (back ? `<button class="back" title="Back">‹ Back</button>` : "") + body;
  el.scrollTop = scroll;
}
