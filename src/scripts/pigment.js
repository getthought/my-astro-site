// Pigment color and recipes. spectral.js supplies each paint's absorption and scattering (Kubelka-Munk)
// across the visible spectrum; this mixes them fast enough to run for every speck of paint on the board.
import spectral from 'spectral.js';
import { PAINTS, RARE_PAINTS } from './paints.js';

// Every paint the mixer has. Amounts everywhere are lists in this order.
export const TUBES = [...PAINTS, ...RARE_PAINTS].map(([name, hex]) => ({ name, hex, id: name.toLowerCase().replaceAll(' ', '-') }));
/** A paint's name as it reads mid-sentence, where only a place keeps its capital. */
export const inWords = (name) => name.toLowerCase().replace('prussian', 'Prussian');
export const tubeNamed = (name) => TUBES.findIndex((tube) => tube.name === name);
export const COUNT = TUBES.length;
const ALL = TUBES.map((_, k) => k);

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
 * at is where this speck starts in amounts, and used lists the paints worth looking at.
 */
export function mixInto(out, amounts, at = 0, used = ALL) {
  let r = 0,
    g = 0,
    b = 0,
    total = 0;
  for (const k of used) total += amounts[at + k] * STRENGTH[k];
  for (let band = 0; band < BANDS; band++) {
    let ks = 0;
    for (const k of used) {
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

const toHex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
export const mixHex = (amounts) => toHex([...mixInto([0, 0, 0], amounts)]);

/** Any color with parts of white added to one part of it, for colors that have no recipe. */
export function whiten(hex, white) {
  const color = new spectral.Color(hex),
    own = color.luminance * color.tintingStrength ** 2,
    k = tubeNamed('Titanium white'),
    added = white * STRENGTH[k];
  const linear = [0, 0, 0];
  for (let band = 0; band < BANDS; band++) {
    const ks = (own * color.KS[band] + added * KS[k][band]) / (own + added),
      light = 1 + ks - Math.sqrt(ks * ks + 2 * ks);
    for (let c = 0; c < 3; c++) linear[c] += light * TO_RGB[band][c];
  }
  return toHex(linear.map(encode));
}

/**
 * The same paint spread thin over a white card, which shows its undertone.
 * This is Kubelka and Munk's formula for a film with something showing through; depth 0 is no paint at all.
 */
export function filmRgb(amounts, depth) {
  const CARD = 0.94;
  const linear = [0, 0, 0];
  const total = amounts.reduce((sum, v, k) => sum + v * STRENGTH[k], 0);
  for (let band = 0; band < BANDS; band++) {
    const ks = amounts.reduce((sum, v, k) => sum + v * STRENGTH[k] * KS[k][band], 0) / total;
    const a = 1 + ks,
      b = Math.sqrt(Math.max(1e-9, a * a - 1));
    const coth = b / Math.tanh(Math.max(1e-6, b * depth));
    const light = (1 - CARD * (a - coth)) / (a - CARD + coth);
    for (let c = 0; c < 3; c++) linear[c] += light * TO_RGB[band][c];
  }
  return linear.map(encode);
}

// ---- Comparing colors ------------------------------------------------------
/** OKLab: a space where equal distances look about equally different. */
export function toLab(rgb) {
  const [r, g, b] = rgb.map((v) => (v / 255 > 0.04045 ? ((v / 255 + 0.055) / 1.055) ** 2.4 : v / 255 / 12.92));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const apart = (amounts, lab) => {
  const mix = toLab(mixInto([0, 0, 0], amounts));
  return Math.hypot(mix[0] - lab[0], mix[1] - lab[1], mix[2] - lab[2]);
};
const oneMore = (amounts, k) => amounts.map((v, i) => (i === k ? v + 1 : v));
const nearest = (options) => options.reduce((best, next) => (next.off < best.off ? next : best));

/** The lowest score that counts as a match. */
export const MATCH = 95;
/** And how far off it can be. */
const REACH = 0.026;

/** How a mix compares with a target color: a score out of 100, and which way it needs to go. */
export function compare(amounts, rgb) {
  const mix = toLab(mixInto([0, 0, 0], amounts)),
    lab = toLab(rgb);
  const [light, red, yellow] = lab.map((v, i) => v - mix[i]);
  const ways = [
    [Math.abs(light), light > 0 ? 'lighter' : 'darker'],
    [Math.abs(red), red > 0 ? 'redder' : 'greener'],
    [Math.abs(yellow), yellow > 0 ? 'yellower' : 'bluer'],
  ].sort((a, b) => b[0] - a[0]);
  const off = Math.hypot(light, red, yellow);
  const matched = off < REACH;
  const score = Math.round(100 * Math.max(0, 1 - off / 0.5));
  return {
    off,
    score: matched ? score : Math.min(MATCH - 1, score), // so rounding never makes a near miss look like a match
    matched,
    // Mention a second direction only when it matters about as much.
    ways: ways.filter(([size], i) => i < 2 && size > 0.012 && size > ways[0][0] * 0.4).map(([, way]) => way),
  };
}

/** The closest a set of paints gets to a color, adding one part at a time from each possible start. */
export function closest(rgb, set, most = 14) {
  const lab = toLab(rgb);
  return nearest(
    set.map((start) => {
      let parts = oneMore(TUBES.map(() => 0), start);
      let best = { parts, off: apart(parts, lab) };
      for (let n = 1; n < most; n++) {
        const next = nearest(set.map((k) => ({ parts: oneMore(parts, k), off: apart(oneMore(parts, k), lab) })));
        parts = next.parts;
        if (next.off < best.off - 0.002) best = next; // prefer the shorter recipe
      }
      return best;
    }),
  );
}

/**
 * The match with the fewest parts, of at most four paints, or null if it takes more than most parts.
 * Of two that take the same, the closer one. It has to match with a little to spare, so that it also does on the board.
 */
export function shortest(rgb, set, most) {
  const lab = toLab(rgb);
  const amounts = TUBES.map(() => 0);
  let best = null;
  const add = (from, left, kinds) => {
    if (!left) {
      const off = apart(amounts, lab);
      if (off < 0.96 * REACH && (!best || off < best.off)) best = { parts: [...amounts], off };
      return;
    }
    if (kinds === 4) return;
    for (let i = from; i < set.length; i++)
      for (let n = 1; n <= left; n++) {
        amounts[set[i]] = n;
        add(i + 1, left - n, kinds + 1);
        amounts[set[i]] = 0;
      }
  };
  for (let n = 1; n <= most && !best; n++) add(0, n, 0);
  return best?.parts ?? null;
}

/** The one paint that would bring a pile closer to a color, or null if another part of anything overshoots. */
export function nextPart(amounts, rgb, set) {
  const lab = toLab(rgb);
  const best = nearest(set.map((k) => ({ k, off: apart(oneMore(amounts, k), lab) })));
  return best.off < apart(amounts, lab) - 0.002 ? best.k : null;
}

// ---- Recipes ---------------------------------------------------------------
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const MOST_PARTS = 24;
const TRACE = 0.25; // less than this much of a load is only what the knife left behind
const isTrace = (v, total) => v > 0 && v < TRACE && v / total < 0.12;

/** The simplest whole-number ratio for these amounts, where 1 is one knife load. */
export function toParts(amounts) {
  const total = amounts.reduce((sum, v) => sum + v, 0);
  if (!(total > 0)) return amounts.map(() => 0);
  const kept = amounts.map((v) => (v / total < 0.004 || isTrace(v, total) ? 0 : v));
  const whole = kept.map(Math.round);
  // Usually nothing was split up, so the piles still hold whole loads.
  if (kept.every((v, k) => (v === 0) === (whole[k] === 0) && Math.abs(v - whole[k]) < 0.2)) {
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

/** The paint there is too little of to count as a part, biggest first. */
export function traces(amounts) {
  const total = amounts.reduce((sum, v) => sum + v, 0);
  return TUBES.map((tube, k) => [amounts[k], inWords(tube.name)])
    .filter(([v]) => isTrace(v, total) && v / total > 0.004)
    .sort((a, b) => b[0] - a[0])
    .map(([, name]) => name);
}

/** "2 parts ultramarine, 1 part cadmium yellow", biggest first. */
export const describe = (parts) =>
  parts
    .map((n, k) => [n, inWords(TUBES[k].name)])
    .filter(([n]) => n > 0)
    .sort((a, b) => b[0] - a[0])
    .map(([n, name]) => `${n} ${n === 1 ? 'part' : 'parts'} ${name}`)
    .join(', ');

/** Recipes travel in links as "ultramarine.2,cadmium-yellow.1", so they survive a change to the palettes. */
export const toCode = (parts) =>
  parts
    .map((n, k) => (n > 0 ? `${TUBES[k].id}.${n}` : ''))
    .filter(Boolean)
    .join(',');

/** Read a recipe back. Returns null for anything that isn't one. */
export function fromCode(code) {
  const parts = TUBES.map(() => 0);
  for (const item of String(code).split(',')) {
    const [, id, n] = /^([a-z-]+)\.(\d{1,3})$/.exec(item) ?? [];
    const k = TUBES.findIndex((tube) => tube.id === id);
    if (k < 0 || +n < 1) return null;
    parts[k] = +n;
  }
  return parts.reduce((s, n) => s + n, 0) <= 500 ? parts : null;
}
