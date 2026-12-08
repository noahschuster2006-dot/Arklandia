// The Songbook (§42.2): 500 fantasy songs, composed in the player from recipes in src/data/songbook.json and played
// live with Web Audio. Each recipe (style, key, mode, tempo, meter, form, instruments, seed) always gives the same
// song: its motifs, phrases, harmony, bass, accompaniment, drums and second-pass countermelody are worked out
// here from the seed. Plucked strings use a Karplus–Strong model; winds, bows, horns and voices are filtered
// oscillators with breath, vibrato and formants. No recordings, so the whole catalogue costs a few kilobytes.
import data from "../data/songbook.json";

export interface SongDef {
  id: string; n: number; title: string; style: string; root: number; mode: string; bpm: number; meter: string; form: string;
  lead: string; counter: string; accomp: string; bass: string; perc: string; seed: number;
}
export const SONGS = data.songs as SongDef[];
export const STYLES = data.styles as Record<string, { name: string; mood: string[] }>;
export const SONG_BY_ID: Record<string, SongDef> = Object.fromEntries(SONGS.map((s) => [s.id, s]));

const MODES: Record<string, number[]> = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  minorPent: [0, 3, 5, 7, 10],
};
const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const MODE_NAMES: Record<string, string> = { ionian: "major", dorian: "Dorian", phrygian: "Phrygian", lydian: "Lydian", mixolydian: "Mixolydian", aeolian: "minor", phrygianDominant: "Phrygian dominant", pentatonic: "pentatonic", minorPent: "minor pentatonic" };
export const keyName = (s: SongDef) => `${NOTE_NAMES[s.root % 12]} ${MODE_NAMES[s.mode] ?? s.mode}`;
export const INSTRUMENT_NAMES: Record<string, string> = {
  fiddle: "fiddle", whistle: "tin whistle", low_whistle: "low whistle", flute: "wooden flute", recorder: "recorder", pipes: "pipes", reed: "reed pipe",
  voice: "voice", low_voice: "low voice", horn: "horn", cello: "cello", strings_lead: "strings", harp: "harp", bells: "bells", dulcimer: "dulcimer", lute_lead: "lute",
};

// ---- composing ---------------------------------------------------------------------------------------------------
/** one note or hit: t and d in eighth notes from the song's start */
export interface Ev { t: number; d: number; inst: string; m: number; v: number }
export interface Composed { events: Ev[]; eighths: number; spe: number; bar: number; gain: number }
/** evens out loudness between styles (measured by rendering each offline: quiet harps and bells come up) */
const STYLE_GAIN: Record<string, number> = { lullaby: 1.6, desert: 1.6, ballad: 1.45, court: 1.5, forge: 1.5, elven: 1.45, dragon: 1.4, pilgrim: 1.3, mystic: 1.1, lament: 1.1 };

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// four-bar progressions as scale degrees (0 = tonic)
const PROGS7 = [[0, 3, 4, 0], [0, 5, 3, 4], [0, 4, 5, 3], [0, 6, 5, 6], [0, 3, 0, 4], [0, 2, 3, 4], [0, 5, 1, 4], [0, 6, 3, 4], [0, 3, 6, 0], [5, 3, 0, 4], [0, 1, 0, 6], [3, 4, 0, 0]];
const PROGS5 = [[0, 3, 4, 0], [0, 2, 3, 0], [0, 4, 3, 0], [0, 3, 2, 4], [0, 1, 3, 0]];
const B_PROGS7 = [[3, 4, 0, 5], [5, 3, 4, 4], [3, 0, 3, 4], [6, 3, 6, 4], [5, 6, 3, 4], [3, 5, 1, 4]];
const B_PROGS5 = [[3, 4, 2, 4], [2, 3, 0, 4], [4, 3, 1, 4]];

/** rhythm cells within one beat group, in eighths */
const CELLS_DUPLE = { slow: [[2], [2], [1, 1], [4]], mid: [[2], [1, 1], [1, 1], [3, 1], [4]], fast: [[1, 1], [1, 1], [2], [0.5, 0.5, 1]] };
const CELLS_TRIPLE = { slow: [[3], [2, 1], [3]], mid: [[2, 1], [1, 1, 1], [3]], fast: [[1, 1, 1], [1, 1, 1], [2, 1]] };

/** the octave each instrument plays a tune in, above the song's root (roots are D3–A3) */
const REGISTER: Record<string, number> = { fiddle: 1, flute: 1, recorder: 1, whistle: 1, low_whistle: 1, pipes: 1, reed: 1, voice: 1, low_voice: 0, horn: 0, cello: 0, strings_lead: 1, harp: 1, bells: 2, dulcimer: 1, lute_lead: 1 };

export function compose(song: SongDef): Composed {
  const r = mulberry(song.seed);
  const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)];
  const steps = MODES[song.mode] ?? MODES.dorian;
  const n = steps.length;
  const midi = (deg: number, oct = 0) => song.root + steps[((deg % n) + n) % n] + 12 * (Math.floor(deg / n) + oct);
  const compound = song.meter === "6/8";
  const bar = song.meter === "4/4" ? 8 : 6;
  const groups = compound ? [3, 3] : song.meter === "3/4" ? [2, 2, 2] : [2, 2, 2, 2];
  const spe = compound ? 60 / song.bpm / 2.4 : 60 / song.bpm / 2;
  const pace = song.bpm >= 112 ? "fast" : song.bpm <= 72 ? "slow" : "mid";
  const cells = compound ? CELLS_TRIPLE[pace] : CELLS_DUPLE[pace];
  const progs = n === 5 ? PROGS5 : PROGS7, bprogs = n === 5 ? B_PROGS5 : B_PROGS7;
  const tonicHigh = n; // the tonic an octave up, in degrees

  // a bar's rhythm: beat groups filled with cells (some two-group cells span the bar)
  const rhythm = (): number[] => {
    const out: number[] = [];
    let gi = 0;
    while (gi < groups.length) {
      const g = groups[gi];
      const c = pick(cells);
      const sum = c.reduce((x, y) => x + y, 0);
      if (sum === g) { out.push(...c); gi++; }
      else if (sum === g * 2 && gi + 1 < groups.length) { out.push(...c); gi += 2; } // a long cell spans two beats
      else { out.push(g); gi++; }
    }
    return out;
  };
  // a motif: two bars of rhythm and a contour of steps
  interface Motif { rh: number[][]; moves: number[] }
  const motif = (): Motif => {
    const rh = [rhythm(), rhythm()];
    const count = rh[0].length + rh[1].length;
    const moves: number[] = [];
    let dir = r() < 0.5 ? 1 : -1;
    for (let i = 0; i < count; i++) {
      if (r() < 0.25) dir = -dir;
      const leap = r() < 0.18 ? 2 + Math.floor(r() * 2) : r() < 0.15 ? 0 : 1;
      moves.push(dir * leap);
    }
    return { rh, moves };
  };
  const chordTones = (c: number) => [c, c + 2, c + 4, c + n, c + 2 - n, c + 4 - n, c + n + 2];
  const nearestChordTone = (deg: number, c: number) => chordTones(c).reduce((b, x) => (Math.abs(x - deg) < Math.abs(b - deg) ? x : b), c);

  // ---- the sections: A, B, C, each eight bars with chords and a melody ----
  interface Section { chords: number[]; mel: { t: number; d: number; deg: number }[] }
  const makeSection = (kind: "A" | "B" | "C", lift: number): Section => {
    const p1 = kind === "A" ? pick(progs) : pick(bprogs);
    const p2 = [...(kind === "A" ? (r() < 0.6 ? p1 : pick(progs)) : pick(progs))];
    // A closes on the tonic, B and C on the fifth (a half cadence that leads home)
    if (kind === "A") { p2[2] = n === 5 ? 3 : 4; p2[3] = 0; } else p2[3] = n === 5 ? 3 : 4;
    const chords = [...p1, ...p2];
    const m1 = motif(), m2 = r() < 0.5 ? motif() : m1;
    const mel: Section["mel"] = [];
    let deg = (kind === "A" ? pick([2, 4, tonicHigh]) : pick([4, tonicHigh, tonicHigh + 2])) + lift;
    for (let b = 0; b < 8; b++) {
      const c = chords[b];
      let t = b * bar;
      if (b === 7) {
        // the cadence: a long note on the goal
        const goal = kind === "A" ? (deg > 4 + lift ? tonicHigh : 0) : nearestChordTone(deg, c);
        mel.push({ t, d: bar, deg: goal });
        deg = goal;
        continue;
      }
      // bars 0–1 state the motif, 2–3 answer it from the new chord, 4–5 vary it, 6 heads for the cadence
      const m = b < 4 ? m1 : m2;
      const rh = b === 6 ? rhythm() : m.rh[b % 2];
      const base = (b % 2) * m.rh[0].length;
      rh.forEach((d, i) => {
        const strong = i === 0 || t % bar === 0 || (!compound && t % 4 === 0) || (compound && t % 3 === 0 && d >= 2);
        let mv = m.moves[(base + i) % m.moves.length];
        if (b >= 4 && b < 6 && i === rh.length - 1) mv = -mv; // the variation turns the tail
        deg += mv;
        if (strong) deg = nearestChordTone(deg, c);
        // keep it singable
        if (deg > tonicHigh + 4 + lift) deg -= n;
        if (deg < -2) deg += n;
        mel.push({ t, d, deg });
        t += d;
      });
    }
    return { chords, mel };
  };
  const secs: Record<string, Section> = { A: makeSection("A", 0), B: makeSection("B", 1), C: makeSection("C", 0) };

  // ---- arrangement: intro, the form two or three times, outro ----
  const ev: Ev[] = [];
  const counterKind = pick(["thirds", "sustain", "echo"]);
  const accomp = song.accomp, bassKind = song.bass;
  const leadOct = REGISTER[song.lead] ?? 1;
  const counterOct = REGISTER[song.counter] ?? 1;
  const formBars = song.form.length * 8;
  const passes = Math.max(2, Math.min(4, Math.ceil(150 / (formBars * bar * spe))));
  let at = 0;
  const playChords = (chords: number[], from: number, vel: number, bars = chords.length) => {
    for (let b = 0; b < bars; b++) {
      const c = chords[b % chords.length], t0 = from + b * bar;
      // bass
      if (bassKind === "pluck_bass") {
        ev.push({ t: t0, d: bar / 2, inst: "pluck_bass", m: midi(c, -2), v: vel });
        ev.push({ t: t0 + bar / 2, d: bar / 2, inst: "pluck_bass", m: midi(c + (r() < 0.5 ? 4 : 0), -2), v: vel * 0.8 });
      } else if (bassKind === "cello") ev.push({ t: t0, d: bar, inst: "cello", m: midi(c, -2), v: vel * 0.8 });
      else if (bassKind === "harp_bass") ev.push({ t: t0, d: bar, inst: "harp", m: midi(c, -2), v: vel * 0.9 });
      // accompaniment
      if (accomp.endsWith("_arp")) {
        const inst = accomp === "harp_arp" ? "harp" : accomp === "lute_arp" ? "lute" : "dulcimer";
        const pat = [c, c + 2, c + 4, c + n, c + 4, c + 2, c + n + 2, c + 4];
        const stepLen = compound ? 1 : bar === 6 ? 1 : 1;
        for (let i = 0; i < bar / stepLen; i++) ev.push({ t: t0 + i * stepLen, d: stepLen * 2, inst, m: midi(pat[i % pat.length], -1), v: vel * (i === 0 ? 0.75 : 0.5) });
      } else if (accomp === "lute_strum") {
        const hits = compound ? [0, 3] : bar === 6 ? [0, 2, 4] : [0, 2, 4, 6];
        hits.forEach((h, i) => [c, c + 2, c + 4, c + n].forEach((d, k) => ev.push({ t: t0 + h + k * 0.06, d: 1.5, inst: "lute", m: midi(d, -1), v: vel * (i === 0 ? 0.55 : 0.38) })));
      } else {
        // a held chord: strings or choir
        const inst = accomp;
        [c, c + 2, c + 4].forEach((d) => ev.push({ t: t0, d: bar, inst, m: midi(d, accomp === "low_choir" ? -2 : -1), v: vel * 0.6 }));
      }
    }
  };
  const drums = (from: number, bars: number, vel: number, full: boolean) => {
    const p = song.perc;
    if (p === "none") return;
    for (let b = 0; b < bars; b++) {
      const t0 = from + b * bar;
      const H = (o: number, inst: string, v: number) => ev.push({ t: t0 + o, d: 1, inst, m: 0, v: v * vel });
      switch (p) {
        case "bodhran":
          if (compound) { H(0, "frame", 0.9); H(2, "frame_hi", 0.4); H(3, "frame", 0.6); H(5, "frame_hi", 0.4); }
          else for (let i = 0; i < bar; i++) H(i, i % 4 === 0 ? "frame" : "frame_hi", i % 4 === 0 ? 0.9 : 0.35);
          break;
        case "tambourine":
          H(0, "frame", 0.8);
          for (let i = compound ? 3 : 2; i < bar; i += compound ? 3 : 4) H(i, "jingle", 0.5);
          if (full) H(bar - 1, "jingle", 0.3);
          break;
        case "frame_soft":
          H(0, "frame", 0.45);
          if (bar === 8) H(4, "frame", 0.3);
          break;
        case "chimes":
          if (b % 2 === 0) ev.push({ t: t0 + (b % 4) * 0.5, d: 4, inst: "chime", m: midi(pick([0, 2, 4, n]), 2), v: 0.35 * vel });
          break;
        case "anvil":
          H(0, "kick", 0.7); H(bar / 2, "anvil", 0.5);
          if (full) H(bar - 2, "anvil", 0.3);
          break;
        case "march":
          H(0, "kick", 0.7);
          if (bar === 8) { H(2, "snare", 0.5); H(4, "kick", 0.5); H(6, "snare", 0.5); if (full && b % 2) { H(7, "snare", 0.3); H(7.5, "snare", 0.3); } }
          else { H(2, "snare", 0.45); H(4, "snare", 0.45); }
          break;
        case "war_drums":
          for (let i = 0; i < bar; i += compound ? 3 : 2) H(i, "tom", i === 0 ? 1 : 0.55);
          if (full) { H(bar - 1, "tom", 0.4); H(bar - 0.5, "tom", 0.45); }
          H(0, "kick", 0.8);
          break;
        case "timpani":
          if (b % 2 === 0) ev.push({ t: t0, d: bar, inst: "timpani", m: midi(0, -2), v: 0.9 * vel });
          else if (full) { ev.push({ t: t0 + bar - 2, d: 1, inst: "timpani", m: midi(n === 5 ? 3 : 4, -3), v: 0.5 * vel }); ev.push({ t: t0 + bar - 1, d: 1, inst: "timpani", m: midi(n === 5 ? 3 : 4, -3), v: 0.6 * vel }); }
          break;
        case "stomp":
          H(0, "kick", 0.8); H(compound ? 3 : 4, "clap", 0.55);
          if (bar === 8) H(6, "kick", 0.4);
          break;
        case "tabor":
          H(0, "frame", 0.6); H(compound ? 3 : 2, "snare", 0.25);
          if (bar === 8) H(4, "frame", 0.4);
          break;
        case "darbuka":
          H(0, "doum", 0.9); H(compound ? 2 : 3, "tek", 0.5); H(compound ? 3 : 4, "doum", 0.6); H(compound ? 5 : 6, "tek", 0.5);
          if (full && bar === 8) H(7, "tek", 0.35);
          break;
      }
    }
  };

  // intro: two bars of harmony (and the drone for pipes)
  const introChords = [0, 0];
  playChords(introChords, at, 0.6);
  at += 2 * bar;
  for (let pass = 0; pass < passes; pass++) {
    const full = pass > 0;
    const vel = pass === 0 ? 0.82 : 1;
    let prev = "";
    for (const k of song.form) {
      const s = secs[k] ?? secs.A;
      playChords(s.chords, at, vel);
      drums(at, 8, vel * (pass === 0 && k === song.form[0] && prev === "" ? 0.6 : 1), full);
      // the tune: on the first statement of A in the first pass, the lead alone; after, the counter joins
      for (const m of s.mel) ev.push({ t: at + m.t, d: Math.max(0.6, m.d * 0.95), inst: song.lead, m: midi(m.deg, leadOct), v: vel });
      const counterOn = full || k !== "A";
      if (counterOn) {
        if (counterKind === "thirds") for (const m of s.mel) ev.push({ t: at + m.t, d: Math.max(0.6, m.d * 0.95), inst: song.counter, m: midi(m.deg - 2, counterOct), v: vel * 0.5 });
        else if (counterKind === "echo") for (const m of s.mel) { if (m.d >= 2 || m.t % bar === 0) ev.push({ t: at + m.t + (compound ? 3 : 2), d: Math.min(2, m.d), inst: song.counter, m: midi(m.deg + (n === 5 ? 2 : 4), counterOct - 1), v: vel * 0.35 }); }
        else s.chords.forEach((c, b) => { ev.push({ t: at + b * bar, d: bar / 2, inst: song.counter, m: midi(c + 4, counterOct), v: vel * 0.4 }); ev.push({ t: at + b * bar + bar / 2, d: bar / 2, inst: song.counter, m: midi(c + 2 + (b % 2 ? n : 0), counterOct - (b % 2 ? 1 : 0)), v: vel * 0.4 }); });
      }
      at += 8 * bar;
      prev = k;
    }
  }
  // outro: the tonic, held
  playChords([0], at, 0.7, 1);
  ev.push({ t: at, d: bar * 2, inst: song.lead, m: midi(0, leadOct + (secs.A.mel[secs.A.mel.length - 1].deg >= n ? 1 : 0)), v: 0.7 });
  if (song.perc !== "none" && song.perc !== "chimes") ev.push({ t: at, d: 1, inst: song.perc === "timpani" ? "timpani" : "kick", m: midi(0, -2), v: 0.8 });
  at += bar * 2.5;
  // drones under pipes, or as the song's bass
  if (song.lead === "pipes" || bassKind === "drone") ev.push({ t: 0, d: at - 1, inst: "drone", m: midi(0, -2), v: 0.8 });
  ev.sort((a, b) => a.t - b.t);
  return { events: ev, eighths: at, spe, bar, gain: STYLE_GAIN[song.style] ?? 1 };
}

// ---- the instruments -----------------------------------------------------------------------------------------------
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
/** the levels of each voice, so a song is balanced */
const LEVEL: Record<string, number> = {
  fiddle: 0.13, whistle: 0.1, low_whistle: 0.13, flute: 0.14, recorder: 0.12, pipes: 0.075, reed: 0.1, voice: 0.12, low_voice: 0.13,
  horn: 0.11, cello: 0.11, strings_lead: 0.1, harp: 0.42, lute: 0.38, lute_lead: 0.45, dulcimer: 0.34, pluck_bass: 0.5, bells: 0.1,
  strings: 0.035, choir: 0.045, low_choir: 0.05, drone: 0.05,
};

export class SongPlayer {
  private plucks = new Map<string, AudioBuffer>();
  private noise: AudioBuffer;
  private song: Composed | null = null;
  private out: GainNode | null = null;
  private t0 = 0;
  private idx = 0;
  /** stops every voice of a song that is cut short */
  private live: { stop(t: number): void }[] = [];

  constructor(private ctx: BaseAudioContext, private dest: AudioNode) {
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** start a composed song at `offset` seconds into it */
  start(c: Composed, offset = 0): void {
    this.stop(0.6);
    const ctx = this.ctx;
    this.song = c;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.out.gain.exponentialRampToValueAtTime(c.gain, ctx.currentTime + 0.8);
    this.out.connect(this.dest);
    this.t0 = ctx.currentTime + 0.15 - offset;
    this.idx = c.events.findIndex((e) => e.t * c.spe >= offset);
    if (this.idx < 0) this.idx = c.events.length;
    this.live = [];
  }
  stop(fade = 1.2): void {
    if (!this.out) return;
    const g = this.out, t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    const live = this.live;
    window.setTimeout(() => { for (const v of live) try { v.stop(0); } catch { /* already ended */ } g.disconnect(); }, fade * 1000 + 200);
    this.out = null;
    this.song = null;
  }
  /** schedule a whole song at once (for rendering it offline, to check levels) */
  renderAll(c: Composed, gain = 1): void {
    this.song = c;
    this.out = this.ctx.createGain();
    this.out.gain.value = gain;
    this.out.connect(this.dest);
    for (const e of c.events) this.voice(e, 0.05 + e.t * c.spe, e.d * c.spe, c);
  }
  /** seconds into the song */
  get position(): number { return this.song ? Math.max(0, this.ctx.currentTime - this.t0) : 0; }
  get duration(): number { return this.song ? this.song.eighths * this.song.spe : 0; }
  get playing(): boolean { return !!this.song; }
  /** schedule what falls in the next half second; true when the song has ended */
  tick(): boolean {
    const c = this.song;
    if (!c || !this.out) return false;
    const now = this.ctx.currentTime, horizon = now + 0.5;
    while (this.idx < c.events.length) {
      const e = c.events[this.idx];
      const t = this.t0 + e.t * c.spe;
      if (t > horizon) break;
      if (t >= now - 0.05) this.voice(e, Math.max(t, now), e.d * c.spe, c);
      this.idx++;
    }
    return now > this.t0 + c.eighths * c.spe;
  }

  // ---- voices ----
  private env(g: GainNode, t: number, a: number, peak: number, hold: number, rel: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    if (hold > a) g.gain.setValueAtTime(Math.max(0.0002, peak), t + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(hold, a) + rel);
  }
  private osc(type: OscillatorType, f: number, t: number, end: number, dest: AudioNode, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = detune;
    o.connect(dest);
    o.start(t);
    o.stop(end);
    this.live.push(o);
    return o;
  }
  private vibrato(o: OscillatorNode[], t: number, end: number, rate: number, cents: number, delay: number): void {
    const l = this.ctx.createOscillator();
    l.frequency.value = rate;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(cents, t + delay + 0.2);
    l.connect(g);
    for (const x of o) g.connect(x.detune);
    l.start(t);
    l.stop(end);
  }
  private filter(type: BiquadFilterType, f: number, q: number, dest: AudioNode): BiquadFilterNode {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(dest);
    return b;
  }
  private noiseHit(t: number, dur: number, peak: number, type: BiquadFilterType, f: number, q: number, dest: AudioNode, attack = 0.002): void {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const g = this.ctx.createGain();
    this.env(g, t, attack, peak, attack, dur);
    s.connect(this.filter(type, f, q, g));
    g.connect(dest);
    s.start(t, Math.random() * 1.5);
    s.stop(t + attack + dur + 0.05);
  }
  /** a plucked string (Karplus–Strong), cached per pitch and kind */
  private pluckBuf(kind: string, m: number): { buf: AudioBuffer; rate: number } {
    const sr = this.ctx.sampleRate;
    const f = mtof(m);
    const N = Math.max(2, Math.floor(sr / f));
    const key = kind + N;
    let buf = this.plucks.get(key);
    if (!buf) {
      const T60 = kind === "harp" ? 3.2 : kind === "dulcimer" ? 2.4 : kind === "pluck_bass" ? 2.2 : 1.6;
      const bright = kind === "dulcimer" ? 0.9 : kind === "harp" ? 0.55 : kind === "pluck_bass" ? 0.3 : 0.6;
      const len = Math.floor(sr * Math.min(T60, 3.2));
      buf = this.ctx.createBuffer(1, len, sr);
      const y = buf.getChannelData(0);
      // the excitation: a burst of noise, smoothed for a darker string
      let prev = 0;
      for (let i = 0; i < N; i++) {
        const x = Math.random() * 2 - 1;
        prev = prev + (x - prev) * bright;
        y[i] = prev;
      }
      const loss = Math.pow(0.001, 1 / ((sr / N) * T60));
      for (let i = N; i < len; i++) y[i] = loss * 0.5 * (y[i - N] + y[i - N + 1]);
      // remove the burst's offset so it does not thump
      let mean = 0;
      for (let i = 0; i < N; i++) mean += y[i];
      mean /= N;
      for (let i = 0; i < Math.min(len, N * 4); i++) y[i] -= mean * (1 - i / (N * 4));
      this.plucks.set(key, buf);
    }
    return { buf, rate: f / (sr / (N + 0.5)) };
  }
  private pluck(kind: string, m: number, t: number, dur: number, v: number, out: AudioNode): void {
    const { buf, rate } = this.pluckBuf(kind, m);
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    const lvl = (LEVEL[kind] ?? 0.4) * v;
    g.gain.setValueAtTime(lvl, t);
    // lutes are damped by the next strum; harps ring
    const ring = kind === "harp" ? Math.max(dur, 2.2) : kind === "dulcimer" ? Math.max(dur, 1.6) : Math.max(dur, 0.9);
    g.gain.setValueAtTime(lvl, t + ring * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ring);
    s.connect(g).connect(out);
    s.start(t);
    s.stop(t + ring + 0.05);
    this.live.push(s);
  }

  private voice(e: Ev, t: number, dur: number, c: Composed): void {
    const out = this.out!;
    const f = mtof(e.m);
    const lvl = (LEVEL[e.inst] ?? 0.1) * e.v;
    const end = t + dur + 0.6;
    switch (e.inst) {
      case "harp": case "lute": case "dulcimer": case "pluck_bass":
        return this.pluck(e.inst, e.m, t, dur, e.v, out);
      case "lute_lead":
        return this.pluck("lute", e.m, t, dur, e.v * 1.2, out);
      case "flute": case "whistle": case "low_whistle": case "recorder": {
        const g = this.ctx.createGain();
        this.env(g, t, e.inst === "recorder" ? 0.03 : 0.05, lvl, dur * 0.9, 0.12);
        g.connect(out);
        const o1 = this.osc(e.inst === "recorder" ? "triangle" : "sine", f, t, end, g);
        const g2 = this.ctx.createGain();
        g2.gain.value = e.inst === "whistle" ? 0.35 : 0.18;
        g2.connect(g);
        const o2 = this.osc("sine", f * 2, t, end, g2);
        if (e.inst !== "recorder") this.vibrato([o1, o2], t, end, 5.3, 14, Math.min(0.25, dur * 0.4));
        this.noiseHit(t, 0.08 + dur * 0.3, lvl * 0.18, "bandpass", f * 2, 3, out, 0.03);
        return;
      }
      case "reed": {
        const g = this.ctx.createGain();
        this.env(g, t, 0.04, lvl, dur * 0.92, 0.1);
        g.connect(out);
        const o = this.osc("sawtooth", f, t, end, this.filter("bandpass", f * 3, 1.6, this.filter("lowpass", 3200, 0.7, g)));
        this.vibrato([o], t, end, 6, 25, 0.15);
        return;
      }
      case "pipes": {
        const g = this.ctx.createGain();
        this.env(g, t, 0.01, lvl, dur * 0.97, 0.05);
        g.connect(out);
        const lp = this.filter("lowpass", 2600, 1.2, g);
        this.osc("square", f, t, end, lp);
        this.osc("sawtooth", f, t, end, lp, 6);
        // a grace note above, the piper's cut
        if (dur > c.spe * 1.5) {
          const gg = this.ctx.createGain();
          this.env(gg, t, 0.005, lvl * 0.8, 0.03, 0.02);
          gg.connect(out);
          this.osc("square", f * 1.5, t, t + 0.08, this.filter("lowpass", 2600, 1, gg));
        }
        return;
      }
      case "fiddle": case "cello": case "strings_lead": {
        const g = this.ctx.createGain();
        const a = e.inst === "cello" ? 0.09 : 0.045;
        this.env(g, t, a, lvl, dur * 0.95, e.inst === "cello" ? 0.25 : 0.12);
        g.connect(out);
        const body = this.filter("peaking", e.inst === "cello" ? 250 : 900, 1.5, g);
        (body as BiquadFilterNode).gain.value = 5;
        const lp = this.filter("lowpass", e.inst === "cello" ? 1100 : 3400, 0.8, body);
        const os = [this.osc("sawtooth", f, t, end, lp)];
        if (e.inst === "strings_lead") os.push(this.osc("sawtooth", f, t, end, lp, 9), this.osc("sawtooth", f / 2, t, end, lp, -7));
        this.vibrato(os, t, end, 5.6, e.inst === "cello" ? 10 : 16, Math.min(0.2, dur * 0.35));
        if (e.inst === "fiddle") this.noiseHit(t, 0.06, lvl * 0.25, "highpass", 3000, 0.7, out, 0.01);
        return;
      }
      case "horn": {
        const g = this.ctx.createGain();
        this.env(g, t, 0.07, lvl, dur * 0.93, 0.18);
        g.connect(out);
        const lp = this.ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.Q.value = 1.2;
        lp.frequency.setValueAtTime(350, t);
        lp.frequency.exponentialRampToValueAtTime(Math.min(2600, f * 6), t + 0.09);
        lp.frequency.exponentialRampToValueAtTime(Math.min(1800, f * 4), t + 0.4);
        lp.connect(g);
        const os = [this.osc("sawtooth", f, t, end, lp), this.osc("sawtooth", f, t, end, lp, 7)];
        this.vibrato(os, t, end, 4.8, 8, 0.3);
        return;
      }
      case "voice": case "low_voice": case "choir": case "low_choir": {
        const pad = e.inst === "choir" || e.inst === "low_choir";
        const low = e.inst === "low_voice" || e.inst === "low_choir";
        const g = this.ctx.createGain();
        this.env(g, t, pad ? 0.45 : 0.09, lvl, dur * 0.95, pad ? 0.7 : 0.2);
        g.connect(out);
        // vowel formants: "ah" high, "oh" low
        const fm = low ? [[500, 7], [900, 8], [2400, 10]] : [[780, 7], [1180, 8], [2800, 10]];
        const mix = this.ctx.createGain();
        mix.gain.value = 1;
        const ins = fm.map(([ff, q]) => { const b = this.ctx.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = ff; b.Q.value = q; b.connect(g); return b; });
        for (const b of ins) mix.connect(b);
        const os = pad ? [this.osc("sawtooth", f, t, end, mix, -8), this.osc("sawtooth", f, t, end, mix, 8)] : [this.osc("sawtooth", f, t, end, mix)];
        this.vibrato(os, t, end, pad ? 4.6 : 5.2, pad ? 10 : 18, pad ? 0.1 : Math.min(0.3, dur * 0.4));
        return;
      }
      case "strings": {
        const g = this.ctx.createGain();
        this.env(g, t, 0.35, lvl, dur, 0.6);
        g.connect(out);
        const lp = this.filter("lowpass", 1700, 0.6, g);
        this.osc("sawtooth", f, t, end, lp, -7);
        this.osc("sawtooth", f, t, end, lp, 7);
        return;
      }
      case "drone": {
        const g = this.ctx.createGain();
        this.env(g, t, 1.5, lvl, dur, 1.5);
        g.connect(out);
        const lp = this.filter("lowpass", 420, 1, g);
        this.osc("sawtooth", f, t, t + dur + 1.6, lp);
        this.osc("sawtooth", f * 1.5, t, t + dur + 1.6, lp, 3);
        this.osc("sawtooth", f / 2, t, t + dur + 1.6, lp, -3);
        return;
      }
      case "bells": case "chime": {
        const pk = (e.inst === "chime" ? 0.06 : lvl) * (e.inst === "chime" ? e.v * 2 : 1);
        [[1, 1, 2.2], [2.76, 0.4, 0.9], [5.4, 0.2, 0.5], [8.93, 0.1, 0.3]].forEach(([mul, a, d]) => {
          const g = this.ctx.createGain();
          this.env(g, t, 0.003, pk * a, 0.003, d * (e.inst === "chime" ? 1.6 : 1));
          g.connect(out);
          this.osc("sine", f * mul, t, t + d * 1.7 + 0.1, g);
        });
        return;
      }
      // ---- drums ----
      case "frame": case "kick": case "doum": {
        const g = this.ctx.createGain();
        const pk = e.v * (e.inst === "kick" ? 0.55 : 0.4);
        this.env(g, t, 0.003, pk, 0.003, e.inst === "doum" ? 0.35 : 0.25);
        g.connect(out);
        const o = this.osc("sine", e.inst === "kick" ? 110 : 150, t, t + 0.4, g);
        o.frequency.setValueAtTime(e.inst === "kick" ? 110 : e.inst === "doum" ? 130 : 170, t);
        o.frequency.exponentialRampToValueAtTime(e.inst === "kick" ? 45 : 70, t + 0.16);
        this.noiseHit(t, 0.05, pk * 0.35, "lowpass", 900, 0.8, out);
        return;
      }
      case "frame_hi": case "tek":
        this.noiseHit(t, e.inst === "tek" ? 0.05 : 0.07, e.v * 0.22, "bandpass", e.inst === "tek" ? 3200 : 1400, 1.6, out);
        return;
      case "snare":
        this.noiseHit(t, 0.13, e.v * 0.25, "bandpass", 2200, 0.9, out);
        this.osc("triangle", 190, t, t + 0.1, ((g) => { this.env(g, t, 0.002, e.v * 0.12, 0.002, 0.07); g.connect(out); return g; })(this.ctx.createGain()));
        return;
      case "jingle":
        for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.018, 0.09, e.v * 0.12, "highpass", 6500, 0.8, out);
        return;
      case "clap":
        for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.012, 0.08, e.v * 0.18, "bandpass", 1300, 1.2, out);
        return;
      case "tom": {
        const g = this.ctx.createGain();
        this.env(g, t, 0.004, e.v * 0.45, 0.004, 0.45);
        g.connect(out);
        const o = this.osc("sine", 100, t, t + 0.55, g);
        o.frequency.exponentialRampToValueAtTime(58, t + 0.3);
        this.noiseHit(t, 0.08, e.v * 0.15, "lowpass", 500, 1, out);
        return;
      }
      case "timpani": {
        const g = this.ctx.createGain();
        this.env(g, t, 0.006, e.v * 0.45, 0.006, Math.min(2.2, dur + 0.6));
        g.connect(out);
        const o = this.osc("sine", f, t, t + 2.6, g);
        o.frequency.setValueAtTime(f * 1.04, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
        this.osc("sine", f * 1.5, t, t + 0.8, ((g2) => { this.env(g2, t, 0.004, e.v * 0.08, 0.004, 0.6); g2.connect(out); return g2; })(this.ctx.createGain()));
        this.noiseHit(t, 0.1, e.v * 0.12, "lowpass", 600, 0.8, out);
        return;
      }
      case "anvil":
        [1, 2.4, 3.9].forEach((mul, i) => {
          const g = this.ctx.createGain();
          this.env(g, t, 0.002, e.v * (0.09 / (i + 1)), 0.002, 0.9 - i * 0.2);
          g.connect(out);
          this.osc("sine", 1180 * mul, t, t + 1, g);
        });
        this.noiseHit(t, 0.03, e.v * 0.2, "highpass", 4000, 0.8, out);
        return;
    }
  }
}

// ---- the catalogue: shuffle, history, favourites, following the world's mood --------------------------------------
export interface Mood { war: boolean; dark: boolean; dragon: boolean; sea: boolean; holy: boolean }
const LS = "ark.songbook";
interface Saved { fav: string[]; bag: string[]; shuffle: boolean; follow: boolean; last?: string; source?: "songbook" | "world" }

export class Songbook {
  fav = new Set<string>();
  shuffle = true;
  follow = true;
  source: "songbook" | "world" = "songbook";
  private bag: string[] = [];
  private history: string[] = [];
  private hIdx = -1;
  current: SongDef | null = null;
  private composed = new Map<string, Composed>();
  onChange: () => void = () => {};

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(LS) ?? "null") as Saved | null;
      if (s) {
        this.fav = new Set(s.fav ?? []);
        this.bag = (s.bag ?? []).filter((id) => SONG_BY_ID[id]);
        this.shuffle = s.shuffle ?? true;
        this.follow = s.follow ?? true;
        this.source = s.source ?? "songbook";
      }
    } catch { /* a fresh songbook */ }
  }
  save(): void {
    try {
      localStorage.setItem(LS, JSON.stringify({ fav: [...this.fav], bag: this.bag, shuffle: this.shuffle, follow: this.follow, last: this.current?.id, source: this.source } satisfies Saved));
    } catch { /* storage full or blocked */ }
  }
  composedOf(s: SongDef): Composed {
    let c = this.composed.get(s.id);
    if (!c) {
      c = compose(s);
      if (this.composed.size > 24) this.composed.delete(this.composed.keys().next().value as string);
      this.composed.set(s.id, c);
    }
    return c;
  }
  toggleFav(id: string): void {
    if (this.fav.has(id)) this.fav.delete(id);
    else this.fav.add(id);
    this.save();
    this.onChange();
  }
  /** choose what plays next: a shuffled pass through all 500 before any repeats, leaning to the world's mood */
  pickNext(mood: Mood | null): SongDef {
    if (!this.shuffle) {
      const i = this.current ? this.current.n % SONGS.length : 0;
      return SONGS.find((s) => s.n === i + 1) ?? SONGS[0];
    }
    if (!this.bag.length) this.bag = SONGS.map((s) => s.id);
    const want = (s: SongDef) => {
      if (!mood || !this.follow) return 1;
      const m = STYLES[s.style]?.mood ?? [];
      let w = 1;
      if (mood.war) w *= m.includes("war") ? 5 : 0.5;
      if (mood.dark) w *= m.includes("dark") || m.includes("holy") ? 5 : 0.5;
      if (mood.dragon) w *= m.includes("dragon") ? 6 : 1;
      if (mood.sea) w *= m.includes("sea") ? 2.5 : 1;
      if (!mood.war && !mood.dark && (m.includes("peace") || m.includes("feast"))) w *= 1.6;
      return w * (this.fav.has(s.id) ? 2 : 1);
    };
    const cands = this.bag.map((id) => SONG_BY_ID[id]);
    let tot = 0;
    const ws = cands.map((s) => { const w = want(s); tot += w; return w; });
    let x = Math.random() * tot;
    let pick = cands[cands.length - 1];
    for (let i = 0; i < cands.length; i++) if ((x -= ws[i]) <= 0) { pick = cands[i]; break; }
    this.bag = this.bag.filter((id) => id !== pick.id);
    return pick;
  }
  /** record a song as now playing (for Previous) */
  enter(s: SongDef, fromHistory = false): void {
    if (!fromHistory) {
      this.history = this.history.slice(0, this.hIdx + 1);
      this.history.push(s.id);
      if (this.history.length > 200) this.history.shift();
      this.hIdx = this.history.length - 1;
      this.bag = this.bag.filter((id) => id !== s.id);
    }
    this.current = s;
    this.save();
    this.onChange();
  }
  back(): SongDef | null {
    if (this.hIdx <= 0) return null;
    this.hIdx--;
    return SONG_BY_ID[this.history[this.hIdx]] ?? null;
  }
  forwardInHistory(): SongDef | null {
    if (this.hIdx >= this.history.length - 1) return null;
    this.hIdx++;
    return SONG_BY_ID[this.history[this.hIdx]] ?? null;
  }
  get heard(): number {
    return SONGS.length - (this.bag.length || SONGS.length);
  }
}
