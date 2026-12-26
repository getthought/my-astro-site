// The paint mixer: load a palette knife, put the paint down, and drag to mix.
// paint-board.js moves the paint and pigment.js works out its color and recipe.
import { Board } from './paint-board.js';
import { TUBES, describe, fromCode, mixHex, toCode, toParts } from './pigment.js';

// ---- Things worth tuning -------------------------------------------------
const MOST_LOADS = 8; // parts the knife can carry
const MIXED = 0.16; // how even a pile must be to count as mixed; 0 is perfectly even
const SPECK = 1.25; // finest speck of paint, CSS px
const MAX_SPECKS = 260000; // keeps phones smooth
const UNDO = 8;
const STORE = 'getthought-mixes';
// ---------------------------------------------------------------------------

const only = (k, n) => TUBES.map((_, i) => (i === k ? n : 0));
const PRESS = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** A single dab of paint drawn on its own small canvas. */
function dab(canvas, amounts, width, height, seed) {
  const cell = 0.75;
  const board = new Board(Math.round(width / cell), Math.round(height / cell), cell);
  canvas.width = board.width;
  canvas.height = board.height;
  board.drop(board.width / 2, board.height / 2, amounts, seed);
  board.render(canvas.getContext('2d'));
}

export function mountMixer(root) {
  const $ = (s) => root.querySelector(s);
  const table = $('[data-table]'),
    canvas = $('[data-board]'),
    tubes = [...root.querySelectorAll('[data-tube]')],
    knife = $('[data-knife]'),
    blob = $('[data-blob]'),
    label = $('[data-label]'),
    swatch = $('[data-swatch]'),
    dots = $('[data-dots]'),
    say = $('[data-say]'),
    saveButton = $('[data-save]'),
    undoButton = $('[data-undo]'),
    wipeButton = $('[data-wipe]'),
    recipes = $('[data-recipes]'),
    list = $('[data-list]'),
    card = $('[data-card]'),
    status = $('[data-status]');
  const context = canvas.getContext('2d');

  let board = null;
  let color = -1, // index of the paint on the knife
    loads = 0;
  let pile = null; // what the readout is showing: { parts, mixed }
  let last = null; // where the board was last touched
  let drag = null;
  let stirring = 0;
  let history = [];
  let saved = [];

  tubes.forEach((tube, k) => dab(tube.querySelector('canvas'), only(k, 1.1), 76, 60, k * 1.7 + 0.4));

  // ---- Drawing -------------------------------------------------------------
  let queued = false;
  function redraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      board.render(context);
    });
  }

  function fit() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const cell = board?.cell ?? Math.max(SPECK, Math.sqrt((clientWidth * clientHeight) / MAX_SPECKS));
    const width = Math.round(clientWidth / cell),
      height = Math.round(clientHeight / cell);
    if (board?.width === width && board.height === height) return;
    const old = board;
    // Bigger boards get bigger dabs and a bigger knife.
    const scale = old?.scale ?? Math.min(1.5, Math.max(0.9, Math.min(clientWidth, clientHeight * 1.2) / 420));
    knife.style.scale = Math.sqrt(scale);
    board = new Board(width, height, cell, scale);
    canvas.width = width;
    canvas.height = height;
    if (old) {
      // Keep the paint in the middle. Saved steps move with it so undo still lines up.
      const dx = Math.round((width - old.width) / 2),
        dy = Math.round((height - old.height) / 2);
      const nudge = (spot) => spot && [spot[0] + dx, spot[1] + dy];
      const shift = (state) => ({ ...state, x: state.x + dx, y: state.y + dy, last: nudge(state.last) });
      board.restore(shift(old.save()));
      history = history.map(shift);
      last = nudge(last);
      drag = null;
    }
    board.render(context);
  }
  fit();
  new ResizeObserver(fit).observe(canvas);

  // ---- The knife -----------------------------------------------------------
  function moveKnife(x, y, glide) {
    const box = table.getBoundingClientRect();
    knife.classList.toggle('glide', glide);
    knife.style.translate = `${x - box.left}px ${y - box.top}px`;
    // Keep the label on the table: beside the handle near the top, and nudged in from the sides.
    knife.classList.toggle('high', y - box.top < 90);
    const room = 100;
    label.style.left = `${Math.max(room - (x - box.left), Math.min(box.right - x - room, 18))}px`;
  }
  const middle = (el, ax = 0.5, ay = 0.5) => {
    const box = el.getBoundingClientRect();
    return [box.left + box.width * ax, box.top + box.height * ay];
  };
  moveKnife(...middle(canvas, 0.58, 0.4), false);

  function showLoad() {
    label.hidden = !loads;
    blob.hidden = !loads;
    if (loads) {
      dab(blob, only(color, loads * 0.35), 96, 96, 2);
      label.textContent = describe(only(color, loads)) + (loads === MOST_LOADS ? ', full' : '');
    }
    tubes.forEach((tube, k) => tube.classList.toggle('on', loads > 0 && k === color));
    refresh();
  }

  function take(k) {
    // Picking up a different paint wipes the knife first.
    loads = k === color ? Math.min(MOST_LOADS, loads + 1) : 1;
    color = k;
    showLoad();
  }

  const snapshot = () => ({ ...board.save(), last });

  function remember(state = snapshot()) {
    history.push(state);
    if (history.length > UNDO) history.shift();
  }

  function putDown(x, y) {
    board.drop(x, y, only(color, loads));
    loads = 0;
    color = -1;
    last = [x, y];
    showLoad();
    measure();
    redraw();
  }

  // ---- What the board says -------------------------------------------------
  function measure(spot = last) {
    // If the knife ended up somewhere bare, stay with the pile it came from.
    let found = spot && board.pileAt(...spot);
    if (found) last = spot;
    else found = last && board.pileAt(...last);
    if (found) {
      const parts = toParts(found.amounts);
      const kinds = parts.filter(Boolean).length;
      // One paint alone has no ratio to simplify, so count its loads.
      const loads = parts.map((n, k) => (n ? Math.max(1, Math.round(found.amounts[k])) : 0));
      pile = { parts, loads, kinds, mixed: kinds > 1 && found.uneven < MIXED };
    } else if (!drag) pile = null;
    refresh();
  }

  function refresh() {
    let text;
    if (loads) text = pile ? 'Put it down on the paint to mix the two, or anywhere else to start a new pile.' : `${PRESS} the same paint for more, or ${PRESS.toLowerCase()} the board to put it down.`;
    else if (!pile) text = `${PRESS} a paint to load the knife. Each ${PRESS.toLowerCase()} is one part.`;
    else if (pile.kinds === 1) text = `${describe(pile.loads)}. Load another color and put it on top.`;
    else text = describe(pile.parts) + (pile.mixed ? '' : '. Drag through the paint to mix it.');
    if (say.textContent !== text) say.textContent = text;
    const key = pile ? toCode(pile.kinds > 1 ? pile.parts : pile.loads) : '';
    if (dots.dataset.key !== key) {
      dots.dataset.key = key;
      dots.replaceChildren(...(pile ? drawDots(pile.kinds > 1 ? pile.parts : pile.loads) : []));
    }
    swatch.classList.toggle('ready', !!pile?.mixed);
    swatch.style.background = pile?.mixed ? mixHex(pile.parts) : '';
    const kept = saved.includes(key);
    saveButton.disabled = !pile?.mixed || kept;
    saveButton.textContent = pile?.mixed && kept ? 'Saved' : 'Save recipe';
    undoButton.disabled = !history.length && !loads;
    wipeButton.disabled = !pile && !history.length;
  }

  /** One dot of paint for each part. */
  function drawDots(parts) {
    return parts.flatMap((n, k) =>
      Array.from({ length: n }, () => {
        const dot = document.createElement('i');
        dot.style.background = TUBES[k].hex;
        return dot;
      }),
    );
  }

  // ---- Mouse, pen and touch ------------------------------------------------
  const onBoard = (event) => {
    const box = canvas.getBoundingClientRect();
    return [(event.clientX - box.left) / board.cell, (event.clientY - box.top) / board.cell];
  };
  let fromTube = false,
    pressed = false;

  tubes.forEach((tube, k) => {
    tube.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      pressed = fromTube = true;
      // A finger would leave the knife covering the other paints, so rest it over the board.
      if (event.pointerType !== 'mouse') moveKnife(...middle(canvas, 0.4, 0.4), true);
      take(k);
    });
    // Keyboards and screen readers click without pressing.
    tube.addEventListener('click', () => {
      if (!pressed) {
        moveKnife(...middle(tube), true);
        take(k);
      }
      pressed = false;
    });
  });

  table.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' || fromTube) moveKnife(event.clientX, event.clientY, false);
  });

  // Dragging straight from a paint to the board works too.
  addEventListener('pointerup', (event) => {
    if (!fromTube) return;
    fromTube = false;
    const [x, y] = onBoard(event);
    if (!loads || x < 0 || y < 0 || x >= board.width || y >= board.height) return;
    pressed = false;
    remember();
    putDown(x, y);
  });
  addEventListener('pointercancel', () => {
    fromTube = pressed = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button || drag || stirring) return;
    canvas.setPointerCapture(event.pointerId);
    moveKnife(event.clientX, event.clientY, false);
    const [x, y] = onBoard(event);
    drag = { id: event.pointerId, before: loads ? null : snapshot(), measured: 0 };
    if (loads) {
      remember();
      putDown(x, y);
    }
    board.startStroke(x, y);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const path = event.getCoalescedEvents?.() ?? [];
    for (const point of path.length ? path : [event]) board.strokeTo(...onBoard(point));
    if (event.pointerType !== 'mouse') moveKnife(event.clientX, event.clientY, false);
    if (drag.before?.rows.length) {
      remember(drag.before);
      drag.before = null;
    }
    if (event.timeStamp - drag.measured > 200) {
      drag.measured = event.timeStamp;
      measure(onBoard(event));
    }
    redraw();
  });
  const lift = (event) => {
    if (drag?.id !== event.pointerId) return;
    board.endStroke();
    drag = null;
    measure(event.type === 'pointerup' ? onBoard(event) : last);
    redraw();
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  // ---- Keyboard ------------------------------------------------------------
  canvas.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (event.repeat || drag || stirring) return;
    if (loads) {
      const spot = last ?? [board.width / 2, board.height / 2];
      moveKnife(...middle(canvas, spot[0] / board.width, spot[1] / board.height), true);
      remember();
      putDown(...spot);
    } else if (pile) stir();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !loads) return;
    loads = 0;
    color = -1;
    showLoad();
  });

  /** Mix the last pile without a pointer. */
  function stir() {
    remember();
    const { x: cx, y: cy, radius } = board.pileAt(...last);
    const turns = 5 + Math.round((radius * board.cell) / 25);
    const pace = 0.06 / turns;
    // Spiral out to the edge of the pile and back in, twice.
    const path = (t) => {
      const a = t * turns * 2 * Math.PI,
        r = radius * (0.15 + 0.75 * Math.abs(Math.sin(t * Math.PI * 2)));
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    board.startStroke(...path(0));
    let t = 0;
    const step = () => {
      const until = calm.matches ? 1 : Math.min(1, t + pace);
      while (t < until) {
        t = Math.min(until, t + pace / 5);
        board.strokeTo(...path(t));
      }
      const [x, y] = path(t);
      moveKnife(...middle(canvas, x / board.width, y / board.height), false);
      if (t >= 1) {
        stirring = 0;
        board.endStroke();
        measure();
      } else stirring = requestAnimationFrame(step);
      board.render(context);
    };
    stirring = requestAnimationFrame(step);
  }

  // ---- Undo and wipe -------------------------------------------------------
  undoButton.addEventListener('click', () => {
    if (stirring) return;
    if (loads) {
      if (!--loads) color = -1;
      showLoad();
      return;
    }
    const state = history.pop();
    if (!state) return;
    board.restore(state);
    last = state.last;
    measure();
    redraw();
  });
  wipeButton.addEventListener('click', () => {
    if (stirring) return;
    if (pile) remember();
    board.clear();
    pile = last = null;
    refresh();
    redraw();
  });

  // ---- Recipes -------------------------------------------------------------
  const keep = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify(saved));
    } catch {
      // Private browsing can refuse. The list still works until the page closes.
    }
  };

  /** Lay a recipe's paints down side by side, ready to mix. */
  function lay(parts) {
    if (stirring) return;
    if (pile) remember();
    board.clear();
    loads = 0;
    color = -1;
    const order = parts.map((n, k) => [n, k]).filter(([n]) => n).sort((a, b) => b[0] - a[0]);
    const cx = board.width / 2,
      cy = board.height / 2;
    order.forEach(([n, k], i) => {
      const around = ((i - 1) / Math.max(1, order.length - 1)) * 2 * Math.PI;
      const away = i ? (28 * board.scale * order[0][0] ** 0.42) / board.cell : 0;
      board.drop(cx + away * Math.cos(around), cy + away * Math.sin(around), only(k, n), k);
    });
    last = [cx, cy];
    showLoad();
    measure();
    redraw();
  }

  async function share(parts) {
    const url = `${location.origin}${location.pathname}#mix=${toCode(parts)}`;
    const text = describe(parts);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'A paint recipe', text, url });
      } catch {
        // Closing the share menu lands here too.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = 'Link copied.';
    } catch {
      status.textContent = url;
    }
  }

  function drawList() {
    recipes.hidden = !saved.length;
    list.replaceChildren(
      ...saved.map((code) => {
        const parts = fromCode(code);
        const item = card.content.cloneNode(true).firstElementChild;
        const name = describe(parts);
        item.querySelector('[data-color]').style.background = mixHex(parts);
        item.querySelector('[data-name]').textContent = name;
        item.querySelector('[data-parts]').replaceChildren(...drawDots(parts));
        const on = (selector, does) => {
          const button = item.querySelector(selector);
          button.setAttribute('aria-label', `${button.textContent}: ${name}`);
          button.addEventListener('click', does);
        };
        on('[data-again]', () => {
          lay(parts);
          table.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
          canvas.focus({ preventScroll: true });
        });
        on('[data-share]', () => share(parts));
        on('[data-remove]', () => {
          saved = saved.filter((other) => other !== code);
          keep();
          drawList();
          refresh();
          (list.querySelector('button') ?? canvas).focus({ preventScroll: true });
        });
        return item;
      }),
    );
  }

  saveButton.addEventListener('click', () => {
    if (!pile?.mixed) return;
    saved = [toCode(pile.parts), ...saved];
    keep();
    drawList();
    refresh();
    status.textContent = 'Recipe saved below, in this browser.';
  });

  try {
    const stored = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    // Skip anything that no longer matches the starter set.
    if (Array.isArray(stored)) saved = stored.filter((code) => fromCode(code));
  } catch {
    saved = [];
  }
  drawList();

  const openLink = () => {
    const shared = /^#mix=(.+)$/.exec(location.hash);
    const parts = shared && fromCode(shared[1].replace(/%2c/gi, ',')); // some apps encode the commas
    if (parts) lay(parts);
  };
  refresh();
  openLink();
  addEventListener('hashchange', openLink);
}
