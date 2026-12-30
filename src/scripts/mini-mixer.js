// The small paint mixer that slides up from the wet paint toy's paint box. The paint box holds the paints:
// each press puts one part on the board, and dragging mixes it. It is one pile at a time, so the recipe is
// simply what went on. The full mixer is paint-mixer.js, and both use the same paint and pigment code.
import { Board, stirring } from './paint-board.js';
import { lightBoard } from './board-view.js';
import { paintSurface } from './paint-surface.js';
import { TUBES, describe, fromCode, inWords, mixHex, toCode } from './pigment.js';

// ---- Things worth tuning -------------------------------------------------
const MOST = 16; // parts the board has room for
const MIXED = 0.1; // how even the paint must be to count as mixed, as in the full mixer
const CELL = 1.25; // size of a speck of paint, CSS px
const SCALE = 0.8; // dabs and blade, next to the full mixer's
const APART = 30; // how far from the middle each new color lands, CSS px
const AROUND = [180, 0, 90, 270, 45, 225, 135, 315]; // which way each new color lands, in degrees
const UNDO = 12;
const FINEST = 99; // the most parts a recipe is written in
// ---------------------------------------------------------------------------

const sum = (list) => list.reduce((total, v) => total + v, 0);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const PRESS = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** What makes up a color from the paint box, as parts of each tube, or null for one without a recipe. */
const partsOf = ({ tube, code }) => (code ? fromCode(code) : tube ? TUBES.map(({ name }) => +(name === tube)) : null);

/** What to call a color from the paint box: a tube, a painter's mix, or one the visitor made. */
const calledOf = ({ tube, short }) => (tube ? inWords(tube) : short ? short[0].toLowerCase() + short.slice(1) : 'your own mix');

/** What the visitor put on, press by press: "2 parts leaves, 1 part zinc white". A mix goes by its own name, not its recipe. */
function pressed(added) {
  const by = new Map();
  for (const { called, count } of added) by.set(called, (by.get(called) ?? 0) + count);
  return [...by].map(([called, n]) => `${n} ${n === 1 ? 'part' : 'parts'} ${called}`).join(', ');
}

/** The recipe for everything on the board. A saved mix counts as one part, split the way it was mixed. */
function recipeOf(added) {
  const whole = added.reduce((all, { parts }) => (all * sum(parts)) / gcd(all, sum(parts)), 1);
  const total = TUBES.map((_, k) => sum(added.map(({ parts, count }) => (count * parts[k] * whole) / sum(parts))));
  const by = total.reduce(gcd) || 1,
    exact = total.map((n) => n / by),
    all = sum(exact);
  return all <= FINEST ? exact : exact.map((n) => (n ? Math.max(1, Math.round((n / all) * FINEST)) : 0));
}

/**
 * use({ code, hex, name }) is called with a finished mix. changed(count) is called when the paint on the board changes,
 * where count tells how many parts of a color are on it.
 */
export function mountMiniMixer({ panel, use, changed }) {
  const $ = (s) => panel.querySelector(s);
  const canvas = $('[data-mini-board]'),
    knife = $('[data-knife]'),
    smear = $('[data-smear]'),
    swatch = $('[data-mini-swatch]'),
    words = $('[data-mini-say]'),
    undoButton = $('[data-mini-undo]'),
    wipeButton = $('[data-mini-wipe]'),
    useButton = $('[data-mini-use]');
  const light = lightBoard(canvas);
  paintSurface(canvas);
  const plain = light ? null : canvas.getContext('2d');

  let board = null,
    added = [], // what went on, as { key, called, parts, count }, in the order the colors first came
    stirred = false, // whether the knife has been through it
    mixed = false,
    drag = null,
    turning = 0, // the animation frame while it stirs by itself
    history = [];

  const keyOf = ({ tube, code }) => code ?? tube;
  const count = (color) => added.find(({ key }) => key === keyOf(color))?.count ?? 0;
  const parts = () => sum(added.map((one) => one.count));

  let queued = false;
  function redraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (light) light(board);
      else board.render(plain);
    });
  }

  function fit() {
    const width = Math.round(canvas.clientWidth / CELL),
      height = Math.round(canvas.clientHeight / CELL);
    if (!width || !height) return;
    if (board?.width !== width || board.height !== height) {
      const old = board;
      if (old?.stroke) old.endStroke(); // or what is on the blade would be lost
      cancelAnimationFrame(turning);
      turning = 0;
      drag = null;
      board = new Board(width, height, CELL, SCALE);
      if (plain) {
        canvas.width = width;
        canvas.height = height;
      }
      if (old) {
        // Keep the paint in the middle. Saved steps move with it so undo still lines up.
        const dx = Math.round((width - old.width) / 2),
          dy = Math.round((height - old.height) / 2);
        const shift = (paint) => ({ ...paint, x: paint.x + dx, y: paint.y + dy });
        board.restore(shift(old.save()));
        history = history.map((step) => ({ ...step, paint: shift(step.paint) }));
        refresh();
      }
      rest();
    }
    redraw();
  }

  // ---- The knife -----------------------------------------------------------
  function moveKnife(x, y) {
    knife.style.translate = `${x}px ${y}px`;
  }
  /** Lay it to one side, off the paint. */
  const rest = () => moveKnife(board.width * CELL - 74, board.height * CELL * 0.32);

  // ---- What the board says -------------------------------------------------
  function refresh() {
    const measured = drag ? null : board.whole();
    if (!drag) mixed = !!measured && added.length > 1 && measured.uneven < MIXED;
    const recipe = recipeOf(added),
      name = pressed(added);
    let text;
    if (!added.length) text = `${PRESS} the paints below. Each ${PRESS.toLowerCase()} adds one part.`;
    else if (added.length === 1) text = `${name}. Add another color.`;
    else text = mixed ? name : `${name}. Drag to mix.`;
    text = text.replace(/(\d) part/g, '$1\u00a0part');
    if (words.textContent !== text) words.textContent = text;
    swatch.classList.toggle('ready', mixed);
    swatch.style.background = mixed ? mixHex(recipe) : '';
    useButton.disabled = !mixed;
    undoButton.disabled = !history.length;
    wipeButton.disabled = !added.length;
    smear.style.fill = sum(board.dirt) > 0.005 ? mixHex(board.dirt) : 'none';
  }

  const snapshot = () => ({ paint: board.save(), added: added.map((one) => ({ ...one })), stirred });
  function remember(step = snapshot()) {
    history.push(step);
    if (history.length > UNDO) history.shift();
  }

  /** Put one part of a color on the board. Returns a few words when it can't. */
  function add(color) {
    if (!board || drag || turning) return;
    const made = partsOf(color);
    if (!made) return 'Photo colors have no recipe, so they can’t go in a mix.';
    if (parts() >= MOST) return `${MOST} parts is all the board holds. Wipe it to start again.`;
    remember();
    const key = keyOf(color);
    let one = added.find((old) => old.key === key);
    if (!one) added.push((one = { key, called: calledOf(color), parts: made, count: 0 }));
    one.count++;
    // New colors go side by side, touching. Once it has been mixed, more goes on top.
    const pile = stirred && board.whole(),
      place = added.indexOf(one),
      turn = (AROUND[place % AROUND.length] * Math.PI) / 180,
      away = (place < 2 ? 0.75 : 1) * (APART / CELL);
    const x = pile ? pile.x : board.width / 2 + away * Math.cos(turn),
      y = pile ? pile.y : board.height / 2 + away * Math.sin(turn);
    const whole = sum(made);
    board.drop(x, y, made.map((n) => n / whole), place * 1.7 + 0.4);
    done();
  }

  function done() {
    refresh();
    redraw();
    changed(count);
  }

  function undo() {
    if (drag || turning) return;
    const step = history.pop();
    if (!step) return;
    board.restore(step.paint);
    ({ added, stirred } = step);
    done();
  }

  /** Take everything off. forget also clears the steps to undo. */
  function wipe(forget) {
    cancelAnimationFrame(turning);
    turning = 0;
    drag = board.stroke = null;
    if (forget) history = [];
    else if (added.length) remember();
    board.dirt = board.dirt.map(() => 0); // a clean knife too, so the next mix is only what goes on
    board.clear();
    added = [];
    stirred = false;
    rest();
    done();
  }

  undoButton.addEventListener('click', undo);
  wipeButton.addEventListener('click', () => {
    wipe();
    canvas.focus({ preventScroll: true }); // the button has just switched off
  });
  useButton.addEventListener('click', () => {
    const recipe = recipeOf(added);
    use({ code: toCode(recipe), hex: mixHex(recipe), name: describe(recipe) });
  });

  // ---- Mixing --------------------------------------------------------------
  const at = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const specks = (event) => at(event).map((v) => v / CELL);
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button || drag || turning || !board) return;
    canvas.setPointerCapture(event.pointerId);
    moveKnife(...at(event));
    drag = { id: event.pointerId, before: added.length ? snapshot() : null, measured: 0 };
    board.startStroke(...specks(event));
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag ? drag.id === event.pointerId : event.pointerType === 'mouse') moveKnife(...at(event));
    if (drag?.id !== event.pointerId) return;
    const path = event.getCoalescedEvents?.() ?? [];
    for (const point of path.length ? path : [event]) board.strokeTo(...specks(point));
    if (drag.before) {
      remember(drag.before);
      drag.before = null;
      stirred = true;
    }
    if (event.timeStamp - drag.measured > 200) {
      drag.measured = event.timeStamp;
      mixed = added.length > 1 && (board.whole()?.uneven ?? 1) < MIXED;
      refresh();
    }
    redraw();
  });
  for (const type of ['pointerup', 'pointercancel'])
    canvas.addEventListener(type, (event) => {
      if (drag?.id !== event.pointerId) return;
      board.endStroke();
      drag = null;
      if (event.pointerType !== 'mouse') rest();
      refresh();
      redraw();
    });
  canvas.addEventListener('pointerleave', () => !drag && !turning && board && rest());

  // Enter mixes without a pointer.
  canvas.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (event.repeat || drag || turning || added.length < 2) return;
    remember();
    stirred = true;
    const { path, pace } = stirring(board.whole(), CELL),
      rounds = 2; // the colors start side by side, and once over leaves streaks
    board.startStroke(...path(0));
    let t = 0;
    const step = () => {
      const until = calm.matches ? rounds : Math.min(rounds, t + pace);
      while (t < until) {
        t = Math.min(until, t + pace / 5);
        board.strokeTo(...path(t));
      }
      moveKnife(...path(t).map((v) => v * CELL));
      if (t >= rounds) {
        turning = 0;
        board.endStroke();
        rest();
        refresh();
      } else turning = requestAnimationFrame(step);
      redraw();
    };
    turning = requestAnimationFrame(step);
  });

  fit();
  new ResizeObserver(fit).observe(canvas);
  refresh();

  return { add, undo, wipe, count, code: () => (added.length ? toCode(recipeOf(added)) : '') };
}
