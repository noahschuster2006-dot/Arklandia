// Procedural portraits (§33.3). Unique per character: species base, variant overlay, culture palette, age,
// role and era clothing, House colours, scars, rider gear, mage marks and mood. Kin share features: a face
// is blended from the character's own seed and both parents'.
import type { PortraitSeed } from "../sim/view";
import { armsFor, drawShield } from "./heraldry";
import { canvasPen, css, hash2, mix, prng, shade } from "./pen";

interface Face { jaw: number; cheek: number; nose: number; eyes: number; brow: number; mouth: number; hair: number; skinK: number; ears: number; beard: number }

function featuresOf(id: number): Face {
  const r = prng(hash2(id, 9001));
  return { jaw: r(), cheek: r(), nose: r(), eyes: r(), brow: r(), mouth: r(), hair: r(), skinK: r(), ears: r(), beard: r() };
}
/** Children take after both parents (and a little of their own). */
function faceOf(p: PortraitSeed): Face {
  const own = featuresOf(p.id);
  if (p.father < 0 && p.mother < 0) return own;
  const f = p.father >= 0 ? featuresOf(p.father) : own, m = p.mother >= 0 ? featuresOf(p.mother) : own;
  const r = prng(hash2(p.id, 17));
  const out = { ...own };
  for (const k of Object.keys(own) as (keyof Face)[]) {
    const pick = r() < 0.5 ? f[k] : m[k];
    out[k] = pick * 0.75 + own[k] * 0.25;
  }
  return out;
}

const SKIN: Record<string, number[]> = {
  HUMAN: [0xf1d3b8, 0xe2b48f, 0xc98e66, 0xa36a43, 0x7a4b2c, 0x553420],
  ELF: [0xf4e3d3, 0xeed6be, 0xd9c2a2, 0xc8b49a],
  DWARF: [0xe9bd9a, 0xd8a07a, 0xc0845e, 0x9c6844],
  ORC: [0x6f8f4a, 0x5e7d42, 0x7a8a52, 0x56704a, 0x6a7a60],
  GOBLIN: [0x9aa64a, 0x8a9a3e, 0xa8a85a, 0x7f8f44],
  HALF_ELF: [0xf0d6bf, 0xdcb593, 0xc49a74, 0x9a6e4c],
  ORC_MAN: [0xb7a07c, 0x9a8a68, 0x8a7a5a, 0xa0906a],
};
const HAIR = [0x1d1612, 0x3a2617, 0x5a3a22, 0x8a5a2e, 0xb07a3a, 0xd6b064, 0x8e2f1c, 0xe8dcc0];
const VARIANT_SKIN: Record<string, number> = { DARK_ELF: 0x9aa0b4, DEEP_DWARF: 0xb79a86, OGRE_KIN: 0x7d8a6a, HOBGOBLIN: 0xb0743a };

/** Draw a portrait into a canvas (square, `size` px). */
export function drawPortrait(cv: HTMLCanvasElement, p: PortraitSeed, size = 120): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = Math.round(size * dpr);
  cv.style.width = cv.style.height = `${size}px`;
  const c = cv.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const s = size;
  const f = faceOf(p);
  const r = prng(hash2(p.id, 3));
  const sp = p.species;
  const culturePalette = prng(hash2(p.culture, 55));
  // skin: the culture sets the base shade, the person varies around it
  const tones = SKIN[sp] ?? SKIN.HUMAN;
  const base = Math.floor(culturePalette() * tones.length);
  const idx = Math.max(0, Math.min(tones.length - 1, base + Math.round((f.skinK - 0.5) * 1.6)));
  let skin = tones[idx];
  if (VARIANT_SKIN[p.variant]) skin = mix(skin, VARIANT_SKIN[p.variant], 0.6);
  const ageK = Math.max(0, Math.min(1, p.age / Math.max(1, p.lifespan)));
  const young = p.age < p.maturity;
  let hair = HAIR[Math.floor(((f.hair + culturePalette()) / 2) * HAIR.length) % HAIR.length];
  if (sp === "ELF" && culturePalette() < 0.5) hair = [0xe8dcc0, 0xd6b064, 0xc0c4cc][Math.floor(f.hair * 3)];
  if (p.variant === "DARK_ELF") hair = 0xe6e6ef;
  const grey = Math.max(0, (ageK - (sp === "ELF" ? 0.75 : 0.5)) * 2.2);
  hair = mix(hair, 0xd8d6d0, Math.min(1, grey));
  // clothing: House colour, role and era
  const arms = armsFor(p.house >= 0 ? p.house : p.id, sp, undefined, p.rider);
  const cloth = p.house >= 0 ? arms.field : shade(0x8a7a62, 0.6 + r() * 0.5);
  const trim = arms.chargeColor;

  // background: a soft vignette in the culture's palette
  const bg = c.createRadialGradient(s / 2, s * 0.4, s * 0.1, s / 2, s / 2, s * 0.75);
  bg.addColorStop(0, css(shade(mix(cloth, 0x2a2622, 0.75), 1.4)));
  bg.addColorStop(1, css(0x14110e));
  c.fillStyle = bg;
  c.fillRect(0, 0, s, s);
  if (p.died >= 0) {
    c.fillStyle = "rgba(0,0,0,0.25)";
    c.fillRect(0, 0, s, s);
  }

  // proportions by species
  const P = {
    HUMAN: { headW: 0.25, headH: 0.31, neck: 0.1, shoulders: 0.36 },
    ELF: { headW: 0.22, headH: 0.33, neck: 0.12, shoulders: 0.32 },
    DWARF: { headW: 0.29, headH: 0.29, neck: 0.05, shoulders: 0.44 },
    ORC: { headW: 0.3, headH: 0.31, neck: 0.08, shoulders: 0.46 },
    GOBLIN: { headW: 0.24, headH: 0.26, neck: 0.07, shoulders: 0.3 },
    HALF_ELF: { headW: 0.235, headH: 0.32, neck: 0.11, shoulders: 0.34 },
    ORC_MAN: { headW: 0.27, headH: 0.31, neck: 0.09, shoulders: 0.42 },
  }[sp] ?? { headW: 0.25, headH: 0.31, neck: 0.1, shoulders: 0.36 };
  const childK = young ? 0.85 : 1;
  const hw = s * P.headW * (0.92 + f.jaw * 0.16) * childK;
  const hh = s * P.headH * (0.94 + f.cheek * 0.1) * childK;
  const cx = s / 2, cy = s * (young ? 0.5 : 0.44);
  const neckY = cy + hh * 0.85;

  // shoulders and clothes
  const sh = s * P.shoulders * childK;
  c.fillStyle = css(cloth);
  c.beginPath();
  c.moveTo(cx - sh, s);
  c.quadraticCurveTo(cx - sh, neckY + s * 0.1, cx - hw * 0.5, neckY + s * 0.04);
  c.lineTo(cx + hw * 0.5, neckY + s * 0.04);
  c.quadraticCurveTo(cx + sh, neckY + s * 0.1, cx + sh, s);
  c.closePath();
  c.fill();
  // collar / trim by role
  c.strokeStyle = css(trim);
  c.lineWidth = s * 0.02;
  c.beginPath();
  c.moveTo(cx - hw * 0.55, neckY + s * 0.05);
  c.lineTo(cx, neckY + s * 0.14);
  c.lineTo(cx + hw * 0.55, neckY + s * 0.05);
  c.stroke();
  if (p.role === "smith") {
    c.fillStyle = css(0x5a3e28);
    c.fillRect(cx - sh * 0.45, neckY + s * 0.12, sh * 0.9, s);
  }
  if (p.role === "general" || p.rider || p.role === "rider") {
    // pauldrons: scale for riders, steel or leather for generals
    const plate = p.rider ? 0x7a5a3a : p.era >= 3 ? 0x9aa0a6 : 0x6a4a30;
    for (const side of [-1, 1]) {
      c.fillStyle = css(plate);
      c.beginPath();
      c.ellipse(cx + side * sh * 0.72, neckY + s * 0.13, sh * 0.3, s * 0.08, side * 0.25, 0, Math.PI * 2);
      c.fill();
      if (p.rider) for (let i = 0; i < 3; i++) {
        c.strokeStyle = css(shade(plate, 0.6));
        c.lineWidth = s * 0.008;
        c.beginPath();
        c.arc(cx + side * sh * (0.6 + i * 0.1), neckY + s * 0.13, s * 0.03, 0, Math.PI);
        c.stroke();
      }
    }
  }
  if (p.role === "priest") {
    c.fillStyle = css(shade(cloth, 0.7));
    c.beginPath();
    c.moveTo(cx - hw * 1.25, s);
    c.quadraticCurveTo(cx - hw * 1.4, cy - hh * 0.6, cx, cy - hh * 1.12);
    c.quadraticCurveTo(cx + hw * 1.4, cy - hh * 0.6, cx + hw * 1.25, s);
    c.lineTo(cx + hw * 0.95, s);
    c.quadraticCurveTo(cx + hw * 1.1, cy - hh * 0.3, cx, cy - hh * 0.92);
    c.quadraticCurveTo(cx - hw * 1.1, cy - hh * 0.3, cx - hw * 0.95, s);
    c.closePath();
    c.fill();
  }

  // neck
  c.fillStyle = css(shade(skin, 0.88));
  c.fillRect(cx - hw * 0.38, cy + hh * 0.5, hw * 0.76, neckY - cy - hh * 0.3);

  // ears behind the head (elves long, goblins huge)
  const earLen = sp === "ELF" ? 0.75 + f.ears * 0.4 : sp === "GOBLIN" ? 1.1 : sp === "HALF_ELF" ? 0.35 : 0;
  for (const side of [-1, 1]) {
    c.fillStyle = css(shade(skin, 0.92));
    c.beginPath();
    if (earLen > 0) {
      c.moveTo(cx + side * hw * 0.92, cy - hh * 0.05);
      c.lineTo(cx + side * hw * (1.15 + earLen * 0.6), cy - hh * (0.25 + earLen * 0.45));
      c.lineTo(cx + side * hw * 0.92, cy + hh * 0.22);
    } else c.ellipse(cx + side * hw * 0.95, cy + hh * 0.05, hw * 0.16, hh * 0.18, 0, 0, Math.PI * 2);
    c.fill();
  }

  // hair behind
  if (!(sp === "ORC" && f.hair < 0.35)) {
    c.fillStyle = css(hair);
    c.beginPath();
    const long = p.sex === 0 || sp === "ELF" ? 1 : f.hair > 0.7 ? 0.6 : 0;
    c.ellipse(cx, cy - hh * 0.15, hw * 1.08, hh * 0.98, 0, Math.PI, 0);
    if (long) {
      const L = cy + hh * (0.6 + long * 0.55);
      c.quadraticCurveTo(cx + hw * 1.25, cy + hh * 0.4, cx + hw * 0.95, L);
      c.quadraticCurveTo(cx + hw * 0.6, L + hh * 0.1, cx + hw * 0.55, cy + hh * 0.5);
      c.lineTo(cx - hw * 0.55, cy + hh * 0.5);
      c.quadraticCurveTo(cx - hw * 0.6, L + hh * 0.1, cx - hw * 0.95, L);
      c.quadraticCurveTo(cx - hw * 1.25, cy + hh * 0.4, cx - hw * 1.08, cy - hh * 0.15);
    }
    c.closePath();
    c.fill();
  }

  // head
  c.fillStyle = css(skin);
  c.beginPath();
  const jawW = sp === "ORC" || sp === "DWARF" ? 0.9 : sp === "ELF" ? 0.55 : 0.68 + f.jaw * 0.15;
  c.moveTo(cx - hw, cy - hh * 0.2);
  c.quadraticCurveTo(cx - hw, cy - hh, cx, cy - hh);
  c.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh * 0.2);
  c.quadraticCurveTo(cx + hw * 0.98, cy + hh * 0.55, cx + hw * jawW * 0.7, cy + hh * 0.85);
  c.quadraticCurveTo(cx, cy + hh * (1.02 + f.jaw * 0.08), cx - hw * jawW * 0.7, cy + hh * 0.85);
  c.quadraticCurveTo(cx - hw * 0.98, cy + hh * 0.55, cx - hw, cy - hh * 0.2);
  c.fill();
  // cheek shading
  c.fillStyle = css(shade(skin, 0.86), 0.5);
  c.beginPath();
  c.ellipse(cx - hw * 0.55, cy + hh * 0.3, hw * 0.25, hh * 0.18, 0, 0, Math.PI * 2);
  c.ellipse(cx + hw * 0.55, cy + hh * 0.3, hw * 0.25, hh * 0.18, 0, 0, Math.PI * 2);
  c.fill();

  // hair on top (fringe)
  if (!(sp === "ORC" && f.hair < 0.35)) {
    c.fillStyle = css(hair);
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.72, hw * 0.98, hh * 0.38, 0, Math.PI, 0);
    c.quadraticCurveTo(cx + hw * 0.3, cy - hh * (0.45 + f.hair * 0.2), cx - hw * 0.2, cy - hh * 0.55);
    c.closePath();
    c.fill();
  }

  // brows and eyes; mood from traits (cruel and ambitious frown, kind and young smile)
  const mood = p.mood;
  const eyeY = cy - hh * 0.05;
  const eyeDX = hw * (0.38 + f.eyes * 0.08);
  const eyeR = hw * (sp === "GOBLIN" ? 0.19 : 0.12);
  for (const side of [-1, 1]) {
    c.fillStyle = "#f4efe6";
    c.beginPath();
    c.ellipse(cx + side * eyeDX, eyeY, eyeR * 1.35, eyeR * (sp === "ELF" ? 0.75 : 0.9), 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = css(p.variant === "DARK_ELF" ? 0xc0343a : sp === "GOBLIN" ? 0xd0a020 : sp === "ORC" ? 0x8a2a1a : [0x3a5a7a, 0x5a3a22, 0x3a6a4a, 0x2a2420][Math.floor(f.eyes * 4)]);
    c.beginPath();
    c.arc(cx + side * eyeDX, eyeY, eyeR * 0.6, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = css(shade(hair, 0.7));
    c.lineWidth = s * (0.012 + f.brow * 0.012) * (sp === "DWARF" || sp === "ORC" ? 1.6 : 1);
    c.beginPath();
    const tilt = mood === "angry" ? 0.12 : mood === "sad" ? -0.1 : (f.brow - 0.5) * 0.08;
    c.moveTo(cx + side * (eyeDX - eyeR * 1.4), eyeY - hh * (0.18 + (side > 0 ? -tilt : tilt) * 0.5) * (sp === "ORC" ? 0.8 : 1));
    c.lineTo(cx + side * (eyeDX + eyeR * 1.4), eyeY - hh * (0.2 - (side > 0 ? -tilt : tilt) * 0.5));
    c.stroke();
  }
  // nose
  c.strokeStyle = css(shade(skin, 0.7));
  c.lineWidth = s * 0.012;
  c.beginPath();
  const noseL = hh * (sp === "GOBLIN" ? 0.42 : 0.22 + f.nose * 0.12);
  c.moveTo(cx, eyeY + hh * 0.05);
  c.lineTo(cx + hw * (sp === "GOBLIN" ? 0.25 : 0.08), eyeY + noseL);
  c.lineTo(cx - hw * 0.05, eyeY + noseL + hh * 0.03);
  c.stroke();
  // mouth
  const my = cy + hh * 0.55;
  c.strokeStyle = css(shade(skin, 0.55));
  c.lineWidth = s * 0.014;
  c.beginPath();
  const curve = mood === "happy" ? 0.1 : mood === "sad" ? -0.08 : mood === "angry" ? -0.04 : 0.02;
  c.moveTo(cx - hw * (0.22 + f.mouth * 0.1), my);
  c.quadraticCurveTo(cx, my + hh * curve, cx + hw * (0.22 + f.mouth * 0.1), my);
  c.stroke();
  // tusks
  if (sp === "ORC" || sp === "ORC_MAN" || p.variant === "OGRE_KIN") {
    c.fillStyle = "#efe6cf";
    const tl = sp === "ORC_MAN" ? 0.12 : 0.22;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(cx + side * hw * 0.3, my + hh * 0.05);
      c.lineTo(cx + side * hw * 0.38, my - hh * tl);
      c.lineTo(cx + side * hw * 0.44, my + hh * 0.05);
      c.fill();
    }
  }
  // beards: dwarves always (braided), men of some peoples often
  const beard = !young && p.sex === 1 && (sp === "DWARF" || (sp === "HUMAN" && f.beard > 0.45) || (sp === "ORC_MAN" && f.beard > 0.6))
    || (sp === "DWARF" && !young && f.beard > 0.8);
  if (beard) {
    c.fillStyle = css(hair);
    c.beginPath();
    const len = sp === "DWARF" ? 1.2 + f.beard * 0.6 : 0.35 + f.beard * 0.3;
    c.moveTo(cx - hw * 0.85, cy + hh * 0.15);
    c.quadraticCurveTo(cx - hw * 0.9, cy + hh * (0.8 + len), cx, cy + hh * (0.9 + len));
    c.quadraticCurveTo(cx + hw * 0.9, cy + hh * (0.8 + len), cx + hw * 0.85, cy + hh * 0.15);
    c.quadraticCurveTo(cx + hw * 0.4, my + hh * 0.08, cx, my + hh * 0.1);
    c.quadraticCurveTo(cx - hw * 0.4, my + hh * 0.08, cx - hw * 0.85, cy + hh * 0.15);
    c.fill();
    if (sp === "DWARF") {
      c.strokeStyle = css(trim);
      c.lineWidth = s * 0.012;
      for (const k of [0.55, 0.8]) {
        c.beginPath();
        c.moveTo(cx - hw * 0.18, cy + hh * (0.9 + len * k));
        c.lineTo(cx + hw * 0.18, cy + hh * (0.9 + len * k));
        c.stroke();
      }
    }
  }
  // age lines
  if (ageK > 0.55 && !young) {
    c.strokeStyle = css(shade(skin, 0.7), Math.min(0.8, (ageK - 0.55) * 2));
    c.lineWidth = s * 0.006;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(cx + side * hw * 0.25, my - hh * 0.25);
      c.quadraticCurveTo(cx + side * hw * 0.45, my - hh * 0.05, cx + side * hw * 0.35, my + hh * 0.12);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(cx - hw * 0.3, cy - hh * 0.5);
    c.lineTo(cx + hw * 0.3, cy - hh * 0.5);
    c.stroke();
  }
  // war paint, scars, mage marks
  if (p.variant === "WAR_ORC" || (sp === "ORC" && f.brow > 0.7)) {
    c.strokeStyle = css(0xb23a2a, 0.85);
    c.lineWidth = s * 0.02;
    c.beginPath();
    c.moveTo(cx - hw * 0.7, cy - hh * 0.35);
    c.lineTo(cx - hw * 0.2, cy + hh * 0.2);
    c.stroke();
  }
  if (p.scarred) {
    c.strokeStyle = css(shade(skin, 0.6));
    c.lineWidth = s * 0.012;
    c.beginPath();
    c.moveTo(cx + hw * 0.55, cy - hh * 0.35);
    c.lineTo(cx + hw * 0.25, cy + hh * 0.3);
    c.stroke();
  }
  if (p.gifted) {
    const g = c.createRadialGradient(cx, cy - hh * 0.4, 0, cx, cy - hh * 0.4, hw * 0.6);
    g.addColorStop(0, "rgba(160,200,255,0.9)");
    g.addColorStop(1, "rgba(160,200,255,0)");
    c.fillStyle = g;
    c.fillRect(cx - hw, cy - hh, hw * 2, hh);
  }
  // headwear: crowns for rulers, circlets for heirs, caps for riders, helmets for generals
  if (p.role === "ruler") {
    c.fillStyle = css(0xd6ad3a);
    const by = cy - hh * 0.78;
    c.beginPath();
    c.moveTo(cx - hw * 0.75, by);
    for (let i = 0; i <= 4; i++) {
      const x = cx - hw * 0.75 + (i / 4) * hw * 1.5;
      c.lineTo(x, by - hh * (i % 2 ? 0.18 : 0.38));
    }
    c.lineTo(cx + hw * 0.75, by);
    c.closePath();
    c.fill();
    c.fillStyle = css(0xb3261e);
    c.beginPath();
    c.arc(cx, by - hh * 0.08, s * 0.012, 0, Math.PI * 2);
    c.fill();
  } else if (p.role === "general") {
    c.fillStyle = css(p.era >= 3 ? 0x9aa0a6 : 0x7a5a3a);
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.55, hw * 1.02, hh * 0.55, 0, Math.PI, 0);
    c.fill();
    c.fillRect(cx - hw * 0.06, cy - hh * 0.6, hw * 0.12, hh * 0.45);
  } else if (p.rider) {
    c.fillStyle = css(0x5a3e28);
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.6, hw * 1.0, hh * 0.45, 0, Math.PI, 0);
    c.fill();
    if (p.era >= 5) {
      c.fillStyle = css(0x2a2a2a);
      c.fillRect(cx - hw * 0.8, cy - hh * 0.62, hw * 1.6, hh * 0.12);
    }
  }
  // the House's arms in the corner
  if (p.house >= 0) drawShield(canvasPen(c), s * 0.86, s * 0.86, s * 0.16, arms);
  // a thin frame; dead characters in grey
  c.strokeStyle = p.died >= 0 ? "rgba(140,140,140,0.6)" : "rgba(232,163,61,0.45)";
  c.lineWidth = 1.5;
  c.strokeRect(0.75, 0.75, s - 1.5, s - 1.5);
  if (p.died >= 0) {
    c.globalCompositeOperation = "saturation";
    c.fillStyle = "rgba(128,128,128,0.75)";
    c.fillRect(0, 0, s, s);
    c.globalCompositeOperation = "source-over";
  }
}

/** A banner/shield thumbnail for a realm or House. */
export function drawArmsThumb(cv: HTMLCanvasElement, seed: number, species: string, primary: number | undefined, rider: boolean, size = 40): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = Math.round(size * dpr);
  cv.style.width = cv.style.height = `${size}px`;
  const c = cv.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawShield(canvasPen(c), size / 2, size / 2, size * 0.78, armsFor(seed, species, primary, rider));
}
