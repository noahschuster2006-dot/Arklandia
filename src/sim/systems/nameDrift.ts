// Name drift (§26): every culture's speech changes. Now and then, about once in many generations, one
// sound change takes hold, and the culture's towns, Houses and new names all shift with it:
// Hopestrand → Hopstrand → Opstran → Ostra. Daughter cultures inherit the changes so far, then drift
// apart from their parents. Elves drift about five times slower.
import { SPECIES } from "../content";
import { emit } from "../chronicle";
import type { Rng } from "../rng";
import type { SimState } from "../state";
import { SOUND_CHANGES, shift } from "../soundChanges";

/** Every 5 years: maybe one culture's speech shifts. */
export function nameDriftStep(state: SimState, rng: Rng): void {
  for (const c of state.cultures) {
    // only living cultures drift: someone has to be speaking it
    const towns = state.settlements.filter((s) => s.alive && s.culture === c.id);
    if (!towns.length) continue;
    const gen = SPECIES[c.species]?.generation ?? 25;
    const slow = c.species === "ELF" ? 5 : c.species === "HALF_ELF" ? 2 : 1;
    // about one change in 16 generations on average; isolated cultures drift faster
    const p = (5 / gen) * (1 / 16) * (1 + Math.min(1, c.isolation / 500)) / slow;
    if (!rng.chance(p)) continue;
    const used = new Set(c.rules ?? []);
    const options = SOUND_CHANGES.filter((r) => !used.has(r.id));
    if (!options.length) continue;
    const rule = rng.pick(options);
    const changed: [string, string, number][] = [];
    for (const s of towns) {
      const next = shift(s.name, rule);
      if (next === s.name) continue;
      s.nameHistory.push({ name: s.name, year: state.year });
      changed.push([s.name, next, s.id]);
      // realms named for their capital follow it
      for (const f of state.factions) if (f.alive && f.capital === s.id && f.name.includes(s.name)) f.name = f.name.replace(s.name, next);
      s.name = next;
    }
    // Houses of the culture shift too (§26)
    for (const h of state.houses) {
      if (h.extinct >= 0 || h.culture !== c.id) continue;
      const next = shift(h.name, rule);
      if (next !== h.name) {
        (h.oldNames ??= []).push(h.name);
        h.name = next;
      }
    }
    const newName = shift(c.name, rule);
    if (newName !== c.name) c.name = newName;
    (c.rules ??= []).push(rule.id);
    c.soundChanges++;
    if (!changed.length) continue;
    const biggest = changed.map((x) => ({ x, pop: state.settlements[x[2]].pops.reduce((a, g) => a + g.count, 0) })).sort((a, b) => b.pop - a.pop);
    const [from, to] = biggest[0].x;
    const more = changed.length - 1;
    emit(state, {
      type: "name_drift", imp: biggest[0].pop > 8000 ? 3 : 2, tile: state.settlements[biggest[0].x[2]].tile,
      settlements: changed.slice(0, 6).map((x) => x[2]),
      text: `Over the generations the speech of the ${c.name} ${rule.desc}: ${from} came to be called ${to}${more ? `, and ${more} other town${more > 1 ? "s" : ""} changed ${more > 1 ? "their names" : "its name"} with it` : ""}.`,
    });
  }
}
