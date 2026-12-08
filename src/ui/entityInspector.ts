// Inspectors for settlements, characters, Houses and factions (§14.2, §2.5 Divine Ledger cards).
import type { ChronicleEntry } from "../sim/state";
import { drawArmsThumb, drawPortrait } from "../render/portrait";
import { ARMOUR, cultureGear, lookLine, lookOf } from "../sim/lookCode";
import { drawDesign } from "../render/creature";
import type { Design } from "../sim/design";
import type { Bestiary, BestiaryEntry } from "../sim/bestiary";
import type { CreatureInfo, PortraitSeed, CharRow, CharacterInfo, CultureInfo, DeityInfo, DragonInfo, DragonRow, FactionInfo, FaithInfo, HouseInfo, InspectInfo, Ref, SettlementInfo, VolcanoInfo } from "../sim/view";
import { SPECIES } from "../sim/content";

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const row = (k: string, v: string) => `<div class="row"><span class="k">${k}</span><span class="v">${v}</span></div>`;
const num = (n: number) => Math.round(n).toLocaleString();
export const link = (r: Ref | null, text?: string) =>
  r ? `<a class="ref" data-ref="${r.kind}:${r.id}">${esc(text ?? r.label)}</a>` : "—";
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");

const SPECIES_NAMES: Record<string, string> = { HUMAN: "Humans", ELF: "Elves", DWARF: "Dwarves", ORC: "Orcs", GOBLIN: "Goblins", "HALF-ELF": "Half-Elves", "ORC-MAN": "Orc-Men" };
const TENSION = (t: number) => (t > 0.5 ? `<span class="bad">Seething</span>` : t > 0.35 ? `<span class="warn">Bitter</span>` : t > 0.15 ? "Uneasy" : "Calm");

// ---- canvases drawn after the HTML is in place (portraits, arms) ----------------------------------
let draws: ((cv: HTMLCanvasElement) => void)[] = [];
function canvas(cls: string, draw: (cv: HTMLCanvasElement) => void): string {
  draws.push(draw);
  return `<canvas class="${cls}" data-draw="${draws.length - 1}"></canvas>`;
}
export function flushDraws(root: HTMLElement): void {
  const list = draws;
  draws = [];
  for (const cv of root.querySelectorAll<HTMLCanvasElement>("canvas[data-draw]")) list[Number(cv.dataset.draw)]?.(cv);
}
export const figure = (d: Design, size = 120) => canvas("figure", (cv) => drawDesign(cv, d, size));
export const portraitThumb = (p: PortraitSeed, size = 30) => canvas("thumb", (cv) => drawPortrait(cv, p, size));
export const armsThumb = (seed: number, species: string, color: number | undefined, rider: boolean, size = 26) =>
  canvas("arms", (cv) => drawArmsThumb(cv, seed, species, color, rider, size));

function charList(rows: CharRow[], empty = "None.") {
  if (!rows.length) return `<div class="note">${empty}</div>`;
  return `<ul class="people">${rows.map((r) => `<li><span class="who">${portraitThumb(r.portrait)}${link(r)}</span><span class="sub">${esc(r.sub)}</span></li>`).join("")}</ul>`;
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
  const total = i.groups.reduce((a, g) => a + g.count, 0) || 1;
  const groups = `<ul class="people">${i.groups.map((g) =>
    `<li><span><span class="swatch" style="background:${g.color}"></span>${esc(g.variant || g.species)}${g.culture ? ` <span class="sub">· ${link(g.culture)}</span>` : ""}</span><span class="sub">${num(g.count)} (${Math.round((g.count / total) * 100)}%)</span></li>`).join("")}</ul>`;
  const recs = i.records.length
    ? `<ul class="records">${i.records.map((r) => `<li class="${r.readable ? "" : "faded"}"><span>${esc(r.title)}</span><span class="medium">${esc(r.medium)} · ${Math.round(r.integrity * 100)}%</span></li>`).join("")}</ul>`
    : `<div class="note">No records are kept here.</div>`;
  return (
    header("Settlement", i.name, status) +
    (i.alive ? `<button class="enter-city" data-city="${i.id}" title="Walk into the town (or double-click it on the map)">Enter ${esc(i.name)} ▸</button>` : "") +
    row("Founded", `Year ${i.founded}`) +
    (i.oldNames.length ? row("Once called", esc(i.oldNames.join(", "))) : "") +
    row("Population", num(i.pop)) +
    row("Carrying capacity", num(i.K)) +
    row("Peak population", num(i.peakPop)) +
    row("Stores", `${i.food.toFixed(1)} years`) +
    (i.walls ? row("Walls", "▮".repeat(i.walls)) : "") +
    (i.burned ? row("Burned by dragons", `${i.burned}×`) : "") +
    (i.founder ? row("Founder", link(i.founder)) : "") +
    (i.culture ? row("Culture", link(i.culture)) : "") +
    (i.groups.length > 1 ? row("Mood between peoples", TENSION(i.tension)) : "") +
    (i.ruin ? `<h3>Ruins</h3>` + row("Buried", `${Math.round(i.ruin.buried * 100)}% deep`) +
      row("Excavated", i.ruin.found ? `Y${i.ruin.dugYear}${i.ruin.dugBy ? ` by ${link(i.ruin.dugBy)}` : ""}` : "Not yet") +
      (i.ruin.knew.length ? `<div class="note">What they knew: ${esc(i.ruin.knew.join(", "))}</div>` : "") : "") +
    (i.magic.codices.length || i.magic.learned.length ? `<h3>Magic</h3>` +
      (i.magic.codices.length ? row("Codices", i.magic.codices.map((c) => `<span class="swatch" style="background:${c.color}"></span>${esc(c.name)}`).join(", ")) : "") +
      (i.magic.learned.length ? row("Learned mages", i.magic.learned.map((c) => `<span class="swatch" style="background:${c.color}"></span>${esc(c.name)} ${c.n}`).join(", ")) : "") : "") +
    (i.works.length ? `<h3>Great Works</h3><ul class="people">${i.works.map((w) => `<li><span>${esc(w.name[0].toUpperCase() + w.name.slice(1))}${w.founder ? ` <span class="sub">· begun by ${link(w.founder)}</span>` : ""}</span><span class="sub">${
      w.status === "done" ? `stood Y${w.ended}` : w.status === "building" ? `${Math.round(w.progress * 100)}% built` : w.status === "ruined" ? "fell with the town" : `abandoned Y${w.ended}`}</span></li>`).join("")}</ul>` : "") +
    `<h3>Peoples</h3>${groups}` +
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
    `<div class="portrait-wrap">${canvas("portrait", (cv) => drawPortrait(cv, i.portrait, 132))}</div>` +
    (flags ? `<div class="chips">${flags}</div>` : "") +
    row("Role", esc(i.role || "—")) +
    (i.look ? row("Look", `<span class="look">${esc(i.look)}</span>`) : "") +
    row("Features", `<span class="look">${esc(featuresOf(i.portrait))}</span>`) +
    (i.arm ? row("Arms", `<span class="look">${esc(i.arm)}</span>`) : "") +
    (gearOf(i.portrait) ? row("Harness", `<span class="look">${esc(gearOf(i.portrait))}</span>`) : "") +
    (i.titles.length ? row("Titles", esc(i.titles.join(", "))) : "") +
    row("Home", link(i.settlement)) +
    (i.culture ? row("Culture", link(i.culture)) : "") +
    row("Realm", link(i.faction)) +
    row("Born", `Year ${i.born}`) +
    row("Father", link(i.father)) +
    row("Mother", link(i.mother)) +
    row("Spouse", i.spouse ? link(i.spouse) : i.spouseCommoner ? "a commoner" : "—") +
    (i.dragon ? row("Dragon", link(i.dragon)) : "") +
    (i.magic ? row("Magic", `<span class="swatch" style="background:${i.magic.color}"></span>${esc(i.magic.element)}, ${["", "first", "second", "third", "fourth", "fifth", "sixth"][i.magic.rank] ?? i.magic.rank} rank · ${i.magic.learned ? "learned from a Codex" : "gifted"}${MAGE_FATE[i.magic.fate] ? ` · ${MAGE_FATE[i.magic.fate]}` : ""}${i.magic.codex ? " · wrote a Codex" : ""}`) : "") +
    `<h3>Traits</h3><div class="traits">${traits}</div>` +
    `<h3>Children</h3>${charList(i.children)}` +
    (i.house ? `<button class="tree-btn" data-ftree="${i.house.id}" data-focus="${i.id}">Open the family tree ▸</button>` : "") +
    `<h3>Deeds</h3>${eventList(i.deeds)}`
  );
}

/** the look code in words (§36.4): no one else in the world has this combination */
function featuresOf(p: PortraitSeed): string {
  const br = SPECIES[p.species]?.look?.beard;
  const beard = p.age >= p.maturity && br ? br === "all" || (br === "male" && p.sex === 1) : p.age >= p.maturity && (p.species === "DWARF" || (p.sex === 1 && ["HUMAN", "HALF_ELF", "ORC_MAN", "ORC"].includes(p.species)));
  return lookLine(lookOf(p.id, p.world ?? 0), p.sex, beard);
}
/** the culture's war gear or crown, for those who wear it */
function gearOf(p: PortraitSeed): string {
  const g = cultureGear(p.culture, p.world ?? 0, p.era);
  if (p.role === "ruler") return `a ${ARMOUR.crown[g.crown]} crown in the manner of their people`;
  if (p.role === "general" || p.champion) return `${ARMOUR.metal[g.metal]} ${ARMOUR.body[g.body]} harness, ${ARMOUR.pauldron[g.pauldron]} pauldrons and a ${ARMOUR.helm[g.helm]} helm, over the realm's colours`;
  return "";
}

function house(i: HouseInfo) {
  const status = i.extinct >= 0 ? `Extinct since Y${i.extinct}` : `${i.living.length} living`;
  return (
    header(i.isFounding ? "Founding House" : "House", `House ${i.name}`, `${esc(i.species)} · ${status}`) +
    `<div class="arms-wrap">${armsThumb(i.id, i.speciesId, undefined, i.bloodline, 72)}</div>` +
    row("Founded", `Year ${i.founded}`) +
    (i.parent ? row("Branch of", link(i.parent)) : "") +
    row("Founder", link(i.founder)) +
    row("Seat", link(i.seat)) +
    row("Dead members", num(i.dead)) +
    `<button class="tree-btn" data-ftree="${i.id}">Open the family tree ▸</button>` +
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
    `<div class="arms-wrap">${armsThumb(i.id + 100000, i.speciesId, i.color, false, 72)}</div>` +
    row("Founded", `Year ${i.founded}`) +
    row("Population", num(i.pop)) +
    row("Ruler", link(i.ruler)) +
    row("Ruling house", link(i.rulingHouse)) +
    row("Capital", link(i.capital)) +
    row("Faith", link(i.faith)) +
    row("Culture", link(i.culture)) +
    (i.parent ? row("Broke from", link(i.parent)) : "") +
    (i.pastWars ? row("Wars fought", String(i.pastWars)) : "") +
    (i.mount ? row("Mounts", `<span class="swatch" style="background:${i.mount.color}"></span>${esc(i.mount.name)}: ${esc(i.mount.doctrine)} <span class="sub">since Y${i.mount.since}</span>`) : "") +
    (i.scale || i.bone ? row("Dragon scale / bone", `${i.scale} / ${i.bone}`) : "") +
    (i.researching ? row("Studying", `${esc(i.researching.name)} (${Math.round(i.researching.progress * 100)}%)`) : "") +
    (i.peoples.length > 1 ? `<h3>Peoples</h3><ul class="people">${i.peoples.slice(0, 8).map((p) => `<li><span><span class="swatch" style="background:${p.color}"></span>${esc(p.species)}</span><span class="sub">${num(p.count)}</span></li>`).join("")}</ul>` : "") +
    `<h3>Known arts</h3>${i.alive ? `<button class="tree-btn" data-tree="${i.id}">Open the tree of knowledge ▸</button>` : ""}<div class="chips">${known || '<span class="note">None.</span>'}</div>` +
    (lost ? `<h3>Lost arts</h3><div class="chips">${lost}</div>` : "") +
    `<h3>Settlements (${i.towns.length})</h3><ul class="people">${i.towns.map((t) => `<li>${link(t)}<span class="sub">${num(t.pop)}</span></li>`).join("")}</ul>` +
    (i.wars.length ? `<h3>At war</h3><ul class="people">${i.wars.map((w) => `<li><span>${esc(w.name)} — vs ${link(w.enemy)}</span><span class="sub">since Y${w.since}</span></li>`).join("")}</ul>` : "") +
    (i.neighbours.length ? `<h3>Neighbours</h3><ul class="people">${i.neighbours.map((n) => `<li>${link(n)}<span class="sub ${n.rel < -0.3 ? "bad" : ""}">${relWord(n.rel)}</span></li>`).join("")}</ul>` : "") +
    (i.dynasties.length ? `<h3>Dynasties</h3><ul class="people">${i.dynasties.map((d) => `<li>${link(d.house)}<span class="sub">from Y${d.from}</span></li>`).join("")}</ul>` : "")
  );
}

function faith(i: FaithInfo) {
  const status = i.alive ? `${num(i.followers)} faithful in ${i.realms.length} realm${i.realms.length === 1 ? "" : "s"}` : `Forgotten since Y${i.died}`;
  return (
    `<div class="faction-band" style="background:${hex(i.color)}"></div>` +
    header("Faith", i.name.replace(/^the /, "").replace(/^./, (c) => c.toUpperCase()), status) +
    row("Founded", `Year ${i.founded}`) +
    (i.parent ? row("Split from", `${link(i.parent)}${i.cause ? ` <span class="sub">over ${esc(i.cause)}</span>` : ""}`) : "") +
    (i.founder ? row("Founder", link(i.founder)) : "") +
    (i.scripture ? row("Scripture", esc(i.scripture)) : row("Scripture", `<span class="note">Unwritten</span>`)) +
    row("Born among", link(i.culture)) +
    row("Holy city", link(i.holySite)) +
    row("Peak following", num(i.peakFollowers)) +
    `<h3>Teaching</h3><ul class="tenets"><li>${esc(i.dragonStance.charAt(0).toUpperCase() + i.dragonStance.slice(1))}.</li>` +
    (i.flightStance ? `<li>${esc(i.flightStance.charAt(0).toUpperCase() + i.flightStance.slice(1))}.</li>` : `<li class="note">It has not yet said whether the Burning Flights may be steered.</li>`) +
    (i.magicStance ? `<li>${esc(i.magicStance.charAt(0).toUpperCase() + i.magicStance.slice(1))}.</li>` : `<li class="note">It has not yet had to judge a gift of magic.</li>`) + `</ul>` +
    (i.afterlife ? `<h3>Afterlife</h3><div><b>${esc(i.afterlife.name.replace(/^./, (c) => c.toUpperCase()))}</b></div><div class="sub">${esc(i.afterlife.desc)}</div>` +
      row("The dead", i.afterlife.honored === i.afterlife.others ? `${num(i.afterlife.honoredCount + i.afterlife.othersCount)} notable souls in ${esc(i.afterlife.honored)}` : `${num(i.afterlife.honoredCount)} in ${esc(i.afterlife.honored)} · ${num(i.afterlife.othersCount)} in ${esc(i.afterlife.others)}`) +
      (i.afterlife.famousRefs.length ? `<div class="chips">${i.afterlife.famousRefs.map((r) => `<span class="chip">${link(r)}</span>`).join("")}</div>` : "") : "") +
    (i.gods ? `<h3>Gods</h3><div class="sub">${esc(i.gods.pantheon)} · ${esc(i.gods.style)}</div><div class="chips">${i.gods.gods.map((r) => `<span class="chip">${link(r)}</span>`).join("") || `<span class="note">No god yet; only spirits.</span>`}</div>` : "") +
    (i.realms.length ? `<h3>Realms of the faith</h3><div class="chips">${i.realms.map((r) => `<span class="chip">${link(r)}</span>`).join("")}</div>` : "") +
    (i.daughters.length ? `<h3>Churches born of it</h3><div class="chips">${i.daughters.map((r) => `<span class="chip">${link(r)}</span>`).join("")}</div>` : "") +
    `<h3>History</h3>${eventList(i.events)}` +
    bestiary(i.bestiary)
  );
}

/** A symbol for each domain glyph (the map's animation glyphs have the same names). */
export const GLYPH_CHAR: Record<string, string> = { sun: "☀", egg: "⬮", coil: "∿", leaf: "❦", swords: "⚔", skull: "☠", anvil: "⚒", scroll: "✎", star: "✦", crown: "♛", flag: "⚑", heart: "♥", tower: "♜" };
const FORM_WORD: Record<string, string> = { human: "in human shape", "animal-headed": "with the head of a beast", beast: "as a great beast", dragon: "as a dragon", elemental: "as living element", abstract: "without any shape" };
export function godSigil(color: string, glyph: string, tier: number, size = 64): string {
  return `<span class="god-sigil t${tier}" style="--gc:${color};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.45)}px">${GLYPH_CHAR[glyph] ?? "✦"}</span>`;
}

function deity(i: DeityInfo) {
  const status = i.alive ? `${esc(i.tier)} of ${i.domains.map((d) => esc(d.name.toLowerCase())).join(" and ")}` : `Faded in Y${i.faded}`;
  return (
    `<div class="faction-band" style="background:${i.color}"></div>` +
    header("God", `${i.name}, ${i.epithet}`, status) +
    `<div class="figure-wrap god-figure" style="--gc:${i.color}">${figure(i.design, 170)}${godSigil(i.color, i.glyph, i.tierN, 34)}</div>` +
    `<div class="god-head"><div><div>${i.sex ? "He" : "She"} is shown ${FORM_WORD[i.form] ?? i.form}; sacred animal: the ${esc(i.animal)}.</div>` +
    (i.pantheon.name ? `<div class="sub">${i.pantheon.head ? "Rules " : "One of "}${esc(i.pantheon.name)} · ${esc(i.pantheon.style || i.pantheon.stage)}${i.pantheon.reform ? ` (${esc(i.pantheon.reform)})` : ""}</div>` : "") +
    `</div></div>` +
    row("Look", `<span class="look">${esc(i.look)}</span>`) +
    row("Belief", `${num(i.belief)} <span class="sub">peak ${num(i.peak)}</span>`) +
    row("Of you", `<span title="${esc(i.stanceText)}">${esc(i.stanceText.split(":")[0])}</span>`) +
    (i.demoted ? row("Fate", esc(i.demoted === "deposed" ? "thrown down by a younger god" : `made a ${i.demoted} by reform`)) : "") +
    (i.bound > 0 ? row("Bound", `until Year ${i.bound}`) : "") +
    row("Worshipped since", `Year ${i.born}`) +
    (i.source ? row("Was once", `${link(i.source)} <span class="sub">${esc(i.sourceText)}</span>`) : "") +
    (i.otherNames.length ? row("Also called", esc(i.otherNames.slice(0, 5).join(", "))) : "") +
    row("Holy site", link(i.holySite)) +
    row("Deeds", `${i.acts} acts${i.claimed ? `, ${i.claimed} of yours claimed` : ""}`) +
    (i.pantheon.styleDesc ? `<div class="note">${esc(i.pantheon.styleDesc)} <span class="sub">Inspired by ${esc(i.pantheon.inspired)} tradition.</span></div>` : "") +
    `<h3>Traits</h3><div class="traits">${i.traits.map((t) => `<div class="trait"><span>${t.name}</span><div class="bar"><span style="width:${Math.round(t.value * 100)}%"></span></div></div>`).join("")}</div>` +
    (i.peoples.length ? `<h3>Peoples</h3><div class="chips">${i.peoples.map((r) => `<span class="chip">${link(r)}</span>`).join("")}</div>` : "") +
    (i.relations.length ? `<h3>Relations</h3><ul class="people">${i.relations.map((r) => `<li><span>${link(r.ref)}</span><span class="sub">${esc(r.kind)}</span></li>`).join("")}</ul>` : "") +
    (i.demigods.length ? `<h3>Demigods & avatars</h3><div class="chips">${i.demigods.map((r) => `<span class="chip">${link(r)}</span>`).join("")}</div>` : "") +
    (i.myths.length ? `<h3>Myths</h3><ul class="myths">${i.myths.map((m) => `<li><b>${esc(m.title)}</b> <span class="sub">told by Y${m.year}</span><div>${esc(m.text)}</div>${m.truth ? `<details><summary>What really happened (Y${m.sourceYear})</summary>${esc(m.truth)}</details>` : ""}</li>`).join("")}</ul>` : "") +
    `<h3>History</h3>${eventList(i.events)}`
  );
}

// ---- bestiaries (§35.4) and creatures (§35.3) ----
function bestiary(b: Bestiary | null): string {
  if (!b) return "";
  const list = (xs: BestiaryEntry[]) =>
    `<ul class="bestiary">${xs.map((e) => `<li><b>${e.real ? link(e.real, e.name) : esc(e.name)}</b>${e.real ? ` <span class="chip flag">real</span>` : ""}${e.shared ? ` <span class="sub">told by all their kin</span>` : ""}${e.year !== undefined && !e.real ? ` <span class="sub">Y${e.year}</span>` : ""}<div>${esc(e.text)}</div></li>`).join("")}</ul>`;
  return `<h3>Creatures <span class="sub">${b.creatures.length}</span></h3>${list(b.creatures)}` +
    `<h3>Legends <span class="sub">${b.legends.length}</span></h3>${list(b.legends)}` +
    `<h3>Beasts <span class="sub">${b.beasts.length}</span></h3>${list(b.beasts)}`;
}
function creature(i: CreatureInfo) {
  const alive = i.died < 0;
  const life = alive ? `${esc(i.arch)} · seen since Year ${i.born}` : `${esc(i.arch)} · Y${i.born}–Y${i.died}`;
  return (
    header(i.legendary ? "Creature of legend" : "Creature", i.name, life) +
    `<div class="figure-wrap">${figure(i.design, 150)}</div>` +
    `<div class="note">${esc(i.desc[0].toUpperCase() + i.desc.slice(1))}.</div>` +
    row("Look", `<span class="look">${esc(i.look)}</span>`) +
    row("Nature", esc(i.behaviour) + (i.unique ? " · the only one of its kind" : "")) +
    row("Origin", i.god ? `set in the world by ${link(i.god)}` : esc(i.origin)) +
    (i.home ? row("Haunts", link(i.home)) : "") +
    (i.parent ? row("Born of", link(i.parent)) : "") +
    (i.kills ? row("People killed", num(i.kills)) : "") +
    (!alive ? row("Fate", esc(i.deathCause) + (i.slayer ? ` (${link(i.slayer)})` : "")) : "") +
    `<h3>History</h3>${eventList(i.events)}`
  );
}

function culture(i: CultureInfo) {
  return (
    header("Culture", i.name, `${esc(i.species)} · ${num(i.pop)} people in ${i.towns} town${i.towns === 1 ? "" : "s"}`) +
    (i.pop > 0 ? `<button class="tree-btn" data-seeas="${i.id}" title="The map as this culture knows it: unknown lands blank, its own names for foreign towns">See the world as they do ▸</button>` : "") +
    row("Arose", i.parent ? `Year ${i.founded}, from ${link(i.parent)}` : `Year ${i.founded}`) +
    row("Way of life", esc(i.archetype)) +
    row("Way of war", esc(i.doctrine)) +
    row("Faith", link(i.faith)) +
    row("Place names end in", esc(i.placeEndings.map((x) => x.replace(/^-/, "")).join(", "))) +
    (i.realms.length ? `<h3>Realms</h3><div class="chips">${i.realms.map((r) => `<span class="chip">${link(r)}</span>`).join("")}</div>` : "") +
    (i.daughters.length ? `<h3>Daughter cultures</h3><div class="chips">${i.daughters.map((r) => `<span class="chip">${link(r)}</span>`).join("")}</div>` : "") +
    bestiary(i.bestiary)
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
    `<div class="figure-wrap">${figure(i.design, 150)}</div>` +
    row("Look", `<span class="look">${esc(i.look)}</span>`) +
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

/** Inspector navigation: back, forward and where you came from (§33.5). */
export interface InspectorNav { back: boolean; forward: boolean; crumbs: { label: string; i: number }[] }

// h3 sections are grouped into sub-tabs (§33.5): Overview, People, Knowledge, History, Relations
const GROUPS: [string, RegExp][] = [
  ["People", /^(Peoples|Notable people|Living members|Children|Cadet branches|Dynasties|Settlements|Realms\b(?! of)|Dragons|Eggs|Ridden dragons|Daughter cultures)/],
  ["Knowledge", /^(Known arts|Lost arts|Records|Teaching|Calendars|Traits)/],
  ["History", /^(History|Deeds|Remembers|Ruins)/],
  ["Relations", /^(At war|Neighbours|Realms of the faith|Churches)/],
  ["Bestiary", /^(Creatures|Legends|Beasts)/],
];
const subTab: Record<string, string> = {};
/** open the next card of this kind on a given sub-tab */
export const preferSubTab = (kind: string, name: string) => void (subTab[kind] = name);

const MAGE_FATE: Record<string, string> = { revered: "revered as a saint", claimed: "in a ruler's service", hidden: "hiding the gift", wandering: "a wanderer", learned: "" };

export function renderEntity(el: HTMLElement, info: InspectInfo, nav: InspectorNav | boolean, year = 0): void {
  el.classList.remove("hidden");
  const body =
    info.kind === "settlement" ? settlement(info) :
    info.kind === "character" ? character(info) :
    info.kind === "house" ? house(info) :
    info.kind === "volcano" ? volcano(info, year) :
    info.kind === "dragon" ? dragon(info) :
    info.kind === "faith" ? faith(info) :
    info.kind === "culture" ? culture(info) :
    info.kind === "god" ? deity(info) :
    info.kind === "creature" ? creature(info) : faction(info);
  const n: InspectorNav = typeof nav === "boolean" ? { back: nav, forward: false, crumbs: [] } : nav;
  const scroll = el.scrollTop;
  const navHtml = n.back || n.forward
    ? `<div class="insp-nav"><button class="back" title="Back (Alt+←)" ${n.back ? "" : "disabled"}>‹</button><button class="forward" title="Forward (Alt+→)" ${n.forward ? "" : "disabled"}>›</button>` +
      `<span class="crumbs">${n.crumbs.map((c) => `<a class="crumb" data-crumb="${c.i}">${esc(c.label)}</a>`).join(" › ")}</span></div>`
    : "";
  el.innerHTML = navHtml + body;
  tabify(el, info.kind);
  flushDraws(el);
  el.scrollTop = scroll;
}

/** Split the inspector's h3 sections into sub-tabs. */
function tabify(el: HTMLElement, kind: string): void {
  const groups = new Map<string, Element[]>([["Overview", []]]);
  let cur = "Overview";
  // the header (title, its subtitle, the close and nav buttons) always shows; the rest is grouped
  const all = [...el.children];
  const h2 = all.findIndex((c) => c.tagName === "H2");
  const headEnd = h2 >= 0 && all[h2 + 1]?.classList.contains("sub") ? h2 + 1 : h2;
  const kids = all.slice(headEnd + 1).filter((c) => !c.classList.contains("enter-city"));
  for (const c of kids) {
    if (c.tagName === "H3") {
      const t = c.textContent ?? "";
      cur = GROUPS.find(([, re]) => re.test(t))?.[0] ?? "Overview";
    }
    if (!groups.has(cur)) groups.set(cur, []);
    groups.get(cur)!.push(c);
  }
  const names = ["Overview", "People", "Knowledge", "History", "Relations", "Bestiary"].filter((g) => groups.get(g)?.length);
  if (names.length < 2) return;
  const active = names.includes(subTab[kind]) ? subTab[kind] : "Overview";
  const bar = document.createElement("div");
  bar.className = "insp-tabs";
  bar.setAttribute("role", "tablist");
  bar.innerHTML = names.map((g) => `<button role="tab" data-sub="${g}" aria-selected="${g === active}">${g}</button>`).join("");
  const first = kids[0];
  first.before(bar);
  for (const [g, els] of groups) for (const e of els) {
    (e as HTMLElement).dataset.group = g;
    (e as HTMLElement).hidden = g !== active;
  }
  bar.addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest("button[data-sub]") as HTMLButtonElement | null;
    if (!b) return;
    ev.stopPropagation();
    subTab[kind] = b.dataset.sub!;
    for (const x of bar.querySelectorAll("button")) x.setAttribute("aria-selected", String(x === b));
    for (const e of el.querySelectorAll<HTMLElement>("[data-group]")) e.hidden = e.dataset.group !== b.dataset.sub;
  });
}
