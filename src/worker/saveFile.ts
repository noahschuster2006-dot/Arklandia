// Save files (M9b): the whole world as it stands, so a run can be put away and taken up again exactly.
// Format: "ARK1\n" + one JSON header line (setup, year, name…) + "\n" + gzip(JSON body). The header lets the UI
// read what a save is without unpacking it; the body holds the state, every random stream, sagas and the atlas.
// Typed arrays, Maps and Sets are tagged in the JSON so they come back as they were.

export interface SaveHeader {
  v: 1;
  name: string;
  year: number;
  seed: number;
  mode: string;
  saved: string;
  setup: Record<string, unknown>;
  /** the mods the world was made with (§30), as id@version */
  mods?: string[];
}

const MAGIC = "ARK1\n";

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b: string): Uint8Array {
  const s = atob(b);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const CTORS: Record<string, { new (b: ArrayBuffer): ArrayBufferView }> = {
  Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array,
};

function replacer(this: unknown, _k: string, v: unknown): unknown {
  if (ArrayBuffer.isView(v) && !(v instanceof DataView)) {
    const view = v as unknown as { buffer: ArrayBuffer; byteOffset: number; byteLength: number; constructor: { name: string } };
    return { __ta: view.constructor.name, b: toB64(new Uint8Array(view.buffer, view.byteOffset, view.byteLength)) };
  }
  if (v instanceof Map) return { __map: [...v] };
  if (v instanceof Set) return { __set: [...v] };
  if (typeof v === "number" && !Number.isFinite(v)) return { __num: String(v) };
  return v;
}
function reviver(_k: string, v: unknown): unknown {
  if (v && typeof v === "object") {
    const t = v as Record<string, unknown>;
    if (typeof t.__ta === "string") {
      const bytes = fromB64(t.b as string);
      return new CTORS[t.__ta](bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    }
    if (Array.isArray(t.__map)) return new Map(t.__map as [unknown, unknown][]);
    if (Array.isArray(t.__set)) return new Set(t.__set);
    if (typeof t.__num === "string") return Number(t.__num);
  }
  return v;
}

async function gzip(text: string): Promise<Blob> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}
async function gunzip(blob: Blob): Promise<string> {
  const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

export async function writeSave(header: SaveHeader, body: unknown): Promise<Blob> {
  const packed = await gzip(JSON.stringify(body, replacer));
  return new Blob([MAGIC, JSON.stringify(header) + "\n", packed], { type: "application/octet-stream" });
}

/** the header alone (cheap: reads only the first line) */
export async function readSaveHeader(file: Blob): Promise<SaveHeader | null> {
  const head = await file.slice(0, Math.min(file.size, 64 * 1024)).text();
  if (!head.startsWith(MAGIC)) return null;
  const end = head.indexOf("\n", MAGIC.length);
  if (end < 0) return null;
  try {
    return JSON.parse(head.slice(MAGIC.length, end)) as SaveHeader;
  } catch {
    return null;
  }
}

export async function readSaveBody<T>(file: Blob): Promise<T> {
  const head = await file.slice(0, Math.min(file.size, 64 * 1024)).text();
  const end = head.indexOf("\n", MAGIC.length);
  // the header is ASCII-safe JSON? not necessarily: measure its byte length, not its character length
  const headerBytes = new TextEncoder().encode(head.slice(0, end + 1)).length;
  return JSON.parse(await gunzip(file.slice(headerBytes)), reviver) as T;
}
