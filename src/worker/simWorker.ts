import type { ChronicleEntry } from "../sim/state";
// The simulation runs here, off the UI thread (§18). It streams compact frames to the UI.
/// <reference lib="webworker" />
import { heavensSummary } from "../sim/heavensView";
import { castPower } from "../sim/god";
import { Simulation } from "../sim/sim";
import { cultureMap } from "../sim/knownWorld";
import { codexList, techTree, withPortraits, worldOverview } from "../sim/codex";
import { buildFrame, cityInfo, factionOwnership, inspect } from "../sim/view";
import type { FromWorker, ToWorker } from "./protocol";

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
  post({ type: "frame", frame, yearsPerSecondActual: rate }, transfer);
}

function loop() {
  timer = null;
  if (!sim || yps <= 0) return;
  const now = performance.now();
  const budgetEnd = now + 40; // ms of work per slice
  if (yps === Infinity) {
    while (performance.now() < budgetEnd && sim.year < sim.state.setup.runLength) {
      sim.step();
      yearsSinceFrame++;
    }
  } else {
    carry += ((now - lastTick) / 1000) * yps;
    carry = Math.min(carry, yps * 0.5 + 1);
    while (carry >= 1 && performance.now() < budgetEnd && sim.year < sim.state.setup.runLength) {
      sim.step();
      carry--;
      yearsSinceFrame++;
    }
  }
  lastTick = now;
  sendFrame();
  if (sim.year >= sim.state.setup.runLength) {
    yps = 0;
    return;
  }
  timer = setTimeout(loop, yps === Infinity ? 0 : Math.max(16, Math.min(250, 1000 / yps)));
}

function setSpeed(v: number) {
  yps = v;
  carry = 0;
  lastTick = performance.now();
  if (timer) clearTimeout(timer);
  timer = null;
  if (yps > 0) loop();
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
        lastChronicleId = -1;
        lastOwner = null;
        lastFrameYear = -1;
        lastCulture = 0;
        lastClimateVer = 0;
        undo.length = 0;
        post({ type: "ready", year: sim.year });
        sendFrame();
        break;
      case "speed":
        setSpeed(m.yearsPerSecond);
        break;
      case "step":
        if (!sim) return;
        for (let i = 0; i < m.years; i++) sim.step();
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
      case "inspect":
        if (!sim) return;
        post({ type: "inspect", reqId: m.reqId, info: inspect(sim.state, m.kind, m.id) });
        break;
    }
  } catch (err) {
    post({ type: "error", message: err instanceof Error ? `${err.message}\n${err.stack}` : String(err) });
  }
};
