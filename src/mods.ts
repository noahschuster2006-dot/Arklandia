// Mod support (§30): a mod is a JSON file that adds to or overrides the game's content files (races, variants,
// elements, dragon species, mounts, techs, Great Works, god powers, start modes, achievements…). Mods load in order
// before anything else runs, on the page and in the simulation worker alike, so every module sees the merged data.
//
//   { "id": "longer-dragons", "name": "Longer-lived dragons", "version": "1.0", "order": 10,
//     "data": { "dragons.json": { "species": [ { "id": "MAGMA_WYRM", "lifespan": 1600 } ] } } }
//
// Lists of things with an "id" are merged item by item: an existing id is overridden field by field, a new id is
// added (it must carry every field the existing items all have), and { "id": …, "$remove": true } takes one out.
// Other values replace what is there, if they are of the same kind. Problems are reported, and the bad part skipped.
import { DATA } from "./data/registry";

export interface ModFile {
  id: string;
  name?: string;
  version?: string;
  /** lower loads first (default 100) */
  order?: number;
  description?: string;
  data: Record<string, Record<string, unknown>>;
}
export interface ModEntry {
  mod: ModFile;
  enabled: boolean;
  /** "folder": from the game's mods folder; "imported": added in the browser */
  source: "folder" | "imported";
}
export interface ModReport {
  applied: string[];
  errors: string[];
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
const kind = (x: unknown) => (Array.isArray(x) ? "array" : x === null ? "null" : typeof x);

function merge(target: Obj, patch: Obj, path: string, errors: string[]): void {
  for (const [k, pv] of Object.entries(patch)) {
    const tv = target[k];
    const at = `${path}.${k}`;
    if (Array.isArray(tv) && Array.isArray(pv) && tv.length && tv.every((x) => isObj(x) && "id" in x)) {
      mergeList(tv as Obj[], pv, at, errors);
    } else if (isObj(tv) && isObj(pv)) {
      merge(tv, pv, at, errors);
    } else if (tv === undefined || kind(tv) === kind(pv)) {
      target[k] = pv;
    } else {
      errors.push(`${at}: expected ${kind(tv)}, got ${kind(pv)}`);
    }
  }
}

function mergeList(list: Obj[], items: unknown[], path: string, errors: string[]): void {
  // the fields every existing entry has: a new entry needs them all
  const required = Object.keys(list[0]).filter((k) => list.every((x) => k in x));
  for (const it of items) {
    if (!isObj(it) || (typeof it.id !== "string" && typeof it.id !== "number")) {
      errors.push(`${path}: an entry without an "id" was skipped`);
      continue;
    }
    const i = list.findIndex((x) => x.id === it.id);
    if (it.$remove) {
      if (i >= 0) list.splice(i, 1);
      else errors.push(`${path}: nothing with id ${String(it.id)} to remove`);
      continue;
    }
    if (i >= 0) {
      merge(list[i], it, `${path}[${String(it.id)}]`, errors);
      continue;
    }
    const missing = required.filter((k) => !(k in it));
    if (missing.length) {
      errors.push(`${path}: new entry ${String(it.id)} is missing ${missing.join(", ")}; skipped`);
      continue;
    }
    list.push(it);
  }
}

/** Check a parsed file is a mod at all (before it is stored). */
export function validateMod(x: unknown): string | null {
  if (!isObj(x)) return "not a JSON object";
  if (typeof x.id !== "string" || !x.id) return 'it needs an "id"';
  if (!isObj(x.data)) return 'it needs a "data" object of content files';
  const unknown = Object.keys(x.data).filter((f) => !DATA[f]);
  if (unknown.length) return `unknown content file${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}`;
  return null;
}

/** Merge the enabled mods, in load order, into the content. Call once, before the game's modules load. */
export function applyMods(mods: ModFile[]): ModReport {
  const report: ModReport = { applied: [], errors: [] };
  const sorted = [...mods].sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.id.localeCompare(b.id));
  for (const m of sorted) {
    const bad = validateMod(m);
    if (bad) {
      report.errors.push(`${m.id ?? "?"}: ${bad}`);
      continue;
    }
    const errs: string[] = [];
    for (const [file, patch] of Object.entries(m.data)) merge(DATA[file], patch, `${m.id}: ${file}`, errs);
    report.errors.push(...errs);
    report.applied.push(`${m.id}${m.version ? `@${m.version}` : ""}`);
  }
  return report;
}

// ---- where mods come from (the page only) --------------------------------------------------------------------------
const KEY = "arklandia.mods";

/** The mods this browser knows: the game's mods folder (listed in mods/index.json) and imported files. */
export async function loadModList(): Promise<ModEntry[]> {
  let saved: { mod: ModFile; enabled: boolean; source: "folder" | "imported" }[] = [];
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    saved = [];
  }
  const enabledOf = new Map(saved.map((e) => [e.mod.id, e.enabled]));
  const out: ModEntry[] = saved.filter((e) => e.source === "imported");
  // the mods folder beside the game: mods/index.json lists its files
  try {
    const res = await fetch(new URL("mods/index.json", document.baseURI), { cache: "no-store" });
    if (res.ok) {
      const idx = (await res.json()) as { mods?: string[] };
      for (const name of idx.mods ?? []) {
        try {
          const r = await fetch(new URL(`mods/${name}`, document.baseURI), { cache: "no-store" });
          if (!r.ok) continue;
          const mod = (await r.json()) as ModFile;
          if (validateMod(mod) || out.some((e) => e.mod.id === mod.id)) continue;
          out.push({ mod, enabled: enabledOf.get(mod.id) ?? true, source: "folder" });
        } catch {
          /* a broken file is shown as missing */
        }
      }
    }
  } catch {
    /* no folder (or opened from a file): only imported mods */
  }
  return out;
}

export function saveModList(list: ModEntry[]): void {
  try {
    // folder mods are remembered only for their on/off switch
    localStorage.setItem(KEY, JSON.stringify(list.map((e) => (e.source === "folder" ? { ...e, mod: { id: e.mod.id, data: {} } } : e))));
  } catch {
    /* storage full or private mode */
  }
}
