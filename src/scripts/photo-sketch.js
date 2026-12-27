// Turns a visitor's photo into a light sketch to paint over, and finds its main colors.
// It all happens in the browser: the photo is never uploaded.

const LONGEST = 640; // the photo is shrunk to this before looking for edges, which skips over fine texture
const SCALE = 2.5; // the sketch is drawn this much larger, so its lines stay smooth
const COLORS = 5; // how many of the photo's colors go in the paint box
const BUSY = 0.9; // the share of the photo that is too plain to start a line in
const FOLLOW = 0.38; // once started, a line carries on while its edge is at least this strong, next to where it started
const SHORT = 16; // lines with fewer points than this are dropped
const PENCIL = [0.42, 0.8]; // how dark the faintest and firmest lines are

/**
 * Resolves to { sheet, colors }: a canvas of dark lines on white, and hex colors, most common first.
 * portrait: there is a face in the middle. It gets finer lines, and the room behind it gets fewer.
 */
export async function sketchPhoto(file, { portrait = false } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const photo = new Image();
    photo.src = url;
    await photo.decode();
    const shrink = Math.min(1, LONGEST / Math.max(photo.naturalWidth, photo.naturalHeight));
    const w = Math.max(1, Math.round(photo.naturalWidth * shrink)),
      h = Math.max(1, Math.round(photo.naturalHeight * shrink));
    const { data } = read(photo, w, h);
    return { sheet: draw(findLines(data, w, h, portrait), w, h), colors: mainColors(photo) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function read(photo, w, h) {
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  const c = sheet.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.fillStyle = '#fff'; // behind see-through pictures
  c.fillRect(0, 0, w, h);
  c.drawImage(photo, 0, 0, w, h);
  return c.getImageData(0, 0, w, h);
}

// Edges in lightness or color become lines, as an eye would trace them: thin, joined up, and firmer where the edge is stronger.
function findLines(data, w, h, portrait) {
  const size = w * h;
  let layers = [new Float32Array(size), new Float32Array(size), new Float32Array(size)];
  for (let i = 0; i < size; i++) {
    const lab = toLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    for (let c = 0; c < 3; c++) layers[c][i] = lab[c] * (c ? 1.6 : 1);
  }
  for (let pass = 0; pass < 2; pass++) layers = settle(layers, w, h);
  layers = layers.map((layer) => blur(layer, w, h, 1.3));

  // How strong the edge is at each spot, and which way it faces, over lightness and both color axes together.
  const strength = new Float32Array(size),
    facing = new Float32Array(size);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      let xx = 0,
        yy = 0,
        xy = 0;
      for (const v of layers) {
        const dx = v[i + 1] - v[i - 1],
          dy = v[i + w] - v[i - w];
        xx += dx * dx;
        yy += dy * dy;
        xy += dx * dy;
      }
      strength[i] = Math.sqrt((xx + yy + Math.sqrt((xx - yy) ** 2 + 4 * xy * xy)) / 2);
      facing[i] = Math.atan2(2 * xy, xx - yy) / 2;
    }
  // Judge each edge against its part of the photo, so dim corners get lines too.
  const around = blur(strength, w, h, 40);
  const typical = around.reduce((sum, v) => sum + v, 0) / size;
  for (let i = 0; i < size; i++) strength[i] /= around[i] * 0.6 + typical * 0.4 + 1e-6;
  const face = portrait ? sitter(w, h) : null;
  if (face) for (let i = 0; i < size; i++) strength[i] *= 0.3 + 1.2 * face[i];

  // Keep only the crest of each edge.
  const crest = new Float32Array(size);
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x,
        dx = Math.cos(facing[i]),
        dy = Math.sin(facing[i]);
      const at = (px, py) => {
        const ix = Math.floor(px),
          iy = Math.floor(py),
          fx = px - ix,
          fy = py - iy,
          j = iy * w + ix;
        return (strength[j] * (1 - fx) + strength[j + 1] * fx) * (1 - fy) + (strength[j + w] * (1 - fx) + strength[j + w + 1] * fx) * fy;
      };
      if (strength[i] > at(x + dx, y + dy) && strength[i] >= at(x - dx, y - dy)) crest[i] = strength[i];
    }
  const ranked = Float32Array.from(strength).sort();
  const start = Math.max(1.2, ranked[Math.floor(size * BUSY)]),
    keep = start * FOLLOW;

  // Follow each crest both ways from its strong points.
  const used = new Uint8Array(size),
    lines = [];
  const steps = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  const follow = (from) => {
    const path = [];
    let here = from,
      way = null;
    for (;;) {
      let next = -1,
        best = -Infinity;
      for (const step of steps) {
        const n = here + step;
        if (used[n] || crest[n] < keep) continue;
        // Prefer carrying straight on.
        const nx = (n % w) - (here % w),
          ny = Math.floor(n / w) - Math.floor(here / w),
          straight = way ? (nx * way[0] + ny * way[1]) / (Math.hypot(nx, ny) * Math.hypot(...way)) : 0;
        if (way && straight < -0.2) continue;
        const score = straight + Math.min(1, crest[n] / start) * 0.5;
        if (score > best) [best, next] = [score, n];
      }
      if (next < 0) return path;
      for (const step of steps) if (here !== from && here + step !== next && crest[here + step] < start) used[here + step] = 1; // no doubled lines
      const last = path[path.length - 4] ?? from;
      way = [(next % w) - (last % w), Math.floor(next / w) - Math.floor(last / w)];
      used[next] = 1;
      path.push(next);
      here = next;
    }
  };
  for (let i = 0; i < size; i++) {
    if (used[i] || crest[i] < start) continue;
    used[i] = 1;
    const one = follow(i),
      other = follow(i);
    const path = [...one.reverse(), i, ...other];
    const short = SHORT * (face ? 1.5 - 0.95 * face[i] : 1);
    if (path.length < short) continue;
    const force = path.reduce((sum, p) => sum + crest[p], 0) / path.length / start;
    if (force * path.length < short * 1.1) continue;
    lines.push({ force: Math.min(1, Math.max(0, (force - 0.5) / 1.3)), points: path.map((p) => [p % w, Math.floor(p / w)]) });
  }
  return lines;
}

// Where a head and shoulders usually are, from 1 in the middle of the face to 0 in the room behind.
function sitter(w, h) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const down = y / h - 0.46,
        across = Math.abs(x / w - 0.5) / (0.3 + Math.max(0, down) * 0.55),
        far = Math.hypot(across, down > 0 ? down * 1.2 : down / 0.42);
      out[y * w + x] = Math.min(1, Math.max(0, (1.3 - far) / 0.6));
    }
  return out;
}

// Calm texture without softening edges: each spot moves toward neighbors that already look like it.
function settle(layers, w, h) {
  const out = layers.map((l) => Float32Array.from(l)),
    [l, a, b] = layers,
    R = 3;
  const reach = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R + 1) reach.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / 9)]);
  for (let y = R; y < h - R; y++)
    for (let x = R; x < w - R; x++) {
      const i = y * w + x;
      let sum = 0,
        sl = 0,
        sa = 0,
        sb = 0;
      for (const [dx, dy, near] of reach) {
        const j = i + dy * w + dx,
          d = (l[j] - l[i]) ** 2 + (a[j] - a[i]) ** 2 + (b[j] - b[i]) ** 2,
          k = near / (1 + (d * 260) ** 2);
        sum += k;
        sl += l[j] * k;
        sa += a[j] * k;
        sb += b[j] * k;
      }
      out[0][i] = sl / sum;
      out[1][i] = sa / sum;
      out[2][i] = sb / sum;
    }
  return out;
}

function draw(lines, w, h) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(w * SCALE);
  sheet.height = Math.round(h * SCALE);
  const c = sheet.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, sheet.width, sheet.height);
  c.scale(SCALE, SCALE);
  c.lineCap = c.lineJoin = 'round';
  for (const { points, force } of lines) {
    // Average neighboring points to take out the pixel steps.
    const smooth = points.map((_, i) => {
      const r = Math.min(3, i, points.length - 1 - i),
        part = points.slice(i - r, i + r + 1);
      return [0, 1].map((k) => part.reduce((sum, p) => sum + p[k], 0) / part.length + 0.5);
    });
    c.strokeStyle = `rgb(0 0 0 / ${PENCIL[0] + (PENCIL[1] - PENCIL[0]) * force})`;
    c.lineWidth = 1 + 0.9 * force;
    c.beginPath();
    smooth.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }
  return sheet;
}

// Three box blurs in a row, which is close to a Gaussian and just as quick at any width.
function blur(from, w, h, sigma) {
  let a = Float32Array.from(from),
    b = new Float32Array(from.length);
  const ideal = Math.sqrt(4 * sigma * sigma + 1); // box width for three passes
  let low = Math.floor(ideal);
  if (low % 2 === 0) low--;
  low = Math.max(1, low);
  const lows = Math.round((12 * sigma * sigma - 3 * low * low - 12 * low - 9) / (-4 * low - 4));
  for (let pass = 0; pass < 3; pass++) {
    const r = ((pass < lows ? low : low + 2) - 1) / 2;
    slide(a, b, w, h, 1, w, r);
    slide(b, a, h, w, w, 1, r);
  }
  return a;
}
function slide(from, to, length, lines, step, stride, r) {
  for (let l = 0; l < lines; l++) {
    const start = l * stride,
      at = (i) => from[start + Math.min(length - 1, Math.max(0, i)) * step];
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += at(i);
    for (let i = 0; i < length; i++) {
      to[start + i * step] = sum / (2 * r + 1);
      sum += at(i + r + 1) - at(i - r);
    }
  }
}

// ---- Main colors: group the photo's pixels by how alike they look, then keep groups that are big and unlike each other ----
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function toLab(r, g, b) {
  [r, g, b] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b),
    m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b),
    s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
// Color counts for more than lightness, so a red door isn't lost among the greys.
const apart = (a, b) => Math.hypot((a[0] - b[0]) * 0.8, (a[1] - b[1]) * 3, (a[2] - b[2]) * 3);

function mainColors(photo) {
  const { data } = read(photo, 72, 72);
  const dots = [];
  for (let i = 0; i < data.length; i += 4) {
    const rgb = [data[i], data[i + 1], data[i + 2]];
    dots.push({ rgb, lab: toLab(...rgb) });
  }
  // Start from colors spread as far apart as possible.
  const centers = [dots[dots.length >> 1].lab];
  while (centers.length < 18) {
    let best = null,
      far = 0;
    for (const { lab } of dots) {
      const d = Math.min(...centers.map((c) => apart(c, lab)));
      if (d > far) [far, best] = [d, lab];
    }
    if (far < 0.04) break;
    centers.push(best);
  }
  let groups = [];
  for (let round = 0; round < 8; round++) {
    groups = centers.map(() => []);
    for (const dot of dots) {
      let near = 0;
      centers.forEach((c, i) => apart(c, dot.lab) < apart(centers[near], dot.lab) && (near = i));
      groups[near].push(dot);
    }
    groups.forEach((g, i) => {
      if (g.length) centers[i] = [0, 1, 2].map((k) => g.reduce((sum, d) => sum + d.lab[k], 0) / g.length);
    });
  }
  const found = groups
    .map((g, i) => ({ share: g.length / dots.length, lab: centers[i], g }))
    .filter(({ share }) => share > 0.006);
  const chosen = [];
  while (chosen.length < COLORS) {
    const score = (f) => f.share ** 0.35 * Math.min(0.5, ...chosen.map((c) => apart(c.lab, f.lab)));
    const next = found.filter((f) => !chosen.includes(f) && chosen.every((c) => apart(c.lab, f.lab) > 0.06)).sort((a, b) => score(b) - score(a))[0];
    if (!next) break;
    chosen.push(next);
  }
  return chosen
    .sort((a, b) => b.share - a.share)
        .map(({ g }) => {
      // Averaging a whole group muddies it, so go by its most colorful third.
      const best = g.sort((a, b) => Math.hypot(b.lab[1], b.lab[2]) - Math.hypot(a.lab[1], a.lab[2])).slice(0, Math.ceil(g.length / 3));
      return '#' + [0, 1, 2].map((k) => Math.round(best.reduce((sum, d) => sum + d.rgb[k], 0) / best.length).toString(16).padStart(2, '0')).join('');
    });
}
