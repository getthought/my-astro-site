// Pigment color and recipes. spectral.js supplies each paint's absorption and scattering (Kubelka-Munk)
// across the visible spectrum; this mixes them fast enough to run for every speck of paint on the board.
import spectral from 'spectral.js';
import { PAINTS, STARTER_SET } from './paints.js';

export const TUBES = STARTER_SET.map((name) => ({
  name,
  id: name.toLowerCase().replaceAll(' ', '-'),
  hex: PAINTS.find(([paint]) => paint === name)[1],
}));
export const COUNT = TUBES.length;

const paints = TUBES.map(({ hex }) => new spectral.Color(hex));
const BANDS = paints[0].KS.length;
const KS = paints.map((p) => Float64Array.from(p.KS));
const STRENGTH = paints.map((p) => p.luminance * p.tintingStrength ** 2);
// How much each band of light adds to linear red, green and blue.
const TO_RGB = Array.from({ length: BANDS }, (_, band) =>
  new spectral.Color(Array.from({ length: BANDS }, (_, i) => +(i === band))).lRGB,
);
const ENCODE = Uint8ClampedArray.from({ length: 4097 }, (_, i) => {
  const v = i / 4096;
  return Math.round(255 * (v > 0.0031308 ? 1.055 * v ** (1 / 2.4) - 0.055 : 12.92 * v));
});
const encode = (v) => ENCODE[v <= 0 ? 0 : v >= 1 ? 4096 : Math.round(v * 4096)];

/**
 * Mix paints in proportion to their amounts and write sRGB bytes into out.
 * spectral.mix squares its factors, so three single dabs would not equal one triple dab.
 * Here the amounts count as they are, which is what makes "parts" add up.
 */
export function mixInto(out, amounts, at = 0) {
  let r = 0,
    g = 0,
    b = 0,
    total = 0;
  for (let k = 0; k < COUNT; k++) total += amounts[at + k] * STRENGTH[k];
  for (let band = 0; band < BANDS; band++) {
    let ks = 0;
    for (let k = 0; k < COUNT; k++) {
      const amount = amounts[at + k];
      if (amount > 0) ks += amount * STRENGTH[k] * KS[k][band];
    }
    ks /= total;
    const light = 1 + ks - Math.sqrt(ks * ks + 2 * ks);
    const rgb = TO_RGB[band];
    r += light * rgb[0];
    g += light * rgb[1];
    b += light * rgb[2];
  }
  out[0] = encode(r);
  out[1] = encode(g);
  out[2] = encode(b);
  return out;
}

export const mixHex = (amounts) =>
  '#' + [...mixInto([0, 0, 0], amounts)].map((v) => v.toString(16).padStart(2, '0')).join('');

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const MOST_PARTS = 24;

/** The simplest whole-number ratio for these amounts, where 1 is one knife load. */
export function toParts(amounts) {
  const total = amounts.reduce((sum, v) => sum + v, 0);
  if (!(total > 0)) return amounts.map(() => 0);
  const kept = amounts.map((v) => (v / total < 0.02 ? 0 : v)); // ignore a stray speck
  const whole = kept.map(Math.round);
  // Usually nothing was split up, so the piles still hold whole loads.
  if (kept.every((v, k) => (v === 0) === (whole[k] === 0) && Math.abs(v - whole[k]) < 0.15)) {
    const by = whole.reduce(gcd);
    return whole.map((v) => v / by);
  }
  const sum = kept.reduce((s, v) => s + v, 0);
  for (let n = 1; ; n++) {
    const parts = kept.map((v) => Math.round((v / sum) * n));
    const close = kept.every((v, k) => (v === 0) === (parts[k] === 0) && Math.abs(v / sum - parts[k] / n) < 0.015);
    if (close) return parts;
    if (n === MOST_PARTS) return kept.map((v, k) => (v > 0 ? Math.max(1, parts[k]) : 0));
  }
}

/** "2 parts ultramarine, 1 part cadmium yellow", biggest first. */
export const describe = (parts) =>
  parts
    .map((n, k) => [n, TUBES[k].name.toLowerCase()])
    .filter(([n]) => n > 0)
    .sort((a, b) => b[0] - a[0])
    .map(([n, name]) => `${n} ${n === 1 ? 'part' : 'parts'} ${name}`)
    .join(', ');

/** Recipes travel in links as "ultramarine.2,cadmium-yellow.1", so they survive a change to the starter set. */
export const toCode = (parts) =>
  parts
    .map((n, k) => (n > 0 ? `${TUBES[k].id}.${n}` : ''))
    .filter(Boolean)
    .join(',');

/** Read a recipe back. Returns null for anything that isn't one. */
export function fromCode(code) {
  const parts = TUBES.map(() => 0);
  for (const item of String(code).split(',')) {
    const [, id, n] = /^([a-z-]+)\.(\d{1,2})$/.exec(item) ?? [];
    const k = TUBES.findIndex((tube) => tube.id === id);
    if (k < 0 || +n < 1) return null;
    parts[k] = +n;
  }
  return parts.reduce((s, n) => s + n, 0) <= 2 * MOST_PARTS ? parts : null;
}
