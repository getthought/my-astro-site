// Strokes the brushes paint by themselves on the practice sheet. The words for them are in src/lib/brushes.ts.
// Every move is a list of strokes on a sheet that runs from -1 to 1 across and about -0.55 to 0.55 down.
// path: t from 0 to 1 gives x, y and how hard to press. time is in seconds. size: brush size, where 1 is medium.
// color: a paint, or null for a clean brush. Left out, it is the color on the brush.
const { sin, cos, PI, max, min, abs } = Math;
const line = (x0, y0, x1, y1, p = 0.8) => (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, p];
const swell = (t) => sin(PI * t);
const wobble = (i) => sin(i * 12.9898) * 0.5; // steady "random" numbers from -0.5 to 0.5

const wave = (o = {}) => [{ time: 2, path: (t) => [-0.85 + 1.7 * t, -0.02 + 0.3 * sin(t * PI * 2.4), 0.85], hold: 'slant', ...o }];
const thinThick = () => [
  { time: 2.2, path: (t) => [-0.85 + 1.7 * t, -0.26 + 0.045 * sin(t * PI * 6), 0.06 + 0.94 * sin(t * PI * 3) ** 2] },
  { time: 1.8, path: (t) => [-0.85 + 1.7 * t, 0.08, 0.04 + 0.96 * t] },
  { time: 1.4, path: (t) => [-0.85 + 1.7 * t, 0.34 + 0.05 * sin(t * PI * 6), 0.12] },
];
/** Press, pull and lift: leaves and petals round a middle. */
const petals = (n, r0, r1, colors, more = {}) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * PI * 2 - PI / 2;
    return { time: 0.34, color: colors[i % colors.length], path: (t) => [cos(a) * (r1 - (r1 - r0) * t), sin(a) * (r1 - (r1 - r0) * t), 0.25 + 0.75 * swell(min(1, t * 0.8 + 0.2))], ...more };
  });

export const MOVES = {
  wave,
  'thin-thick': thinThick,
  // Round
  leaves: () => [
    { time: 1.4, color: 'Sap green', path: (t) => [-0.85 + 1.7 * t, 0.12 - 0.2 * sin(t * PI), 0.14] },
    ...Array.from({ length: 10 }, (_, i) => {
      const s = (i + 1) / 11.5,
        up = i % 2 ? 1 : -1,
        x = -0.85 + 1.7 * s,
        y = 0.12 - 0.2 * sin(s * PI);
      return { time: 0.4, color: i % 3 ? 'Sap green' : 'Viridian', path: (t) => [x + 0.2 * t, y + up * (0.3 * t - 0.08 * t * t), 0.05 + 0.95 * sin(PI * t ** 0.8)] };
    }),
  ],
  dots: () => {
    const colors = ['Cobalt blue', 'Orange', 'Cadmium yellow', 'Viridian', 'Pink'];
    return Array.from({ length: 84 }, (_, i) => {
      const x = -0.78 + (i % 14) * 0.12 + wobble(i) * 0.05,
        y = -0.36 + ((i / 14) | 0) * 0.145 + wobble(i + 90) * 0.05;
      return { time: 0.03, dab: true, color: colors[(i * 7 + ((i / 14) | 0)) % 5], size: 1.5, path: () => [x, y, 0.55 + wobble(i + 9) * 0.4] };
    });
  },
  // Flats
  'broad-edge': () => [
    { time: 1.3, hold: 'broad', path: line(-0.85, -0.3, 0.85, -0.3) },
    { time: 1.1, hold: 'edge', path: line(-0.85, -0.06, 0.85, -0.06) },
    { time: 1.1, hold: 'edge', path: line(-0.85, 0.05, 0.85, 0.05) },
    { time: 2, hold: 'slant', path: (t) => [-0.85 + 1.7 * t, 0.32 + 0.11 * sin(t * PI * 5), 0.85] },
  ],
  // Crossing strokes that get smaller toward the horizon.
  crisscross: () => {
    const greens = ['Sap green', 'Lemon yellow', 'Green', 'Yellow ochre', 'Sap green', 'Viridian'];
    const out = [];
    [[-0.44, 24, 0.3], [-0.34, 21, 0.38], [-0.21, 18, 0.46], [-0.05, 15, 0.56], [0.14, 13, 0.68], [0.36, 11, 0.8]].forEach(([y, n, size], r) => {
      for (const lean of [1, -1])
        for (let i = 0; i < n; i++) {
          const x = -0.8 + (1.6 * (i + (lean > 0 ? 0.25 : 0.7))) / n,
            l = 0.17 * size,
            j = wobble(i * 3 + r * 17 + lean) * 0.05;
          out.push({ time: 0.035, size: size * 0.5, load: 0.6, color: greens[abs(i * 5 + r * 3 + (lean > 0 ? 0 : 2)) % 6], path: line(x - l * lean, y - l * 0.75 + j, x + l * lean, y + l * 0.75 + j) });
        }
    });
    return out;
  },
  'parallel-patches': () => {
    const patches = [[-0.62, -0.2, 'Viridian'], [-0.3, -0.28, 'Cerulean blue'], [0.05, -0.22, 'Yellow ochre'], [0.4, -0.26, 'Cobalt blue'], [-0.5, 0.18, 'Yellow ochre'], [-0.16, 0.16, 'Sap green'], [0.2, 0.2, 'Orange'], [0.55, 0.15, 'Viridian']];
    return patches.flatMap(([x, y, color]) =>
      Array.from({ length: 5 }, (_, i) => ({ time: 0.12, size: 0.6, color, load: 0.75, path: line(x + i * 0.07 - 0.1, y - 0.15 + wobble(i + x * 30) * 0.06, x + i * 0.07 - 0.2, y + 0.17 + wobble(i + y * 40) * 0.06) })),
    );
  },
  'dry-brush': (id) => [
    { time: 0.7, load: 0.34, size: id === 'house' ? 0.7 : 1.1, path: line(-0.88, -0.28, 0.88, -0.32) },
    { time: 0.7, load: 0.26, size: id === 'house' ? 0.7 : 1.1, path: line(-0.88, 0.02, 0.88, -0.03) },
    { time: 0.7, load: 0.18, size: id === 'house' ? 0.7 : 1.1, path: line(-0.88, 0.32, 0.88, 0.27) },
  ],
  // Bright: short, thick, separate touches.
  touches: () => {
    const colors = ['Cadmium red', 'Orange', 'Cadmium yellow', 'Pink', 'Orange', 'Violet'];
    return Array.from({ length: 32 }, (_, i) => {
      const x = -0.78 + (i % 8) * 0.215 + wobble(i) * 0.06,
        y = -0.36 + ((i / 8) | 0) * 0.23 + wobble(i + 40) * 0.05,
        a = 0.5 + wobble(i + 7) * 1.3;
      return { time: 0.14, color: colors[(i * 5 + ((i / 8) | 0)) % 6], path: line(x, y, x + cos(a) * 0.13, y + sin(a) * 0.13, 1) };
    });
  },
  bricks: () =>
    Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 6 }, (_, i) => {
        const x = -0.86 + i * 0.29 + (r % 2) * 0.13,
          y = -0.38 + r * 0.19;
        return { time: 0.18, color: ['Burnt sienna', 'Cadmium red', 'Burnt sienna', 'Orange'][(i * 3 + r) % 4], path: line(x, y, x + 0.22, y, 1) };
      }),
    ).flat(),
  // Filbert
  flower: () => [...petals(9, 0.14, 0.47, ['Orange', 'Pink']), ...petals(7, 0.05, 0.22, ['Cadmium yellow', 'Orange'], { size: 0.65 })],
  // One edge of a form turned into the next with a brush that has no paint on it.
  'soft-form': () => [
    ...[['Pink', -0.21], ['Orange', -0.07], ['Burnt sienna', 0.07], ['Burnt umber', 0.21]].map(([color, y]) => ({ time: 0.7, color, size: 1.25, path: (t) => [-0.6 + 1.2 * t, y + 0.12 * (1 - 4 * (t - 0.5) ** 2) - 0.05, 1] })),
    ...Array.from({ length: 32 }, (_, i) => {
      const x = -0.56 + (i >> 1) * 0.0745,
        y = 0.12 * (1 - 4 * ((x + 0.6) / 1.2 - 0.5) ** 2) - 0.05;
      return { time: 0.2, color: null, size: 0.7, path: (t) => [x, y + (i % 2 ? 0.27 - 0.54 * t : 0.54 * t - 0.27), 0.8] };
    }),
  ],
  // Angled
  ribbon: () => [
    { time: 2.6, hold: 'slant', path: (t) => [-0.85 + 1.7 * t, -0.15 + 0.2 * sin(t * PI * 6), 0.9] },
    { time: 1.8, hold: 'slant', color: 'Violet', path: (t) => [-0.85 + 1.7 * t, 0.32 + 0.06 * sin(t * PI * 9), 0.9] },
  ],
  corners: () => {
    const box = (x, y, s, color) => [
      { time: 0.4, color, hold: 'broad', path: line(x - s, y - s, x + s, y - s) },
      { time: 0.4, color, hold: 'broad', path: line(x + s, y - s, x + s, y + s) },
      { time: 0.4, color, hold: 'broad', path: line(x + s, y + s, x - s, y + s) },
      { time: 0.4, color, hold: 'broad', path: line(x - s, y + s, x - s, y - s) },
    ];
    return [...box(-0.52, 0, 0.27, 'Pink'), ...box(0.12, 0, 0.27, 'Violet'), { time: 0.8, color: 'Orange', hold: 'edge', path: line(0.6, 0.35, 0.85, -0.35) }];
  },
  // Fan
  evergreen: () => {
    const tree = (x, top, foot, wide, size, color) => [
      { time: 0.4, color: 'Burnt umber', hold: 'edge', size: 0.22, path: line(x, top, x, foot + 0.05, 1) },
      { time: 2.4, color, size, load: 1.9, path: (t) => { const n = 10, b = t * n, i = b | 0, f = b - i, half = wide * (0.08 + 0.92 * t); return [x + (i % 2 ? 1 - 2 * f : 2 * f - 1) * half, top + (foot - top) * t + 0.035 * abs(2 * f - 1), 0.35 + 0.5 * t]; } },
    ];
    return [...tree(-0.5, -0.4, 0.36, 0.24, 0.55, 'Sap green'), ...tree(0.5, -0.3, 0.36, 0.2, 0.5, 'Green'), ...tree(0, -0.5, 0.42, 0.33, 0.75, 'Viridian')];
  },
  grass: () =>
    Array.from({ length: 26 }, (_, i) => {
      const x = -0.86 + i * 0.069,
        lean = wobble(i) * 0.22,
        tall = 0.4 + wobble(i + 30) * 0.3;
      return { time: 0.16, size: 0.62, load: 0.8, color: ['Sap green', 'Yellow ochre', 'Green', 'Lemon yellow'][(i * 3) % 4], path: (t) => [x + lean * t * t, 0.42 - tall * t, 0.8 * (1 - t ** 1.5) + 0.04] };
    }),
  blend: () => [
    ...[['Ultramarine', -0.33], ['Violet', -0.12], ['Pink', 0.1], ['Cadmium yellow', 0.31]].flatMap(([color, y]) => [{ time: 0.6, color, brush: 'house', size: 0.62, hold: 'broad', path: line(-0.8, y, 0.8, y, 1) }]),
    // Down and up again in the same place, so neither color is carried further than the other.
    ...Array.from({ length: 24 }, (_, i) => ({ time: 0.26, color: null, size: 0.8, path: (t) => [0.02 + (i >> 1) * 0.066, (i % 2 ? 1 - t : t) * 0.8 - 0.4, 0.8] })),
  ],
  // Rigger
  loops: () => [{ time: 3.6, path: (t) => { const a = t * PI * 2 * 8; return [-0.8 + 1.6 * t + 0.1 * sin(a), 0.02 - 0.2 * cos(a) * (0.6 + 0.4 * sin(t * PI)), 0.45]; } }],
  rigging: () => {
    const mast = [0, -0.5],
      out = [
        { time: 0.7, size: 2.4, color: 'Burnt umber', path: line(0, 0.4, 0, -0.52, 1) },
        { time: 0.6, size: 1.7, color: 'Burnt umber', path: line(-0.36, -0.2, 0.36, -0.2, 1) },
        { time: 0.6, size: 1.7, color: 'Burnt umber', path: line(-0.5, 0.1, 0.5, 0.1, 1) },
      ];
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) out.push({ time: 0.35, path: line(mast[0], mast[1] + i * 0.02, s * (0.35 + i * 0.12), 0.4, 0.3) });
    for (const s of [-1, 1]) for (let i = 1; i < 5; i++) out.push({ time: 0.22, path: (t) => { const y = -0.08 + i * 0.1, k = (y + 0.5) / 0.9; return [s * k * (0.35 + 0.48 * t), y + 0.012 * sin(PI * t), 0.2]; } });
    return out;
  },
  twigs: () => {
    const out = [];
    const grow = (x, y, a, l, p, d) => {
      const bend = wobble(out.length * 3 + 1) * 0.7,
        end = [x + cos(a + bend / 2) * l, y + sin(a + bend / 2) * l];
      out.push({ time: 0.1 + l * 0.7, color: d < 2 ? 'Burnt umber' : 'Ivory black', size: [2.6, 1.7, 1.1, 0.9, 0.8][d], path: (t) => [x + (end[0] - x) * t + sin(a) * bend * l * 0.14 * swell(t), y + (end[1] - y) * t - cos(a) * bend * l * 0.14 * swell(t), p * (1 - 0.6 * t)] });
      if (d < 4) for (const s of [-1, 1]) grow(...end, a + bend / 2 + s * (0.36 + 0.14 * wobble(out.length)), l * 0.7, p * 0.9, d + 1);
    };
    grow(0, 0.48, -PI / 2, 0.3, 1, 0);
    return out;
  },
  // Dagger
  scrolls: () =>
    [
      [[0, 0.46], [0.75, 0.34], [0.62, -0.42], [0.16, -0.2], undefined],
      [[0.02, 0.32], [0.42, 0.24], [0.95, 0.1], [0.8, -0.44], 'Cobalt blue'],
      [[0, -0.5], [0.02, -0.1], [0.5, -0.05], [0.3, 0.2], undefined],
      [[0.03, 0.2], [0.2, 0.18], [0.3, 0.02], [0.1, -0.04], 'Cobalt blue'],
    ].flatMap(([a, b, c, d, color]) =>
      [-1, 1].map((s) => ({
        time: 1,
        color,
        size: 0.6,
        path: (t) => {
          const k = 1 - t,
            [x, y] = [0, 1].map((i) => k ** 3 * a[i] + 3 * k * k * t * b[i] + 3 * k * t * t * c[i] + t ** 3 * d[i]);
          return [s * x, y, 0.03 + 0.62 * swell(t) ** 3];
        },
      })),
    ),
  blades: () =>
    Array.from({ length: 13 }, (_, i) => {
      const s = (i / 12) * 2 - 1;
      return { time: 0.5, color: ['Sap green', 'Viridian', 'Green'][(i * 5) % 3], size: 0.95, path: (t) => [s * 0.12 + s * 0.68 * t ** 1.5, 0.44 - (0.95 - 0.38 * s * s) * t + 0.22 * abs(s) * t ** 3, 0.04 + 0.8 * swell(t ** 0.8)] };
    }),
  // Mop and hake
  wash: () => Array.from({ length: 6 }, (_, i) => ({ time: 0.7, size: 0.8, strength: 1 - i * 0.17, path: (t) => { const k = i % 2 ? 1 - t : t; return [-0.8 + 1.6 * k, -0.36 + i * 0.14, 0.9]; } })),
  foliage: () => [
    { time: 0.5, brush: 'rigger', size: 2.4, color: 'Burnt umber', path: (t) => [0.02 + 0.03 * sin(t * 3), 0.5 - 0.5 * t, 0.9 - 0.4 * t] },
    ...Array.from({ length: 34 }, (_, i) => {
      const a = i * 2.4,
        r = Math.sqrt((i + 0.5) / 34);
      return { time: 0.09, dab: true, size: 0.75 + wobble(i) * 0.5, strength: 1.5, color: ['Sap green', 'Viridian', 'Sap green', 'Yellow ochre', 'Green'][(i * 3) % 5], path: () => [0.02 + cos(a) * r * 0.48, -0.17 + sin(a) * r * 0.24, 0.9] };
    }),
  ],
  bokashi: () => [
    ...Array.from({ length: 6 }, (_, i) => ({ time: 0.5, size: 0.62, color: 'Cobalt blue', strength: 1.15 - i * 0.2, path: line(-0.85, -0.42 + i * 0.075, 0.85, -0.42 + i * 0.075) })),
    ...Array.from({ length: 5 }, (_, i) => ({ time: 0.5, size: 0.62, color: 'Orange', strength: 1 - i * 0.2, path: line(-0.85, 0.42 - i * 0.075, 0.85, 0.42 - i * 0.075) })),
  ],
  // Ink brush
  bamboo: () => [
    ...[[-0.38, 0.9, 0.04], [0.2, 0.62, -0.05]].flatMap(([x, size, lean]) =>
      Array.from({ length: 4 }, (_, i) => ({ time: 0.4, size, load: 0.62, path: (t) => { const y = 0.5 - i * 0.26 - 0.235 * t; return [x + lean * (0.5 - y), y, t < 0.1 || t > 0.9 ? 0.72 : 0.5]; } })),
    ),
    ...[[-0.34, -0.12, 0.5], [-0.34, -0.12, 1], [-0.34, -0.12, -0.1], [0.24, -0.28, 0.35], [0.24, -0.28, 0.85], [0.24, -0.28, -0.3], [-0.4, 0.13, 2.5], [-0.4, 0.13, 2.95], [0.18, 0.02, 2.4], [0.18, 0.02, 2.9]].map(([x, y, a]) => ({ time: 0.35, size: 0.62, path: (t) => [x + cos(a) * 0.36 * t, y + sin(a) * 0.36 * t, 0.08 + 0.85 * sin(PI * t ** 0.6)] })),
  ],
  // The character for "eternal", which is taught because it uses the main strokes of regular script.
  yong: () => {
    const s = (time, pts, press) => ({ time, size: 0.72, path: (t) => { const n = pts.length - 1, k = min(n - 1, (t * n) | 0), f = t * n - k; return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f, press(t)]; } });
    return [
      s(0.35, [[-0.06, -0.48], [0.03, -0.39]], (t) => 0.2 + 0.7 * t),
      s(1.1, [[-0.16, -0.27], [0.02, -0.29], [0.02, 0.1], [0.015, 0.36], [-0.09, 0.29]], (t) => (t < 0.8 ? 0.62 : 0.62 * max(0.05, (1 - t) * 5))),
      s(0.8, [[-0.4, -0.08], [-0.18, -0.11], [-0.27, 0.1], [-0.44, 0.27]], (t) => 0.55 * (1 - t * t) + 0.05),
      s(0.5, [[0.33, -0.23], [0.2, -0.1], [0.06, -0.03]], (t) => 0.7 * (1 - t) + 0.05),
      s(0.9, [[0.05, -0.05], [0.2, 0.14], [0.36, 0.28], [0.5, 0.33]], (t) => (t < 0.75 ? 0.2 + 0.95 * t : 0.91 * max(0.03, (1 - t) * 4))),
    ];
  },
  // House painter's brush
  bars: () => [
    { time: 0.8, size: 1.1, path: line(-0.75, 0.42, -0.3, -0.46, 1) },
    { time: 0.7, size: 1.2, path: line(-0.88, -0.14, 0.88, -0.2, 1) },
    { time: 0.7, size: 0.95, path: line(0.12, -0.5, 0.42, 0.5, 1) },
    { time: 0.5, size: 0.7, path: line(-0.1, 0.36, 0.86, 0.22, 1) },
  ],
};

/** One plain stroke for the side-by-side comparison, downward from the top of its own space. */
export const sample = (id) => {
  const swells = ['round', 'ink', 'dagger'].includes(id);
  if (id === 'rigger') return (t) => { const a = t * PI * 2 * 4; return [0.24 * sin(a), 0.08 + 0.8 * t + 0.07 * (1 - cos(a)), 0.5]; };
  return (t) => [(swells ? 0.04 : 0.13) * sin(t * PI * 2 * (swells ? 2 : 1)), 0.05 + 0.9 * t, swells ? 0.08 + 0.92 * sin(t * PI * 2) ** 2 : 0.85];
};
