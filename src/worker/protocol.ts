// Messages between the UI thread and the simulation worker.
import type { SimSetup } from "../sim/state";
import type { Frame, InspectInfo, Ref } from "../sim/view";

export type ToWorker =
  | { type: "init"; setup: Partial<SimSetup> }
  | { type: "speed"; yearsPerSecond: number } // 0 = paused, Infinity = as fast as possible
  | { type: "step"; years: number }
  | { type: "inspect"; reqId: number; kind: Ref["kind"]; id: number };

export type FromWorker =
  | { type: "ready"; year: number }
  | { type: "frame"; frame: Frame; yearsPerSecondActual: number }
  | { type: "inspect"; reqId: number; info: InspectInfo | null }
  | { type: "error"; message: string };
