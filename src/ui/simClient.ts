import type { CatalogView } from "../sim/catalog";
// UI-side handle on the simulation worker.
import type { AtlasData } from "../sim/atlas";
import type { FamilyTree } from "../sim/familyTree";
import type { Legend, WikiData } from "../sim/legends";
import type { HeavensSummary } from "../sim/heavensView";
import type { ChronicleEntry } from "../sim/state";
import type { CodexQuery, CodexResult, TechTree, WorldOverview } from "../sim/codex";
import type { CultureMap } from "../sim/knownWorld";
import type { SimSetup } from "../sim/state";
import type { MomentView, Saga, SagaBrief, SagaMember, SagaStops, StoryHint } from "../sim/sagas";

export interface SagaDetail {
  brief: SagaBrief;
  timeline: ChronicleEntry[];
  moments: MomentView[];
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
import type { CityInfo, Frame, InspectInfo, Ref } from "../sim/view";
import type { FromWorker, ToWorker } from "../worker/protocol";

export class SimClient {
  private worker: Worker;
  private reqId = 0;
  private pending = new Map<number, (i: InspectInfo | null) => void>();
  private pendingCity = new Map<number, (i: CityInfo | null) => void>();
  private pendingReply = new Map<number, (d: unknown) => void>();
  onFrame: (f: Frame, rate: number) => void = () => {};
  /** the calendar day between yearly ticks (§41.1) */
  onClock: (year: number, day: number) => void = () => {};
  onReady: () => void = () => {};
  /** time stopped for Decisive Moments (§34.3) */
  onHeld: (ids: number[]) => void = () => {};

  constructor() {
    this.worker = new Worker(new URL("../worker/boot.ts", import.meta.url), { type: "module" });
    // the worker merges the same mods as the page before it loads the simulation (§30)
    this.worker.postMessage({ type: "mods", mods: globalThis.__arkMods?.active ?? [] });
    this.worker.onmessage = (ev: MessageEvent<FromWorker>) => {
      const m = ev.data;
      if (m.type === "frame") this.onFrame(m.frame, m.yearsPerSecondActual);
      else if (m.type === "clock") this.onClock(m.year, m.day);
      else if (m.type === "ready") this.onReady();
      else if (m.type === "held") this.onHeld(m.ids);
      else if (m.type === "inspect") {
        this.pending.get(m.reqId)?.(m.info);
        this.pending.delete(m.reqId);
      } else if (m.type === "city") {
        this.pendingCity.get(m.reqId)?.(m.info);
        this.pendingCity.delete(m.reqId);
      } else if (m.type === "reply") {
        this.pendingReply.get(m.reqId)?.(m.data);
        this.pendingReply.delete(m.reqId);
      } else if (m.type === "error") console.error("[sim]", m.message);
    };
  }

  private send(m: ToWorker) {
    this.worker.postMessage(m);
  }
  init(setup: Partial<SimSetup>) {
    this.send({ type: "init", setup });
  }
  setSpeed(yearsPerSecond: number) {
    this.send({ type: "speed", yearsPerSecond });
  }
  step(years = 1) {
    this.send({ type: "step", years });
  }
  city(id: number): Promise<CityInfo | null> {
    const reqId = ++this.reqId;
    return new Promise((res) => {
      this.pendingCity.set(reqId, res);
      this.send({ type: "city", reqId, id });
    });
  }
  private ask<T>(m: DistributiveOmit<Extract<ToWorker, { reqId: number }>, "reqId">): Promise<T> {
    const reqId = ++this.reqId;
    return new Promise((res) => {
      this.pendingReply.set(reqId, res as (d: unknown) => void);
      this.send({ ...m, reqId } as ToWorker);
    });
  }
  codex(query: CodexQuery): Promise<CodexResult> {
    return this.ask({ type: "codex", query });
  }
  techTree(id: number): Promise<TechTree | null> {
    return this.ask({ type: "techTree", id });
  }
  cultureMap(id: number): Promise<CultureMap | null> {
    return this.ask({ type: "cultureMap", id });
  }
  heavens(): Promise<HeavensSummary> {
    return this.ask({ type: "heavens" });
  }
  overview(): Promise<WorldOverview> {
    return this.ask({ type: "overview" });
  }
  cast(power: string, target: number, param?: string): Promise<{ ok: boolean; msg: string; undo: number }> {
    return this.ask({ type: "cast", power, target, param });
  }
  /** cast a power at a place on the map; the worker finds the town, realm, volcano or person it touches */
  castAt(power: string, tile: number, param?: string): Promise<{ ok: boolean; msg: string; undo: number; target: number }> {
    return this.ask({ type: "castAt", power, tile, param });
  }
  undo(): Promise<{ ok: boolean; msg: string; undo: number; lastId?: number }> {
    return this.ask({ type: "undo" });
  }
  glimpse(): Promise<{ ok: boolean; msg: string; events: ChronicleEntry[] }> {
    return this.ask({ type: "glimpse" });
  }
  // ---- Saga Mode (§34) ----
  follow(members: SagaMember[], name?: string, hook?: string): Promise<Saga> {
    return this.ask({ type: "follow", members, name, hook });
  }
  unfollow(id: number) {
    this.send({ type: "unfollow", id });
  }
  sagaStops(id: number, stops: SagaStops) {
    this.send({ type: "sagaStops", id, stops });
  }
  sagaMode(on: boolean, great: boolean) {
    this.send({ type: "sagaMode", on, great });
  }
  saga(id: number): Promise<SagaDetail | null> {
    return this.ask({ type: "saga", id });
  }
  legends(): Promise<Legend[]> {
    return this.ask({ type: "legends" }) as Promise<Legend[]>;
  }
  wiki(title: string): Promise<WikiData> {
    return this.ask({ type: "wiki", title }) as Promise<WikiData>;
  }
  familyTree(house: number): Promise<FamilyTree | null> {
    return this.ask({ type: "familyTree", house }) as Promise<FamilyTree | null>;
  }
  save(name: string): Promise<Blob> {
    return this.ask({ type: "save", name }) as Promise<Blob>;
  }
  load(file: Blob): Promise<{ year: number } | { error: string }> {
    return this.ask({ type: "load", file }) as Promise<{ year: number } | { error: string }>;
  }
  atlas(): Promise<AtlasData> {
    return this.ask({ type: "atlas" }) as Promise<AtlasData>;
  }
  catalog(): Promise<CatalogView> {
    return this.ask({ type: "catalog" }) as Promise<CatalogView>;
  }
  stories(): Promise<StoryHint[]> {
    return this.ask({ type: "stories" });
  }
  inspect(kind: Ref["kind"], id: number): Promise<InspectInfo | null> {
    const reqId = ++this.reqId;
    return new Promise((res) => {
      this.pending.set(reqId, res);
      this.send({ type: "inspect", reqId, kind, id });
    });
  }
}
