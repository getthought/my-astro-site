// Runs the brush explorer: picking a brush, painting with it, and letting it show its own strokes.
import { BRUSHES, SIZES } from './brushes.js';
import { brushAngle, wayHint } from './brush-angle.js';
import { MOVES, sample } from './brush-moves.js';
import { paintSheet } from './brush-sheet.js';
import { heldTool } from './held-tool.js';
import { paintSurface } from './paint-surface.js';
import { PAINTS } from './paints.js';

const hexOf = Object.fromEntries(PAINTS);
const FAST = 1.3; // pixels per millisecond at which a pointed brush barely touches

export function mountBrushes(root) {
  const $ = (s) => root.querySelector(s),
    $$ = (s) => [...root.querySelectorAll(s)];
  const canvas = $('[data-canvas]'),
    say = $('[data-say]'),
    labels = $('[data-labels]'),
    notes = $('[data-notes]'),
    rack = $('[data-rack]'),
    toolBox = $('[data-tool]'),
    undo = $('[data-undo]'),
    fresh = $('[data-clear]'); // on the sheet whenever there is paint to clear
  const sheet = paintSheet(canvas);
  if (!sheet) {
    say.textContent = "This browser can't run the paint. Try a recent version of Chrome, Safari, Firefox or Edge.";
    for (const el of $$('.controls input, .controls button, [data-move]')) el.disabled = true;
  }
  const tool = heldTool(toolBox);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const value = (name) => $(`input[name="${name}"]:checked`)?.value ?? '';
  const check = (name, v) => {
    const input = $$(`input[name="${name}"]`).find((one) => one.value === v);
    if (input) input.checked = true;
    return !!input;
  };
  let id = 'round',
    ownColor = false, // whether the visitor chose the color, so it stays when the brush changes
    painted = false, // whether the visitor has painted on this sheet
    hand = null, // the stroke in progress
    second = null, // a second finger, turning the brush
    show = null, // the strokes a brush is showing
    comparing = false, // whether every brush's stroke is on the sheet, ready to be picked
    hover = null;

  const brush = () => BRUSHES[id];
  const radius = () => brush().half * SIZES[value('brush-size')];
  /** Flat brushes stay at the angle they are held at. The dagger is shaped by pressure, so it follows the stroke. */
  const turns = (which = id) => !!BRUSHES[which].flat && !BRUSHES[which].pointed;
  const radians = () => (-angle.degrees * Math.PI) / 180;
  const hold = () => (turns() ? radians : 'broad');
  const tell = (words) => {
    say.textContent = words;
    say.classList.toggle('gone', !words);
  };

  // ---- The brush in the hand ----
  function drawTool({ x, y, which = id, hex, r = radius(), press = 1, axis, how = hold(), touch = false }) {
    const { tip, pointed, flat } = BRUSHES[which],
      p = pointed ? 0.25 + 0.75 * press : 1;
    const resting = !flat ? [1, 0] : typeof how === 'function' ? [Math.cos(how()), Math.sin(how())] : how === 'slant' ? [Math.SQRT1_2, -Math.SQRT1_2] : how === 'edge' ? [0, 1] : [1, 0];
    tool.show({ x, y, tip: { ...tip, wide: tip.wide * p, deep: tip.deep * p }, radius: r, color: hex || '#cbb48c', axis: axis ?? resting, touch });
  }
  function drawHover() {
    if (hand || show || comparing) return;
    if (hover) drawTool({ ...hover, hex: value('brush-color') });
    else tool.hide();
  }

  function drawHand() {
    if (hand.pen) return; // a pen is a brush already
    const { x, y, axis } = hand.stroke.at;
    drawTool({ x, y, hex: hand.hex, press: hand.p, axis: turns() ? null : axis, touch: hand.touch });
  }

  // ---- The angle of the brush ----
  const dial = $('[data-dial]');
  const wayToTurn = () => (turns() ? value('brush-way') : 'hold');
  const angle = brushAngle(dial, {
    changed: () => (hand ? drawHand() : drawHover()),
    grabbed: () => stopShow(),
    keys: () => wayToTurn() === 'turn' && !show && !!(hand || hover),
  });
  let penSeen = false;
  /** A pen on the sheet turns its own setting on, the first time. */
  function meetPen() {
    if (penSeen) return;
    penSeen = true;
    check('brush-way', 'pen');
  }
  // Over the sheet, the scroll wheel turns the brush.
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (wayToTurn() !== 'turn' || e.ctrlKey || !sheet) return;
      e.preventDefault();
      if (!show) angle.wheel(e);
    },
    { passive: false },
  );

  // ---- Drawing the sheet only when something changed ----
  let dirty = false;
  function changed() {
    if (dirty) return;
    dirty = true;
    requestAnimationFrame(() => {
      dirty = false;
      sheet.show();
    });
  }

  // ---- Strokes the brush makes by itself ----
  function stopShow() {
    if (!show) return;
    cancelAnimationFrame(show.frame);
    show = null;
    for (const b of $$('[data-move]')) b.setAttribute('aria-pressed', 'false');
    drawHover();
  }
  /** Play strokes one after another, or all at once. at: turns a stroke's own coordinates into places on the sheet. */
  function play(strokes, { at, scale, together = false, done }) {
    stopShow();
    let clock = 0;
    const list = strokes.map((s) => {
      const which = s.brush ?? id,
        own = value('brush-color') || hexOf[brush().color],
        hex = s.color === null ? null : s.color ? hexOf[s.color] : own;
      const start = together ? 0 : clock;
      clock = start + s.time;
      return { ...s, which, hex, start, r: BRUSHES[which].half * (s.size ?? 1) * scale, watery: s.watery ?? (which === id ? value('brush-paint') === 'thin' : !!BRUSHES[which].watery), t: 0, made: null };
    });
    // The visitor's turn starts with the brush the example ended on, so the same stroke works for them.
    const theirs = together ? null : list.findLast((s) => s.which === id && s.hex !== null);
    if (theirs) {
      const size = theirs.r / brush().half;
      check('brush-size', Object.keys(SIZES).reduce((a, b) => (Math.abs(SIZES[b] - size) < Math.abs(SIZES[a] - size) ? b : a)));
    }
    const mine = (show = { frame: 0 });
    fresh.hidden = false;
    const run = (s, now) => {
      if (now < s.start || s.t >= 1) return;
      s.made ??= sheet.stroke({ id: s.which, hex: s.hex, radius: s.r, hold: s.hold ?? 'broad', watery: s.watery, load: s.load, strength: s.strength });
      const until = Math.min(1, (now - s.start) / s.time);
      // Small steps, so the path and the pressure are the same however fast the screen is.
      const n = Math.max(1, Math.ceil((until - s.t) * Math.max(24, s.time * 90)));
      const from = s.t;
      for (let i = from ? 1 : 0; i <= n; i++) {
        const [x, y, p] = s.path(from + ((until - from) * i) / n),
          [px, py] = at(x, y, s);
        s.made.to(px, py, p);
        s.p = p;
        if (s.dab) {
          s.made.dab(p);
          break;
        }
      }
      s.t = until;
      if (until >= 1 && !s.dab) s.made.end(s.p);
    };
    const last = Math.max(...list.map((s) => s.start + s.time));
    const began = performance.now();
    const step = (time) => {
      if (show !== mine) return;
      const now = calm.matches ? last : Math.max(0, (time - began) / 1000);
      for (const s of list) run(s, now);
      sheet.show();
      const busy = list.findLast((s) => s.made && s.t < 1);
      const shown = busy ?? (now >= last ? theirs : null),
        axis = shown?.which === id && turns() && !together && shown.made.at.axis;
      if (axis) angle.turnTo((-Math.atan2(axis[1], axis[0]) * 180) / Math.PI);
      if (busy && !together) {
        const { x, y, axis } = busy.made.at;
        drawTool({ x, y, which: busy.which, hex: busy.hex, r: busy.r, press: busy.p, axis, how: busy.hold ?? 'broad' });
        toolBox.classList.remove('by-mouse');
      } else tool.hide();
      if (now >= last) {
        stopShow();
        done?.();
      } else mine.frame = requestAnimationFrame(step);
    };
    mine.frame = requestAnimationFrame(step);
  }
  function endCompare() {
    comparing = false;
    labels.hidden = true;
    root.classList.remove('comparing');
  }
  function freshSheet() {
    stopShow();
    endCompare();
    if (painted) sheet.remember();
    sheet.clear();
    painted = false;
    fresh.hidden = true;
    undo.disabled = !sheet.canUndo;
  }
  function showMove(name, tip) {
    if (!sheet) return;
    freshSheet();
    const [w, h] = sheet.size,
      m = Math.min(w / 2.05, h / 1.22);
    play(MOVES[name](id), { at: (x, y) => [w / 2 + x * m, h / 2 + y * m], scale: Math.min(1.3, Math.max(0.42, m / 330)), done: () => !painted && tell(yourTurn()) });
    $(`[data-note="${id}"] [data-move="${name}"]`)?.setAttribute('aria-pressed', 'true');
    tell(tip);
  }
  const yourTurn = () => `Your turn. ${turns() ? wayHint(wayToTurn()) : brush().pointed ? 'Slow presses harder, fast lifts.' : 'Drag to paint.'}`;
  /** The same stroke from every brush, side by side. Pressing one picks up the brush that made it. */
  function compare() {
    freshSheet();
    const [w, h] = sheet.size,
      all = Object.keys(BRUSHES),
      columns = w > 760 ? all.length : w > 460 ? 6 : 4,
      lines = Math.ceil(all.length / columns),
      cw = (w - 16) / columns,
      ch = (h - (w < 768 ? 64 : 56)) / lines, // clear of the button along the bottom
      name = 26, // the height kept for the brush's name
      scale = Math.min(1.1, (cw * (lines > 1 ? 0.29 : 0.36)) / BRUSHES.hake.half, ((ch - name) * 0.27) / BRUSHES.hake.half);
    const strokes = all.map((which, i) => ({ brush: which, color: BRUSHES[which].color, time: 1.7, size: which === 'rigger' ? Math.min(1.6, 0.9 / scale) : ['round', 'dagger', 'ink'].includes(which) ? (lines > 1 ? 0.8 : 1.25) : 1, path: sample(which), spot: i }));
    [...labels.children].forEach((label, i) => {
      label.style.cssText = `left:${8 + (i % columns) * cw}px;top:${6 + ((i / columns) | 0) * ch}px;width:${cw}px;height:${ch}px`;
    });
    labels.hidden = false;
    comparing = true;
    root.classList.add('comparing');
    tell(matchMedia('(hover: hover)').matches ? 'Click a stroke to pick up its brush.' : 'Tap a stroke to pick it up.');
    play(strokes, {
      together: true,
      scale,
      at: (x, y, { spot, r }) => {
        const room = Math.min(r * 0.8, (ch - name) * 0.24); // a wide brush needs space above and below its path
        return [8 + ((spot % columns) + 0.5 + x) * cw, 6 + ((spot / columns) | 0) * ch + name + room + y * (ch - name - 2 * room - 4)];
      },
    });
  }
  labels.addEventListener('click', (e) => {
    const next = e.target.closest('[data-pick]')?.dataset.pick;
    if (!next) return;
    const keyboard = e.target.matches(':focus-visible');
    freshSheet();
    pick(next, { demo: false });
    settle(true);
    if (keyboard) $('input[name="brush"]:checked').focus({ preventScroll: true });
    tell(`${$(`#brush-${id}`).textContent}. ${yourTurn()}`);
  });

  /** On a phone the sheet can be further up the page than the button that was pressed. */
  function showSheet() {
    if (canvas.getBoundingClientRect().top < 0) canvas.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
  }

  // ---- Picking up a brush ----
  function pick(next, { demo = true } = {}) {
    id = next;
    check('brush', id);
    const input = $('input[name="brush"]:checked');
    if (!ownColor) check('brush-color', input.dataset.color);
    // A brush whose own color isn't on the strip gets the nearest one there.
    if (!value('brush-color') && !ownColor) check('brush-color', hexOf['Ivory black']);
    check('brush-paint', brush().watery ? 'thin' : 'thick');
    dial.hidden = $('[data-ways]').disabled = !turns(); // the ways stay in place, so the row never jumps
    for (const note of $$('[data-note]')) note.hidden = note.dataset.note !== id;
    notes.scrollTop = 0;
    paintRack();
    drawHover();
    if (!sheet) return;
    const first = $(`[data-note="${id}"] [data-move]`);
    if (demo && !painted) showMove(first.dataset.move, first.dataset.tip);
    else tell(`${$(`#brush-${id}`).textContent}. Drag to paint, or watch a stroke.`);
  }
  /** The brush in use wears the color it is loaded with. */
  function paintRack() {
    for (const label of rack.querySelectorAll('label')) {
      const input = label.querySelector('input');
      label.style.setProperty('--paint', input.checked ? value('brush-color') || 'transparent' : input.dataset.color);
    }
  }
  /** Bring the brush in use to the middle of the shelf, with a hop if it was picked from somewhere else. */
  function settle(hop) {
    const label = $('input[name="brush"]:checked').closest('label');
    rack.scrollTo({ left: label.offsetLeft - (rack.clientWidth - label.offsetWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' });
    for (const one of rack.querySelectorAll('.hop')) one.classList.remove('hop');
    if (hop) label.classList.add('hop');
    window.history.replaceState(window.history.state, '', `#brush=${id}`);
  }
  rack.addEventListener('change', (e) => {
    pick(e.target.value);
    settle();
  });
  // On a phone the settings used less often are behind More.
  const more = $('[data-more]'),
    extra = $('[data-extra]');
  function showMore(open) {
    more.setAttribute('aria-expanded', String(open));
    extra.classList.toggle('open', open);
  }
  more.addEventListener('click', () => showMore(more.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('[data-extra], [data-more]')) showMore(false);
  });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !extra.classList.contains('open')) return;
    showMore(false);
    more.focus();
  });
  $('.controls').addEventListener('change', (e) => {
    if (e.target.name === 'brush-way') tell(wayHint(wayToTurn()));
    if (e.target.name === 'brush-color') {
      ownColor = true;
      paintRack();
      if (!e.target.value) tell(painted || sheet.canUndo ? 'A clean brush. Drag it through the paint to blend.' : 'A clean brush blends what is on the paper, so put some paint down first.');
    }
    drawHover();
  });
  notes.addEventListener('click', (e) => {
    const button = e.target.closest('[data-move]');
    if (!button) return;
    showMove(button.dataset.move, button.dataset.tip);
    showSheet();
  });
  function fromLink() {
    const asked = /^#brush=([a-z]+)$/.exec(location.hash)?.[1];
    return asked && Object.hasOwn(BRUSHES, asked) ? asked : null;
  }
  addEventListener('hashchange', () => {
    const asked = fromLink();
    if (!asked) return;
    pick(asked);
    root.scrollIntoView({ block: 'start' });
  });

  if (!sheet) return pick(fromLink() ?? 'round');

  // ---- Painting by hand ----
  paintSurface(canvas);
  const spot = (e) => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, touch: e.pointerType !== 'mouse' };
  };
  /** A pen knows how hard it is pressed. For a mouse or finger the slider says, and a pointed brush presses harder the slower it goes. */
  function pressure(e, speed) {
    const slider = $('[data-press]').value / 100;
    if (e.pointerType === 'pen' && e.pressure > 0) return Math.min(1, e.pressure * 1.5 * (0.4 + slider * 0.8));
    return brush().pointed ? Math.min(1, slider * (1.3 - 1.12 * Math.min(1, speed / FAST) ** 0.7)) : slider;
  }
  // W and S press harder and lighter, before a stroke or during it.
  const keyed = new Set(),
    slide = $('[data-press]');
  let pressing = 0;
  function pressKeys(time) {
    const way = (keyed.has('KeyW') ? 1 : 0) - (keyed.has('KeyS') ? 1 : 0);
    if (!keyed.size) return (pressing = 0);
    if (pressing) slide.value = +slide.value + (way * (time - pressing)) / 9;
    pressing = time;
    requestAnimationFrame(pressKeys);
  }
  slide.step = 'any';
  addEventListener('keydown', (e) => {
    if (!['KeyW', 'KeyS'].includes(e.code) || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !(hand || hover)) return;
    keyed.add(e.code);
    if (!pressing) requestAnimationFrame(pressKeys);
  });
  addEventListener('keyup', (e) => keyed.delete(e.code));
  addEventListener('blur', () => keyed.clear());

  canvas.addEventListener('pointerdown', (e) => {
    if (hand && !second && e.pointerType === 'touch' && hand.touch && wayToTurn() === 'turn') {
      canvas.setPointerCapture(e.pointerId);
      second = { pointer: e.pointerId, ...spot(e) };
      return;
    }
    if (e.button || hand) return;
    const pen = e.pointerType === 'pen';
    if (pen) meetPen();
    // With a pen in use, a resting palm shouldn't paint, unless the visitor chose to turn the brush by finger.
    else if (e.pointerType === 'touch' && penSeen && wayToTurn() !== 'turn') return;
    canvas.setPointerCapture(e.pointerId);
    stopShow();
    endCompare();
    tell('');
    sheet.remember();
    undo.disabled = false;
    painted = true;
    fresh.hidden = false;
    const at = spot(e),
      pointed = brush().pointed;
    const leans = pen && wayToTurn() === 'pen' && angle.lean(e, 1);
    hand = {
      pointer: e.pointerId,
      pen,
      leans,
      ...at,
      time: e.timeStamp,
      speed: 0,
      vx: 0,
      vy: 0,
      p: pressure(e, 0) * (pointed ? 0.25 : 1),
      hex: value('brush-color'),
      stroke: sheet.stroke({ id, hex: value('brush-color') || null, radius: radius(), hold: hold(), watery: value('brush-paint') === 'thin', centered: true, lag: pen ? 0 : 1 }), // a pen's own point shows where the paint should be
    };
    hand.stroke.to(at.x, at.y, hand.p);
    toolBox.classList.toggle('by-mouse', !at.touch);
    if (pen) tool.hide();
    else drawTool({ ...at, hex: hand.hex, press: hand.p });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (hand && e.pointerId === second?.pointer) {
      const to = spot(e);
      angle.twist(second, to, hand);
      Object.assign(second, to);
      return;
    }
    if (!hand) {
      if (e.pointerType === 'touch') return;
      if (e.pointerType === 'pen' && !show && wayToTurn() === 'pen') angle.lean(e);
      if (e.pointerType === 'pen') return;
      hover = spot(e);
      if (!show) toolBox.classList.add('by-mouse');
      drawHover();
      return;
    }
    if (e.pointerId !== hand.pointer) return;
    const events = e.getCoalescedEvents?.() ?? [];
    for (const one of events.length ? events : [e]) {
      const { x, y } = spot(one),
        ms = Math.max(1, one.timeStamp - hand.time),
        far = Math.hypot(x - hand.x, y - hand.y);
      if (hand.pen && wayToTurn() === 'pen' && angle.lean(one)) hand.leans = true;
      if (!far) continue;
      hand.speed = hand.speed ? hand.speed + (far / ms - hand.speed) * 0.25 : far / ms;
      hand.vx += ((x - hand.x) / ms - hand.vx) * 0.4;
      hand.vy += ((y - hand.y) / ms - hand.vy) * 0.4;
      // The press eases toward where it is going, so a line never jumps in width.
      hand.p += (pressure(one, hand.speed) - hand.p) * Math.min(1, far / 22);
      hand.stroke.to(x, y, hand.p);
      Object.assign(hand, { x, y, time: one.timeStamp });
    }
    if (e.pointerType === 'mouse') hover = spot(e);
    drawHand();
    changed();
  });
  const lift = (e) => {
    if (e.pointerId === second?.pointer) second = null;
    if (!hand || e.pointerId !== hand.pointer) return;
    const { stroke, p, x, y, vx, vy, speed } = hand;
    if (stroke.at.gone === 0) stroke.dab(pressure(e, 0) || p);
    else if (brush().pointed && speed > 0.08 && e.timeStamp - hand.time < 80) {
      // Pointed brushes come off the paper in a taper, carried on by the hand.
      const long = Math.min(34, 8 + speed * 22),
        fast = Math.hypot(vx, vy) || 1;
      for (let i = 1; i <= 10; i++) stroke.to(x + ((vx / fast) * long * i) / 10, y + ((vy / fast) * long * i) / 10, p * (1 - i / 10) ** 1.2);
      stroke.end(0.02);
    } else stroke.end(p);
    if (hand.pen && !hand.leans && wayToTurn() === 'pen') tell('This pen isn’t leaning, or doesn’t say so. The dial works too.');
    hand = null;
    second = null;
    changed();
    drawHover();
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    drawHover();
  });

  undo.addEventListener('click', () => {
    stopShow();
    sheet.undo();
    fresh.hidden = false;
    endCompare();
    painted = true;
    undo.disabled = !sheet.canUndo;
    tell('');
  });
  fresh.addEventListener('click', () => {
    const keyboard = fresh.matches(':focus-visible');
    freshSheet();
    if (keyboard) $$('[data-compare]').find((b) => b.offsetWidth)?.focus();
    tell('A clean sheet. Drag to paint.');
  });
  for (const button of $$('[data-compare]'))
    button.addEventListener('click', () => {
      compare();
      showSheet();
    });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    tell('The paint stopped. Reload the page to start again.');
  });

  sheet.resize();
  new ResizeObserver(() => {
    sheet.resize();
    if (comparing) {
      endCompare();
      tell('');
    }
    undo.disabled = !sheet.canUndo;
  }).observe(canvas);
  pick(fromLink() ?? 'round');
  const chosen = $('input[name="brush"]:checked').closest('label');
  rack.scrollLeft = chosen.offsetLeft - (rack.clientWidth - chosen.offsetWidth) / 2;
  root.brushes = { showMove, compare, pick, sheet }; // for trying things from the console
}
