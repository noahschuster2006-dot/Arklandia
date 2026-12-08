// Portrait features of the possible peoples (§39): horns, snouts, beaks, fur, scales, wings, leaf hair, many eyes…
// Every pool people lists its marks in species.json `look.features`; the portrait draws each in four layers
// (behind the body, the ears, over the skin, on top of the head) plus the face. A person's own seed varies size,
// colour and angle so no two minotaurs share a pair of horns.
import { SPECIES, featuresOf } from "../sim/content";
import { css, mix, shade } from "./pen";

type C = CanvasRenderingContext2D;
export interface FeatCtx { c: C; s: number; cx: number; cy: number; hw: number; hh: number; skin: number; hair: number; k: number; k2: number }

const has = (f: ReadonlySet<string>, ...n: string[]) => n.some((x) => f.has(x));

/** Portrait proportions for a pool people, from its height and build. */
export function poolProportions(sp: string): { headW: number; headH: number; neck: number; shoulders: number } | undefined {
  const L = SPECIES[sp]?.look;
  if (!L) return undefined;
  const f = featuresOf(sp);
  const h = Math.max(0.5, Math.min(2.2, L.height));
  const big = Math.max(-0.3, Math.min(0.5, h - 1));
  return {
    headW: 0.25 + big * 0.04 + (has(f, "snout", "trunk", "tusks") ? 0.02 : 0) - (has(f, "bigeyes") ? 0 : 0),
    headH: 0.31 - (h < 0.8 ? 0.04 : 0) + (has(f, "cyclops") ? 0.01 : 0),
    neck: has(f, "serpentbody", "hood") ? 0.14 : h > 1.4 ? 0.06 : 0.1,
    shoulders: 0.36 + big * 0.12 + (has(f, "fourarms") ? 0.03 : 0),
  };
}

/** Hair the people grows (or does not): leaves, flame, water, snakes, petals, feathers, a cap. */
export function raceHair(sp: string, hair: number, k: number): { hair: number; bald: boolean } {
  const f = featuresOf(sp);
  if (!f.size) return { hair, bald: false };
  if (has(f, "cap", "petals", "snakehair", "stone", "metal", "shell", "chitin", "crystals", "dishhead", "translucent") && !has(f, "leafhair", "flamehair", "windhair", "waterhair", "mane", "fur"))
    return { hair, bald: true };
  if (f.has("leafhair")) return { hair: mix(0x3e7a2e, 0xb8862a, k * 0.6), bald: false };
  if (f.has("flamehair")) return { hair: mix(0xff7a1a, 0xffd04a, k), bald: false };
  if (f.has("waterhair")) return { hair: mix(0x3a8ac8, 0x9ad8f0, k), bald: false };
  if (f.has("windhair")) return { hair: mix(0xd8e4ee, 0xa8bccc, k), bald: false };
  if (f.has("frost")) return { hair: mix(0xe8f4ff, 0xb8d0e8, k), bald: false };
  if (has(f, "feathers", "beak")) return { hair: mix(hair, 0x2a2a30, 0.3), bald: false };
  return { hair, bald: false };
}

export function beardRule(sp: string): "none" | "male" | "all" | undefined {
  return SPECIES[sp]?.look?.beard;
}

/** Ear shape for a pool people: 0 none drawn, else a kind and length. */
export function earKind(sp: string): { kind: "round" | "point" | "cat" | "fox" | "wolf" | "bat" | "deer" | "long" | "fin" | "none"; len: number } | undefined {
  const L = SPECIES[sp]?.look;
  if (!L) return undefined;
  const f = featuresOf(sp);
  if (f.has("catears")) return { kind: "cat", len: 0.6 };
  if (f.has("foxears")) return { kind: "fox", len: 0.85 };
  if (f.has("wolfears") || f.has("jackalears")) return { kind: "wolf", len: f.has("jackalears") ? 1.1 : 0.7 };
  if (f.has("batears")) return { kind: "bat", len: 1.0 };
  if (f.has("deerears")) return { kind: "deer", len: 0.7 };
  if (f.has("longears")) return { kind: "long", len: 1.5 };
  if (f.has("fins")) return { kind: "fin", len: 0.6 };
  if (has(f, "beak", "serpentbody", "chitin", "mandibles", "blankface", "cap", "petals")) return { kind: "none", len: 0 };
  if (f.has("roundears")) return { kind: "round", len: 0 };
  return L.ears > 0 ? { kind: "point", len: L.ears } : { kind: "round", len: 0 };
}

const TOP_EARS = new Set(["cat", "fox", "wolf", "bat", "long"]);
export function drawEars(x: FeatCtx, kind: NonNullable<ReturnType<typeof earKind>>, top = false): void {
  const { c, cx, cy, hw, hh, skin } = x;
  if (kind.kind === "none" || TOP_EARS.has(kind.kind) !== top) return;
  for (const side of [-1, 1]) {
    c.fillStyle = css(shade(skin, 0.92));
    c.beginPath();
    const bx = cx + side * hw * 0.85;
    switch (kind.kind) {
      case "round":
        c.ellipse(cx + side * hw * 0.95, cy + hh * 0.05, hw * 0.16, hh * 0.18, 0, 0, Math.PI * 2);
        break;
      case "point": {
        const L = kind.len;
        c.moveTo(cx + side * hw * 0.92, cy - hh * 0.05);
        c.lineTo(cx + side * hw * (1.15 + L * 0.6), cy - hh * (0.25 + L * 0.45));
        c.lineTo(cx + side * hw * 0.92, cy + hh * 0.22);
        break;
      }
      case "cat": case "fox": case "wolf": case "bat": {
        // on top of the head, triangular
        const top = cy - hh * (0.75 + kind.len * 0.5), w = kind.kind === "bat" ? 0.55 : kind.kind === "fox" ? 0.4 : 0.32;
        c.moveTo(cx + side * hw * 0.25, cy - hh * 0.8);
        c.lineTo(cx + side * hw * (0.55 + x.k2 * 0.1), top);
        c.lineTo(cx + side * hw * (0.25 + w + 0.5), cy - hh * 0.5);
        c.closePath();
        c.fill();
        c.fillStyle = css(mix(skin, 0xe8a8a0, 0.45));
        c.beginPath();
        c.moveTo(cx + side * hw * 0.38, cy - hh * 0.75);
        c.lineTo(cx + side * hw * (0.55 + x.k2 * 0.1), top + hh * 0.2);
        c.lineTo(cx + side * hw * (0.25 + w + 0.3), cy - hh * 0.58);
        break;
      }
      case "deer":
        c.ellipse(cx + side * hw * 1.15, cy - hh * 0.35, hw * 0.4, hh * 0.13, side * -0.5, 0, Math.PI * 2);
        break;
      case "long":
        c.ellipse(cx + side * hw * 0.45, cy - hh * (1.2 + x.k * 0.2), hw * 0.17, hh * 0.65, side * (0.15 + x.k2 * 0.3), 0, Math.PI * 2);
        break;
      case "fin":
        c.moveTo(bx, cy - hh * 0.2);
        c.lineTo(cx + side * hw * 1.45, cy - hh * 0.35);
        c.lineTo(cx + side * hw * 1.35, cy + hh * 0.05);
        c.lineTo(cx + side * hw * 1.45, cy + hh * 0.3);
        c.lineTo(bx, cy + hh * 0.2);
        break;
    }
    c.closePath();
    c.fill();
  }
}

/** Behind the body: wings, extra arms, a tail, a mane, a serpent's hood. */
export function drawBack(x: FeatCtx, sp: string, sh: number, neckY: number): void {
  const f = featuresOf(sp);
  if (!f.size) return;
  const { c, s, cx, cy, hw, hh, skin, hair, k } = x;
  if (f.has("wings")) {
    const col = has(f, "batears", "chitin") ? shade(skin, 0.6) : has(f, "feathers", "beak") ? shade(hair, 0.9) : f.has("antennae") ? mix(0xd8c8a0, skin, 0.4) : mix(shade(skin, 0.75), 0xe8e0d0, 0.3);
    for (const side of [-1, 1]) {
      c.fillStyle = css(col, f.has("antennae") ? 0.75 : 1);
      c.beginPath();
      c.moveTo(cx + side * sh * 0.4, neckY + s * 0.1);
      c.quadraticCurveTo(cx + side * s * (0.55 + k * 0.1), cy - hh * 1.6, cx + side * s * 0.52, cy - hh * (0.4 + k * 0.6));
      c.quadraticCurveTo(cx + side * s * 0.46, neckY, cx + side * sh * 0.95, s * 0.9);
      c.closePath();
      c.fill();
      c.strokeStyle = css(shade(col, 0.65));
      c.lineWidth = s * 0.006;
      for (let i = 1; i <= 3; i++) {
        c.beginPath();
        c.moveTo(cx + side * sh * 0.45, neckY + s * 0.1);
        c.lineTo(cx + side * s * (0.3 + i * 0.07), cy - hh * (1.2 - i * 0.3));
        c.stroke();
      }
    }
  }
  if (f.has("smoketail") || f.has("tail") || f.has("cowtail")) {
    c.strokeStyle = css(f.has("smoketail") ? 0xa8a4b8 : shade(skin, 0.8), f.has("smoketail") ? 0.6 : 1);
    c.lineWidth = s * (f.has("smoketail") ? 0.06 : 0.035);
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(cx + sh * 0.7, s);
    c.quadraticCurveTo(cx + s * 0.48, s * 0.7, cx + s * (0.4 + k * 0.06), s * 0.55);
    c.stroke();
    c.lineCap = "butt";
  }
  if (f.has("mane")) {
    c.fillStyle = css(shade(hair, 0.85));
    c.beginPath();
    c.ellipse(cx, cy + hh * 0.1, hw * 1.6, hh * 1.4, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = css(shade(hair, 0.7));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      c.beginPath();
      c.ellipse(cx + Math.cos(a) * hw * 1.5, cy + hh * 0.1 + Math.sin(a) * hh * 1.3, hw * 0.25, hh * 0.18, a, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (f.has("hood")) {
    c.fillStyle = css(shade(skin, 0.75));
    c.beginPath();
    c.ellipse(cx, cy + hh * 0.3, hw * 1.7, hh * 1.25, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = css(mix(skin, 0xe8d8a0, 0.35));
    c.beginPath();
    c.ellipse(cx, cy + hh * 0.4, hw * 1.35, hh * 0.95, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (f.has("fourarms")) {
    c.fillStyle = css(shade(skin, 0.8));
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(cx + side * sh * 1.05, s * 0.93, sh * 0.2, s * 0.12, side * 0.4, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (f.has("goatlegs") || f.has("horsebody")) {
    // the hint of a beast's body: a pelt-coloured band low on the frame
    c.fillStyle = css(shade(hair, 0.7));
    c.fillRect(0, s * 0.94, s, s * 0.06);
  }
}

/** Over the skin of the face: fur, scales, bark, stone, stripes, spots, cracks, frost, starspeckle… */
export function drawSkin(x: FeatCtx, sp: string): void {
  const f = featuresOf(sp);
  if (!f.size) return;
  const { c, s, cx, cy, hw, hh, skin, k, k2 } = x;
  c.save();
  c.beginPath();
  c.ellipse(cx, cy, hw * 0.98, hh * 0.98, 0, 0, Math.PI * 2);
  c.clip();
  const dots = (col: string, n: number, r: number, seed: number) => {
    c.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const a = ((i * 137.5 + seed * 360) * Math.PI) / 180, d = Math.sqrt((i + 0.5) / n);
      c.beginPath();
      c.arc(cx + Math.cos(a) * d * hw, cy + Math.sin(a) * d * hh, r * (0.6 + ((i * 7) % 5) / 8), 0, Math.PI * 2);
      c.fill();
    }
  };
  if (has(f, "scales", "serpentbody")) {
    c.strokeStyle = css(shade(skin, 0.75), 0.6);
    c.lineWidth = s * 0.005;
    const r = hw * 0.16;
    for (let row = 0; row < 12; row++)
      for (let col = 0; col < 10; col++) {
        c.beginPath();
        c.arc(cx - hw + col * r * 1.3 + (row % 2) * r * 0.65, cy - hh + row * r * 0.75, r * 0.7, 0.2, Math.PI - 0.2);
        c.stroke();
      }
  }
  if (has(f, "fur")) {
    c.strokeStyle = css(shade(skin, 0.78), 0.55);
    c.lineWidth = s * 0.004;
    for (let i = 0; i < 70; i++) {
      const a = (i * 2.399) % (Math.PI * 2), d = Math.sqrt((i + 0.5) / 70);
      const px = cx + Math.cos(a) * d * hw, py = cy + Math.sin(a) * d * hh;
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px + (px - cx) * 0.08, py + hh * 0.05);
      c.stroke();
    }
  }
  if (f.has("feathers")) {
    c.fillStyle = css(shade(x.hair, 1.1), 0.45);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      c.beginPath();
      c.ellipse(cx + Math.cos(a) * hw * 0.8, cy + Math.sin(a) * hh * 0.8, hw * 0.2, hh * 0.08, a, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (has(f, "bark")) {
    c.strokeStyle = css(shade(skin, 0.6), 0.7);
    c.lineWidth = s * 0.007;
    for (let i = 0; i < 9; i++) {
      const px = cx - hw + (i + k * 0.5) * hw * 0.23;
      c.beginPath();
      c.moveTo(px, cy - hh);
      c.bezierCurveTo(px + hw * 0.08, cy - hh * 0.3, px - hw * 0.08, cy + hh * 0.3, px + hw * 0.04, cy + hh);
      c.stroke();
    }
  }
  if (has(f, "stone", "cracks")) {
    c.strokeStyle = css(shade(skin, 0.55), 0.8);
    c.lineWidth = s * 0.006;
    for (let i = 0; i < 4; i++) {
      let px = cx + (((i * 0.31 + k) % 1) - 0.5) * hw * 1.6, py = cy - hh;
      c.beginPath();
      c.moveTo(px, py);
      for (let j = 0; j < 5; j++) {
        px += ((((i + j) * 0.37 + k2) % 1) - 0.5) * hw * 0.5;
        py += hh * 0.35;
        c.lineTo(px, py);
      }
      c.stroke();
    }
  }
  if (f.has("metal")) {
    c.strokeStyle = css(shade(skin, 0.6), 0.8);
    c.lineWidth = s * 0.006;
    c.beginPath();
    c.moveTo(cx - hw, cy - hh * 0.1);
    c.lineTo(cx + hw, cy - hh * 0.1);
    c.moveTo(cx, cy - hh);
    c.lineTo(cx, cy - hh * 0.4);
    c.stroke();
    dots(css(shade(skin, 1.35)), 10, s * 0.007, k);
  }
  if (has(f, "chitin", "shell")) {
    c.strokeStyle = css(shade(skin, 0.6), 0.7);
    c.lineWidth = s * 0.008;
    for (let i = 1; i < 4; i++) {
      c.beginPath();
      c.ellipse(cx, cy - hh * 1.1, hw * (0.3 + i * 0.3), hh * (0.3 + i * 0.25), 0, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
    }
  }
  if (f.has("stripes")) {
    c.fillStyle = css(shade(skin, 0.45), 0.75);
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(cx + side * hw, cy - hh * (0.4 - i * 0.3));
        c.lineTo(cx + side * hw * (0.45 + k * 0.15), cy - hh * (0.32 - i * 0.3));
        c.lineTo(cx + side * hw, cy - hh * (0.24 - i * 0.3));
        c.fill();
      }
    c.beginPath();
    c.moveTo(cx - hw * 0.12, cy - hh);
    c.lineTo(cx, cy - hh * 0.45);
    c.lineTo(cx + hw * 0.12, cy - hh);
    c.fill();
  }
  if (f.has("spots")) dots(css(shade(skin, 0.6), 0.55), 16, s * 0.012, k);
  if (f.has("starspeckle")) dots("rgba(255,250,220,0.85)", 22, s * 0.004, k2);
  if (f.has("frost")) dots("rgba(230,245,255,0.6)", 26, s * 0.006, k);
  if (f.has("crystals")) {
    c.fillStyle = "rgba(200,230,255,0.55)";
    for (let i = 0; i < 5; i++) {
      const px = cx + (((i * 0.43 + k) % 1) - 0.5) * hw * 1.6, py = cy + (((i * 0.29 + k2) % 1) - 0.5) * hh * 1.4;
      c.beginPath();
      c.moveTo(px, py - s * 0.03);
      c.lineTo(px + s * 0.015, py);
      c.lineTo(px, py + s * 0.02);
      c.lineTo(px - s * 0.015, py);
      c.fill();
    }
  }
  if (f.has("whitebelly") || f.has("monkeyface") || f.has("mask")) {
    c.fillStyle = css(f.has("mask") ? shade(skin, 0.4) : mix(skin, 0xf0e4d0, 0.55), f.has("mask") ? 0.85 : 0.8);
    c.beginPath();
    if (f.has("mask")) c.ellipse(cx, cy - hh * 0.05, hw * 0.95, hh * 0.2, 0, 0, Math.PI * 2);
    else c.ellipse(cx, cy + hh * 0.35, hw * 0.6, hh * 0.55, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (has(f, "glow", "translucent", "shine")) {
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, hw * 1.2);
    g.addColorStop(0, f.has("glow") ? "rgba(255,240,180,0.45)" : "rgba(255,255,255,0.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(cx - hw, cy - hh, hw * 2, hh * 2);
  }
  c.restore();
  if (f.has("translucent")) {
    c.strokeStyle = "rgba(220,240,255,0.5)";
    c.lineWidth = s * 0.01;
    c.beginPath();
    c.ellipse(cx, cy, hw, hh, 0, 0, Math.PI * 2);
    c.stroke();
  }
}

/** On top of the head: horns, antlers, antennae, a cap or petals, living hair, a halo. */
export function drawTop(x: FeatCtx, sp: string): void {
  const f = featuresOf(sp);
  if (!f.size) return;
  const { c, s, cx, cy, hw, hh, skin, hair, k, k2 } = x;
  const ek = earKind(sp);
  if (ek) drawEars({ ...x, skin: f.has("fur") ? mix(skin, hair, 0.3) : skin }, ek, true);
  const horn = mix(0xe0d4b8, 0x5a4a3a, k2 * 0.6);
  const hornPair = (spread: number, rise: number, curl: number, w: number) => {
    for (const side of [-1, 1]) {
      c.fillStyle = css(horn);
      c.beginPath();
      const bx = cx + side * hw * spread;
      c.moveTo(bx - side * hw * w, cy - hh * 0.6);
      c.quadraticCurveTo(cx + side * hw * (spread + curl), cy - hh * (0.8 + rise), cx + side * hw * (spread + curl * 0.6), cy - hh * (0.75 + rise));
      c.quadraticCurveTo(cx + side * hw * (spread + curl * 0.6), cy - hh * 0.8, bx + side * hw * w, cy - hh * 0.5);
      c.closePath();
      c.fill();
      c.strokeStyle = css(shade(horn, 0.7), 0.6);
      c.lineWidth = s * 0.004;
      c.stroke();
    }
  };
  if (f.has("bullhorns")) hornPair(0.75, 0.25 + k * 0.2, 0.9 + k2 * 0.3, 0.12);
  if (f.has("horns")) hornPair(0.4, 0.55 + k * 0.4, 0.15 + k2 * 0.3, 0.08);
  if (f.has("smallhorns")) hornPair(0.35, 0.25 + k * 0.15, 0.1, 0.06);
  if (f.has("nosehorn")) {
    c.fillStyle = css(horn);
    c.beginPath();
    c.moveTo(cx - hw * 0.1, cy + hh * 0.15);
    c.lineTo(cx, cy - hh * (0.25 + k * 0.2));
    c.lineTo(cx + hw * 0.1, cy + hh * 0.15);
    c.fill();
  }
  if (f.has("ramhorns")) {
    for (const side of [-1, 1]) {
      c.strokeStyle = css(horn);
      c.lineWidth = hw * 0.18;
      c.beginPath();
      c.arc(cx + side * hw * 0.85, cy - hh * 0.35, hw * 0.3, side > 0 ? -Math.PI * 0.9 : -Math.PI * 0.1, side > 0 ? Math.PI * 0.6 : Math.PI * 0.4 + Math.PI, side < 0);
      c.stroke();
    }
  }
  if (f.has("antlers")) {
    c.strokeStyle = css(mix(0xc8b08a, 0x6a5038, k));
    c.lineWidth = s * 0.016;
    c.lineCap = "round";
    for (const side of [-1, 1]) {
      const bx = cx + side * hw * 0.45, by = cy - hh * 0.8;
      const tx = cx + side * hw * (1.2 + k * 0.3), ty = cy - hh * (1.7 + k2 * 0.3);
      c.beginPath();
      c.moveTo(bx, by);
      c.quadraticCurveTo(cx + side * hw * 1.1, by - hh * 0.2, tx, ty);
      for (let i = 1; i <= 3; i++) {
        const t = i / 4, px = bx + (tx - bx) * t, py = by + (ty - by) * t;
        c.moveTo(px, py);
        c.lineTo(px - side * hw * 0.15, py - hh * 0.35);
      }
      c.stroke();
    }
    c.lineCap = "butt";
  }
  if (f.has("antennae")) {
    c.strokeStyle = css(shade(skin, 0.5));
    c.lineWidth = s * 0.008;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(cx + side * hw * 0.2, cy - hh * 0.9);
      const ex = cx + side * hw * (0.8 + k * 0.4), ey = cy - hh * (1.7 + k2 * 0.2);
      c.quadraticCurveTo(cx + side * hw * 0.3, cy - hh * 1.5, ex, ey);
      c.stroke();
      if (f.has("feathers") || f.has("wings")) {
        c.fillStyle = css(shade(skin, 0.6), 0.6);
        c.beginPath();
        c.ellipse(ex - side * hw * 0.12, ey + hh * 0.1, hw * 0.08, hh * 0.25, side * 0.6, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = css(shade(skin, 0.5));
        c.beginPath();
        c.arc(ex, ey, s * 0.012, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  if (f.has("cap")) {
    const col = mix(0xb83a2a, 0xc8a070, k);
    c.fillStyle = css(col);
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.65, hw * (1.5 + k2 * 0.3), hh * 0.6, 0, Math.PI, 0);
    c.fill();
    if (k > 0.4) {
      c.fillStyle = "rgba(250,245,230,0.9)";
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.arc(cx + (i - 2.5) * hw * 0.42, cy - hh * (0.85 + ((i * 3) % 4) * 0.08), s * 0.014, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  if (f.has("petals") || f.has("flower")) {
    const col = mix(0xe85a8a, 0xf0d040, k);
    const n = f.has("petals") ? 9 : 1;
    for (let i = 0; i < n; i++) {
      const a = Math.PI + (i / Math.max(1, n - 1)) * Math.PI;
      const px = f.has("petals") ? cx + Math.cos(a) * hw * 1.05 : cx + hw * 0.6, py = f.has("petals") ? cy - hh * 0.2 + Math.sin(a) * hh * 1.05 : cy - hh * 0.75;
      c.fillStyle = css(col);
      c.beginPath();
      c.ellipse(px, py, hw * 0.26, hh * 0.13, a, 0, Math.PI * 2);
      c.fill();
      if (n === 1)
        for (let j = 0; j < 5; j++) {
          const b = (j / 5) * Math.PI * 2;
          c.beginPath();
          c.ellipse(px + Math.cos(b) * hw * 0.12, py + Math.sin(b) * hw * 0.12, hw * 0.1, hw * 0.06, b, 0, Math.PI * 2);
          c.fill();
        }
    }
  }
  if (f.has("leafhair")) {
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * (1.05 + (i / 11) * 0.9);
      c.fillStyle = css(shade(hair, 0.8 + ((i * 7) % 5) * 0.1));
      c.beginPath();
      c.ellipse(cx + Math.cos(a) * hw * 1.0, cy - hh * 0.2 + Math.sin(a) * hh * 0.95, hw * 0.2, hh * 0.08, a + 0.6, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (f.has("flamehair")) {
    for (let i = 0; i < 7; i++) {
      const bx = cx - hw * 0.9 + i * hw * 0.3, top = cy - hh * (1.4 + ((i * 3 + Math.floor(k * 7)) % 4) * 0.15);
      c.fillStyle = css(i % 2 ? hair : mix(hair, 0xfff0a0, 0.5), 0.9);
      c.beginPath();
      c.moveTo(bx - hw * 0.18, cy - hh * 0.6);
      c.quadraticCurveTo(bx + hw * 0.15, cy - hh, bx, top);
      c.quadraticCurveTo(bx + hw * 0.25, cy - hh, bx + hw * 0.2, cy - hh * 0.6);
      c.fill();
    }
  }
  if (f.has("waterhair") || f.has("windhair")) {
    c.strokeStyle = css(hair, 0.7);
    c.lineWidth = s * 0.012;
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.moveTo(cx - hw * 0.8 + i * hw * 0.4, cy - hh * 0.8);
      c.bezierCurveTo(cx - hw * 0.4 + i * hw * 0.4, cy - hh * 1.3, cx + hw * (0.6 + k), cy - hh * (0.9 + i * 0.1), cx + hw * (1.3 + k * 0.3), cy - hh * (0.2 + i * 0.15));
      c.stroke();
    }
  }
  if (f.has("snakehair")) {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.1 + (i / 6) * 0.8);
      const ex = cx + Math.cos(a) * hw * 1.3, ey = cy - hh * 0.2 + Math.sin(a) * hh * 1.3;
      c.strokeStyle = css(mix(0x4a7a3a, 0x8a8a3a, ((i * 3) % 5) / 5));
      c.lineWidth = s * 0.018;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * hw * 0.7, cy - hh * 0.2 + Math.sin(a) * hh * 0.75);
      c.quadraticCurveTo(cx + Math.cos(a + 0.25) * hw * 1.1, cy - hh * 0.2 + Math.sin(a + 0.25) * hh * 1.1, ex, ey);
      c.stroke();
      c.fillStyle = c.strokeStyle;
      c.beginPath();
      c.ellipse(ex, ey, s * 0.017, s * 0.011, a, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (has(f, "quills", "spines")) {
    c.strokeStyle = css(f.has("quills") ? 0xe8e0d0 : shade(skin, 0.6));
    c.lineWidth = s * 0.008;
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * (1.05 + (i / 12) * 0.9);
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * hw * 0.9, cy - hh * 0.1 + Math.sin(a) * hh * 0.9);
      c.lineTo(cx + Math.cos(a) * hw * 1.45, cy - hh * 0.1 + Math.sin(a) * hh * 1.45);
      c.stroke();
    }
  }
  if (f.has("dishhead")) {
    c.fillStyle = css(mix(0x6a8a5a, skin, 0.5));
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.82, hw * 0.55, hh * 0.14, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(120,180,220,0.8)";
    c.beginPath();
    c.ellipse(cx, cy - hh * 0.84, hw * 0.42, hh * 0.08, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (f.has("halo")) {
    c.strokeStyle = "rgba(255,230,140,0.85)";
    c.lineWidth = s * 0.012;
    c.beginPath();
    c.ellipse(cx, cy - hh * 1.15, hw * 0.75, hh * 0.15, 0, 0, Math.PI * 2);
    c.stroke();
  }
}

/** Eye overrides: size multiplier, and whether the face has one eye, many or none. */
export function eyePlan(sp: string): { mul: number; mode: "two" | "one" | "none" | "many"; col?: number } {
  const f = featuresOf(sp);
  if (!f.size) return { mul: 1, mode: "two" };
  const col = f.has("glow") ? 0xffe070 : has(f, "scales", "serpentbody", "hood") ? 0xc8b020 : has(f, "catears", "stripes") ? 0x8ac030 : f.has("frost") ? 0x9ad8ff : f.has("flamehair") ? 0xff8a20 : undefined;
  if (f.has("blankface")) return { mul: 1, mode: "none" };
  if (f.has("cyclops")) return { mul: 2.1, mode: "one", col };
  return { mul: f.has("bigeyes") ? 1.55 : f.has("smalleyes") ? 0.65 : 1, mode: f.has("manyeyes") ? "many" : "two", col };
}

export function drawManyEyes(x: FeatCtx, eyeY: number, eyeR: number): void {
  const { c, cx, hw, hh } = x;
  for (const [dx, dy, r] of [[-0.18, -0.3, 0.55], [0.18, -0.3, 0.55], [-0.62, -0.2, 0.45], [0.62, -0.2, 0.45]]) {
    c.fillStyle = "#120e0c";
    c.beginPath();
    c.arc(cx + dx * hw, eyeY + dy * hh, eyeR * r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.6)";
    c.beginPath();
    c.arc(cx + dx * hw - eyeR * 0.15, eyeY + dy * hh - eyeR * 0.15, eyeR * r * 0.3, 0, Math.PI * 2);
    c.fill();
  }
}

/** Whether the human nose should be drawn (a snout, beak or trunk replaces it). */
export function hidesNose(sp: string): boolean {
  return has(featuresOf(sp), "snout", "beak", "trunk", "blankface", "monkeyface");
}

/** The lower face: snout, beak, trunk, tusks, fangs, mandibles, whiskers, gills, a veil. */
export function drawFace(x: FeatCtx, sp: string, eyeY: number, my: number): void {
  const f = featuresOf(sp);
  if (!f.size) return;
  const { c, s, cx, cy, hw, hh, skin, k } = x;
  if (f.has("snout")) {
    c.fillStyle = css(shade(skin, 1.06));
    c.beginPath();
    c.ellipse(cx, my - hh * 0.1, hw * (0.42 + k * 0.1), hh * 0.3, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = css(shade(skin, 0.35));
    c.beginPath();
    c.ellipse(cx, my - hh * 0.28, hw * 0.16, hh * 0.08, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = css(shade(skin, 0.4));
    c.lineWidth = s * 0.008;
    c.beginPath();
    c.moveTo(cx, my - hh * 0.2);
    c.lineTo(cx, my);
    c.moveTo(cx - hw * 0.2, my + hh * 0.02);
    c.quadraticCurveTo(cx, my + hh * 0.08, cx + hw * 0.2, my + hh * 0.02);
    c.stroke();
  }
  if (f.has("monkeyface")) {
    c.fillStyle = css(shade(skin, 0.4));
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(cx + side * hw * 0.06, eyeY + hh * 0.3, hw * 0.04, hh * 0.03, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (f.has("beak")) {
    c.fillStyle = css(mix(0xd8a030, 0x3a3430, k));
    c.beginPath();
    c.moveTo(cx - hw * 0.28, eyeY + hh * 0.12);
    c.quadraticCurveTo(cx + hw * 0.05, eyeY + hh * 0.05, cx + hw * 0.28, eyeY + hh * 0.12);
    c.quadraticCurveTo(cx + hw * 0.1, my, cx + hw * (k > 0.5 ? -0.02 : 0.05), my + hh * (0.25 + k * 0.15));
    c.quadraticCurveTo(cx - hw * 0.12, my - hh * 0.05, cx - hw * 0.28, eyeY + hh * 0.12);
    c.fill();
    c.strokeStyle = "rgba(0,0,0,0.35)";
    c.lineWidth = s * 0.005;
    c.beginPath();
    c.moveTo(cx - hw * 0.2, my - hh * 0.05);
    c.lineTo(cx + hw * 0.15, my - hh * 0.02);
    c.stroke();
  }
  if (f.has("trunk")) {
    c.strokeStyle = css(shade(skin, 0.95));
    c.lineWidth = hw * 0.26;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(cx, eyeY + hh * 0.15);
    c.bezierCurveTo(cx, my + hh * 0.3, cx + hw * (0.1 + k * 0.4), my + hh * 0.7, cx + hw * (0.35 + k * 0.3), my + hh * 0.55);
    c.stroke();
    c.lineCap = "butt";
  }
  if (f.has("tusks")) {
    c.fillStyle = "#efe6cf";
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(cx + side * hw * 0.25, my);
      c.quadraticCurveTo(cx + side * hw * 0.55, my + hh * 0.35, cx + side * hw * (0.35 + k * 0.2), my + hh * 0.6);
      c.quadraticCurveTo(cx + side * hw * 0.4, my + hh * 0.2, cx + side * hw * 0.15, my + hh * 0.02);
      c.fill();
    }
  }
  if (f.has("fangs")) {
    c.fillStyle = "#f6f0e4";
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(cx + side * hw * 0.14, my - hh * 0.01);
      c.lineTo(cx + side * hw * 0.11, my + hh * 0.12);
      c.lineTo(cx + side * hw * 0.08, my - hh * 0.01);
      c.fill();
    }
  }
  if (f.has("buckteeth")) {
    c.fillStyle = "#f6f0e4";
    c.fillRect(cx - hw * 0.08, my - hh * 0.01, hw * 0.16, hh * 0.1);
    c.strokeStyle = "rgba(0,0,0,0.3)";
    c.lineWidth = s * 0.003;
    c.beginPath();
    c.moveTo(cx, my);
    c.lineTo(cx, my + hh * 0.09);
    c.stroke();
  }
  if (f.has("mandibles")) {
    c.strokeStyle = css(shade(skin, 0.45));
    c.lineWidth = s * 0.016;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(cx + side * hw * 0.4, my - hh * 0.05);
      c.quadraticCurveTo(cx + side * hw * 0.45, my + hh * 0.3, cx + side * hw * 0.08, my + hh * 0.32);
      c.stroke();
    }
  }
  if (f.has("whiskers")) {
    c.strokeStyle = "rgba(240,235,225,0.75)";
    c.lineWidth = s * 0.004;
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(cx + side * hw * 0.25, my - hh * 0.12 + i * hh * 0.05);
        c.lineTo(cx + side * hw * 1.25, my - hh * (0.25 - i * 0.12));
        c.stroke();
      }
  }
  if (f.has("tentacles")) {
    c.strokeStyle = css(shade(skin, 0.85));
    c.lineWidth = s * 0.02;
    c.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const bx = cx + (i - 2) * hw * 0.18;
      c.beginPath();
      c.moveTo(bx, my - hh * 0.05);
      c.quadraticCurveTo(bx + (i - 2) * hw * 0.1 + hw * (k - 0.5) * 0.3, my + hh * 0.4, bx + (i - 2) * hw * 0.2, my + hh * (0.7 + (i % 2) * 0.15));
      c.stroke();
    }
    c.lineCap = "butt";
  }
  if (f.has("gills")) {
    c.strokeStyle = css(shade(skin, 0.55), 0.8);
    c.lineWidth = s * 0.005;
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc(cx + side * hw * 0.82, cy + hh * (0.25 + i * 0.1), hw * 0.12, side > 0 ? Math.PI * 0.6 : -Math.PI * 0.4, side > 0 ? Math.PI * 1.4 : Math.PI * 0.4);
        c.stroke();
      }
  }
  if (f.has("veil")) {
    c.fillStyle = "rgba(230,226,240,0.55)";
    c.beginPath();
    c.moveTo(cx - hw * 1.05, eyeY + hh * 0.12);
    c.lineTo(cx + hw * 1.05, eyeY + hh * 0.12);
    c.lineTo(cx + hw * 0.9, cy + hh * 1.1);
    c.lineTo(cx - hw * 0.9, cy + hh * 1.1);
    c.fill();
  }
}
