// UI-side handle on the simulation worker.
import type { SimSetup } from "../sim/state";
import type { CityInfo, Frame, InspectInfo, Ref } from "../sim/view";
import type { FromWorker, ToWorker } from "../worker/protocol";

export class SimClient {
  private worker: Worker;
  private reqId = 0;
  private pending = new Map<number, (i: InspectInfo | null) => void>();
  private pendingCity = new Map<number, (i: CityInfo | null) => void>();
  onFrame: (f: Frame, rate: number) => void = () => {};
  onReady: () => void = () => {};

  constructor() {
    this.worker = new Worker(new URL("../worker/simWorker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (ev: MessageEvent<FromWorker>) => {
      const m = ev.data;
      if (m.type === "frame") this.onFrame(m.frame, m.yearsPerSecondActual);
      else if (m.type === "ready") this.onReady();
      else if (m.type === "inspect") {
        this.pending.get(m.reqId)?.(m.info);
        this.pending.delete(m.reqId);
      } else if (m.type === "city") {
        this.pendingCity.get(m.reqId)?.(m.info);
        this.pendingCity.delete(m.reqId);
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
  inspect(kind: Ref["kind"], id: number): Promise<InspectInfo | null> {
    const reqId = ++this.reqId;
    return new Promise((res) => {
      this.pending.set(reqId, res);
      this.send({ type: "inspect", reqId, kind, id });
    });
  }
}
