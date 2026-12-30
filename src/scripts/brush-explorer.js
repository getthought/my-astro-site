// Runs the brush explorer: picking a brush, painting with it, and letting it show its own strokes.
import { BRUSHES, SIZES } from './brushes.js';
import { MOVES, sample } from './brush-moves.js';
import { paintSheet } from './brush-sheet.js';
import { heldTool } from './held-tool.js';
import { PAINTS } from './paints.js';

const hexOf = Object.fromEntries(PAINTS);
const FAST = 1.6; // pixels per millisecond at which a pointed brush barely touches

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
    hover = null;

  const brush = () => BRUSHES[id];
  const radius = () => brush().half * SIZES[value('brush-size')];
  /** Flat brushes stay at the angle they are held at. The dagger is shaped by pressure, so it follows the stroke. */
  const turns = (which = id) => !!BRUSHES[which].flat && !BRUSHES[which].pointed;
  let degrees = 45; // of the brush's edge: 0 is level, 90 is upright
  const radians = () => (-degrees * Math.PI) / 180;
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
    if (hand || show) return;
    if (hover) drawTool({ ...hover, hex: value('brush-color') });
    else tool.hide();
  }

  function drawHand() {
    const { x, y, axis } = hand.stroke.at;
    drawTool({ x, y, hex: hand.hex, press: hand.p, axis: turns() ? null : axis, touch: hand.touch });
  }

  // ---- The angle of the brush ----
  const dial = $('[data-dial]'),
    angleInput = $('[data-angle]');
  function turnTo(d) {
    degrees = ((d % 180) + 180) % 180;
    const shown = Math.round(degrees) % 180;
    dial.style.setProperty('--turn', `${-degrees}deg`);
    angleInput.value = shown;
    $('[data-degrees]').textContent = `${shown}°`;
    if (hand) drawHand();
    else drawHover();
  }
  angleInput.addEventListener('input', () => {
    stopShow();
    turnTo(+angleInput.value);
  });
  let last = null; // where the dial is being dragged, in degrees
  const onDial = (e) => {
    const box = dial.getBoundingClientRect();
    return (-Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) * 180) / Math.PI;
  };
  dial.addEventListener('pointerdown', (e) => {
    dial.setPointerCapture(e.pointerId);
    stopShow();
    last = onDial(e);
  });
  dial.addEventListener('pointermove', (e) => {
    if (last === null) return;
    const now = onDial(e);
    turnTo(degrees + ((((now - last) % 360) + 540) % 360) - 180);
    last = now;
  });
  for (const type of ['pointerup', 'pointercancel']) dial.addEventListener(type, () => (last = null));
  // Three ways to turn a flat brush: hold it at the dial's angle, turn it while painting, or lean a pen.
  const coarse = matchMedia('(pointer: coarse)');
  let penSeen = false;
  const wayToTurn = () => (turns() ? value('brush-way') : 'hold');
  const hint = () =>
    ({
      hold: 'Set the dial, then paint. The brush keeps that angle.',
      turn: coarse.matches ? 'While you paint, slide a second finger around the first to turn the brush.' : 'While you paint, scroll or hold Q or E to turn the brush.',
      pen: 'Lean your pen to turn the brush.',
    })[wayToTurn()];
  /** The brush's edge sits square to the way the pen leans. Returns false if the pen is upright or doesn't say. */
  function lean(e) {
    let high = e.altitudeAngle,
      around = e.azimuthAngle;
    if (high === undefined || (high === Math.PI / 2 && (e.tiltX || e.tiltY))) {
      const tx = Math.tan((e.tiltX * Math.PI) / 180),
        ty = Math.tan((e.tiltY * Math.PI) / 180);
      high = Math.atan2(1, Math.hypot(tx, ty));
      around = Math.atan2(ty, tx);
    }
    if (!(high < 1.4)) return false; // nearly upright, where the direction jumps about
    const want = 90 - (around * 180) / Math.PI,
      off = ((((want - degrees) % 180) + 270) % 180) - 90;
    turnTo(degrees + off * 0.35);
    return true;
  }
  /** A pen on the sheet turns its own setting on, the first time. */
  function meetPen() {
    if (penSeen) return;
    penSeen = true;
    if (turns()) check('brush-way', 'pen');
  }
  // Over the sheet, the scroll wheel turns the brush.
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (wayToTurn() !== 'turn' || e.ctrlKey || !sheet) return;
      e.preventDefault();
      if (show) return;
      const by = e.deltaMode ? e.deltaY * 16 : e.deltaY;
      turnTo(degrees + Math.max(-15, Math.min(15, by * 0.2)));
    },
    { passive: false },
  );
  // So do Q and E, for as long as they are held down.
  let turning = 0;
  const way = { KeyQ: 1, KeyE: -1 };
  addEventListener('keydown', (e) => {
    if (!way[e.code] || e.repeat || e.metaKey || e.ctrlKey || e.altKey || wayToTurn() !== 'turn' || show || !(hand || hover)) return;
    const idle = !turning;
    turning = way[e.code];
    if (!idle) return;
    let before = performance.now();
    const step = (now) => {
      if (!turning) return;
      turnTo(degrees + turning * Math.max(0, now - before) * 0.13);
      before = now;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  addEventListener('keyup', (e) => {
    if (way[e.code] === turning) turning = 0;
  });
  addEventListener('blur', () => (turning = 0));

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
      if (axis) turnTo((-Math.atan2(axis[1], axis[0]) * 180) / Math.PI);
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
  function freshSheet() {
    stopShow();
    if (painted) sheet.remember();
    sheet.clear();
    painted = false;
    fresh.hidden = true;
    labels.hidden = true;
    undo.disabled = !sheet.canUndo;
  }
  function showMove(name, tip) {
    if (!sheet) return;
    freshSheet();
    const [w, h] = sheet.size,
      m = Math.min(w / 2.05, h / 1.22);
    play(MOVES[name](id), { at: (x, y) => [w / 2 + x * m, h / 2 + y * m], scale: Math.min(1.3, Math.max(0.42, m / 330)), done: () => !painted && tell(turns() ? `Your turn. ${hint()}` : 'Your turn. Drag to paint.') });
    $(`[data-note="${id}"] [data-move="${name}"]`)?.setAttribute('aria-pressed', 'true');
    tell(tip);
  }
  /** The same stroke from every brush, side by side. */
  function compare() {
    freshSheet();
    const [w, h] = sheet.size,
      all = Object.keys(BRUSHES),
      columns = w > 760 ? all.length : w > 460 ? 6 : 4,
      lines = Math.ceil(all.length / columns),
      cw = (w - 16) / columns,
      ch = (h - 56) / lines,
      scale = Math.min(1.1, (cw * (lines > 1 ? 0.29 : 0.36)) / BRUSHES.hake.half);
    const strokes = all.map((which, i) => ({ brush: which, color: BRUSHES[which].color, time: 1.7, size: which === 'rigger' ? Math.min(1.6, 0.9 / scale) : ['round', 'dagger', 'ink'].includes(which) ? (lines > 1 ? 0.8 : 1.25) : 1, path: sample(which), spot: i }));
    [...labels.children].forEach((label, i) => {
      label.style.cssText = `left:${8 + ((i % columns) + 0.5) * cw}px;top:${10 + ((i / columns) | 0) * ch}px;width:${cw}px`;
    });
    labels.hidden = false;
    tell('');
    play(strokes, {
      together: true,
      scale,
      at: (x, y, { spot }) => [8 + ((spot % columns) + 0.5 + x) * cw, ((spot / columns) | 0) * ch + 36 + y * (ch - 40)],
    });
  }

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
    dial.hidden = $('[data-ways]').hidden = !turns();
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
  rack.addEventListener('change', (e) => {
    pick(e.target.value);
    e.target.closest('label').scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    window.history.replaceState(window.history.state, '', `#brush=${id}`);
  });
  $('.controls').addEventListener('change', (e) => {
    if (e.target.name === 'brush-way') tell(hint());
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
  const spot = (e) => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, touch: e.pointerType !== 'mouse' };
  };
  /** A pen knows how hard it is pressed. For a mouse or finger the slider says, and a quick stroke of a pointed brush is lighter. */
  function pressure(e, speed) {
    const slider = $('[data-press]').value / 100;
    if (e.pointerType === 'pen' && e.pressure > 0) return Math.min(1, e.pressure * 1.5 * (0.4 + slider * 0.8));
    return brush().pointed ? slider * (1 - 0.55 * Math.min(1, speed / FAST)) : slider;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (hand && !second && e.pointerType === 'touch' && hand.touch && wayToTurn() === 'turn') {
      canvas.setPointerCapture(e.pointerId);
      second = { pointer: e.pointerId, ...spot(e) };
      return;
    }
    if (e.button || hand) return;
    const pen = e.pointerType === 'pen';
    if (pen) meetPen();
    // With a pen in use, a resting palm shouldn't paint.
    else if (e.pointerType === 'touch' && penSeen && wayToTurn() === 'pen') return;
    canvas.setPointerCapture(e.pointerId);
    stopShow();
    labels.hidden = true;
    tell('');
    sheet.remember();
    undo.disabled = false;
    painted = true;
    fresh.hidden = false;
    const at = spot(e),
      pointed = brush().pointed;
    const leans = pen && wayToTurn() === 'pen' && [1, 2, 3, 4, 5, 6].map(() => lean(e))[0]; // settled before it touches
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
      stroke: sheet.stroke({ id, hex: value('brush-color') || null, radius: radius(), hold: hold(), watery: value('brush-paint') === 'thin' }),
    };
    hand.stroke.to(at.x, at.y, hand.p);
    toolBox.classList.toggle('by-mouse', !at.touch);
    drawTool({ ...at, hex: hand.hex, press: hand.p });
  });
  /** Only the second finger's own movement turns the brush, so painting with the first doesn't. */
  function twist(e) {
    const { x, y } = spot(e),
      from = Math.atan2(second.y - hand.y, second.x - hand.x),
      to = Math.atan2(y - hand.y, x - hand.x);
    Object.assign(second, { x, y });
    turnTo(degrees - (Math.atan2(Math.sin(to - from), Math.cos(to - from)) * 180) / Math.PI);
  }
  canvas.addEventListener('pointermove', (e) => {
    if (hand && e.pointerId === second?.pointer) return twist(e);
    if (!hand) {
      if (e.pointerType === 'touch') return;
      if (e.pointerType === 'pen' && !show && wayToTurn() === 'pen') lean(e);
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
      if (hand.pen && wayToTurn() === 'pen' && lean(one)) hand.leans = true;
      if (!far) continue;
      hand.speed += (far / ms - hand.speed) * 0.25;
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
    labels.hidden = true;
    painted = true;
    undo.disabled = !sheet.canUndo;
    tell('');
  });
  fresh.addEventListener('click', () => {
    const keyboard = fresh.matches(':focus-visible');
    freshSheet();
    if (keyboard) $('[data-compare]').focus();
    tell('A clean sheet. Drag to paint.');
  });
  $('[data-compare]').addEventListener('click', () => {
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
    labels.hidden = true;
    undo.disabled = !sheet.canUndo;
  }).observe(canvas);
  pick(fromLink() ?? 'round');
  const chosen = $('input[name="brush"]:checked').closest('label');
  rack.scrollLeft = chosen.offsetLeft - (rack.clientWidth - chosen.offsetWidth) / 2;
  root.brushes = { showMove, compare, pick, sheet }; // for trying things from the console
}
