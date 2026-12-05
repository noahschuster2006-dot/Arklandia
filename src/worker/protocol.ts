// Messages between the UI thread and the simulation worker.
import type { CodexQuery } from "../sim/codex";
import type { SimSetup } from "../sim/state";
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
  | { type: "undo"; reqId: number }
  | { type: "glimpse"; reqId: number }
  | { type: "heavens"; reqId: number };

export type FromWorker =
  | { type: "ready"; year: number }
  | { type: "frame"; frame: Frame; yearsPerSecondActual: number }
  | { type: "inspect"; reqId: number; info: InspectInfo | null }
  | { type: "city"; reqId: number; info: CityInfo | null }
  | { type: "reply"; reqId: number; data: unknown }
  | { type: "error"; message: string };
