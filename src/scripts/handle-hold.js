// Holding the brush by its handle: the pointer is on the handle and the paint lands at the tip,
// up and to the side, where a hand doesn't cover it.
import { cuffEnd, handleLength } from './held-tool.js';

const LEAN = (52 * Math.PI) / 180; // how steeply the handle comes down to the hand
const CLEAR = 120; // CSS px from the tip to the hand at the least, so a fingertip doesn't cover the paint
const EASE = 1.5; // how early the brush starts to swing round near an edge, in lengths of the gap
const MARGIN = 14; // a finger can't press the last few pixels of a screen

/** A touch this close to the band takes hold of the brush without moving it. */
export const NEAR = 12;

// Every visit starts out holding the tip. Only a trip to the paint mixer and back keeps the hold.
const KEY = 'wet-paint-hold';
/** 0: by the tip. 1: by the handle, in the right hand. -1: in the left. */
export function holdFromBefore() {
  try {
    const side = Math.sign(+sessionStorage.getItem(KEY)) || 0;
    sessionStorage.removeItem(KEY);
    return side;
  } catch {
    return 0;
  }
}
export function keepHold(side) {
  try {
    sessionStorage.setItem(KEY, side);
  } catch {
    // Then the brush is held by the tip again on the way back.
  }
}

/** How far from the tip the hand goes: a little short of halfway along the handle. */
export const gripAt = (tip, radius) => Math.max(CLEAR, cuffEnd(tip, radius) + handleLength(tip, radius, true) * 0.42);

/** How far the hand is from the tip along one axis, with this much room left before the edge. */
const gapAt = (room, full) => full * Math.min(1, Math.max(0, (room - MARGIN) / (full * EASE)));

/**
 * Where the tip is for a hand at x, y. The gap is the same everywhere except near the edges the hand
 * would run into first. There the brush swings round until it lies along the edge, so the tip still gets there.
 * reach is how far up the brush the hand is.
 */
export function tipFrom(x, y, { side, grip, width, bottom }) {
  const dx = side * gapAt(side > 0 ? width - x : x, Math.cos(LEAN) * grip),
    dy = gapAt(bottom - y, Math.sin(LEAN) * grip);
  return { x: x - dx, y: y - dy, lean: (Math.atan2(dy + 1, dx + side) * 180) / Math.PI, reach: Math.hypot(dx, dy) };
}

/** The other way round: where the hand goes to have the tip at x, y. Taking hold there leaves the brush where it is. */
export function handFor(x, y, held) {
  // The tip moves steadily with the hand on each axis, so close in on the answer by halves.
  const find = (want, from, tipAt) => {
    let [low, high] = [from - held.grip, from + held.grip];
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (tipAt(middle) < want) low = middle;
      else high = middle;
    }
    return high;
  };
  return {
    x: find(x, x, (at) => tipFrom(at, 0, held).x),
    y: find(y, y, (at) => tipFrom(0, at, held).y),
  };
}
