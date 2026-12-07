// Achievements (§30): data-driven checks over the world (data/achievements.json), read-only. The worker asks every
// ten years which are earned; the UI keeps the unlocked ones across worlds, in the browser.
import achievementData from "../data/achievements.json";
import type { SimState } from "./state";
import { CF } from "./state";
import { TECH_INDEX } from "./content";
import { godOf } from "./god";
import { projectsOf } from "./systems/works";
import { livingMages } from "./systems/magic";
import { popBySpecies } from "./metrics";
import { playerOf } from "./faction";

export interface AchievementCheck {
  type: "year" | "first" | "tech" | "pop" | "species" | "stat" | "acts" | "custom";
  id?: string;
  key?: string;
  min?: number;
  max?: number;
  before?: number;
  after?: number;
  power?: string;
}
export interface AchievementDef {
  id: string;
  name: string;
  group: "watch" | "god" | "faction";
  desc: string;
  check: AchievementCheck;
}
export const ACHIEVEMENTS: AchievementDef[] = (achievementData as unknown as { achievements: AchievementDef[] }).achievements;

const firstYear = (state: SimState, key: string): number | undefined =>
  (state.ext.firstYears as Record<string, number> | undefined)?.[key] ?? (state.firsts as Record<string, number | undefined>)[key];

const CUSTOM: Record<string, (state: SimState, c: AchievementCheck) => boolean> = {
  neverBurned: (s) => s.year >= 10000 && !!s.settlements[0]?.alive && s.settlements[0].burned === 0,
  dragonless: (s) => s.year > 50 && s.livingDragons.length === 0 && s.eggs.length === 0,
  lastHouse: (s) => {
    const f = s.houses.filter((h) => h.isFounding);
    return f.length > 1 && f.filter((h) => h.extinct < 0).length === 1;
  },
  ostra: (s) => new Set((s.settlements[0]?.nameHistory ?? []).map((n) => n.name).concat(s.settlements[0]?.name ?? "")).size >= 4,
  riders: (s, c) => {
    let n = 0;
    for (const id of s.living) if (s.characters[id].flags & CF.RIDER) n++;
    return n >= (c.min ?? 1);
  },
  dragonKills: (s, c) => s.dragons.some((d) => d.kills >= (c.min ?? 1000)),
  oldCrown: (s, c) => s.factions.some((f) => {
    if (!f.alive || f.rulingHouse < 0) return false;
    const last = f.dynasties[f.dynasties.length - 1];
    const since = last && last.house === f.rulingHouse ? last.from : f.founded;
    return s.year - since >= (c.min ?? 1000);
  }),
  works: (s, c) => projectsOf(s).filter((p) => p.status === "done").length >= (c.min ?? 1),
  mages: (s, c) => livingMages(s).length >= (c.min ?? 1),
  // Faction Mode (§2.6)
  ruledYears: (s, c) => !!playerOf(s) && s.year - (playerOf(s)!.led[0]?.from ?? s.year) >= (c.min ?? 100),
  realmTowns: (s, c) => {
    const p = playerOf(s);
    return !!p && s.settlements.filter((t) => t.alive && t.faction === p.faction).length >= (c.min ?? 1);
  },
  firstStands: (s, c) => !!playerOf(s)?.firstStands && s.year >= (c.min ?? 5000),
  phoenix: (s) => (playerOf(s)?.led.length ?? 0) >= 2,
  realmRiders: (s, c) => {
    const p = playerOf(s);
    if (!p) return false;
    let n = 0;
    for (const id of s.livingDragons) if (s.dragons[id].rider >= 0 && s.characters[s.dragons[id].rider]?.faction === p.faction) n++;
    return n >= (c.min ?? 1);
  },
  realmTech: (s, c) => {
    const p = playerOf(s);
    const i = TECH_INDEX[c.key ?? ""];
    return !!p && i !== undefined && !!s.factions[p.faction]?.tech.known[i];
  },
  champions: (s, c) => godOf(s).champions.filter((id) => s.characters[id]?.died < 0).length >= (c.min ?? 1),
};

export function achieved(state: SimState, c: AchievementCheck): boolean {
  switch (c.type) {
    case "year": return state.year >= (c.min ?? 0);
    case "first": {
      const y = firstYear(state, c.key!);
      return y !== undefined && y >= -100000 && (c.before === undefined || y < c.before);
    }
    case "tech": {
      if (c.before !== undefined && state.year >= c.before) return false;
      const i = TECH_INDEX[c.id!];
      return i !== undefined && state.factions.some((f) => f.alive && f.tech.known[i]);
    }
    case "pop": {
      const p = popBySpecies(state);
      return Object.values(p).reduce((t, x) => t + x, 0) >= (c.min ?? 0);
    }
    case "species": return (popBySpecies(state)[c.id!] ?? 0) >= (c.min ?? 1);
    case "stat": return ((state.dragonStats as unknown as Record<string, number>)[c.id!] ?? 0) >= (c.min ?? 1);
    case "acts": {
      if (state.setup.player) return false; // a god's achievement
      const acts = godOf(state).acts.filter((a) => !a.power.startsWith("rule:") && (!c.power || a.power === c.power)).length;
      if (c.after !== undefined && state.year < c.after) return false;
      return acts >= (c.min ?? 0) && (c.max === undefined || acts <= c.max);
    }
    case "custom": return CUSTOM[c.id!]?.(state, c) ?? false;
  }
}

/** The ids earned in this world now (skipping those already known). */
export function earnedAchievements(state: SimState, known: Set<string>): string[] {
  const out: string[] = [];
  for (const a of ACHIEVEMENTS) if (!known.has(a.id) && achieved(state, a.check)) out.push(a.id);
  return out;
}
