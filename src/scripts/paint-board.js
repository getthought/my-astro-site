// The board: a grid of specks, each holding an amount of every paint. Paint is only ever moved,
// never made or lost, so a pile's recipe can be measured from the paint itself.
import { COUNT, mixInto } from './pigment.js';

// ---- Things worth tuning -------------------------------------------------
const LOAD = 2600; // paint in one knife load, in CSS px of area at a thickness of 1
const BLADE = 26; // half the blade's length, CSS px
const DEPTH = 7; // half the width of the blade's contact with the board, CSS px
const PICK = 0.3; // how much paint the blade lifts as it passes
const LEAVE = 0.13; // how fast it lays that paint down again
const FOLD = 0.06; // how fast paint blends under the blade
const RELIEF = 0.55; // how strongly ridges catch the light
const FILM = 0.06; // thinner than this doesn't count as paint
const FLECK = 0.2; // a pile smaller than this many loads isn't worth reporting
const LEFTOVER = 0.09; // how much of a load clings to the knife after mixing
// ---------------------------------------------------------------------------

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A way to mix a pile without a pointer: path(t) spirals out to its edge and back in, twice, as t goes from 0 to 1. */
export function stirring({ x, y, radius }, cell) {
  const turns = 5 + Math.round((radius * cell) / 25);
  return {
    pace: 0.06 / turns, // how much of it to do in each frame
    path(t) {
      const a = t * turns * 2 * Math.PI,
        r = radius * (0.15 + 0.75 * Math.abs(Math.sin(t * Math.PI * 2)));
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    },
  };
}

export class Board {
  /** width and height in specks; cell is the size of a speck in CSS px; scale enlarges the dabs and the blade. */
  constructor(width, height, cell, scale = 1) {
    Object.assign(this, { width, height, cell, scale });
    this.paint = new Float32Array(width * height * COUNT);
    this.thick = new Float32Array(width * height);
    this.used = []; // paints that are on the board, so the loops can skip the rest
    this.residue = new Float64Array(COUNT); // paint clinging to the knife
    this.load = LOAD * (scale / cell) ** 2;
    this.markDirty(0, 0, width, height);
  }

  markDirty(x0, y0, x1, y1) {
    const d = (this.dirty ??= [Infinity, Infinity, -Infinity, -Infinity]);
    d[0] = Math.min(d[0], x0);
    d[1] = Math.min(d[1], y0);
    d[2] = Math.max(d[2], x1);
    d[3] = Math.max(d[3], y1);
  }

  /** Put paint down in a pile. Paint already there is pushed outward, as a drop of ink does in marbling. */
  drop(cx, cy, amounts, seed = Math.random() * 100) {
    const { width, height, paint, thick } = this;
    const loads = amounts.reduce((s, v) => s + v, 0);
    if (!(loads > 0)) return;
    amounts.forEach((v, k) => v > 0 && !this.used.includes(k) && this.used.push(k));
    const { used } = this;
    const size = Math.sqrt(this.load / Math.PI) * 0.92 * loads ** 0.42;
    const reach = size * 4;
    const x0 = Math.max(0, Math.floor(cx - reach)),
      x1 = Math.min(width, Math.ceil(cx + reach)),
      y0 = Math.max(0, Math.floor(cy - reach)),
      y1 = Math.min(height, Math.ceil(cy + reach));
    const w = x1 - x0,
      h = y1 - y0;
    if (w < 1 || h < 1) return;
    const old = new Float32Array(w * h * COUNT);
    const before = new Float64Array(COUNT),
      after = new Float64Array(COUNT);
    for (let y = 0; y < h; y++) {
      const from = ((y + y0) * width + x0) * COUNT;
      old.set(paint.subarray(from, from + w * COUNT), y * w * COUNT);
    }
    for (let i = 0; i < old.length; i++) before[i % COUNT] += old[i];

    const pile = new Float32Array(w * h);
    let volume = 0;
    const sample = new Float64Array(COUNT);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const dx = x + x0 - cx,
          dy = y + y0 - cy,
          far = Math.hypot(dx, dy),
          turn = Math.atan2(dy, dx);
        const edge = size * (1 + 0.09 * Math.sin(turn * 2 + seed) + 0.05 * Math.sin(turn * 3 + seed * 2.3) + 0.025 * Math.sin(turn * 7 + seed * 5));
        const at = y * w + x;
        sample.fill(0);
        if (far < edge) {
          const t = far / edge;
          // A knife's dab: a dome with a few ridges pulled across it.
          const across = (dx * Math.cos(seed) + dy * Math.sin(seed)) / size;
          const ridges = 0.16 * Math.sin(across * 9 + 1.5 * Math.sin(t * 3 + seed)) + 0.07 * Math.sin(across * 23 + seed);
          pile[at] = (0.15 + 0.85 * Math.pow(1 - t * t, 0.45)) * (1 + ridges);
          volume += pile[at];
        } else {
          const source = Math.sqrt(far * far - edge * edge);
          const back = far + (source - far) * (1 - smooth(2, 4, far / size));
          const sx = Math.min(w - 1.001, Math.max(0, cx + (dx / far) * back - x0)),
            sy = Math.min(h - 1.001, Math.max(0, cy + (dy / far) * back - y0));
          const ix = Math.floor(sx),
            iy = Math.floor(sy),
            fx = sx - ix,
            fy = sy - iy;
          const a = (iy * w + ix) * COUNT,
            right = ix + 1 < w ? COUNT : 0,
            down = iy + 1 < h ? w * COUNT : 0;
          for (const k of used)
            sample[k] =
              (old[a + k] * (1 - fx) + old[a + right + k] * fx) * (1 - fy) +
              (old[a + down + k] * (1 - fx) + old[a + down + right + k] * fx) * fy;
        }
        const to = ((y + y0) * width + x + x0) * COUNT;
        for (const k of used) {
          paint[to + k] = sample[k];
          after[k] += sample[k];
        }
      }
    // Pushing paint around rounds a little off; put back exactly what was there, then add the new pile.
    const keep = before.map((v, k) => (after[k] > 0 ? v / after[k] : 1));
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y + y0) * width + x + x0;
        const add = (pile[y * w + x] * this.load) / volume;
        let sum = 0;
        for (const k of used) sum += paint[i * COUNT + k] = paint[i * COUNT + k] * keep[k] + add * amounts[k];
        thick[i] = sum;
      }
    this.markDirty(x0, y0, x1, y1);
  }

  /** What the knife still has on it, in loads. */
  get dirt() {
    return Array.from(this.residue, (v) => v / this.load);
  }

  set dirt(loads) {
    this.residue = Float64Array.from(loads, (v) => v * this.load);
    loads.forEach((v, k) => v > 0 && !this.used.includes(k) && this.used.push(k));
  }

  /** Set the blade on the board. It lies flatter in a big pile, so big mixes don't take much longer than small ones. */
  startStroke(x, y) {
    const dab = 46 * this.scale;
    const flat = Math.min(2.2, Math.max(1, ((this.pileAt(x, y)?.radius ?? 0) * this.cell) / dab));
    const half = Math.max(3, Math.round((BLADE * this.scale * flat) / this.cell));
    const slots = 2 * half + 1;
    // Whatever clings to the knife goes along for the ride.
    const held = new Float64Array(slots * COUNT);
    for (let i = 0; i < held.length; i++) held[i] = this.residue[i % COUNT] / slots;
    this.residue.fill(0);
    this.stroke = {
      x,
      y,
      half,
      deep: Math.max(2, (DEPTH * this.scale * flat) / this.cell),
      held, // paint riding on the blade, slot by slot along its length
      room: new Float64Array(slots),
      // No blade is perfectly even. This is what leaves ridges.
      grip: Float64Array.from({ length: slots }, () => 0.55 + 0.9 * Math.random()),
      slip: Float64Array.from({ length: slots }, () => 0.4 + 1.2 * Math.random()),
      dx: 0,
      dy: 0,
    };
  }

  /** Drag the blade to a new spot, moving and mixing the paint it crosses. */
  strokeTo(x, y) {
    const s = this.stroke;
    const dx = x - s.x,
      dy = y - s.y,
      far = Math.hypot(dx, dy);
    const steps = Math.floor(far / 1.6);
    if (!steps) return;
    // The blade swings round to face the stroke instead of snapping.
    for (let i = 1; i <= steps; i++) {
      s.dx += (dx / far - s.dx) * 0.2;
      s.dy += (dy / far - s.dy) * 0.2;
      const len = Math.hypot(s.dx, s.dy);
      if (len > 0.05) this.press(s.x + (dx * i) / steps, s.y + (dy * i) / steps, s.dx / len, s.dy / len);
    }
    s.x = x;
    s.y = y;
  }

  /** Lift the blade. Most of what it holds goes back on the board and a little clings on. */
  endStroke() {
    const s = this.stroke;
    const len = Math.hypot(s.dx, s.dy);
    const all = s.held.reduce((sum, v) => sum + v, 0);
    const cling = len > 0 ? Math.min(1, (LEFTOVER * this.load) / (all || 1)) : 1;
    s.held.forEach((v, i) => (this.residue[i % COUNT] += v * cling));
    for (let i = 0; i < s.held.length; i++) s.held[i] *= 1 - cling;
    if (len > 0) this.press(s.x, s.y, s.dx / len, s.dy / len, true);
    this.stroke = null;
  }

  press(px, py, dx, dy, last = false) {
    const { width, height, paint, thick, stroke, used } = this;
    const { half, held, room, grip, slip } = stroke;
    const deep = stroke.deep * (last ? 2.5 : 1);
    // The final wipe tapers off on every side, so it doesn't leave a block of paint.
    const taper = (along, side) => (last ? (1 - (along / deep) ** 2) * (1.02 - side ** 2) : 1);
    const reach = Math.ceil(Math.hypot(half, deep));
    const x0 = Math.max(0, Math.floor(px - reach)),
      x1 = Math.min(width - 1, Math.ceil(px + reach)),
      y0 = Math.max(0, Math.floor(py - reach)),
      y1 = Math.min(height - 1, Math.ceil(py + reach));
    const under = new Float64Array(COUNT);
    let all = 0;
    room.fill(0);
    // Lift some of what is under the blade, and note where there is room to lay it down behind.
    const visit = (each) => {
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const along = (x - px) * dx + (y - py) * dy,
            side = (y - py) * dx - (x - px) * dy;
          if (Math.abs(along) <= deep && Math.abs(side) <= half) each(y * width + x, Math.round(side) + half, along, side / half);
        }
    };
    visit((i, slot, along, side) => {
      if (last || along <= 0) room[slot] += taper(along, side);
      if (thick[i] <= 0) return;
      const take = last ? 0 : Math.min(0.9, PICK * grip[slot] * (1 - side ** 6));
      for (const k of used) {
        const lifted = paint[i * COUNT + k] * take;
        held[slot * COUNT + k] += lifted;
        under[k] += paint[i * COUNT + k] -= lifted;
      }
    });
    for (const k of used) all += under[k];
    // Paint slides along the blade.
    for (let slide = last ? 4 * half : 1; slide > 0; slide--)
      for (let slot = 1; slot < room.length; slot++)
        for (const k of used) {
          const swap = (held[slot * COUNT + k] - held[(slot - 1) * COUNT + k]) * (last ? 0.4 : 0.12);
          held[slot * COUNT + k] -= swap;
          held[(slot - 1) * COUNT + k] += swap;
        }
    const leave = (slot) => (last ? 1 : LEAVE * slip[slot]);
    visit((i, slot, along, side) => {
      const at = i * COUNT;
      let own = 0;
      for (const k of used) own += paint[at + k];
      const lay = last || along <= 0;
      let sum = 0;
      for (const k of used) {
        if (all > 0) paint[at + k] += FOLD * ((own * under[k]) / all - paint[at + k]);
        if (lay) paint[at + k] += (held[slot * COUNT + k] * leave(slot) * taper(along, side)) / room[slot];
        sum += paint[at + k];
      }
      thick[i] = sum;
    });
    for (let slot = 0; slot < room.length; slot++)
      if (room[slot]) for (const k of used) held[slot * COUNT + k] *= 1 - leave(slot);
    this.markDirty(x0, y0, x1 + 1, y1 + 1);
  }

  /**
   * The pile nearest a spot: everything joined to it by paint. Returns knife loads of each paint,
   * its middle and radius in specks, and how uneven it still is, from 0 (one color) to 1 (untouched).
   */
  pileAt(px, py) {
    const { width, height, thick } = this;
    // Look for paint up to two blades away, nearest first, passing over stray flecks.
    const reach = (2 * BLADE * this.scale) / this.cell;
    const near = [];
    for (let y = Math.max(0, Math.floor(py - reach)); y < Math.min(height, py + reach); y++)
      for (let x = Math.max(0, Math.floor(px - reach)); x < Math.min(width, px + reach); x++) {
        const far = Math.hypot(x - px, y - py);
        if (far < reach && thick[y * width + x] > FILM) near.push([far, y * width + x]);
      }
    near.sort((a, b) => a[0] - b[0]);
    const seen = new Uint8Array(width * height);
    for (const [, start] of near) {
      if (seen[start]) continue;
      const found = this.flood(start, seen);
      if (found.amounts.reduce((s, v) => s + v, 0) > FLECK) return found;
    }
    return null;
  }

  /** Measure all the paint joined to one speck. */
  flood(start, seen) {
    const { width, height, thick } = this;
    const queue = [start];
    seen[start] = 1;
    const visit = (i) => {
      if (!seen[i] && thick[i] > FILM) {
        seen[i] = 1;
        queue.push(i);
      }
    };
    for (let at = 0; at < queue.length; at++) {
      const i = queue[at],
        x = i % width;
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (i >= width) visit(i - width);
      if (i < width * (height - 1)) visit(i + width);
    }
    return this.measure(queue);
  }

  /** The same measurements for all the paint on the board, however it is spread, or null if there is none. */
  whole() {
    const specks = [];
    this.thick.forEach((h, i) => h > FILM && specks.push(i));
    return specks.length ? this.measure(specks) : null;
  }

  measure(specks) {
    const { width, paint, thick, used } = this;
    const amounts = new Array(COUNT).fill(0);
    let sx = 0,
      sy = 0;
    for (const i of specks) {
      const x = i % width;
      sx += x;
      sy += (i - x) / width;
      for (const k of used) amounts[k] += paint[i * COUNT + k];
    }
    // Mid-stroke, some of the pile is riding on the blade.
    this.stroke?.held.forEach((v, i) => (amounts[i % COUNT] += v));
    const total = amounts.reduce((s, v) => s + v, 0);
    let uneven = 0;
    for (const i of specks) for (const k of used) uneven += Math.abs(paint[i * COUNT + k] - (thick[i] * amounts[k]) / total);
    // The same sum for paints that haven't met at all.
    const apart = amounts.reduce((s, v) => s + 2 * v * (1 - v / total), 0);
    return {
      amounts: amounts.map((v) => v / this.load),
      uneven: apart > 0 ? uneven / apart : 0,
      x: sx / specks.length,
      y: sy / specks.length,
      radius: Math.sqrt(specks.length / Math.PI),
    };
  }

  /** A copy of the paint, trimmed to the area that has any. */
  save() {
    const { width, height, thick, paint } = this;
    const used = [...this.used];
    let x0 = width,
      y0 = height,
      x1 = 0,
      y1 = 0;
    for (let i = 0; i < thick.length; i++)
      if (thick[i] > 0) {
        const x = i % width,
          y = (i - x) / width;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x + 1);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y + 1);
      }
    const rows = [];
    for (let y = y0; y < y1; y++) {
      const row = new Float32Array((x1 - x0) * used.length);
      for (let x = x0, to = 0; x < x1; x++) for (const k of used) row[to++] = paint[(y * width + x) * COUNT + k];
      rows.push(row);
    }
    return { x: x0, y: y0, used, rows, dirt: this.dirt };
  }

  restore({ x, y, used, rows, dirt }) {
    this.clear();
    this.used = [...used];
    this.dirt = dirt;
    const { width, height } = this;
    rows.forEach((row, r) => {
      const ty = y + r;
      if (ty < 0 || ty >= height) return;
      for (let c = 0; c < row.length / used.length; c++) {
        const tx = x + c;
        if (tx < 0 || tx >= width) continue;
        const i = ty * width + tx;
        let sum = 0;
        used.forEach((k, at) => (sum += this.paint[i * COUNT + k] = row[c * used.length + at]));
        this.thick[i] = sum;
      }
    });
  }

  clear() {
    this.used = this.used.filter((k) => this.residue[k] > 0);
    this.paint.fill(0);
    this.thick.fill(0);
    this.markDirty(0, 0, this.width, this.height);
  }

  /** Paint whatever changed since last time onto a 2D canvas the size of the board. */
  render(context) {
    if (!this.dirty) return;
    const { width, height, thick, paint, used } = this;
    // Light and shadow reach a little past the change.
    const x0 = Math.max(0, this.dirty[0] - 4),
      y0 = Math.max(0, this.dirty[1] - 4),
      x1 = Math.min(width, this.dirty[2] + 5),
      y1 = Math.min(height, this.dirty[3] + 5);
    this.dirty = null;
    if (x1 <= x0 || y1 <= y0) return;
    const image = context.createImageData(x1 - x0, y1 - y0);
    const rgb = [0, 0, 0];
    const level = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : Math.min(4, thick[y * width + x]));
    for (let y = y0, to = 0; y < y1; y++)
      for (let x = x0; x < x1; x++, to += 4) {
        const i = y * width + x;
        const h = thick[i];
        const shade = Math.min(0.34, Math.max(0, (level(x - 3, y - 3) + level(x - 1, y - 2)) / 2 - h) * 0.3);
        if (h < 0.016) {
          image.data[to + 3] = shade * 255; // only a shadow on the bare board
          continue;
        }
        mixInto(rgb, paint, i * COUNT, used);
        const slope = level(x + 1, y) - level(x - 1, y) + level(x, y + 1) - level(x, y - 1); // light from the top left
        const light = 1 + Math.max(-0.4, Math.min(0.25, slope * RELIEF * 0.35)) - shade * 0.5;
        const shine = 150 * smooth(0.22, 0.95, slope * RELIEF);
        const cover = smooth(0.015, 0.13, h);
        const alpha = cover + shade * (1 - cover);
        for (let c = 0; c < 3; c++) image.data[to + c] = ((rgb[c] * light + shine) * cover) / alpha;
        image.data[to + 3] = alpha * 255;
      }
    context.putImageData(image, x0, y0);
  }
}
