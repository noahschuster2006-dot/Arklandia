// Arms (§35.2): what a person carries. Filled out with the full catalog in M8f; for now the duel bonus by era.
import type { Character, SimState } from "../state";
import { maxEra } from "../util";

export interface Arm {
  name: string;
  /** added to duel skill */
  bonus: number;
}
export function armsOf(state: SimState, c: Character): Arm {
  const f = state.factions[c.faction];
  const era = f ? maxEra(f) : 1;
  return { name: "", bonus: 0.02 * era + (c.role === "general" || c.role === "ruler" ? 0.03 : 0) };
}
