// Procedural portraits (§33.3, §36.4). Unique per character, by the look code (no two share a combination): species base, variant overlay, culture palette, age,
// role and era clothing, House colours, scars, rider gear, mage marks and mood. Kin share features: a face
// is blended from the character's own seed and both parents'.
import type { PortraitSeed } from "../sim/view";
import { armsFor, drawShield, realmArms } from "./heraldry";
import { canvasPen, css, hash2, mix, prng, shade } from "./pen";
import { ARMOUR, LOOK_DATA, cultureGear, lookOf, type CultureGear } from "../sim/lookCode";
import * as RF from "./raceFeatures";
import { DYES, HAIR_PALETTE, SKIN_STEPS, shift, skinTone, uniqueDigits } from "../sim/variety";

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

const VARIANT_HAIR: Record<string, number> = { DARK_ELF: 0xe6e6ef };
const VARIANT_SKIN: Record<string, number> = { DARK_ELF: 0x9aa0b4, DEEP_DWARF: 0xb79a86, OGRE_KIN: 0x7d8a6a, HOBGOBLIN: 0xb0743a };

const hex = (s: string) => parseInt(s.replace("#", ""), 16);
const EYE_COLS = LOOK_DATA.eyeColours.map(hex);
const METALS = ARMOUR.metalColours.map(hex);
const MAT_COLS = Object.entries(LOOK_DATA.materialColours as Record<string, string>).map(([k, v]) => [k, hex(v)] as const);
const EL_COLS = LOOK_DATA.elementColours as Record<string, string>;
const TINT: [number, number][] = [[0, 0], [0xf0d890, 0.3], [0x120c08, 0.35], [0xb8b8b4, 0.35], [0xa0582a, 0.25], [0x4a4a5a, 0.25], [0xa03018, 0.35], [0x2a160c, 0.2], [0xf4ecd8, 0.4], [0x5a5a5a, 0.3], [0xc0602a, 0.35], [0xd8d8e0, 0.45]];
const LONG_STYLES = new Set([3, 4, 5, 10, 11, 15]);
const BALD_STYLES = new Set([1, 12, 16]);
const MARTIAL = new Set(["general", "ruler", "rider", "heir"]);

function matColour(material: string, fallback: number): number {
  const m = material.toLowerCase();
  for (const [k, v] of MAT_COLS) if (m.includes(k)) return v;
  return fallback;
}

/** what they carry, drawn behind the shoulder (§36.3): its shape follows the kind, its colour the material */
function drawWeapon(c: CanvasRenderingContext2D, s: number, x: number, y: number, p: PortraitSeed, side: number): void {
  const a = p.arm;
  const r = prng(hash2(a.seed, 77));
  const metal = matColour(a.material, p.era >= 3 ? 0xb4bcc4 : 0x8a7a5a);
  const wood = 0x6a4a2a, grip = shade(p.realmColor, 0.6);
  const len = s * (0.55 + r() * 0.2);
  const ang = side * (0.32 + r() * 0.18);
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const glow = a.element ? EL_COLS[a.element] : undefined;
  if (glow) {
    c.shadowColor = glow;
    c.shadowBlur = s * 0.08;
  }
  const L = -len;
  switch (a.cls) {
    case "blade": {
      const w = s * (0.025 + r() * 0.025);
      c.fillStyle = css(metal);
      c.beginPath();
      c.moveTo(-w, 0);
      c.lineTo(-w * (r() < 0.4 ? 1.4 : 1), L * 0.7);
      c.lineTo(0, L);
      c.lineTo(w, L * 0.7);
      c.lineTo(w, 0);
      c.fill();
      c.fillStyle = css(shade(metal, 1.25), 0.6);
      c.fillRect(-w * 0.2, L * 0.8, w * 0.4, -L * 0.75);
      const gw = s * (0.05 + r() * 0.05);
      c.fillStyle = css(a.signature ? 0xd6ad3a : shade(metal, 0.7));
      c.fillRect(-gw, -s * 0.012, gw * 2, s * 0.024);
      c.fillStyle = css(grip);
      c.fillRect(-s * 0.012, 0, s * 0.024, s * 0.09);
      c.fillStyle = css(a.signature ? 0xd6ad3a : shade(metal, 0.8));
      c.beginPath();
      c.arc(0, s * 0.1, s * 0.018, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case "axe": {
      c.fillStyle = css(wood);
      c.fillRect(-s * 0.013, L, s * 0.026, -L + s * 0.08);
      c.fillStyle = css(metal);
      const bw = s * (0.09 + r() * 0.06), bh = s * (0.08 + r() * 0.06);
      const dbl = r() < 0.35;
      for (const d of dbl ? [-1, 1] : [1]) {
        c.beginPath();
        c.moveTo(0, L + s * 0.03);
        c.quadraticCurveTo(d * bw * 1.2, L - bh * 0.2, d * bw, L + bh);
        c.quadraticCurveTo(d * bw * 0.5, L + bh * 0.6, 0, L + bh * 0.9);
        c.fill();
      }
      break;
    }
    case "spear": {
      c.fillStyle = css(wood);
      c.fillRect(-s * 0.011, L * 1.15, s * 0.022, -L * 1.15 + s * 0.1);
      c.fillStyle = css(metal);
      const hw = s * (0.022 + r() * 0.02), hl = s * (0.1 + r() * 0.08);
      c.beginPath();
      c.moveTo(0, L * 1.15 - hl);
      c.lineTo(hw, L * 1.15);
      c.lineTo(0, L * 1.15 + s * 0.02);
      c.lineTo(-hw, L * 1.15);
      c.fill();
      if (r() < 0.5) {
        c.fillStyle = css(p.realmColor);
        c.fillRect(-s * 0.03, L * 1.15 + s * 0.02, s * 0.06, s * 0.05);
      }
      break;
    }
    case "blunt": {
      c.fillStyle = css(wood);
      c.fillRect(-s * 0.013, L * 0.85, s * 0.026, -L * 0.85 + s * 0.08);
      c.fillStyle = css(metal);
      const hr = s * (0.04 + r() * 0.03);
      if (r() < 0.5) {
        c.beginPath();
        c.arc(0, L * 0.85, hr, 0, Math.PI * 2);
        c.fill();
        for (let i = 0; i < 6; i++) {
          const t = (i / 6) * Math.PI * 2;
          c.fillRect(Math.cos(t) * hr - s * 0.008, L * 0.85 + Math.sin(t) * hr - s * 0.008, s * 0.016, s * 0.016);
        }
      } else c.fillRect(-hr * 1.4, L * 0.85 - hr * 0.7, hr * 2.8, hr * 1.4);
      break;
    }
    case "ranged": {
      c.strokeStyle = css(wood);
      c.lineWidth = s * 0.02;
      c.beginPath();
      c.arc(s * 0.08, L * 0.5, -L * 0.52, Math.PI * 0.62, Math.PI * 1.38);
      c.stroke();
      c.strokeStyle = "rgba(230,225,210,0.8)";
      c.lineWidth = s * 0.005;
      const rr = -L * 0.52;
      c.beginPath();
      c.moveTo(s * 0.08 + Math.cos(Math.PI * 0.62) * rr, L * 0.5 + Math.sin(Math.PI * 0.62) * rr);
      c.lineTo(s * 0.08 + Math.cos(Math.PI * 1.38) * rr, L * 0.5 + Math.sin(Math.PI * 1.38) * rr);
      c.stroke();
      break;
    }
    case "gun": {
      c.fillStyle = css(wood);
      c.fillRect(-s * 0.02, -s * 0.02, s * 0.04, s * 0.14);
      c.fillStyle = css(0x3a3a40);
      c.fillRect(-s * 0.012, L, s * 0.024, -L);
      c.fillStyle = css(0xb07a3a);
      c.fillRect(-s * 0.016, L * 0.4, s * 0.032, s * 0.014);
      break;
    }
    default: {
      // arcane: a staff, wand or orb-topped rod glowing with its element
      c.fillStyle = css(matColour(a.material, 0x8a6a4a));
      c.fillRect(-s * 0.012, L, s * 0.024, -L + s * 0.12);
      const g = glow ?? "#b0c8ff";
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, L - s * 0.03, s * 0.035, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}

/** Draw a portrait into a canvas (square, `size` px). */
export function drawPortrait(cv: HTMLCanvasElement, p: PortraitSeed, size = 120): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = Math.round(size * dpr);
  cv.style.width = cv.style.height = `${size}px`;
  const c = cv.getContext("2d")!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const s = size;
  const f = faceOf(p);
  const L = lookOf(p.id, p.world ?? 0);
  const r = prng(hash2(p.id, 3));
  const sp = p.species;
  const culturePalette = prng(hash2(p.culture, 55 + (p.world ?? 0)));
  const gear = cultureGear(p.culture, p.world ?? 0, p.era);
  const metal = METALS[gear.metal];
  // skin: the culture sets the base shade, the person varies around it
  // skin: the culture sets a place on its people's long ramp of tones, the person (and their parents) vary round it
  const base = Math.floor(culturePalette() * SKIN_STEPS);
  const step = Math.max(0, Math.min(SKIN_STEPS - 1, base + Math.round((f.skinK - 0.5) * 10)));
  let skin = skinTone(sp, step, (L.eyes + L.nose) % 4);
  if (VARIANT_SKIN[p.variant]) skin = mix(skin, VARIANT_SKIN[p.variant], 0.6 + f.skinK * 0.25);
  else if (p.variant) skin = shift(skin, ((hash2(p.variant.length * 31 + p.variant.charCodeAt(0), 5) % 40) - 20), 0, 0);
  const ageK = Math.max(0, Math.min(1, p.age / Math.max(1, p.lifespan)));
  const young = p.age < p.maturity;
  // hair: 48 natural shades, the culture leaning one way, the family and person the rest
  let hair = HAIR_PALETTE[Math.floor(((f.hair * 0.6 + culturePalette() * 0.4)) * 44) % HAIR_PALETTE.length];
  if (sp === "ELF" && culturePalette() < 0.5) hair = HAIR_PALETTE[22 + Math.floor(f.hair * 8)];
  const [tc, tk] = TINT[L.hairTint % TINT.length];
  if (tk) hair = mix(hair, tc, tk);
  if (VARIANT_HAIR[p.variant] !== undefined) hair = VARIANT_HAIR[p.variant];
  const grey = Math.max(0, (ageK - (sp === "ELF" ? 0.75 : 0.5)) * 2.2);
  hair = mix(hair, 0xd8d6d0, Math.min(1, grey));
  const rh = RF.raceHair(sp, hair, f.hair);
  hair = rh.hair;
  // clothing: House colour, role and era; warriors wear their realm's colour
  const arms = armsFor(p.house >= 0 ? p.house : p.id, sp, undefined, p.rider);
  const cloth = p.house >= 0 ? arms.field : shade(0x8a7a62, 0.6 + r() * 0.5);
  const trim = arms.chargeColor;
  const armoured = p.role === "general" || p.champion || (p.role === "heir" && p.era >= 2);
  const bald = rh.bald || BALD_STYLES.has(L.hairStyle) || (sp === "ORC" && f.hair < 0.25);

  // background: a soft vignette in the House's colour, with a ray of the realm's
  const bg = c.createRadialGradient(s / 2, s * 0.4, s * 0.1, s / 2, s / 2, s * 0.75);
  bg.addColorStop(0, css(shade(mix(cloth, 0x2a2622, 0.72), 1.45)));
  bg.addColorStop(1, css(mix(0x14110e, p.realmColor ?? 0x14110e, 0.12)));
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
  }[sp] ?? RF.poolProportions(sp) ?? { headW: 0.25, headH: 0.31, neck: 0.1, shoulders: 0.36 };
  const childK = young ? 0.85 : 1;
  const hw = s * P.headW * (0.92 + f.jaw * 0.16) * childK;
  const hh = s * P.headH * (0.94 + f.cheek * 0.1) * childK;
  const cx = s / 2, cy = s * (young ? 0.5 : 0.44);
  const neckY = cy + hh * 0.85;
  const sh = s * P.shoulders * childK;
  const FX: RF.FeatCtx = { c, s, cx, cy, hw, hh, skin, hair, k: f.ears, k2: f.cheek };
  RF.drawBack(FX, sp, sh, neckY);

  // the weapon over the shoulder, behind everything else
  const carries = !young && p.arm && (MARTIAL.has(p.role) || p.champion || p.rider || p.arm.cls === "arcane" || p.arm.signature);
  if (carries) drawWeapon(c, s, cx + sh * 0.62 * (L.hairStyle % 2 ? 1 : -1), neckY + s * 0.2, p, L.hairStyle % 2 ? 1 : -1);

  // long hair behind
  if (!bald && (LONG_STYLES.has(L.hairStyle) || (p.sex === 0 && L.hairStyle !== 0 && L.hairStyle !== 14))) {
    c.fillStyle = css(shade(hair, 0.85));
    c.beginPath();
    const long = L.hairStyle === 4 || L.hairStyle === 10 || L.hairStyle === 15 ? 1.2 : 0.8;
    c.ellipse(cx, cy - hh * 0.15, hw * (L.hairStyle === 15 || L.hairStyle === 10 ? 1.3 : 1.1), hh * 0.98, 0, Math.PI, 0);
    const Ly = cy + hh * (0.6 + long * 0.6);
    c.quadraticCurveTo(cx + hw * 1.3, cy + hh * 0.4, cx + hw * 1.0, Ly);
    c.quadraticCurveTo(cx + hw * 0.6, Ly + hh * 0.1, cx + hw * 0.55, cy + hh * 0.5);
    c.lineTo(cx - hw * 0.55, cy + hh * 0.5);
    c.quadraticCurveTo(cx - hw * 0.6, Ly + hh * 0.1, cx - hw * 1.0, Ly);
    c.quadraticCurveTo(cx - hw * 1.3, cy + hh * 0.4, cx - hw * 1.1, cy - hh * 0.15);
    c.closePath();
    c.fill();
  }
  // a tail or queue hanging behind one shoulder
  if (!bald && (L.hairStyle === 5 || L.hairStyle === 11)) {
    c.fillStyle = css(shade(hair, 0.8));
    c.beginPath();
    c.ellipse(cx + hw * 0.9, cy + hh * 0.9, hw * 0.18, hh * 0.75, -0.2, 0, Math.PI * 2);
    c.fill();
  }

  // shoulders and clothes
  c.fillStyle = css(cloth);
  c.beginPath();
  c.moveTo(cx - sh, s);
  c.quadraticCurveTo(cx - sh, neckY + s * 0.1, cx - hw * 0.5, neckY + s * 0.04);
  c.lineTo(cx + hw * 0.5, neckY + s * 0.04);
  c.quadraticCurveTo(cx + sh, neckY + s * 0.1, cx + sh, s);
  c.closePath();
  c.fill();
  // each warrior's own marks on the culture's harness: crest and trim colours, rank stripes, a cape (§38.1)
  const [crestI, trimI, rank, capeI] = uniqueDigits(p.id, p.world ?? 0, 9101, [DYES.length, DYES.length, 5, 6]);
  if (armoured && capeI > 1) {
    c.fillStyle = css(capeI > 3 ? DYES[crestI] : shade(p.realmColor ?? cloth, 0.75));
    c.fillRect(cx - sh * 1.02, neckY + s * 0.1, sh * 2.04, s);
  }
  if (armoured) drawHarness(c, s, cx, neckY, sh, hw, gear, metal, p);
  if (armoured) {
    c.strokeStyle = css(DYES[trimI]);
    c.lineWidth = s * 0.012;
    c.beginPath();
    c.moveTo(cx - sh * 0.95, neckY + s * 0.2);
    c.quadraticCurveTo(cx, neckY + s * 0.08, cx + sh * 0.95, neckY + s * 0.2);
    c.stroke();
    for (let k = 0; k < rank; k++) {
      c.fillStyle = css(0xd6ad3a);
      c.fillRect(cx + sh * 0.55, neckY + s * (0.22 + k * 0.03), sh * 0.25, s * 0.014);
    }
  }
  // the realm's tabard: its colour down the chest and its arms on it
  if (armoured || p.role === "ruler" || p.role === "heir") {
    const tw = sh * 0.42;
    c.fillStyle = css(p.realmColor ?? cloth);
    c.beginPath();
    c.moveTo(cx - tw, s);
    c.lineTo(cx - tw * 0.8, neckY + s * 0.1);
    c.lineTo(cx + tw * 0.8, neckY + s * 0.1);
    c.lineTo(cx + tw, s);
    c.fill();
    c.strokeStyle = css(shade(p.realmColor ?? cloth, 1.4), 0.7);
    c.lineWidth = s * 0.008;
    c.stroke();
    if (p.faction >= 0) drawShield(canvasPen(c), cx, neckY + s * 0.24, s * 0.11, realmArms(p.faction, sp, p.realmColor));
  } else {
    // collar / trim
    c.strokeStyle = css(trim);
    c.lineWidth = s * 0.02;
    c.beginPath();
    c.moveTo(cx - hw * 0.55, neckY + s * 0.05);
    c.lineTo(cx, neckY + s * 0.14);
    c.lineTo(cx + hw * 0.55, neckY + s * 0.05);
    c.stroke();
  }
  if (p.role === "smith") {
    c.fillStyle = css(0x5a3e28);
    c.fillRect(cx - sh * 0.45, neckY + s * 0.12, sh * 0.9, s);
  }
  if (p.rider || p.role === "rider") {
    // scaled pauldrons of dragonhide
    const plate = 0x7a5a3a;
    for (const side of [-1, 1]) {
      c.fillStyle = css(plate);
      c.beginPath();
      c.ellipse(cx + side * sh * 0.72, neckY + s * 0.13, sh * 0.3, s * 0.08, side * 0.25, 0, Math.PI * 2);
      c.fill();
      for (let i = 0; i < 3; i++) {
        c.strokeStyle = css(shade(plate, 0.6));
        c.lineWidth = s * 0.008;
        c.beginPath();
        c.arc(cx + side * sh * (0.6 + i * 0.1), neckY + s * 0.13, s * 0.03, 0, Math.PI);
        c.stroke();
      }
    }
  }
  if (p.role === "ruler") {
    // a mantle in the House's colour, edged with fur or gold
    for (const side of [-1, 1]) {
      c.fillStyle = css(shade(cloth, 0.85));
      c.beginPath();
      c.moveTo(cx + side * sh, s);
      c.quadraticCurveTo(cx + side * sh * 1.05, neckY + s * 0.06, cx + side * hw * 0.5, neckY + s * 0.03);
      c.lineTo(cx + side * sh * 0.48, s);
      c.fill();
      c.strokeStyle = css(gear.plume % 2 ? 0xe8e2d4 : 0xd6ad3a);
      c.lineWidth = s * 0.02;
      c.beginPath();
      c.moveTo(cx + side * hw * 0.5, neckY + s * 0.03);
      c.lineTo(cx + side * sh * 0.48, s);
      c.stroke();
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

  // neck and jewelry at the throat
  c.fillStyle = css(shade(skin, 0.88));
  c.fillRect(cx - hw * 0.38, cy + hh * 0.5, hw * 0.76, neckY - cy - hh * 0.3);
  drawJewelry(c, s, cx, neckY, hw, L.jewelry, trim);

  // ears (elves long, goblins huge), with what is worn in them
  const ek = RF.earKind(sp);
  if (ek) RF.drawEars(FX, ek);
  const earLen = ek ? (ek.kind === "point" ? ek.len : 0) : sp === "ELF" ? 0.75 + f.ears * 0.4 : sp === "GOBLIN" ? 1.1 : sp === "HALF_ELF" ? 0.35 : sp === "ORC" ? 0.2 : 0;
  for (const side of ek && ek.kind !== "round" && ek.kind !== "point" ? [] : [-1, 1]) {
    c.fillStyle = css(shade(skin, 0.92));
    c.beginPath();
    const ex = cx + side * hw * (1.15 + earLen * 0.6), ey = cy - hh * (0.25 + earLen * 0.45);
    if (earLen > 0) {
      c.moveTo(cx + side * hw * 0.92, cy - hh * 0.05);
      c.lineTo(ex, ey);
      c.lineTo(cx + side * hw * 0.92, cy + hh * 0.22);
    } else c.ellipse(cx + side * hw * 0.95, cy + hh * 0.05, hw * 0.16, hh * 0.18, 0, 0, Math.PI * 2);
    c.fill();
    const lobeX = cx + side * hw * (earLen > 0 ? 1.0 : 1.02), lobeY = cy + hh * 0.2;
    c.strokeStyle = css(0xd6ad3a);
    c.fillStyle = css(0xd6ad3a);
    c.lineWidth = s * 0.008;
    if (L.earwear === 1 || L.earwear === 2) {
      c.beginPath();
      c.arc(lobeX, lobeY + s * 0.015, s * 0.014, 0, Math.PI * 2);
      c.stroke();
      if (L.earwear === 2) {
        c.beginPath();
        c.arc(lobeX + side * s * 0.008, lobeY - s * 0.02, s * 0.01, 0, Math.PI * 2);
        c.stroke();
      }
    } else if (L.earwear === 3) c.fillRect(lobeX - s * 0.006, lobeY, s * 0.012, s * 0.012);
    else if (L.earwear === 4 && earLen > 0) {
      c.beginPath();
      c.moveTo((cx + side * hw * 0.92 + ex) / 2, (cy - hh * 0.05 + ey) / 2);
      c.lineTo((cx + side * hw * 0.92 + ex) / 2 + side * s * 0.01, (cy - hh * 0.05 + ey) / 2 + s * 0.025);
      c.stroke();
    } else if (L.earwear === 5 && side === (L.eyes % 2 ? 1 : -1)) {
      c.fillStyle = bg;
      c.beginPath();
      c.arc(earLen > 0 ? ex - side * s * 0.01 : lobeX + side * s * 0.02, earLen > 0 ? ey + s * 0.015 : cy - hh * 0.05, s * 0.014, 0, Math.PI * 2);
      c.fill();
    }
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

  RF.drawSkin(FX, sp);
  // markings under the hair: freckles, tattoos, paint, scars
  drawMarking(c, s, cx, cy, hw, hh, L.marking, skin, p.realmColor ?? 0x3a5a8a, f);

  // hair on top, by style
  drawHairTop(c, s, cx, cy, hw, hh, L.hairStyle, hair, bald, sp);
  RF.drawTop(FX, sp);
  // what is worn in the hair
  if (p.sex === 0 && L.ornament > 0 && !armoured && p.role !== "ruler") drawOrnament(c, s, cx, cy, hw, hh, L.ornament, trim, hair);

  // brows and eyes; mood from traits (cruel and ambitious frown, kind and young smile)
  const mood = p.mood;
  const eyeY = cy - hh * 0.05 + (L.eyes === 5 ? hh * 0.03 : 0);
  const eyeDX = hw * (0.36 + f.eyes * 0.08 + (L.eyes === 3 ? 0.04 : 0));
  const EP = RF.eyePlan(sp);
  const eyeR = EP.mul * hw * (sp === "GOBLIN" ? 0.19 : 0.12) * (L.eyes === 3 ? 1.15 : L.eyes === 1 ? 0.9 : 1);
  const open = [0.9, 0.55, 0.65, 1.05, 0.7, 0.75, 0.8, 0.6][L.eyes] * (sp === "ELF" ? 0.85 : 1);
  const slant = L.eyes === 6 || L.eyes === 4 ? 0.18 : L.eyes === 2 ? -0.08 : 0;
  const eyeCol = p.variant === "DARK_ELF" ? 0xc0343a : sp === "GOBLIN" ? mix(0xd0a020, EYE_COLS[L.eyeColour], 0.3) : sp === "ORC" ? mix(0x8a2a1a, EYE_COLS[L.eyeColour], 0.35) : EP.col !== undefined ? mix(EP.col, EYE_COLS[L.eyeColour], 0.3) : EYE_COLS[L.eyeColour];
  if (EP.mode === "many") RF.drawManyEyes(FX, eyeY, eyeR);
  for (const side of EP.mode === "none" ? [] : EP.mode === "one" ? [0] : [-1, 1]) {
    const ex = cx + side * eyeDX;
    c.fillStyle = "#f4efe6";
    c.beginPath();
    c.ellipse(ex, eyeY, eyeR * 1.35, eyeR * open, side * slant, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = css(eyeCol);
    c.beginPath();
    c.arc(ex, eyeY, eyeR * Math.min(0.62, open * 0.7), 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#120e0c";
    c.beginPath();
    c.arc(ex, eyeY, eyeR * 0.25, 0, Math.PI * 2);
    c.fill();
    // a lid line for hooded and heavy eyes, kohl for painted ones
    if (L.eyes === 2 || L.eyes === 7 || L.marking === 10) {
      c.strokeStyle = L.marking === 10 ? "#141018" : css(shade(skin, 0.6));
      c.lineWidth = s * (L.marking === 10 ? 0.012 : 0.008);
      c.beginPath();
      c.ellipse(ex, eyeY, eyeR * 1.4, eyeR * open, side * slant, Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();
    }
    // brows
    c.strokeStyle = css(shade(hair, 0.7));
    const thick = [0.012, 0.024, 0.014, 0.016, 0.02, 0.008, 0.028, 0.016][L.brows] * (sp === "DWARF" || sp === "ORC" ? 1.5 : 1);
    c.lineWidth = s * (thick + f.brow * 0.006);
    c.beginPath();
    const tilt = mood === "angry" || L.brows === 4 ? 0.12 : mood === "sad" ? -0.1 : (f.brow - 0.5) * 0.08;
    const bx0 = ex - (side || 1) * eyeR * 1.4, bx1 = ex + (side || 1) * eyeR * 1.4;
    const by0 = eyeY - hh * (0.18 + tilt * 0.5) * (sp === "ORC" ? 0.8 : 1), by1 = eyeY - hh * (0.2 - tilt * 0.5);
    c.moveTo(bx0, by0);
    if (L.brows === 2) c.quadraticCurveTo((bx0 + bx1) / 2, Math.min(by0, by1) - hh * 0.08, bx1, by1);
    else c.lineTo(bx1, by1);
    c.stroke();
    if (L.brows === 7) {
      c.strokeStyle = css(skin);
      c.lineWidth = s * 0.01;
      c.beginPath();
      c.moveTo(ex + side * eyeR * 0.5, by0 - s * 0.02);
      c.lineTo(ex + side * eyeR * 0.3, by1 + s * 0.02);
      c.stroke();
    }
  }
  // nose
  c.strokeStyle = css(shade(skin, 0.7));
  c.lineWidth = s * (L.nose === 3 ? 0.016 : 0.012);
  c.beginPath();
  const noseL = hh * (sp === "GOBLIN" ? 0.42 : [0.26, 0.3, 0.2, 0.24, 0.36, 0.28, 0.18, 0.32][L.nose] + f.nose * 0.06);
  const tip = hw * (sp === "GOBLIN" ? 0.25 : [0.08, 0.16, 0.06, 0.12, 0.08, -0.08, 0.05, 0.14][L.nose]);
  c.moveTo(cx, eyeY + hh * 0.05);
  if (L.nose === 1 || L.nose === 7) c.quadraticCurveTo(cx + tip * 1.6, eyeY + noseL * 0.5, cx + tip, eyeY + noseL);
  else if (L.nose === 5) {
    c.lineTo(cx + hw * 0.06, eyeY + noseL * 0.5);
    c.lineTo(cx + tip, eyeY + noseL);
  } else c.lineTo(cx + tip, eyeY + noseL);
  c.lineTo(cx - hw * (L.nose === 3 ? 0.14 : 0.05), eyeY + noseL + hh * 0.03);
  if (!RF.hidesNose(sp)) c.stroke(); // a snout, beak or trunk is drawn instead
  if (L.jewelry === 8) {
    c.strokeStyle = css(0xd6ad3a);
    c.lineWidth = s * 0.007;
    c.beginPath();
    c.arc(cx - hw * 0.07, eyeY + noseL + hh * 0.05, s * 0.011, 0, Math.PI * 2);
    c.stroke();
  }
  // mouth
  const my = cy + hh * 0.55;
  c.strokeStyle = css(shade(skin, 0.55));
  c.lineWidth = s * ([0.01, 0.02, 0.014, 0.012, 0.016, 0.014, 0.014, 0.012][L.mouth]);
  c.beginPath();
  const curve = (mood === "happy" ? 0.1 : mood === "sad" ? -0.08 : mood === "angry" ? -0.04 : 0.02) + (L.mouth === 5 ? -0.05 : 0);
  const mw = hw * ([0.24, 0.26, 0.34, 0.16, 0.22, 0.26, 0.26, 0.15][L.mouth] + f.mouth * 0.06);
  const skew = L.mouth === 6 ? hh * 0.04 : 0;
  c.moveTo(cx - mw, my + skew);
  if (L.mouth === 4) {
    c.quadraticCurveTo(cx - mw * 0.5, my - hh * 0.04, cx, my);
    c.quadraticCurveTo(cx + mw * 0.5, my - hh * 0.04, cx + mw, my);
  } else c.quadraticCurveTo(cx, my + hh * curve, cx + mw, my - skew);
  c.stroke();
  if (L.mouth === 1) {
    c.strokeStyle = css(shade(skin, 0.72), 0.7);
    c.lineWidth = s * 0.01;
    c.beginPath();
    c.moveTo(cx - mw * 0.6, my + hh * 0.06);
    c.quadraticCurveTo(cx, my + hh * 0.11, cx + mw * 0.6, my + hh * 0.06);
    c.stroke();
  }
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
  RF.drawFace(FX, sp, eyeY, my);
  // beards: dwarves of both sexes, and men of peoples that grow them, in the style of the look
  const br = RF.beardRule(sp);
  const canBeard = !young && (br ? br === "all" || (br === "male" && p.sex === 1) : sp === "DWARF" || (p.sex === 1 && (sp === "HUMAN" || sp === "HALF_ELF" || sp === "ORC_MAN" || sp === "ORC")));
  let fh = canBeard ? L.faceHair : 0;
  if (sp === "DWARF" && fh < 2) fh = 2 + (L.faceHair % 10);
  if (sp === "DWARF" && p.sex === 0 && fh !== 10 && fh !== 4) fh = L.faceHair % 2 ? 10 : 4;
  if (fh > 0) drawBeard(c, s, cx, cy, my, hw, hh, fh, hair, trim, sp === "DWARF" ? 1.4 : 1, skin);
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
    const el = p.arm?.element ? EL_COLS[p.arm.element] : "#a0c8ff";
    const g = c.createRadialGradient(cx, cy - hh * 0.4, 0, cx, cy - hh * 0.4, hw * 0.6);
    g.addColorStop(0, el + "e6");
    g.addColorStop(1, el + "00");
    c.fillStyle = g;
    c.fillRect(cx - hw, cy - hh, hw * 2, hh);
  }
  // headwear: the culture's crown for rulers, a circlet for heirs, the culture's helm for warriors, caps for riders
  if (p.role === "ruler") drawCrown(c, s, cx, cy, hw, hh, gear.crown, p.era >= 3 ? 0xd6ad3a : mix(0xd6ad3a, 0xb07a3a, 0.5), gear.plume);
  else if (p.role === "heir") {
    c.strokeStyle = css(0xd8dde4);
    c.lineWidth = s * 0.014;
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.62, hw * 0.98, hh * 0.14, 0, Math.PI * 0.05, Math.PI * 0.95, true);
    c.stroke();
  } else if (p.role === "general" || p.champion) drawHelm(c, s, cx, cy, hw, hh, gear.helm, metal, DYES[uniqueDigits(p.id, p.world ?? 0, 9101, [DYES.length, DYES.length, 5, 6])[0]], gear.plume + p.id, gear.detail);
  else if (p.rider) {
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
  // a thin frame, gold for the signature-armed and champions; dead characters in grey
  c.strokeStyle = p.died >= 0 ? "rgba(140,140,140,0.6)" : p.champion || p.arm?.signature ? "rgba(255,210,120,0.85)" : "rgba(232,163,61,0.45)";
  c.lineWidth = p.champion ? 2.5 : 1.5;
  c.strokeRect(0.75, 0.75, s - 1.5, s - 1.5);
  if (p.died >= 0) {
    c.globalCompositeOperation = "saturation";
    c.fillStyle = "rgba(128,128,128,0.75)";
    c.fillRect(0, 0, s, s);
    c.globalCompositeOperation = "source-over";
  }
}

function drawHarness(c: CanvasRenderingContext2D, s: number, cx: number, neckY: number, sh: number, hw: number, g: CultureGear, metal: number, p: PortraitSeed): void {
  const top = neckY + s * 0.06;
  c.save();
  c.beginPath();
  c.moveTo(cx - sh, s);
  c.quadraticCurveTo(cx - sh, neckY + s * 0.1, cx - hw * 0.5, top);
  c.lineTo(cx + hw * 0.5, top);
  c.quadraticCurveTo(cx + sh, neckY + s * 0.1, cx + sh, s);
  c.closePath();
  c.fillStyle = css(g.body === 4 || g.body === 7 ? shade(0x8a6a48, 0.9) : shade(metal, 0.85));
  c.fill();
  c.clip();
  const dark = css(shade(metal, 0.55), 0.8), lite = css(shade(metal, 1.3), 0.6);
  c.lineWidth = s * 0.006;
  switch (g.body) {
    case 0: // lamellar: rows of small plates
      for (let y = top; y < s; y += s * 0.035) for (let x = cx - sh; x < cx + sh; x += s * 0.022) {
        c.strokeStyle = dark;
        c.strokeRect(x + ((y / (s * 0.035)) % 2) * s * 0.011, y, s * 0.022, s * 0.035);
      }
      break;
    case 1: // mail: rings
      c.fillStyle = dark;
      for (let y = top; y < s; y += s * 0.018) for (let x = cx - sh; x < cx + sh; x += s * 0.018) c.fillRect(x + ((y / (s * 0.018)) % 2) * s * 0.009, y, s * 0.007, s * 0.007);
      break;
    case 2: // scale
      c.strokeStyle = dark;
      for (let y = top; y < s; y += s * 0.03) for (let x = cx - sh; x < cx + sh; x += s * 0.036) {
        c.beginPath();
        c.arc(x + ((y / (s * 0.03)) % 2) * s * 0.018, y, s * 0.018, 0, Math.PI);
        c.stroke();
      }
      break;
    case 3: // plate: a polished breastplate
      c.fillStyle = lite;
      c.beginPath();
      c.ellipse(cx - sh * 0.15, top + s * 0.12, sh * 0.25, s * 0.08, -0.3, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = dark;
      c.beginPath();
      c.moveTo(cx, top);
      c.lineTo(cx, s);
      c.stroke();
      break;
    case 4: // quilted
      c.strokeStyle = css(0x3a2a1a, 0.6);
      for (let k = -10; k < 20; k++) {
        c.beginPath();
        c.moveTo(cx - sh + k * s * 0.04, top);
        c.lineTo(cx - sh + k * s * 0.04 + s * 0.3, s);
        c.moveTo(cx + sh - k * s * 0.04, top);
        c.lineTo(cx + sh - k * s * 0.04 - s * 0.3, s);
        c.stroke();
      }
      break;
    case 5: // banded
      c.fillStyle = dark;
      for (let y = top + s * 0.03; y < s; y += s * 0.04) c.fillRect(cx - sh, y, sh * 2, s * 0.008);
      break;
    case 6: // brigandine: cloth with rivets
      c.fillStyle = css(shade(p.realmColor ?? 0x6a3a2a, 0.75));
      c.fillRect(cx - sh, top, sh * 2, s);
      c.fillStyle = css(METAL_RIVET);
      for (let y = top + s * 0.02; y < s; y += s * 0.03) for (let x = cx - sh; x < cx + sh; x += s * 0.03) c.fillRect(x, y, s * 0.006, s * 0.006);
      break;
    default: // hide with a fur edge
      c.fillStyle = css(0xd8ccb0, 0.8);
      for (let x = cx - sh; x < cx + sh; x += s * 0.02) {
        c.beginPath();
        c.arc(x, top + s * 0.01, s * 0.016, 0, Math.PI * 2);
        c.fill();
      }
  }
  c.restore();
  // pauldrons by culture
  for (const side of [-1, 1]) {
    const px = cx + side * sh * 0.72, py = neckY + s * 0.13;
    c.fillStyle = css(g.pauldron === 4 ? 0x6a5038 : metal);
    c.beginPath();
    c.ellipse(px, py, sh * 0.32, s * 0.085, side * 0.25, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = css(shade(metal, 0.5));
    c.lineWidth = s * 0.006;
    c.stroke();
    if (g.pauldron === 1) for (let i = 1; i < 3; i++) {
      c.beginPath();
      c.ellipse(px, py + i * s * 0.02, sh * 0.3, s * 0.06, side * 0.25, 0, Math.PI);
      c.stroke();
    }
    if (g.pauldron === 2) {
      c.fillStyle = css(shade(metal, 1.3));
      for (const k of [-0.5, 0, 0.5]) {
        c.beginPath();
        c.moveTo(px + k * sh * 0.4 - s * 0.012, py - s * 0.05);
        c.lineTo(px + k * sh * 0.4, py - s * 0.11);
        c.lineTo(px + k * sh * 0.4 + s * 0.012, py - s * 0.05);
        c.fill();
      }
    }
    if (g.pauldron === 3) {
      c.beginPath();
      c.moveTo(px - side * sh * 0.1, py - s * 0.05);
      c.quadraticCurveTo(px + side * sh * 0.3, py - s * 0.16, px + side * sh * 0.4, py - s * 0.02);
      c.fill();
    }
    if (g.pauldron === 4) {
      c.fillStyle = css(0xe0d4bc);
      for (let i = -3; i <= 3; i++) {
        c.beginPath();
        c.arc(px + i * sh * 0.08, py - s * 0.06, s * 0.016, 0, Math.PI * 2);
        c.fill();
      }
    }
    if (g.pauldron === 5) {
      c.fillStyle = css(0xd6ad3a);
      c.beginPath();
      c.arc(px, py, s * 0.03, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = css(0x2a1a10);
      c.fillRect(px - s * 0.012, py - s * 0.008, s * 0.006, s * 0.006);
      c.fillRect(px + s * 0.006, py - s * 0.008, s * 0.006, s * 0.006);
    }
  }
}
const METAL_RIVET = 0xd8c890;

function drawHelm(c: CanvasRenderingContext2D, s: number, cx: number, cy: number, hw: number, hh: number, style: number, metal: number, plume: number, seed: number, detail = 0): void {
  c.fillStyle = css(metal);
  const top = cy - hh * (style === 2 ? 0.95 : style === 7 ? 1.35 : 1.08);
  c.beginPath();
  c.moveTo(cx - hw * 1.05, cy - hh * 0.3);
  if (style === 7) {
    c.quadraticCurveTo(cx - hw, cy - hh * 0.9, cx, top);
    c.quadraticCurveTo(cx + hw, cy - hh * 0.9, cx + hw * 1.05, cy - hh * 0.3);
  } else c.ellipse(cx, cy - hh * 0.35, hw * 1.05, cy - hh * 0.35 - top, 0, Math.PI, 0);
  c.closePath();
  c.fill();
  if (style === 2) {
    // kettle brim
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.35, hw * 1.45, hh * 0.12, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = css(shade(metal, 0.55));
  c.lineWidth = s * 0.008;
  c.beginPath();
  c.moveTo(cx - hw * 1.05, cy - hh * 0.32);
  c.lineTo(cx + hw * 1.05, cy - hh * 0.32);
  c.stroke();
  // the culture's finish: rivets, bands, engraving or plain
  if (detail === 1) for (let k = -3; k <= 3; k++) {
    c.fillStyle = css(shade(metal, 1.4));
    c.beginPath();
    c.arc(cx + k * hw * 0.28, cy - hh * 0.38, s * 0.007, 0, Math.PI * 2);
    c.fill();
  }
  if (detail === 2) {
    c.strokeStyle = css(0xd6ad3a);
    c.lineWidth = s * 0.008;
    c.beginPath();
    c.moveTo(cx - hw * 0.9, cy - hh * 0.5);
    c.lineTo(cx + hw * 0.9, cy - hh * 0.5);
    c.stroke();
  }
  if (detail === 3) {
    c.strokeStyle = css(shade(metal, 0.7));
    c.lineWidth = s * 0.005;
    c.beginPath();
    for (let k = 0; k < 5; k++) c.arc(cx - hw * 0.5 + k * hw * 0.25, cy - hh * 0.55, s * 0.012, Math.PI, 0);
    c.stroke();
  }
  if (style === 0) for (const k of [-0.5, 0, 0.5]) {
    c.beginPath();
    c.moveTo(cx + k * hw, cy - hh * 0.32);
    c.lineTo(cx + k * hw * 0.3, top + hh * 0.05);
    c.stroke();
  }
  if (style === 1 || style === 0) c.fillRect(cx - hw * 0.07, cy - hh * 0.35, hw * 0.14, hh * 0.45);
  if (style === 6) {
    // a half-mask over the brow and cheeks, eyes left free
    c.fillStyle = css(shade(metal, 0.9), 0.85);
    c.fillRect(cx - hw * 0.9, cy - hh * 0.32, hw * 0.25, hh * 0.55);
    c.fillRect(cx + hw * 0.65, cy - hh * 0.32, hw * 0.25, hh * 0.55);
    c.fillRect(cx - hw * 0.08, cy - hh * 0.32, hw * 0.16, hh * 0.38);
  }
  c.fillStyle = css(plume);
  if (style === 3) for (const side of [-1, 1]) {
    c.fillStyle = "#e6dcc0";
    c.beginPath();
    c.moveTo(cx + side * hw * 0.85, cy - hh * 0.6);
    c.quadraticCurveTo(cx + side * hw * 1.6, cy - hh * 0.8, cx + side * hw * 1.5, cy - hh * 1.45);
    c.quadraticCurveTo(cx + side * hw * 1.3, cy - hh * 0.95, cx + side * hw * 0.75, cy - hh * 0.85);
    c.fill();
  }
  if (style === 4 || style === 9) {
    c.beginPath();
    c.moveTo(cx - hw * 0.12, top + hh * 0.05);
    c.quadraticCurveTo(cx, top - hh * 0.4, cx + hw * 0.9, top - hh * 0.15);
    c.lineTo(cx + hw * 0.12, top + hh * 0.08);
    c.fill();
  }
  if (style === 5) {
    c.beginPath();
    c.moveTo(cx, top);
    c.bezierCurveTo(cx - hw * 0.2, top - hh * 0.6, cx + hw * 1.2, top - hh * 0.5, cx + hw * 1.4, cy - hh * 0.2);
    c.quadraticCurveTo(cx + hw * 0.6, top - hh * 0.1, cx + hw * 0.1, top + hh * 0.08);
    c.fill();
  }
  if (style === 8) for (const side of [-1, 1]) {
    c.fillStyle = "#f0ece4";
    c.beginPath();
    c.moveTo(cx + side * hw * 0.95, cy - hh * 0.6);
    c.lineTo(cx + side * hw * 1.55, cy - hh * (1.2 + (seed % 3) * 0.1));
    c.lineTo(cx + side * hw * 1.2, cy - hh * 0.55);
    c.fill();
  }
}

function drawCrown(c: CanvasRenderingContext2D, s: number, cx: number, cy: number, hw: number, hh: number, style: number, gold: number, seed: number): void {
  const by = cy - hh * 0.78;
  c.fillStyle = css(gold);
  c.strokeStyle = css(gold);
  const gem = [0xb3261e, 0x2a6ab0, 0x2a8a4a, 0x7a3ab0][seed % 4];
  switch (style) {
    case 1: // circlet
      c.lineWidth = s * 0.016;
      c.beginPath();
      c.ellipse(cx, by + hh * 0.08, hw * 0.98, hh * 0.12, 0, Math.PI * 0.05, Math.PI * 0.95, true);
      c.stroke();
      break;
    case 2: // antlered
      c.lineWidth = s * 0.014;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(cx + side * hw * 0.5, by);
        c.lineTo(cx + side * hw * 0.8, by - hh * 0.5);
        c.moveTo(cx + side * hw * 0.65, by - hh * 0.25);
        c.lineTo(cx + side * hw * 0.35, by - hh * 0.45);
        c.moveTo(cx + side * hw * 0.75, by - hh * 0.38);
        c.lineTo(cx + side * hw * 1.0, by - hh * 0.55);
        c.stroke();
      }
      c.fillRect(cx - hw * 0.75, by - hh * 0.05, hw * 1.5, hh * 0.1);
      break;
    case 3: // high crown
      c.beginPath();
      c.moveTo(cx - hw * 0.7, by);
      c.lineTo(cx - hw * 0.6, by - hh * 0.55);
      c.quadraticCurveTo(cx, by - hh * 0.75, cx + hw * 0.6, by - hh * 0.55);
      c.lineTo(cx + hw * 0.7, by);
      c.fill();
      break;
    case 4: // laurel
      c.fillStyle = css(mix(gold, 0x5a8a3a, 0.3));
      for (let i = 0; i < 9; i++) {
        const t = Math.PI * (1.05 + i * 0.1);
        c.beginPath();
        c.ellipse(cx + Math.cos(t) * hw * 0.95, by + hh * 0.1 + Math.sin(t) * hh * 0.18, s * 0.018, s * 0.008, t, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case 5: // horned
      c.fillRect(cx - hw * 0.75, by - hh * 0.08, hw * 1.5, hh * 0.14);
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(cx + side * hw * 0.55, by - hh * 0.05);
        c.quadraticCurveTo(cx + side * hw * 1.1, by - hh * 0.2, cx + side * hw * 0.95, by - hh * 0.7);
        c.quadraticCurveTo(cx + side * hw * 0.85, by - hh * 0.25, cx + side * hw * 0.35, by - hh * 0.08);
        c.fill();
      }
      break;
    case 6: // rayed
      c.lineWidth = s * 0.012;
      for (let i = 0; i < 9; i++) {
        const t = Math.PI * (1.1 + i * 0.1);
        c.beginPath();
        c.moveTo(cx + Math.cos(t) * hw * 0.6, by + Math.sin(t) * hh * 0.1);
        c.lineTo(cx + Math.cos(t) * hw * 1.0, by + Math.sin(t) * hh * 0.55);
        c.stroke();
      }
      c.fillRect(cx - hw * 0.7, by - hh * 0.05, hw * 1.4, hh * 0.1);
      break;
    case 7: // veiled
      c.fillStyle = "rgba(240,235,225,0.55)";
      c.beginPath();
      c.moveTo(cx - hw * 0.8, by);
      c.quadraticCurveTo(cx - hw * 1.4, cy + hh * 0.3, cx - hw * 1.2, cy + hh * 1.2);
      c.lineTo(cx - hw * 0.95, cy + hh * 0.2);
      c.fill();
      c.beginPath();
      c.moveTo(cx + hw * 0.8, by);
      c.quadraticCurveTo(cx + hw * 1.4, cy + hh * 0.3, cx + hw * 1.2, cy + hh * 1.2);
      c.lineTo(cx + hw * 0.95, cy + hh * 0.2);
      c.fill();
      c.fillStyle = css(gold);
      c.fillRect(cx - hw * 0.8, by - hh * 0.05, hw * 1.6, hh * 0.1);
      break;
    default: {
      // spiked
      c.beginPath();
      c.moveTo(cx - hw * 0.75, by);
      for (let i = 0; i <= 4; i++) c.lineTo(cx - hw * 0.75 + (i / 4) * hw * 1.5, by - hh * (i % 2 ? 0.18 : 0.38));
      c.lineTo(cx + hw * 0.75, by);
      c.closePath();
      c.fill();
    }
  }
  c.fillStyle = css(gem);
  c.beginPath();
  c.arc(cx, by - hh * 0.04, s * 0.012, 0, Math.PI * 2);
  c.fill();
}

function drawHairTop(c: CanvasRenderingContext2D, s: number, cx: number, cy: number, hw: number, hh: number, style: number, hair: number, bald: boolean, sp: string): void {
  c.fillStyle = css(hair);
  if (style === 1 || (bald && style !== 12 && style !== 16)) {
    // shaved: a shadow of stubble
    c.fillStyle = css(hair, 0.25);
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.62, hw * 0.95, hh * 0.38, 0, Math.PI, 0);
    c.fill();
    return;
  }
  if (style === 12) {
    // tonsure: a ring of hair round a bare crown
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.55, hw * 1.02, hh * 0.32, 0, Math.PI * 0.95, Math.PI * 2.05);
    c.lineTo(cx + hw * 0.7, cy - hh * 0.55);
    c.ellipse(cx, cy - hh * 0.62, hw * 0.7, hh * 0.25, 0, 0, Math.PI, true);
    c.fill();
    return;
  }
  if (style === 16) {
    // half-shaved: hair swept to one side only
    c.beginPath();
    c.ellipse(cx + hw * 0.2, cy - hh * 0.7, hw * 0.85, hh * 0.38, 0.15, Math.PI, 0);
    c.quadraticCurveTo(cx + hw * 1.1, cy - hh * 0.1, cx + hw * 0.95, cy + hh * 0.2);
    c.lineTo(cx + hw * 0.6, cy - hh * 0.5);
    c.fill();
    return;
  }
  if (style === 6) {
    // crest
    c.fillStyle = css(hair, 0.25);
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.62, hw * 0.95, hh * 0.38, 0, Math.PI, 0);
    c.fill();
    c.fillStyle = css(hair);
    c.beginPath();
    c.moveTo(cx - hw * 0.15, cy - hh * 0.5);
    for (let i = 0; i < 5; i++) c.lineTo(cx - hw * 0.1 + i * hw * 0.05, cy - hh * (1.05 + (i % 2) * 0.2));
    c.lineTo(cx + hw * 0.15, cy - hh * 0.5);
    c.fill();
    return;
  }
  // a fringe common to the rest
  c.beginPath();
  c.ellipse(cx, cy - hh * 0.72, hw * 0.98, hh * 0.38, 0, Math.PI, 0);
  const part = [0.3, 0, 0, -0.2, 0.25, 0.3, 0, 0.55, 0, 0, -0.3, 0.1, 0, 0, 0.6, -0.4, 0, 0][style] ?? 0;
  c.quadraticCurveTo(cx + hw * part, cy - hh * (0.45 + (style === 14 ? 0.0 : 0.15)), cx - hw * (0.2 + part * 0.4), cy - hh * 0.55);
  c.closePath();
  c.fill();
  if (style === 14) {
    // bob: straight-cut sides
    c.fillRect(cx - hw * 1.08, cy - hh * 0.7, hw * 0.25, hh * 1.05);
    c.fillRect(cx + hw * 0.83, cy - hh * 0.7, hw * 0.25, hh * 1.05);
  }
  if (style === 2) {
    c.beginPath();
    c.arc(cx, cy - hh * 1.12, hw * 0.28, 0, Math.PI * 2);
    c.fill();
  }
  if (style === 9) for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(cx + side * hw * 0.85, cy - hh * 0.85, hw * 0.26, 0, Math.PI * 2);
    c.fill();
  }
  if (style === 17) {
    c.lineWidth = s * 0.03;
    c.strokeStyle = css(shade(hair, 1.15));
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.82, hw * 0.8, hh * 0.18, 0, Math.PI * 0.9, Math.PI * 2.1);
    c.stroke();
  }
  if (style === 8) {
    c.fillStyle = css(shade(hair, 1.15));
    for (let i = 0; i < 9; i++) {
      const t = Math.PI * (1.05 + i * 0.1);
      c.beginPath();
      c.arc(cx + Math.cos(t) * hw * 0.95, cy - hh * 0.45 + Math.sin(t) * hh * 0.55, hw * 0.14, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (style === 3) for (const side of [-1, 1]) {
    // braids hanging in front of the shoulders
    c.fillStyle = css(hair);
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.ellipse(cx + side * hw * 0.95, cy + hh * (0.1 + i * 0.22), hw * 0.12, hh * 0.13, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (style === 13) {
    c.strokeStyle = css(shade(hair, 0.6));
    c.lineWidth = s * 0.006;
    for (const k of [-0.5, -0.2, 0.1, 0.4]) {
      c.beginPath();
      c.moveTo(cx + k * hw, cy - hh * 1.05);
      c.lineTo(cx + k * hw * 1.2, cy - hh * 0.55);
      c.stroke();
    }
  }
  if (style === 15 || style === 10) {
    c.beginPath();
    for (let i = 0; i < 7; i++) {
      const t = Math.PI * (1 + i / 6);
      c.moveTo(cx + Math.cos(t) * hw * 1.0, cy - hh * 0.6 + Math.sin(t) * hh * 0.45);
      c.lineTo(cx + Math.cos(t) * hw * 1.25, cy - hh * 0.6 + Math.sin(t) * hh * 0.6);
      c.lineTo(cx + Math.cos(t + 0.2) * hw * 1.0, cy - hh * 0.6 + Math.sin(t + 0.2) * hh * 0.45);
    }
    c.fill();
  }
  void sp;
}

function drawOrnament(c: CanvasRenderingContext2D, s: number, cx: number, cy: number, hw: number, hh: number, o: number, trim: number, hair: number): void {
  const x = cx + hw * 0.65, y = cy - hh * 0.72;
  const gold = 0xd6ad3a;
  switch (o) {
    case 1: // flower
      for (let i = 0; i < 5; i++) {
        c.fillStyle = css([0xf0a0b8, 0xf4f0e0, 0xf0c040][trim % 3]);
        c.beginPath();
        c.arc(x + Math.cos(i * 1.26) * s * 0.014, y + Math.sin(i * 1.26) * s * 0.014, s * 0.011, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = css(gold);
      c.beginPath();
      c.arc(x, y, s * 0.007, 0, Math.PI * 2);
      c.fill();
      break;
    case 2: // hairpins
      c.strokeStyle = css(gold);
      c.lineWidth = s * 0.006;
      for (const k of [0, 1]) {
        c.beginPath();
        c.moveTo(x - s * 0.02 + k * s * 0.02, y - s * 0.03);
        c.lineTo(x + s * 0.02 + k * s * 0.02, y + s * 0.02);
        c.stroke();
      }
      break;
    case 3: // brow band
      c.strokeStyle = css(trim);
      c.lineWidth = s * 0.012;
      c.beginPath();
      c.moveTo(cx - hw * 0.98, cy - hh * 0.42);
      c.lineTo(cx + hw * 0.98, cy - hh * 0.42);
      c.stroke();
      break;
    case 4: // beads
      for (let i = 0; i < 4; i++) {
        c.fillStyle = css([0xc04a2a, 0x2a8ab0, 0xe8dcc0, 0xd6ad3a][i]);
        c.beginPath();
        c.arc(cx - hw * 0.95, cy + i * s * 0.022, s * 0.009, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case 5: // veil
      c.fillStyle = "rgba(245,240,230,0.4)";
      c.beginPath();
      c.ellipse(cx, cy - hh * 0.7, hw * 1.15, hh * 0.45, 0, Math.PI, 0);
      c.lineTo(cx + hw * 1.2, cy + hh * 0.9);
      c.lineTo(cx - hw * 1.2, cy + hh * 0.9);
      c.fill();
      break;
    case 6: // feather
      c.fillStyle = css(mix(trim, 0xffffff, 0.3));
      c.beginPath();
      c.ellipse(x + s * 0.02, y - s * 0.04, s * 0.012, s * 0.05, 0.5, 0, Math.PI * 2);
      c.fill();
      break;
    case 7: // ribbon
      c.fillStyle = css(trim);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + s * 0.03, y - s * 0.02);
      c.lineTo(x + s * 0.03, y + s * 0.02);
      c.moveTo(x, y);
      c.lineTo(x - s * 0.03, y - s * 0.02);
      c.lineTo(x - s * 0.03, y + s * 0.02);
      c.fill();
      break;
    case 8: // comb
      c.fillStyle = css(0xe6dcc0);
      c.fillRect(x - s * 0.025, y - s * 0.01, s * 0.05, s * 0.016);
      break;
    case 9: // chain across the brow
      c.strokeStyle = css(gold);
      c.lineWidth = s * 0.005;
      c.beginPath();
      c.moveTo(cx - hw * 0.9, cy - hh * 0.55);
      c.quadraticCurveTo(cx, cy - hh * 0.3, cx + hw * 0.9, cy - hh * 0.55);
      c.stroke();
      c.fillStyle = css(0xb3261e);
      c.beginPath();
      c.arc(cx, cy - hh * 0.42, s * 0.008, 0, Math.PI * 2);
      c.fill();
      break;
    case 10: // bone pin
      c.strokeStyle = css(0xe6dcc0);
      c.lineWidth = s * 0.01;
      c.beginPath();
      c.moveTo(x - s * 0.04, y + s * 0.01);
      c.lineTo(x + s * 0.04, y - s * 0.03);
      c.stroke();
      break;
    default: {
      // jewel
      c.fillStyle = css(0x2a6ab0);
      c.beginPath();
      c.arc(cx, cy - hh * 0.6, s * 0.012, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = css(gold);
      c.lineWidth = s * 0.004;
      c.stroke();
    }
  }
  void hair;
}

function drawMarking(c: CanvasRenderingContext2D, s: number, cx: number, cy: number, hw: number, hh: number, m: number, skin: number, ink: number, f: Face): void {
  const inkC = css(mix(0x1a2a4a, ink, 0.4), 0.75);
  c.lineWidth = s * 0.008;
  const side = f.ears > 0.5 ? 1 : -1;
  switch (m) {
    case 1:
      c.fillStyle = css(shade(skin, 0.7), 0.7);
      for (let i = 0; i < 14; i++) {
        const sd = i % 2 ? 1 : -1;
        c.fillRect(cx + sd * hw * (0.25 + ((i * 37) % 30) / 100), cy + hh * (0.05 + ((i * 53) % 25) / 100), s * 0.005, s * 0.005);
      }
      break;
    case 2:
      c.fillStyle = css(shade(skin, 0.45));
      c.beginPath();
      c.arc(cx + side * hw * 0.4, cy + hh * 0.42, s * 0.007, 0, Math.PI * 2);
      c.fill();
      break;
    case 3:
      c.strokeStyle = inkC;
      for (const k of [0, 1, 2]) {
        c.beginPath();
        c.moveTo(cx + side * hw * 0.3, cy + hh * (0.15 + k * 0.1));
        c.lineTo(cx + side * hw * 0.75, cy + hh * (0.1 + k * 0.1));
        c.stroke();
      }
      break;
    case 4:
      c.fillStyle = inkC;
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.arc(cx - hw * 0.3 + i * hw * 0.15, cy - hh * 0.4, s * 0.005, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case 5:
      c.strokeStyle = css(ink, 0.8);
      c.lineWidth = s * 0.02;
      c.beginPath();
      c.moveTo(cx - hw * 0.8, cy + hh * 0.2);
      c.lineTo(cx - hw * 0.3, cy + hh * 0.2);
      c.moveTo(cx + hw * 0.3, cy + hh * 0.2);
      c.lineTo(cx + hw * 0.8, cy + hh * 0.2);
      c.stroke();
      break;
    case 6:
      c.strokeStyle = inkC;
      c.beginPath();
      c.moveTo(cx, cy - hh * 0.55);
      c.lineTo(cx - hw * 0.08, cy - hh * 0.38);
      c.lineTo(cx + hw * 0.08, cy - hh * 0.38);
      c.closePath();
      c.stroke();
      break;
    case 7:
      c.strokeStyle = inkC;
      for (const k of [-0.15, 0, 0.15]) {
        c.beginPath();
        c.moveTo(cx + k * hw, cy + hh * 0.68);
        c.lineTo(cx + k * hw, cy + hh * 0.9);
        c.stroke();
      }
      break;
    case 8:
      c.fillStyle = css(mix(skin, 0x8a3a3a, 0.35), 0.6);
      c.beginPath();
      c.ellipse(cx + side * hw * 0.5, cy - hh * 0.3, hw * 0.16, hh * 0.1, 0.4, 0, Math.PI * 2);
      c.fill();
      break;
    case 9:
      c.strokeStyle = css(shade(skin, 0.6));
      c.lineWidth = s * 0.01;
      c.beginPath();
      c.moveTo(cx - side * hw * 0.65, cy + hh * 0.05);
      c.lineTo(cx - side * hw * 0.35, cy + hh * 0.4);
      c.moveTo(cx - side * hw * 0.35, cy + hh * 0.05);
      c.lineTo(cx - side * hw * 0.65, cy + hh * 0.4);
      c.stroke();
      break;
    case 11:
      c.strokeStyle = inkC;
      c.beginPath();
      for (let t = 0; t < 12; t += 0.3) c.lineTo(cx + side * hw * 0.55 + Math.cos(t) * t * s * 0.0035, cy + hh * 0.25 + Math.sin(t) * t * s * 0.0035);
      c.stroke();
      break;
  }
}

function drawJewelry(c: CanvasRenderingContext2D, s: number, cx: number, neckY: number, hw: number, j: number, trim: number): void {
  const gold = 0xd6ad3a;
  const y = neckY + s * 0.02;
  c.strokeStyle = css(gold);
  c.fillStyle = css(gold);
  c.lineWidth = s * 0.008;
  switch (j) {
    case 1: // torc
      c.lineWidth = s * 0.016;
      c.beginPath();
      c.ellipse(cx, y - s * 0.02, hw * 0.48, s * 0.03, 0, Math.PI * 0.1, Math.PI * 0.9);
      c.stroke();
      break;
    case 2:
      c.beginPath();
      c.ellipse(cx, y, hw * 0.5, s * 0.05, 0, Math.PI * 0.1, Math.PI * 0.9);
      c.stroke();
      break;
    case 3:
    case 7:
      c.beginPath();
      c.moveTo(cx - hw * 0.4, y - s * 0.02);
      c.lineTo(cx, y + s * 0.06);
      c.lineTo(cx + hw * 0.4, y - s * 0.02);
      c.stroke();
      c.fillStyle = css(j === 7 ? 0x3a8ab0 : gold);
      c.beginPath();
      if (j === 7) c.arc(cx, y + s * 0.075, s * 0.018, 0, Math.PI * 2);
      else c.ellipse(cx, y + s * 0.07, s * 0.01, s * 0.016, 0, 0, Math.PI * 2);
      c.fill();
      break;
    case 4:
      for (let i = 0; i < 9; i++) {
        c.fillStyle = css([0xc04a2a, 0xe8dcc0, 0x2a8ab0][i % 3]);
        c.beginPath();
        c.arc(cx - hw * 0.45 + i * hw * 0.11, y + Math.sin((i / 8) * Math.PI) * s * 0.035, s * 0.008, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case 5:
      c.fillStyle = css(trim);
      c.fillRect(cx - hw * 0.42, y - s * 0.035, hw * 0.84, s * 0.025);
      break;
    case 6:
      c.beginPath();
      c.arc(cx + hw * 0.7, y + s * 0.07, s * 0.016, 0, Math.PI * 2);
      c.fill();
      break;
    case 9:
      for (const side of [-1, 1]) {
        c.beginPath();
        c.arc(cx + side * hw * 1.0, neckY - s * 0.1, s * 0.022, 0, Math.PI * 2);
        c.stroke();
      }
      break;
  }
}

function drawBeard(c: CanvasRenderingContext2D, s: number, cx: number, cy: number, my: number, hw: number, hh: number, style: number, hair: number, trim: number, k: number, skin: number): void {
  c.fillStyle = css(hair);
  if (style === 1) {
    c.fillStyle = css(mix(skin, hair, 0.35), 0.8);
    c.beginPath();
    c.moveTo(cx - hw * 0.85, cy + hh * 0.15);
    c.quadraticCurveTo(cx, cy + hh * 1.3, cx + hw * 0.85, cy + hh * 0.15);
    c.quadraticCurveTo(cx, cy + hh * 0.95, cx - hw * 0.85, cy + hh * 0.15);
    c.fill();
    return;
  }
  if (style === 8 || style === 5) {
    // moustache (and a goatee)
    c.beginPath();
    c.moveTo(cx - hw * 0.4, my + hh * 0.02);
    c.quadraticCurveTo(cx, my - hh * 0.14, cx + hw * 0.4, my + hh * 0.02);
    c.quadraticCurveTo(cx, my - hh * 0.04, cx - hw * 0.4, my + hh * 0.02);
    c.fill();
    if (style === 5) {
      c.beginPath();
      c.moveTo(cx - hw * 0.15, my + hh * 0.12);
      c.lineTo(cx, my + hh * 0.5);
      c.lineTo(cx + hw * 0.15, my + hh * 0.12);
      c.fill();
    }
    return;
  }
  if (style === 6) {
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(cx + side * hw * 0.82, cy + hh * 0.35, hw * 0.16, hh * 0.35, 0, 0, Math.PI * 2);
      c.fill();
    }
    return;
  }
  if (style === 9) {
    c.strokeStyle = css(hair);
    c.lineWidth = s * 0.02;
    c.beginPath();
    c.moveTo(cx - hw * 0.9, cy + hh * 0.1);
    c.quadraticCurveTo(cx, cy + hh * 1.25, cx + hw * 0.9, cy + hh * 0.1);
    c.stroke();
    return;
  }
  const len = ([0, 0, 0.5, 0.75, 0.7, 0, 0, 1.1, 0, 0, 0.9, 0.8][style] ?? 0.5) * k;
  c.beginPath();
  c.moveTo(cx - hw * 0.85, cy + hh * 0.15);
  if (style === 3) {
    // forked
    c.quadraticCurveTo(cx - hw * 0.9, cy + hh * (0.8 + len), cx - hw * 0.15, cy + hh * (0.9 + len));
    c.lineTo(cx, cy + hh * (0.75 + len * 0.6));
    c.lineTo(cx + hw * 0.15, cy + hh * (0.9 + len));
    c.quadraticCurveTo(cx + hw * 0.9, cy + hh * (0.8 + len), cx + hw * 0.85, cy + hh * 0.15);
  } else {
    c.quadraticCurveTo(cx - hw * 0.9, cy + hh * (0.8 + len), cx, cy + hh * (0.9 + len));
    c.quadraticCurveTo(cx + hw * 0.9, cy + hh * (0.8 + len), cx + hw * 0.85, cy + hh * 0.15);
  }
  c.quadraticCurveTo(cx + hw * 0.4, my + hh * 0.08, cx, my + hh * 0.1);
  c.quadraticCurveTo(cx - hw * 0.4, my + hh * 0.08, cx - hw * 0.85, cy + hh * 0.15);
  c.fill();
  // braids, double braids and rings
  if (style === 4 || style === 10 || style === 11) {
    c.strokeStyle = css(style === 11 ? 0xd6ad3a : trim);
    c.lineWidth = s * 0.012;
    const xs = style === 10 ? [-0.3, 0.3] : [0];
    for (const xk of xs) for (const kk of [0.55, 0.8]) {
      c.beginPath();
      c.moveTo(cx + hw * (xk - 0.15), cy + hh * (0.9 + len * kk));
      c.lineTo(cx + hw * (xk + 0.15), cy + hh * (0.9 + len * kk));
      c.stroke();
    }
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
