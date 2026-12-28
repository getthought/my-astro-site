// Holding the brush by its handle: the pointer is on the handle and the paint lands at the tip,
// up and to the side, where a hand doesn't cover it.
import { cuffEnd } from './held-tool.js';

const LEAN = (52 * Math.PI) / 180; // how steeply the handle comes down to the hand
const CLEAR = 100; // CSS px from the tip to the hand at the least, so a fingertip doesn't cover the paint
const EASE = 2; // how early the tip starts closing in on the hand near an edge, in lengths of the gap
const MARGIN = 14; // a finger can't press the last few pixels of a screen

const KEY = 'wet-paint-hold';
/** 0: by the tip. 1: by the handle, in the right hand. -1: in the left. */
export function readHold() {
  try {
    return Math.sign(+localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}
export function keepHold(side) {
  try {
    localStorage.setItem(KEY, side);
  } catch {
    // It still holds for this visit.
  }
}

/** How far up the handle the hand goes. */
export const gripAt = (tip, radius) => Math.max(CLEAR, cuffEnd(tip, radius) + 24);

/**
 * Where the tip is for a hand at x, y. The gap is the same everywhere except near the edges the hand
 * would run into first. There it closes smoothly, so the tip still reaches the edges and the corner.
 */
export function tipFrom(x, y, { side, grip, width, bottom }) {
  const across = Math.cos(LEAN) * grip,
    down = Math.sin(LEAN) * grip;
  const room = (left, gap) => gap * Math.min(1, Math.max(0, (left - MARGIN) / (gap * EASE)));
  const dx = side * room(side > 0 ? width - x : x, across),
    dy = room(bottom - y, down);
  return {
    x: x - dx,
    y: y - dy,
    lean: (Math.atan2(dy + 1, dx + side) * 180) / Math.PI,
  };
}
