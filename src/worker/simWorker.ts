import type { ChronicleEntry } from "../sim/state";
// The simulation runs here, off the UI thread (§18). It streams compact frames to the UI.
/// <reference lib="webworker" />
import { heavensSummary } from "../sim/heavensView";
import { castPower, resolveTarget } from "../sim/god";
import { AtlasRecorder } from "../sim/atlas";
import { familyTree } from "../sim/familyTree";
import { legends, wikiData } from "../sim/legends";
import { earnedAchievements } from "../sim/achievements";
import { readSaveBody, readSaveHeader, writeSave } from "./saveFile";
import type { SimState } from "../sim/state";
import type { AtlasFrame } from "../sim/atlas";
import { Simulation } from "../sim/sim";
import { cultureMap } from "../sim/knownWorld";
import { codexList, techTree, withPortraits, worldOverview } from "../sim/codex";
import { buildFrame, cityInfo, factionOwnership, inspect } from "../sim/view";
import type { FromWorker, ToWorker } from "./protocol";
import { catalogView } from "../sim/catalog";
import { momentsOf } from "../sim/moments";
import { SAGA_COLORS, memberName, momentView, pendingMoments, sagaBriefs, sagaInvolves, sagaStops, sagaTimeline, storiesWorthWatching, type Saga } from "../sim/sagas";

let sim: Simulation | null = null;
let yps = 0;
let lastChronicleId = -1;
let lastOwner: Int32Array | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let carry = 0;
let lastTick = 0;
let lastFrameAt = 0;
let yearsSinceFrame = 0;
let rate = 0;
let lastFrameYear = -1;
let lastCulture = 0;
let lastClimateVer = 0;
/** snapshots before each act, for Undo within the year */
const undo: { year: number; snap: ReturnType<Simulation["snapshot"]> }[] = [];

// ---- Saga Mode (§34): the followed stories live here, beside the world, and never change its history ----
let sagas: Saga[] = [];
/** the time-lapse atlas (A1): kept beside the sim */
const atlas = new AtlasRecorder();
let nextSaga = 0;
let sagaOn = true;
/** stop for every great Moment (importance 4+), followed or not */
let holdGreat = false;
let lastResolved = -1;
const autoFollowed = new Set<number>();
/** the Moments time already stopped for (so a stop is made once) */
const heldFor = new Set<number>();
function toHold(): number[] {
  if (!sim || !sagaOn) return [];
  const st = sim.state;
  const ids: number[] = [];
  for (const m of momentsOf(st).pending) {
    if (heldFor.has(m.id)) continue;
    if ((holdGreat && m.imp >= 4) || sagas.some((s) => sagaStops(st, s, m))) ids.push(m.id);
  }
  return ids;
}
/** One step; true if time must stop for a Moment. */
function stepOnce(): boolean {
  sim!.step();
  atlas.maybeRecord(sim!.state);
  const ids = toHold();
  if (!ids.length) return false;
  for (const id of ids) heldFor.add(id);
  if (heldFor.size > 500) heldFor.clear();
  yps = 0;
  post({ type: "held", ids });
  return true;
}

const post = (m: FromWorker, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);

function sendFrame() {
  if (!sim) return;
  const frame = buildFrame(sim.state, lastChronicleId, lastFrameYear, lastCulture);
  lastCulture = sim.state.cultures.length;
  lastFrameYear = sim.state.year;
  if (frame.chronicle.length) lastChronicleId = frame.chronicle[frame.chronicle.length - 1].id;
  const owner = factionOwnership(sim.state);
  let changed = !lastOwner;
  if (lastOwner) for (let i = 0; i < owner.length; i++) if (owner[i] !== lastOwner[i]) { changed = true; break; }
  if (changed) {
    lastOwner = owner;
    frame.owner = owner.slice();
  }
  const transfer: Transferable[] = frame.owner ? [frame.owner.buffer] : [];
  if (frame.climate.ver !== lastClimateVer) {
    lastClimateVer = frame.climate.ver;
    const t = sim.state.world.tiles;
    frame.tiles = { land: t.land.slice(), biome: t.biome.slice() };
    transfer.push(frame.tiles.land.buffer, frame.tiles.biome.buffer);
  }
  const now = performance.now();
  const dt = (now - lastFrameAt) / 1000;
  if (dt > 0.2) {
    rate = yearsSinceFrame / dt;
    yearsSinceFrame = 0;
    lastFrameAt = now;
  }
  // Saga Mode: the waiting Moments, those resolved since the last frame, and the followed sagas
  const st = sim.state;
  // achievements, every ten years (none in Sandbox, where anything can be edited)
  if (Math.abs(st.year - achYear) >= 10 && !st.setup.sandbox) {
    achYear = st.year;
    const got = earnedAchievements(st, achSent);
    if (got.length) {
      for (const id of got) achSent.add(id);
      frame.achievements = got;
    }
  }
  frame.moments = pendingMoments(st, sagas);
  const M = momentsOf(st);
  frame.resolved = M.recent.filter((m) => m.id > lastResolved).map((m) => momentView(st, m, sagas)).filter((m) => m.sagas.length || m.hands.some((h) => h.god === -1) || heldFor.has(m.id) || !!m.duel?.renowned);
  if (M.recent.length) lastResolved = Math.max(lastResolved, M.recent[M.recent.length - 1].id);
  // champions are sagas from the start (§34.5)
  for (const c of frame.god.champions) {
    if (autoFollowed.has(c.id)) continue;
    autoFollowed.add(c.id);
    if (!sagas.some((x) => x.members.length === 1 && x.members[0].kind === "character" && x.members[0].id === c.id))
      sagas.push({ id: nextSaga++, members: [{ kind: "character", id: c.id }], name: c.name, hook: "Your champion, and the Hand's errand.", since: st.year, color: SAGA_COLORS[sagas.length % SAGA_COLORS.length], stops: "turning" });
  }
  // Faction Mode (§2.6): your realm is a saga, so time stops for its Decisive Moments (its battles, its crises)
  const pf = frame.player?.faction;
  if (pf !== undefined && pf >= 0 && !sagas.some((x) => x.members.length === 1 && x.members[0].kind === "faction" && x.members[0].id === pf))
    sagas.push({ id: nextSaga++, members: [{ kind: "faction", id: pf }], name: frame.player!.name, hook: "Your realm.", since: st.year, color: SAGA_COLORS[sagas.length % SAGA_COLORS.length], stops: "decisive" });
  frame.sagas = sagaBriefs(st, sagas);
  post({ type: "frame", frame, yearsPerSecondActual: rate }, transfer);
}

function loop() {
  timer = null;
  if (!sim || yps <= 0) return;
  const now = performance.now();
  const budgetEnd = now + 40; // ms of work per slice
  let stepped = 0;
  if (yps === Infinity) {
    while (performance.now() < budgetEnd && sim.year < sim.state.setup.runLength) {
      yearsSinceFrame++;
      if (stepOnce()) break;
    }
  } else {
    carry += ((now - lastTick) / 1000) * yps;
    carry = Math.min(carry, yps * 0.5 + 1);
    while (carry >= 1 && performance.now() < budgetEnd && sim.year < sim.state.setup.runLength) {
      carry--;
      yearsSinceFrame++;
      stepped++;
      if (stepOnce()) break;
    }
  }
  lastTick = now;
  // the calendar (§41.1): a year is 365 days; at the slow speeds the days are counted out between yearly ticks
  post({ type: "clock", year: sim.year, day: yps === Infinity ? 0 : Math.min(364, Math.floor((carry % 1) * 365)) });
  // a frame when history moved, and at least every two seconds otherwise
  if (stepped || now - lastFrameAt > 2000 || yps === Infinity) sendFrame();
  if (yps <= 0) return;
  if (sim.year >= sim.state.setup.runLength) {
    yps = 0;
    return;
  }
  // slow speeds tick a few times a second so the day counter moves smoothly
  timer = setTimeout(loop, yps === Infinity ? 0 : Math.max(16, Math.min(yps < 1 ? 100 : 250, 1000 / yps)));
}

function setSpeed(v: number) {
  yps = v;
  carry = 0;
  lastTick = performance.now();
  if (timer) clearTimeout(timer);
  timer = null;
  if (yps > 0) loop();
}

interface SaveBody {
  state: SimState;
  rngs: [string, [number, number, number, number]][];
  sagas: Saga[];
  nextSaga: number;
  autoFollowed: number[];
  lastResolved: number;
  atlas: { frames: AtlasFrame[]; every: number };
}

/** achievements this world has already reported (§30) */
const achSent = new Set<string>();
let achYear = -Infinity;
function resetStreams() {
  achSent.clear();
  achYear = -Infinity;
  lastChronicleId = -1;
  lastOwner = null;
  lastFrameYear = -1;
  lastCulture = 0;
  lastClimateVer = 0;
  undo.length = 0;
  heldFor.clear();
  autoFollowed.clear();
  lastResolved = -1;
}

async function saveWorld(reqId: number, name: string) {
  if (!sim) return;
  const st = sim.state;
  const { world, ...rest } = st;
  const { grid: _grid, ...w } = world;
  const body: SaveBody = {
    state: { ...rest, world: w } as unknown as SimState, rngs: sim.rngStates(), sagas, nextSaga,
    autoFollowed: [...autoFollowed], lastResolved, atlas: { frames: atlas.frames, every: atlas.every },
  };
  const blob = await writeSave({ v: 1, name, year: st.year, seed: st.setup.seed, mode: st.setup.startMode, saved: new Date().toISOString(), setup: st.setup as unknown as Record<string, unknown>, mods: (globalThis as unknown as { __arkModsApplied?: string[] }).__arkModsApplied ?? [] }, body);
  post({ type: "reply", reqId, data: blob });
}

async function loadWorld(reqId: number, file: Blob) {
  const header = await readSaveHeader(file);
  if (!header) return post({ type: "reply", reqId, data: { error: "This is not an Arklandia save." } });
  if (timer) clearTimeout(timer);
  timer = null;
  yps = 0;
  const body = await readSaveBody<SaveBody>(file);
  // the world's fixed parts (the hex grid) come from the seed; everything that changed comes from the file
  const fresh = new Simulation(header.setup);
  fresh.restore({ state: { ...body.state, world: { ...body.state.world, grid: fresh.state.world.grid } } as SimState, rngs: body.rngs });
  sim = fresh;
  resetStreams();
  // the Chronicle panel gets the latest entries only (the rest stay in the Codex and the inspectors)
  const ch = sim.state.chronicle;
  lastChronicleId = ch.length > 300 ? ch[ch.length - 301].id : -1;
  sagas = body.sagas ?? [];
  nextSaga = body.nextSaga ?? sagas.length;
  for (const id of body.autoFollowed ?? []) autoFollowed.add(id);
  lastResolved = body.lastResolved ?? -1;
  atlas.load(body.atlas?.frames ?? [], body.atlas?.every ?? 10);
  post({ type: "reply", reqId, data: { year: sim.state.year } });
  post({ type: "ready", year: sim.year });
  sendFrame();
}

self.onmessage = (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  try {
    switch (m.type) {
      case "init":
        if (timer) clearTimeout(timer);
        timer = null;
        yps = 0;
        sim = new Simulation(m.setup);
        resetStreams();
        sagas = [];
        nextSaga = 0;
        atlas.reset();
        atlas.record(sim.state);
        post({ type: "ready", year: sim.year });
        sendFrame();
        break;
      case "speed":
        setSpeed(m.yearsPerSecond);
        break;
      case "step":
        if (!sim) return;
        for (let i = 0; i < m.years; i++) if (stepOnce()) break;
        sendFrame();
        break;
      case "city":
        if (!sim) return;
        post({ type: "city", reqId: m.reqId, info: cityInfo(sim.state, m.id) });
        break;
      case "codex":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: withPortraits(sim.state, codexList(sim.state, m.query)) });
        break;
      case "techTree":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: techTree(sim.state, m.id) });
        break;
      case "cultureMap":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: cultureMap(sim.state, m.id) });
        break;
      case "heavens":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: heavensSummary(sim.state) });
        break;
      case "overview":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: worldOverview(sim.state) });
        break;
      case "castAt": {
        // the god bar (§37.3): a power aimed at a place on the map, resolved here to its target
        if (!sim) return;
        const target = resolveTarget(sim.state, m.power, m.tile);
        if (target < 0) {
          post({ type: "reply", reqId: m.reqId, data: { ok: false, msg: "Nothing there for that power to touch.", undo: undo.length, target } });
          break;
        }
        if (undo.length && undo[undo.length - 1].year !== sim.state.year) undo.length = 0;
        const snap = sim.snapshot();
        const res = castPower(sim.state, sim.rng("god"), { year: sim.state.year, power: m.power, target, param: m.param });
        if (res.ok) {
          undo.push({ year: sim.state.year, snap });
          if (undo.length > 20) undo.shift();
          sendFrame();
        }
        post({ type: "reply", reqId: m.reqId, data: { ...res, undo: undo.length, target } });
        break;
      }
      case "cast": {
        if (!sim) return;
        // keep a snapshot so the act can be undone within the same year (§2.5)
        if (undo.length && undo[undo.length - 1].year !== sim.state.year) undo.length = 0;
        const snap = sim.snapshot();
        const res = castPower(sim.state, sim.rng("god"), { year: sim.state.year, power: m.power, target: m.target, param: m.param });
        if (res.ok) {
          undo.push({ year: sim.state.year, snap });
          if (undo.length > 20) undo.shift();
          sendFrame();
        }
        post({ type: "reply", reqId: m.reqId, data: { ...res, undo: undo.length } });
        break;
      }
      case "undo": {
        if (!sim) return;
        const u = undo.pop();
        if (u && u.year === sim.state.year) {
          sim.restore(u.snap);
          lastOwner = null;
          sendFrame();
          const ch = sim.state.chronicle;
          post({ type: "reply", reqId: m.reqId, data: { ok: true, msg: "The last act was undone.", undo: undo.length, lastId: ch.length ? ch[ch.length - 1].id : -1 } });
        } else {
          undo.length = 0;
          post({ type: "reply", reqId: m.reqId, data: { ok: false, msg: "Only acts of this same year can be undone.", undo: 0 } });
        }
        break;
      }
      case "glimpse": {
        if (!sim) return;
        const res = castPower(sim.state, sim.rng("god"), { year: sim.state.year, power: "glimpse", target: -1 });
        if (!res.ok) {
          post({ type: "reply", reqId: m.reqId, data: { ok: false, msg: res.msg, events: [] } });
          break;
        }
        // run a hidden copy of the world fifty years on (possible because the sim is deterministic)
        let events: ChronicleEntry[] = [];
        try {
          const copy = sim.fork();
          const from = copy.state.chronicle.length ? copy.state.chronicle[copy.state.chronicle.length - 1].id : -1;
          for (let i = 0; i < 50; i++) copy.step();
          events = copy.state.chronicle.filter((e) => e.id > from && e.imp >= 4).slice(-40);
        } catch (err) {
          console.error("glimpse failed", err);
        }
        sendFrame();
        post({ type: "reply", reqId: m.reqId, data: { ok: true, msg: res.msg, events } });
        break;
      }
      case "follow": {
        if (!sim) return;
        const st = sim.state;
        const same = sagas.find((x) => x.members.length === m.members.length && x.members.every((a, i) => a.kind === m.members[i].kind && a.id === m.members[i].id));
        if (same) {
          post({ type: "reply", reqId: m.reqId, data: same });
          break;
        }
        const names = m.members.map((x) => memberName(st, x));
        const saga: Saga = {
          id: nextSaga++, members: m.members, name: m.name ?? names.join(" and "),
          hook: m.hook ?? (m.members.length > 1 ? "A rivalry." : ""), since: st.year,
          color: SAGA_COLORS[sagas.length % SAGA_COLORS.length], stops: m.members.length > 1 || m.members[0].kind === "character" ? "turning" : "decisive",
        };
        sagas.push(saga);
        sendFrame();
        post({ type: "reply", reqId: m.reqId, data: saga });
        break;
      }
      case "unfollow":
        sagas = sagas.filter((x) => x.id !== m.id);
        sendFrame();
        break;
      case "sagaStops": {
        const sg = sagas.find((x) => x.id === m.id);
        if (sg) sg.stops = m.stops;
        sendFrame();
        break;
      }
      case "sagaMode":
        sagaOn = m.on;
        holdGreat = m.great;
        break;
      case "saga": {
        if (!sim) return;
        const sg = sagas.find((x) => x.id === m.id);
        const st = sim.state;
        post({ type: "reply", reqId: m.reqId, data: sg ? {
          brief: sagaBriefs(st, [sg])[0],
          timeline: sagaTimeline(st, sg, 80),
          moments: momentsOf(st).recent.filter((x) => sagaInvolves(st, sg, x.refs)).slice(-12).map((x) => momentView(st, x, sagas)),
        } : null });
        break;
      }
      case "save":
        void saveWorld(m.reqId, m.name).catch((err) => post({ type: "error", message: String(err) }));
        break;
      case "load":
        void loadWorld(m.reqId, m.file).catch((err) => post({ type: "reply", reqId: m.reqId, data: { error: String(err) } }));
        break;
      case "legends":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: legends(sim.state) });
        break;
      case "wiki":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: wikiData(sim.state, m.title) });
        break;
      case "familyTree":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: familyTree(sim.state, m.house) });
        break;
      case "atlas":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: atlas.data(sim.state) });
        break;
      case "catalog":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: catalogView(sim.state) });
        break;
      case "stories":
        if (!sim) return;
        post({ type: "reply", reqId: m.reqId, data: storiesWorthWatching(sim.state, sagas) });
        break;
      case "inspect":
        if (!sim) return;
        post({ type: "inspect", reqId: m.reqId, info: inspect(sim.state, m.kind, m.id) });
        break;
    }
  } catch (err) {
    post({ type: "error", message: err instanceof Error ? `${err.message}\n${err.stack}` : String(err) });
  }
};
