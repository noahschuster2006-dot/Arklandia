// Messages between the UI thread and the simulation worker.
import type { CodexQuery } from "../sim/codex";
import type { SimSetup } from "../sim/state";
import type { SagaMember, SagaStops } from "../sim/sagas";
import type { CityInfo, Frame, InspectInfo, Ref } from "../sim/view";

export type ToWorker =
  | { type: "init"; setup: Partial<SimSetup> }
  | { type: "speed"; yearsPerSecond: number } // 0 = paused, Infinity = as fast as possible
  | { type: "step"; years: number }
  | { type: "inspect"; reqId: number; kind: Ref["kind"]; id: number }
  | { type: "city"; reqId: number; id: number }
  | { type: "codex"; reqId: number; query: CodexQuery }
  | { type: "techTree"; reqId: number; id: number }
  | { type: "overview"; reqId: number }
  | { type: "cultureMap"; reqId: number; id: number }
  | { type: "cast"; reqId: number; power: string; target: number; param?: string }
  | { type: "castAt"; reqId: number; power: string; tile: number; param?: string }
  | { type: "undo"; reqId: number }
  | { type: "glimpse"; reqId: number }
  | { type: "heavens"; reqId: number }
  // Saga Mode (§34): following stories never changes history, so none of these are acts
  | { type: "follow"; reqId: number; members: SagaMember[]; name?: string; hook?: string }
  | { type: "unfollow"; id: number }
  | { type: "sagaStops"; id: number; stops: SagaStops }
  | { type: "sagaMode"; on: boolean; great: boolean }
  | { type: "saga"; reqId: number; id: number }
  | { type: "stories"; reqId: number }
  | { type: "catalog"; reqId: number }
  | { type: "atlas"; reqId: number }
  | { type: "familyTree"; reqId: number; house: number }
  | { type: "legends"; reqId: number }
  | { type: "wiki"; reqId: number; title: string }
  // save files (M9b): the worker packs the world; loading rebuilds it from the file
  | { type: "save"; reqId: number; name: string }
  | { type: "load"; reqId: number; file: Blob };

export type FromWorker =
  | { type: "ready"; year: number }
  | { type: "frame"; frame: Frame; yearsPerSecondActual: number }
  /** the day of the year (0–364) between yearly ticks (§41.1) */
  | { type: "clock"; year: number; day: number }
  | { type: "inspect"; reqId: number; info: InspectInfo | null }
  | { type: "city"; reqId: number; info: CityInfo | null }
  | { type: "reply"; reqId: number; data: unknown }
  /** time stopped for a Decisive Moment (§34.3) */
  | { type: "held"; ids: number[] }
  | { type: "error"; message: string };
