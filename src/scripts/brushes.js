// The brushes in the brush explorer: how each one is built. What they are for is in src/lib/brushes.ts.
//
// half: half the width at medium size, in CSS pixels. hair: how thick one hair's mark is.
// touch: how hard you press before a hair reaches the paper, from 0 to 1. It is what makes a pointed brush pointed.
// reach: how far a full brush goes, in CSS pixels. lag: how far long, soft hairs trail behind the hand.
// oval: it has a rounded end. flat: it has a wide side and a thin edge, so it matters how you hold it.
// slanted: one end is longer, and touches first.
// watery: it is usually used with thin paint. tip: the shape drawn in the visitor's hand (see held-tool.js).

/** Hairs scattered over a disc. */
function disc(n, rnd, touch) {
  return Array.from({ length: n }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / n),
      a = i * 2.39996 + rnd() * 0.5;
    return { u: Math.cos(a) * r, v: Math.sin(a) * r, touch: touch(r, rnd) };
  });
}
/** Hairs in a few rows. shape(u) gives how far back the tip sits, and when it touches. */
function rows(n, deep, rnd, shape) {
  return Array.from({ length: n }, (_, i) => {
    const u = ((i + 0.5) / n) * 2 - 1,
      { v = 0, touch = 0 } = shape(u);
    return { u: u + (rnd() - 0.5) * 0.03, v: v + (rnd() - 0.5) * deep, touch: Math.max(0, touch + (rnd() - 0.5) * 0.12) };
  });
}

export const BRUSHES = {
  round: {
    half: 15, hair: 1.3, reach: 1300, lag: 3, pointed: true, color: 'Cobalt blue',
    hairs: (k, rnd) => disc(110 * k, rnd, (r) => r * 0.95),
    tip: { wide: 1, deep: 1, power: 2, long: 26 },
  },
  flat: {
    half: 27, hair: 1.5, reach: 1000, lag: 2, flat: true, color: 'Cadmium yellow',
    hairs: (k, rnd) => rows(95 * k, 0.2, rnd, () => ({})),
    tip: { wide: 1, deep: 0.16, power: 8, long: 12 },
  },
  bright: {
    half: 25, hair: 2, reach: 520, lag: 0, flat: true, thick: 1.5, color: 'Cadmium red',
    hairs: (k, rnd) => rows(70 * k, 0.24, rnd, () => ({})),
    tip: { wide: 1, deep: 0.2, power: 8, long: -12 },
  },
  filbert: {
    half: 24, hair: 1.5, reach: 950, lag: 2, flat: true, oval: true, color: 'Orange',
    hairs: (k, rnd) => rows(95 * k, 0.24, rnd, (u) => ({ v: 0.75 * u * u, touch: 0.72 * u * u })),
    tip: { wide: 1, deep: 0.36, power: 2.2, long: 14 },
  },
  angled: {
    half: 23, hair: 1.4, reach: 1400, lag: 1, flat: true, slanted: true, color: 'Pink',
    hairs: (k, rnd) => rows(85 * k, 0.16, rnd, (u) => ({ v: 0.55 * u, touch: 0.3 + 0.3 * u })),
    tip: { wide: 1, deep: 0.16, power: 8, long: 8 },
  },
  fan: {
    half: 38, hair: 1.25, reach: 520, lag: 1, flat: true, color: 'Sap green',
    // Clumps with gaps between them, on an arc.
    hairs: (k, rnd) => {
      const clumps = 15;
      return Array.from({ length: Math.round(70 * k) }, (_, i) => {
        const c = i % clumps,
          out = Math.abs(c - (clumps - 1) / 2), // clumps from the middle, which touches first
          u = (c / (clumps - 1)) * 2 - 1 + (rnd() - 0.5) * 0.055;
        return { u, v: 0.3 * u * u + (rnd() - 0.5) * 0.1, touch: 0.45 * u * u + ((out * 3) % 5) * 0.05 };
      });
    },
    tip: { wide: 1, deep: 0.08, power: 6, long: -4, cuff: 0.2 },
  },
  rigger: {
    half: 4, hair: 0.9, reach: 4200, lag: 10, pointed: true, watery: true, dense: 1, color: 'Ivory black',
    hairs: (k, rnd) => disc(26 * k, rnd, (r) => 0.1 + r * 0.75),
    tip: { wide: 1, deep: 1, power: 2, long: 44 },
  },
  dagger: {
    half: 15, hair: 1.1, reach: 2400, lag: 6, pointed: true, flat: true, slanted: true, watery: true, dense: 1, color: 'Cadmium red',
    // Only the long point touches at first. Pressing lays down the rest of the blade.
    hairs: (k, rnd) => rows(70 * k, 0.3, rnd, (u) => ({ v: 0.9 * (u + 1), touch: 0.46 * (u + 1) })),
    tip: { wide: 0.9, deep: 0.3, power: 2, long: 34 },
  },
  mop: {
    half: 36, hair: 3.4, reach: 1900, lag: 5, watery: true, soft: true, color: 'Cerulean blue',
    hairs: (k, rnd) => disc(150 * k, rnd, (r) => r * r * 0.7),
    tip: { wide: 1, deep: 0.85, power: 2, long: 6, cuff: 0.4 },
  },
  hake: {
    half: 60, hair: 2.4, reach: 1100, lag: 3, flat: true, watery: true, soft: true, color: 'Cobalt blue',
    hairs: (k, rnd) => rows(120 * k, 0.16, rnd, () => ({ touch: 0.08 })),
    tip: { wide: 1, deep: 0.1, power: 8, long: -50 },
  },
  ink: {
    half: 21, hair: 1.5, reach: 1250, lag: 5, pointed: true, watery: true, dense: 1, color: 'Ivory black',
    hairs: (k, rnd) => disc(150 * k, rnd, (r) => r * 0.98),
    tip: { wide: 1, deep: 1, power: 2, long: 24 },
  },
  house: {
    half: 56, hair: 2.5, reach: 900, lag: 1, flat: true, thick: 1.2, color: 'Ivory black',
    hairs: (k, rnd) => rows(150 * k, 0.3, rnd, (u) => ({ touch: 0.12 + 0.1 * Math.sin(u * 19) })),
    tip: { wide: 1, deep: 0.2, power: 8, long: -45 },
  },
};

export const SIZES = { small: 0.55, medium: 1, large: 1.5 };
