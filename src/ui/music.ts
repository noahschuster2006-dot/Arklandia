// Adaptive music and ambient sound (§31), synthesized live with Web Audio: no recordings, so it is small and every
// world sounds its own. The music follows the camera: the town nearest the centre of the view chooses the scale
// (its culture and people), the instruments (its era) and the live layers (its realm at war, plague, the dark
// years, a Burning Flight coming). Events in the Chronicle add stingers: a chime for each element of magic, a
// heroic motif for each rider bloodline, a drum roll for war, a swell when a flight launches.
// Cosmetic only: it reads frames and never touches the sim.
import type { ChronicleEntry, } from "../sim/state";
import type { Frame } from "../sim/view";
import { SPECIES } from "../sim/content";
import { SongPlayer, Songbook, type Mood, type SongDef } from "./songbook";

export interface MusicFocus {
  /** the culture and people whose music plays */
  culture: number;
  species: string;
  era: number;
  war: boolean;
  plague: boolean;
  coastal: boolean;
  /** 0..1: how big a crowd is near */
  crowd: number;
}

// modes as semitone steps from the root
const MODES: Record<string, number[]> = {
  dorian: [0, 2, 3, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9, 12, 14],
  minorPent: [0, 3, 5, 7, 10, 12, 15],
};
const SPECIES_MODES: Record<string, string[]> = {
  HUMAN: ["dorian", "aeolian", "mixolydian", "pentatonic"],
  ELF: ["lydian", "pentatonic", "dorian"],
  HALF_ELF: ["lydian", "mixolydian", "dorian"],
  DWARF: ["aeolian", "phrygian", "minorPent"],
  ORC: ["phrygianDominant", "minorPent", "phrygian"],
  ORC_MAN: ["phrygianDominant", "aeolian", "minorPent"],
  GOBLIN: ["phrygian", "minorPent", "phrygianDominant"],
};
const ELEMENT_NOTE: Record<string, number> = { FIRE: 0, FROST: 7, STORM: 2, WIND: 9, EARTH: -5, WATER: 4, LIGHT: 12, ASH: -2, LIFE: 5 };

const hash = (n: number) => {
  let x = (n | 0) * 0x9e3779b1;
  x ^= x >>> 15;
  x = Math.imul(x, 0x85ebca77);
  return (x ^ (x >>> 13)) >>> 0;
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private reverb!: ConvolverNode;
  private noiseBuf!: AudioBuffer;
  // continuous layers
  private drone: { g: GainNode; o: OscillatorNode[]; f: BiquadFilterNode } | null = null;
  private amb: Record<string, { g: GainNode; f: BiquadFilterNode }> = {};
  private timer = 0;
  private nextBeat = 0;
  private beat = 0;
  private focus: MusicFocus = { culture: 0, species: "HUMAN", era: 1, war: false, plague: false, coastal: false, crowd: 0 };
  private dark = false;
  private flightNear = 0;
  private eruptions = 0;
  private wingsUntil = 0;
  /** the Songbook (§42.2): 500 songs to shuffle through; or the adaptive world score below */
  readonly book = new Songbook();
  private player: SongPlayer | null = null;
  private wantSong: SongDef | null = null;
  paused = false;
  private pausedAt = 0;
  musicVol = 0.5;
  ambientVol = 0.5;
  enabled = true;

  constructor(private getFocus: () => MusicFocus | null) {
    // browsers allow sound only after the player has touched the page
    const start = () => {
      if (this.enabled) this.start();
      if (this.ctx) {
        window.removeEventListener("pointerdown", start);
        window.removeEventListener("keydown", start);
      }
    };
    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", start);
  }

  setVolumes(music: number, ambient: number): void {
    this.musicVol = music;
    this.ambientVol = ambient;
    this.enabled = music > 0 || ambient > 0;
    if (!this.ctx) {
      return;
    }
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(music * 0.5, t, 0.3);
    this.ambBus.gain.setTargetAtTime(ambient * 0.6, t, 0.3);
    if (!this.enabled) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  private start(): void {
    if (this.ctx) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.ambBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVol * 0.5;
    this.ambBus.gain.value = this.ambientVol * 0.6;
    // a small hall: decaying noise as the impulse response
    this.reverb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.4;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    this.reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.musicBus.connect(this.master);
    this.musicBus.connect(this.reverb).connect(wet).connect(this.master);
    this.ambBus.connect(this.master);
    // noise for drums, breath, wind and sea
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < nd.length; i++) {
      // a little brown so it is not harsh
      b = (b + (Math.random() * 2 - 1) * 0.12) * 0.985;
      nd[i] = b * 3 + (Math.random() * 2 - 1) * 0.15;
    }
    this.buildAmbience();
    this.buildDrone();
    this.player = new SongPlayer(ctx, this.musicBus);
    if (this.book.source === "songbook" && !this.paused) this.playSong(this.wantSong ?? this.book.pickNext(this.mood()));
    this.nextBeat = ctx.currentTime + 0.2;
    this.timer = window.setInterval(() => this.schedule(), 100);
    if (!this.enabled) void ctx.suspend();
  }

  // ---- the world tells the music what is happening ----
  onFrame(f: Frame): void {
    const fo = this.getFocus();
    if (fo) this.focus = fo;
    this.dark = f.darkYears > 0;
    // the nearest coming Burning Flight, in years
    let soon = Infinity;
    this.eruptions = 0;
    for (const v of f.volcanoes) {
      if (v.state === "ERUPTING") this.eruptions++;
      if (v.n > 0 && v.nextFlight > f.year) soon = Math.min(soon, v.nextFlight - f.year);
    }
    this.flightNear = soon <= 12 ? 1 - soon / 12 : 0;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (f.flights.length) {
      this.wingsUntil = now + 4;
      this.swell(now);
    }
    if (this.book.source === "world") for (const e of f.chronicle.slice(-12)) this.stinger(e, now);
    this.updateLayers();
  }

  private stinger(e: ChronicleEntry, now: number): void {
    if (e.imp < 3) return;
    if (e.type === "gift_awakened" || e.type === "magic_school" || e.type === "codex_written" || e.type === "mage_king") {
      const el = Object.keys(ELEMENT_NOTE).find((k) => e.text.toUpperCase().includes(k)) ?? "LIGHT";
      this.chime(now + 0.05, ELEMENT_NOTE[el]);
    } else if (e.type === "forge_hatching" || e.type === "aerial_battle" || e.type === "flight_led" || e.type === "rebond") {
      this.motif(now + 0.05, e.houses?.[0] ?? e.chars?.[0] ?? 0);
    } else if (e.type === "war" && e.imp >= 4) {
      this.roll(now + 0.05);
    }
  }

  // ---- building blocks ----
  private env(g: GainNode, t: number, a: number, peak: number, d: number): void {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  private osc(type: OscillatorType, freq: number, t: number, dur: number, peak: number, dest: AudioNode, attack = 0.01, detune = 0): OscillatorNode {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    const g = ctx.createGain();
    this.env(g, t, attack, peak, dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
    return o;
  }
  private noise(t: number, dur: number, peak: number, type: BiquadFilterType, freq: number, q = 1, dest: AudioNode = this.musicBus, attack = 0.002): void {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, attack, peak, dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5);
    s.stop(t + attack + dur + 0.05);
  }

  private scale(): { root: number; steps: number[] } {
    const fo = this.focus;
    const modes = SPECIES_MODES[fo.species] ?? SPECIES[fo.species]?.music?.filter((m) => MODES[m]) ?? SPECIES_MODES.HUMAN;
    const h = hash(fo.culture + 17);
    const steps = MODES[modes[h % modes.length]];
    // roots between D and A; dwarves and orcs sit lower
    const low = fo.species === "DWARF" || fo.species === "ORC" || fo.species === "ORC_MAN" || (SPECIES[fo.species]?.look?.height ?? 1) > 1.3 ? -5 : (SPECIES[fo.species]?.look?.height ?? 1) < 0.7 ? 4 : 0;
    return { root: 50 + (h >>> 4) % 8 + low, steps };
  }
  private note(deg: number, oct = 0): number {
    const { root, steps } = this.scale();
    const n = steps.length;
    const o = Math.floor(deg / n);
    return mtof(root + steps[((deg % n) + n) % n] + 12 * (o + oct));
  }

  // ---- the beat: melody, percussion and layers, scheduled a little ahead ----
  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    // the Songbook plays its songs; the world score plays the world
    if (this.book.source === "songbook") {
      if (this.player?.tick()) this.next();
      if (ctx.currentTime < this.wingsUntil && Math.random() < 0.35) this.noise(ctx.currentTime + 0.05, 0.18, 0.5, "lowpass", 140, 0.7, this.ambBus, 0.03);
      return;
    }
    const fo = this.focus;
    const bpm = fo.war ? 92 : this.dark ? 54 : fo.plague ? 58 : 70;
    const spb = 60 / bpm / 2; // eighth notes
    while (this.nextBeat < ctx.currentTime + 0.35) {
      this.playBeat(this.nextBeat, this.beat);
      this.nextBeat += spb;
      this.beat++;
    }
    // wingbeats while a flight is in the air
    if (ctx.currentTime < this.wingsUntil && Math.random() < 0.35) this.noise(ctx.currentTime + 0.05, 0.18, 0.5, "lowpass", 140, 0.7, this.ambBus, 0.03);
  }

  private playBeat(t: number, b: number): void {
    const fo = this.focus;
    const era = fo.era;
    const bar = b % 16;
    const phrase = Math.floor(b / 16);
    const h = hash(phrase * 31 + fo.culture);
    const sparse = fo.plague || this.dark ? 0.35 : 1;
    // percussion: frame drums early, timpani later, machinery in the age of steam
    if (era <= 2) {
      if (bar % 8 === 0) this.kick(t, 0.5);
      if (bar % 8 === 6 && h & 1) this.noise(t, 0.08, 0.18, "bandpass", 900, 2);
    } else if (era <= 4) {
      if (bar % 8 === 0) this.kick(t, 0.4);
      if (bar === 12) this.noise(t, 0.2, 0.12, "bandpass", 2400, 3);
    } else {
      if (bar % 4 === 0) this.kick(t, 0.35);
      if (b % 2) this.noise(t, 0.03, 0.06 * sparse, "highpass", 5000, 1); // the machine ticking
    }
    // war drums: low toms on every beat, a driving pulse
    if (fo.war) {
      if (bar % 2 === 0) this.tom(t, bar % 8 === 0 ? 0.55 : 0.32);
      if (bar === 14 || bar === 15) this.tom(t, 0.25);
    }
    // chords: a pad every half bar (strings later, a voice drone early)
    if (bar % 8 === 0) {
      const deg = [0, 3, 4, 0, 5, 3, 4, 0][(phrase + (h >>> 3)) % 8] + (bar === 8 ? 2 : 0);
      this.pad(t, deg, era, 60 / (fo.war ? 92 : 70) * 4);
    }
    // the melody: a seeded walk over the scale, thinner in plague and dark years
    const r = hash(b * 7 + fo.culture * 13) / 4294967296;
    if (r < 0.42 * sparse && bar % 2 === 0) {
      const deg = ((hash(phrase * 5 + bar) % 7) + (bar > 7 ? 2 : 0));
      this.lead(t, deg, era, fo.plague || this.dark ? -1 : 0);
    }
  }

  private kick(t: number, peak: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    const g = ctx.createGain();
    this.env(g, t, 0.003, peak, 0.35);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.4);
  }
  private tom(t: number, peak: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.25);
    const g = ctx.createGain();
    this.env(g, t, 0.004, peak, 0.4);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.45);
    this.noise(t, 0.06, peak * 0.4, "lowpass", 400, 1);
  }
  private roll(t: number): void {
    for (let i = 0; i < 10; i++) this.tom(t + i * 0.07, 0.15 + i * 0.04);
  }

  private pad(t: number, deg: number, era: number, dur: number): void {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = era <= 2 ? 700 : era <= 4 ? 1400 : 1900;
    f.Q.value = era <= 2 ? 6 : 0.7; // a vocal formant early
    f.connect(this.musicBus);
    const type: OscillatorType = era <= 2 ? "sawtooth" : era <= 4 ? "sawtooth" : "square";
    const peak = era <= 2 ? 0.035 : 0.03;
    for (const [k, d] of [[0, -6], [2, 5], [4, 0]] as const) this.osc(type, this.note(deg + k, -1), t, dur, peak, f, dur * 0.35, d);
  }

  private lead(t: number, deg: number, era: number, oct: number): void {
    const fq = this.note(deg, oct);
    if (era <= 2) {
      // a flute: sine with breath and a slow vibrato
      const o = this.osc("sine", fq, t, 0.55, 0.12, this.musicBus, 0.06);
      const lfo = this.ctx!.createOscillator();
      lfo.frequency.value = 5.2;
      const lg = this.ctx!.createGain();
      lg.gain.value = 6;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + 0.7);
      this.noise(t, 0.2, 0.025, "bandpass", fq * 2, 4);
    } else if (era <= 4) {
      // a plucked lute: triangle, quick fall
      this.osc("triangle", fq, t, 0.5, 0.16, this.musicBus, 0.004);
      this.osc("sine", fq * 2, t, 0.25, 0.04, this.musicBus, 0.004);
    } else {
      // brass: a filtered saw that opens
      const f = this.ctx!.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(400, t);
      f.frequency.linearRampToValueAtTime(2200, t + 0.12);
      f.connect(this.musicBus);
      this.osc("sawtooth", fq, t, 0.45, 0.08, f, 0.05);
    }
  }

  /** magic: a bell arpeggio, pitched by element */
  private chime(t: number, offset: number): void {
    const base = mtof(76 + offset);
    [1, 1.5, 2, 3].forEach((m, i) => {
      this.osc("sine", base * m, t + i * 0.11, 1.6, 0.07, this.musicBus, 0.003);
      this.osc("sine", base * m * 2.76, t + i * 0.11, 0.6, 0.015, this.musicBus, 0.003);
    });
  }
  /** a rider bloodline's motif: four heroic notes, its own per House */
  private motif(t: number, seed: number): void {
    const h = hash(seed + 99);
    const degs = [0, 4, 2 + (h % 3), 7];
    degs.forEach((d, i) => {
      const f = this.ctx!.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 1800;
      f.connect(this.musicBus);
      this.osc("sawtooth", this.note(d, 0), t + i * 0.26, i === 3 ? 1.2 : 0.3, 0.09, f, 0.04);
      this.osc("sawtooth", this.note(d, -1), t + i * 0.26, i === 3 ? 1.2 : 0.3, 0.05, f, 0.04, 6);
    });
  }
  /** a flight launches: a deep swell */
  private swell(t: number): void {
    this.noise(t, 2.5, 0.25, "lowpass", 220, 0.8, this.musicBus, 1.2);
    this.osc("sawtooth", this.note(0, -2), t, 2.5, 0.08, this.musicBus, 1.0);
  }

  // ---- continuous layers ----
  private buildDrone(): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = 0;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 180;
    f.Q.value = 3;
    const o = [55, 82.4, 55.3].map((fr) => {
      const x = ctx.createOscillator();
      x.type = "sawtooth";
      x.frequency.value = fr;
      x.connect(f);
      x.start();
      return x;
    });
    f.connect(g).connect(this.musicBus);
    this.drone = { g, o, f };
  }
  private buildAmbience(): void {
    const ctx = this.ctx!;
    const mk = (type: BiquadFilterType, freq: number, q: number) => {
      const s = ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      s.connect(f).connect(g).connect(this.ambBus);
      s.start(0, Math.random() * 1.5);
      return { g, f };
    };
    this.amb.sea = mk("lowpass", 500, 0.5);
    this.amb.wind = mk("bandpass", 700, 1.5);
    this.amb.crowd = mk("bandpass", 1000, 0.8);
    this.amb.rumble = mk("lowpass", 70, 1);
  }

  private updateLayers(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const fo = this.focus;
    // the drone: the dark years, and a low build as a Burning Flight comes near
    if (this.drone) {
      const want = this.book.source === "songbook" ? 0 : (this.dark ? 0.25 : 0) + this.flightNear * 0.22;
      this.drone.g.gain.setTargetAtTime(want, t, 1.5);
      this.drone.f.frequency.setTargetAtTime(140 + this.flightNear * 600, t, 1.5);
      const root = this.note(0, -2);
      this.drone.o[0].frequency.setTargetAtTime(root, t, 0.5);
      this.drone.o[1].frequency.setTargetAtTime(root * 1.5, t, 0.5);
      this.drone.o[2].frequency.setTargetAtTime(root * 1.004, t, 0.5);
    }
    const a = this.amb;
    a.sea.g.gain.setTargetAtTime(fo.coastal ? 0.35 : 0.08, t, 2);
    // the sea breathes: its filter rises and falls
    a.sea.f.frequency.setTargetAtTime(350 + 300 * (0.5 + 0.5 * Math.sin(t / 3)), t, 1);
    a.wind.g.gain.setTargetAtTime(0.06 + (this.dark ? 0.12 : 0), t, 2);
    a.wind.f.frequency.setTargetAtTime(500 + 500 * (0.5 + 0.5 * Math.sin(t / 7)), t, 2);
    a.crowd.g.gain.setTargetAtTime(fo.crowd * 0.12, t, 2);
    a.rumble.g.gain.setTargetAtTime(Math.min(0.5, this.eruptions * 0.2), t, 1.5);
  }

  // ---- the Songbook's controls ----
  /** what the world feels like now, for a shuffle that follows it */
  mood(): Mood {
    return { war: this.focus.war, dark: this.dark || this.focus.plague, dragon: this.flightNear > 0.3 || this.eruptions > 0, sea: this.focus.coastal, holy: false };
  }
  playSong(s: SongDef, fromHistory = false): void {
    this.book.enter(s, fromHistory);
    this.paused = false;
    this.pausedAt = 0;
    if (this.book.source !== "songbook") this.setSource("songbook");
    if (!this.player) {
      this.wantSong = s;
      return;
    }
    this.player.start(this.book.composedOf(s));
    this.book.onChange();
  }
  next(): void {
    this.playSong(this.book.forwardInHistory() ?? this.book.pickNext(this.mood()), false);
  }
  prev(): void {
    // early in a song, Previous goes back a song; later it starts this one again
    if (this.player && this.player.position > 4 && this.book.current) return this.playSong(this.book.current, true);
    const b = this.book.back();
    if (b) this.playSong(b, true);
  }
  togglePause(): void {
    if (!this.book.current) return this.next();
    if (this.paused) {
      this.paused = false;
      if (this.player) this.player.start(this.book.composedOf(this.book.current), this.pausedAt);
    } else {
      this.paused = true;
      this.pausedAt = this.player?.position ?? 0;
      this.player?.stop(0.4);
    }
    this.book.onChange();
  }
  setSource(src: "songbook" | "world"): void {
    this.book.source = src;
    this.book.save();
    if (src === "world") this.player?.stop(1.5);
    else if (this.player && !this.player.playing && !this.paused) {
      const s = this.book.current ?? this.book.pickNext(this.mood());
      this.book.enter(s);
      this.player.start(this.book.composedOf(s));
    }
    this.book.onChange();
  }
  /** for the player panel: where we are in the song */
  get progress(): { pos: number; dur: number } {
    if (!this.player || !this.book.current) return { pos: 0, dur: 0 };
    const dur = this.player.duration || this.book.composedOf(this.book.current).eighths * this.book.composedOf(this.book.current).spe;
    return { pos: this.paused ? this.pausedAt : this.player.position, dur };
  }

  dispose(): void {
    clearInterval(this.timer);
    void this.ctx?.close();
  }
}
