// The paint mixer: load a palette knife, put the paint down, and drag to mix.
// paint-board.js moves the paint and pigment.js works out its color and recipe.
import { Board, stirring as spiral } from './paint-board.js';
import { lightBoard } from './board-view.js';
import { mountGame } from './color-game.js';
import { mountPicker } from './color-match.js';
import { keptPainting } from './kept-painting.js';
import { onMixes, readMixes, writeMixes } from './mixes.js';
import { mountOwnPalette, readOwn, writeOwn } from './own-palette.js';
import { LESSON_PALETTES, PALETTES } from './paints.js';
import { paintSurface } from './paint-surface.js';
import { MATCH, TUBES, closest, compare, describe, filmRgb, fromCode, inWords, mixHex, nextPart, toCode, toParts, traces, tubeNamed } from './pigment.js';

// ---- Things worth tuning -------------------------------------------------
const MOST_LOADS = 8; // parts the knife can carry
const MIXED = 0.1; // how even a pile must be to count as mixed; 0 is perfectly even
const SPECK = 1.25; // finest speck of paint, CSS px
const MAX_SPECKS = 260000; // keeps phones smooth
const UNDO = 8;
const TINTS = [0, 1, 2, 4, 8, 16]; // parts of white to one part of the mix
const REACH = 0.07; // a target further than this from anything the palette can mix gets a warning
// ---------------------------------------------------------------------------

const only = (k, n) => TUBES.map((_, i) => (i === k ? n : 0));
const sum = (list) => list.reduce((total, v) => total + v, 0);
const PRESS = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const CELL = 0.75; // speck size for paint drawn off the board
const small = (width, height, scale) => new Board(Math.round(width / CELL), Math.round(height / CELL), CELL, scale);
function show(board, canvas) {
  canvas.width = board.width;
  canvas.height = board.height;
  board.render(canvas.getContext('2d'));
}

/** A single dab of paint drawn on its own small canvas. */
function dab(canvas, amounts, width, height, seed, scale = 1) {
  const board = small(width, height, scale);
  board.drop(board.width / 2, board.height / 2, amounts, seed);
  show(board, canvas);
}

/** Put paints down side by side, ready to mix: the first of [paint, loads] in the middle and the rest around it. */
function dropAll(board, x, y, list, extra) {
  list.forEach(([k, n], i) => {
    const around = ((i - 1) / Math.max(1, list.length - 1)) * 2 * Math.PI;
    const away = i ? (28 * board.scale * list[0][1] ** 0.42) / board.cell : 0;
    const amounts = only(k, n);
    board.drop(x + away * Math.cos(around), y + away * Math.sin(around), i || !extra ? amounts : amounts.map((v, j) => v + extra[j]), k);
  });
}

export function mountMixer(root) {
  const $ = (s) => root.querySelector(s);
  const table = $('[data-table]'),
    canvas = $('[data-board]'),
    shelf = $('[data-tubes]'),
    tubeCard = $('[data-tube-card]'),
    palettes = $('[data-palette]'),
    paletteNote = $('[data-palette-note]'),
    editButton = $('[data-own-edit]'),
    knife = $('[data-knife]'),
    blob = $('[data-blob]'),
    smear = $('[data-smear]'),
    label = $('[data-label]'),
    rag = $('[data-rag]'),
    stains = $('[data-stains]'),
    swatch = $('[data-swatch]'),
    dots = $('[data-dots]'),
    say = $('[data-say]'),
    matchButton = $('[data-match]'),
    matchPanel = $('[data-match-panel]'),
    scoreLine = $('[data-score-line]'),
    score = $('[data-score]'),
    meter = $('[data-meter]'),
    hintButton = $('[data-hint]'),
    stopButton = $('[data-stop]'),
    savedLine = $('[data-saved-line]'),
    tintButton = $('[data-tint]'),
    tintPanel = $('[data-tint-panel]'),
    tintList = $('[data-tint-list]'),
    film = $('[data-film]'),
    saveButton = $('[data-save]'),
    undoButton = $('[data-undo]'),
    wipeButton = $('[data-wipe]'),
    recipes = $('[data-recipes]'),
    list = $('[data-list]'),
    card = $('[data-card]'),
    status = $('[data-status]');
  const light = lightBoard(canvas);
  const plain = light ? null : canvas.getContext('2d');

  let board = null;
  let held = []; // the paints on the knife, as [index, loads], in the order they were picked up
  const loads = () => sum(held.map(([, n]) => n));
  const heldParts = () => TUBES.map((_, i) => held.find(([k]) => k === i)?.[1] ?? 0);
  let knifeAt = [0, 0];
  let palette, // the paints on offer, as { id, note, paints: indexes into TUBES }
    tubes = [];
  let game = null; // the color games, once they are set up
  let own = readOwn(); // the visitor's own palette, as { paints: names, chosen }
  let pile = null; // what the readout is showing
  let target = null; // the color to match, as [r, g, b]
  let hint = '';
  let justSaved = null; // the last mix saved, until the visitor moves on
  let last = null; // where the board was last touched
  let drag = null;
  let stirring = 0;
  let history = [];
  let saved = readMixes().filter(({ code }) => fromCode(code));
  // A lesson in /learn/ can put out a palette of its own, listed first in the menu.
  const lessonPalette = LESSON_PALETTES.find(({ id }) => id === root.dataset.lessonPalette) ?? null;

  // ---- Drawing -------------------------------------------------------------
  const draw = () => (light ? light(board) : board.render(plain));
  let queued = false;
  function redraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      draw();
    });
  }

  function fit() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const cell = board?.cell ?? Math.max(SPECK, Math.sqrt((clientWidth * clientHeight) / MAX_SPECKS));
    const width = Math.round(clientWidth / cell),
      height = Math.round(clientHeight / cell);
    if (board?.width === width && board.height === height) {
      draw(); // the screen may still have moved to another pixel density
      return;
    }
    const old = board;
    // Bigger boards get bigger dabs and a bigger knife.
    const scale = old?.scale ?? Math.min(1.5, Math.max(0.9, Math.min(clientWidth, clientHeight * 1.2) / 420));
    knife.style.scale = Math.sqrt(scale);
    board = new Board(width, height, cell, scale);
    if (plain) {
      canvas.width = width;
      canvas.height = height;
    }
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
    draw();
  }
  fit();
  new ResizeObserver(fit).observe(canvas);

  // ---- The knife -----------------------------------------------------------
  function moveKnife(x, y, glide) {
    const box = table.getBoundingClientRect();
    knifeAt = [x, y];
    knife.classList.toggle('glide', glide);
    knife.style.translate = `${x - box.left}px ${y - box.top}px`;
    // Keep the label on the table: beside the handle near the top, and nudged in from the sides.
    knife.classList.toggle('high', y - box.top < 90);
    const room = Math.max(100, label.offsetWidth / 2 + 8);
    label.style.left = `${Math.max(room - (x - box.left), Math.min(box.right - x - room, 18))}px`;
  }
  const middle = (el, ax = 0.5, ay = 0.5) => {
    const box = el.getBoundingClientRect();
    return [box.left + box.width * ax, box.top + box.height * ay];
  };
  moveKnife(...middle(canvas, 0.86, 0.2), false); // clear of the invitation to play

  const dirty = () => sum(board.dirt) > 0.005;

  function showLoad() {
    const n = loads();
    if (n) game?.begin();
    label.hidden = !n;
    blob.hidden = !n;
    if (n) {
      if (held.length === 1) dab(blob, only(held[0][0], n * 0.35), 96, 96, 2);
      else {
        const load = small(96, 96, 0.8);
        dropAll(load, load.width * 0.4, load.height * 0.5, held.map(([k, v]) => [k, v * 0.35]));
        show(load, blob);
      }
      label.textContent = describe(heldParts()) + (n === MOST_LOADS ? ', full' : '');
      moveKnife(...knifeAt, knife.classList.contains('glide')); // the label may have grown
    }
    tubes.forEach((tube, i) => tube.classList.toggle('on', held.some(([k]) => k === palette.paints[i])));
    refresh();
  }

  /** Swap the paints on offer. Paint already on the board stays there. */
  function setPalette(chosen) {
    palette = { ...chosen, paints: chosen.paints.map(tubeNamed), chosen };
    listPalettes();
    paletteNote.textContent = chosen.note;
    editButton.hidden = chosen.id !== 'own';
    if (held.some(([k]) => !palette.paints.includes(k))) emptyKnife();
    tubes = palette.paints.map((k) => {
      const tube = tubeCard.content.cloneNode(true).firstElementChild;
      tube.querySelector('span').textContent = TUBES[k].name;
      dab(tube.querySelector('canvas'), only(k, 1.1), 76, 60, k * 1.7 + 0.4);
      useTube(tube, k);
      return tube;
    });
    shelf.style.setProperty('--tubes', tubes.length);
    shelf.replaceChildren(...tubes);
    hint = '';
    showLoad();
  }

  const ownPalette = () => ({ id: 'own', note: 'The paints you picked, kept in this browser.', paints: own.paints });

  function listPalettes() {
    const options = PALETTES.map(({ id, name }) => new Option(name, id));
    if (lessonPalette) options.unshift(new Option(lessonPalette.name, lessonPalette.id));
    if (palette.id === 'recipe') options.push(new Option('This recipe’s paints', 'recipe'));
    options.push(new Option(own ? 'Your palette' : 'Pick your own paints…', 'own'));
    palettes.replaceChildren(...options);
    palettes.value = palette.id;
  }

  const pickOwn = mountOwnPalette(
    $('[data-own]'),
    (dish, name) => dab(dish, only(tubeNamed(name), 1.1), 76, 60, tubeNamed(name) * 1.7 + 0.4),
    (paints) => {
      own = { paints, chosen: true };
      writeOwn(own);
      setPalette(ownPalette());
    },
  );
  editButton.addEventListener('click', () => pickOwn(own.paints));

  palettes.addEventListener('change', () => {
    const id = palettes.value;
    if (id === 'own' && !own) {
      palettes.value = palette.id; // stays put unless the visitor picks some paints
      pickOwn();
      return;
    }
    if (own) {
      own.chosen = id === 'own';
      writeOwn(own);
    }
    setPalette(id === 'own' ? ownPalette() : id === lessonPalette?.id ? lessonPalette : PALETTES.find((one) => one.id === id));
  });

  function emptyKnife() {
    held = [];
  }

  function take(k) {
    // A different paint goes on beside the ones already there.
    justSaved = null;
    if (loads() < MOST_LOADS) {
      const same = held.find(([one]) => one === k);
      if (same) same[1]++;
      else held.push([k, 1]);
    }
    showLoad();
  }

  const snapshot = () => ({ ...board.save(), last });

  function remember(state = snapshot()) {
    history.push(state);
    if (history.length > UNDO) history.shift();
  }

  function putDown(x, y) {
    // Whatever was still on the knife goes down with the fresh paint.
    const { dirt } = board;
    dropAll(board, x, y, held, dirt);
    board.dirt = dirt.map(() => 0);
    emptyKnife();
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
      const shown = kinds > 1 ? parts : parts.map((n, k) => (n ? Math.max(1, Math.round(found.amounts[k])) : 0));
      const mixed = kinds > 1 && found.uneven < MIXED;
      const next = {
        amounts: found.amounts,
        parts: shown,
        kinds,
        mixed,
        settled: mixed || kinds === 1, // one color all over, so it can be compared and tested
        hex: mixHex(found.amounts),
        trace: traces(found.amounts),
      };
      if (next.hex !== pile?.hex || next.settled !== pile.settled) hint = '';
      pile = next;
    } else if (!drag) pile = null;
    game?.check(pile, !!drag);
    checkSingle();
    refresh();
  }

  /** Tell the games about a match with a color that isn't part of one. */
  function checkSingle() {
    if (!game || game.playing()) return;
    const result = target && pile?.settled && compare(pile.amounts, target);
    game.single(result?.matched ? { rgb: target, score: result.score, parts: pile.parts, paints: palette.paints } : null);
  }

  const listed = (names) => new Intl.ListFormat('en').format(names);

  function refresh() {
    let text;
    if (held.length && dirty()) text = 'The knife still has paint on it from the last mix. Wipe it on the rag if you want this color clean.';
    else if (held.length) text = pile ? 'Put it down on the paint to mix the two, or anywhere else to start a new pile.' : `${PRESS} any paint to add a part, or ${PRESS.toLowerCase()} the board to put it down.`;
    else if (!pile) text = `${PRESS} a paint to load the knife. Each ${PRESS.toLowerCase()} is one part.`;
    else {
      text = describe(pile.parts) + (pile.trace.length ? `, and a trace of ${listed(pile.trace)}` : '');
      if (pile.kinds === 1) text += '. Load another color and put it on top.';
      else if (!pile.mixed && !game?.hit()) text += '. Drag through the paint to mix it.';
    }
    if (say.textContent !== text) say.textContent = text;
    say.parentElement.classList.toggle('mixing', !!pile && !held.length);
    const code = pile ? toCode(pile.parts) : '';
    if (dots.dataset.key !== code) {
      dots.dataset.key = code;
      dots.replaceChildren(...(pile ? drawDots(pile.parts) : []));
    }
    const shown = shownMix();
    swatch.classList.toggle('ready', !!shown);
    swatch.style.setProperty('--mix', shown ? pile.hex : 'transparent');
    showScore();
    showSaved();
    if (!tintPanel.hidden) showTints();
    tintButton.disabled = !pile?.settled && tintPanel.hidden;
    const kept = saved.some((mix) => mix.code === code);
    saveButton.disabled = !pile?.mixed || kept;
    saveButton.textContent = pile?.mixed && kept ? 'Saved' : 'Save recipe';
    undoButton.disabled = !history.length && !held.length;
    wipeButton.disabled = !pile && !history.length;
    const dirt = board.dirt;
    smear.style.fill = dirty() ? mixHex(dirt) : 'none';
    rag.disabled = !held.length && !dirty();
  }

  /** Whether the pile is one color, so the swatch can show it. */
  const shownMix = () => !!pile && (pile.mixed || !!game?.hit() || (!!target && pile.settled));

  /** One dot of paint for each part, unless there are too many to count. */
  function drawDots(parts) {
    if (sum(parts) > 30) return [];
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

  function useTube(tube, k) {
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
  }

  table.addEventListener('pointermove', (event) => {
    // Over the controls, an ordinary pointer takes over from the knife.
    knife.classList.toggle('away', event.pointerType === 'mouse' && !drag && !!event.target.closest('[data-ui]'));
    if (event.pointerType === 'mouse' || fromTube) moveKnife(event.clientX, event.clientY, false);
  });

  // Dragging straight from a paint to the board works too.
  addEventListener('pointerup', (event) => {
    if (!fromTube) return;
    fromTube = false;
    const [x, y] = onBoard(event);
    if (!held.length || x < 0 || y < 0 || x >= board.width || y >= board.height) return;
    pressed = false;
    remember();
    putDown(x, y);
  });
  addEventListener('pointercancel', () => {
    fromTube = pressed = false;
  });

  paintSurface(canvas);
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button || drag || stirring) return;
    canvas.setPointerCapture(event.pointerId);
    moveKnife(event.clientX, event.clientY, false);
    const [x, y] = onBoard(event);
    drag = { id: event.pointerId, before: held.length ? null : snapshot(), measured: 0 };
    if (held.length) {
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
      if (game?.celebrating()) {
        board.endStroke();
        drag = null;
        canvas.releasePointerCapture(event.pointerId);
      }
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
    if (held.length) {
      const spot = last ?? [board.width / 2, board.height / 2];
      moveKnife(...middle(canvas, spot[0] / board.width, spot[1] / board.height), true);
      remember();
      putDown(...spot);
    } else if (pile) stir();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (held.length) {
      emptyKnife();
      showLoad();
    } else if (!matchPanel.hidden) closePicker();
    else if (!tintPanel.hidden) openTints(false);
  });

  // ---- The rag -------------------------------------------------------------
  rag.addEventListener('click', () => {
    const load = heldParts();
    const wiped = board.dirt.map((v, k) => v + load[k]);
    if (sum(wiped) > 0) {
      // Each wipe leaves its color on the cloth.
      const stain = document.createElement('i');
      stain.style.cssText = `background:${mixHex(wiped)};left:${12 + Math.random() * 46}%;top:${18 + Math.random() * 44}%;rotate:${Math.random() * 70 - 35}deg`;
      stains.append(stain);
      if (stains.children.length > 14) stains.firstElementChild.remove();
    }
    board.dirt = wiped.map(() => 0);
    emptyKnife();
    showLoad();
  });

  // ---- Matching a color ----------------------------------------------------
  const picker = mountPicker(matchPanel, matchPanel.dataset.start, (rgb, done) => {
    aim(rgb);
    if (done && matchMedia('(max-width: 720px)').matches) closePicker();
    if (done) checkSingle(); // the paint on the board may already be the one
  });

  function aim(rgb) {
    target = rgb;
    hint = '';
    refresh();
  }

  function closePicker() {
    matchPanel.hidden = true;
    matchButton.setAttribute('aria-expanded', 'false');
    matchButton.focus({ preventScroll: true });
  }

  function openPicker() {
    if (!tintPanel.hidden) openTints(false);
    game.begin();
    matchPanel.hidden = false;
    matchButton.setAttribute('aria-expanded', 'true');
    picker.open();
  }
  matchButton.addEventListener('click', () => (matchPanel.hidden ? openPicker() : closePicker()));
  $('[data-match-close]').addEventListener('click', closePicker);

  // A random color is a real mix of two or three paints on offer, so it can always be matched.
  $('[data-random]').addEventListener('click', () => {
    const shuffled = palette.paints.map((k) => [Math.random(), k]).sort((a, b) => a[0] - b[0]);
    const parts = TUBES.map(() => 0);
    for (const [, k] of shuffled.slice(0, Math.random() < 0.5 ? 2 : 3)) parts[k] = 1 + Math.floor(Math.random() * 4);
    picker.forget();
    aim([1, 3, 5].map((i) => parseInt(mixHex(parts).slice(i, i + 2), 16)));
    if (matchMedia('(max-width: 720px)').matches) closePicker();
  });

  stopButton.addEventListener('click', () => {
    game.begin(); // a match still showing goes too
    target = null;
    picker.forget();
    matchPanel.hidden = true;
    matchButton.setAttribute('aria-expanded', 'false');
    refresh();
    matchButton.focus({ preventScroll: true });
  });

  function showScore() {
    scoreLine.hidden = !target;
    swatch.classList.toggle('matching', !!target);
    if (!target) return;
    swatch.style.setProperty('--target', `rgb(${target})`);
    const result = pile && compare(pile.amounts, target);
    const matched = !!result?.matched && (pile.settled || !!game?.hit());
    let text;
    if (!pile) text = 'Mix this color.';
    else if (!pile.settled) text = result.matched ? 'That’s the right paint. Drag through it until it is one color.' : `Heading for a ${result.score}% match. Make it ${result.ways.join(' and ')}.`;
    else if (matched) text = `${result.score}% match. You got it!`;
    else text = `${result.score}% match. Make it ${result.ways.join(' and ')}.`;
    if (game) text = game.line(text, !!pile);
    if (hint) text = hint;
    if (score.textContent !== text) score.textContent = text;
    meter.style.setProperty('--full', (result?.score ?? 0) / 100);
    // The two dabs close in on each other as the colors do, and run together at a match.
    swatch.style.setProperty('--gap', `${matched || !shownMix() ? 0 : Math.min(18, (MATCH - result.score) / 2 + 2)}px`);
    swatch.classList.toggle('near', !!shownMix() && !matched && result.score >= 90);
    swatch.classList.toggle('merged', matched);
    meter.classList.toggle('matched', matched);
    hintButton.hidden = matched || !!hint || !!game?.resting();
    hintButton.textContent = game?.hintCosts() ? 'Hint (costs a star)' : 'Give me a hint';
    stopButton.hidden = !!game?.playing();
  }

  hintButton.addEventListener('click', () => {
    if (game?.playing()) {
      hint = game.hint(pile?.amounts);
      refresh();
      say.parentElement.focus({ preventScroll: true });
      return;
    }
    const name = (k) => inWords(TUBES[k].name);
    const best = closest(target, palette.paints);
    const warning = best.off > REACH ? ' This palette may not get all the way there.' : '';
    if (!pile) hint = `Start with ${name(best.parts.indexOf(Math.max(...best.parts)))}.${warning}`;
    else {
      const now = compare(pile.amounts, target);
      const next = nextPart(pile.amounts, target, palette.paints);
      if (next !== null) hint = `Try one more part of ${name(next)}.${warning}`;
      else if (now.off > best.off + 0.02) hint = 'One more part of anything overshoots. Make a bigger pile in the same ratio, so each part counts for less.';
      else hint = 'This is about as close as this palette gets.';
    }
    refresh();
    say.parentElement.focus({ preventScroll: true });
  });

  // ---- Tints and undertones ------------------------------------------------
  let tested = '';
  function showTints() {
    if (!pile?.settled) return;
    // The palette's own white, or titanium if the visitor picked none.
    const white = palette.paints.find((k) => TUBES[k].name.endsWith(' white')) ?? tubeNamed('Titanium white');
    // Saving a tint relabels it, so the list is part of the key.
    const key = [pile.hex, toCode(pile.parts), white, ...saved.map(({ code }) => code)].join(' ');
    if (key === tested) return;
    tested = key;
    const total = sum(pile.parts);
    tintList.replaceChildren(
      ...TINTS.map((n) => {
        const parts = toParts(pile.parts.map((v, k) => v + (k === white ? n * total : 0)));
        const item = $('[data-tint-card]').content.cloneNode(true).firstElementChild;
        const whole = sum(parts);
        dab(item.querySelector('canvas'), parts.map((v) => (v / whole) * 1.4), 92, 72, 3.1);
        item.querySelector('span').textContent = saved.some(({ code }) => code === toCode(parts)) ? 'Saved' : n ? `1 to ${n}` : 'Full';
        item.title = describe(parts);
        item.setAttribute('aria-label', `Save ${n ? `the 1 to ${n} tint` : 'the full color'}: ${describe(parts)}`);
        item.addEventListener('click', () => {
          save(parts);
          tintList.children[TINTS.indexOf(n)].focus({ preventScroll: true });
        });
        return item;
      }),
    );
    // A drawdown: the paint pulled across a white card until it is almost gone.
    const context = film.getContext('2d');
    const { width, height } = film;
    const image = context.createImageData(width, height);
    const shades = Array.from({ length: 128 }, (_, i) => filmRgb(pile.amounts, 2.4 * (i / 127) ** 2.2 + 0.0005));
    const streaks = Array.from({ length: height }, (_, y) => 0.07 * Math.sin(y * 0.8) * Math.sin(y * 0.23 + 1) + 0.09 * (Math.random() - 0.5));
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const along = x / width;
        const depth = Math.min(1, Math.max(0, 1.04 - along * 1.05 + streaks[y] * (0.3 + along)));
        const rgb = shades[Math.round(depth * 127)];
        const to = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) image.data[to + c] = rgb[c];
        image.data[to + 3] = 255;
      }
    context.putImageData(image, 0, 0);
  }

  function openTints(open) {
    if (open && !matchPanel.hidden) closePicker(); // one panel over the board at a time
    tintPanel.hidden = !open;
    tintButton.setAttribute('aria-expanded', String(open));
    refresh();
    tintButton.focus({ preventScroll: true });
    if (open) tintPanel.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  }
  tintButton.addEventListener('click', () => openTints(tintPanel.hidden));
  $('[data-tint-close]').addEventListener('click', () => openTints(false));
  /** Mix the last pile without a pointer. */
  function stir() {
    remember();
    const { path, pace } = spiral(board.pileAt(...last), board.cell);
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
      draw();
    };
    stirring = requestAnimationFrame(step);
  }

  // ---- Undo and wipe -------------------------------------------------------
  undoButton.addEventListener('click', () => {
    if (stirring) return;
    if (held.length) {
      if (!--held.at(-1)[1]) held.pop();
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
  function wipe() {
    if (pile) remember();
    board.clear();
    pile = last = null;
    hint = '';
    refresh();
    redraw();
  }
  wipeButton.addEventListener('click', () => stirring || wipe());

  // ---- Recipes -------------------------------------------------------------
  function save(parts) {
    const code = toCode(parts);
    const name = describe(parts);
    justSaved = { code, hex: mixHex(parts), name };
    saved = [justSaved, ...saved.filter((mix) => mix.code !== code)];
    writeMixes(saved, code);
    drawList();
    refresh();
  }

  /** Say where a saved color went, right by the button. Coming back to a saved pile says it again. */
  function showSaved() {
    const mix = justSaved ?? (pile?.mixed && !held.length ? saved.find(({ code }) => code === toCode(pile.parts)) : null);
    savedLine.hidden = !mix;
    if (!mix || savedLine.dataset.code === mix.code) return;
    savedLine.dataset.code = mix.code;
    savedLine.querySelector('i').style.background = mix.hex;
    linkToPaint(savedLine.querySelector('a'), mix.code);
  }

  // A visitor in the middle of a painting gets a way back to it.
  const painting = keptPainting();
  if (painting) {
    const back = $('[data-back]');
    back.href = painting.from;
    back.querySelector('img').src = painting.thumb;
    back.hidden = false;
  }

  function linkToPaint(link, code) {
    link.href = `${painting?.from ?? '/experiments/wet-paint/'}#paint=${code}`;
    if (painting) link.textContent = 'Use it in your painting';
  }

  /** Lay a recipe's paints down side by side, ready to mix. */
  function lay(parts) {
    if (stirring) return;
    game?.begin();
    if (pile) remember();
    justSaved = null;
    board.dirt = parts.map(() => 0);
    board.clear();
    emptyKnife();
    // Put out a palette that has these paints, if the current one doesn't.
    const holds = (names) => parts.every((n, k) => !n || names.includes(TUBES[k].name));
    if (!holds(palette.paints.map((k) => TUBES[k].name))) {
      game?.leave(); // it goes with the painter's paints
      const offered = [...(lessonPalette ? [lessonPalette] : []), ...PALETTES, ...(own ? [ownPalette()] : [])];
      // A recipe from someone's own palette may fit none of them, so put out just its paints.
      const needed = TUBES.filter((_, k) => parts[k]).map(({ name }) => name);
      setPalette(offered.find((one) => holds(one.paints)) ?? { id: 'recipe', note: 'Only the paints this recipe uses.', paints: needed });
    }
    const order = parts.map((n, k) => [n, k]).filter(([n]) => n).sort((a, b) => b[0] - a[0]);
    const cx = board.width / 2,
      cy = board.height / 2;
    dropAll(board, cx, cy, order.map(([n, k]) => [k, n]));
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
      ...saved.map(({ code, hex, name }) => {
        const parts = fromCode(code);
        const item = card.content.cloneNode(true).firstElementChild;
        item.querySelector('[data-color]').style.background = hex;
        linkToPaint(item.querySelector('[data-paint-with]'), code);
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
          saved = saved.filter((mix) => mix.code !== code);
          if (justSaved?.code === code) justSaved = null;
          writeMixes(saved);
          drawList();
          refresh();
          (list.querySelector('button') ?? canvas).focus({ preventScroll: true });
        });
        return item;
      }),
    );
  }

  saveButton.addEventListener('click', () => pile?.mixed && save(pile.parts));
  onMixes(() => {
    saved = readMixes().filter(({ code }) => fromCode(code));
    drawList();
    refresh();
  });

  setPalette(lessonPalette ?? (own?.chosen ? ownPalette() : PALETTES[0]));
  drawList();

  // ---- Color games ---------------------------------------------------------
  let before = null; // the palette to go back to
  game = mountGame(root, {
    quiet: !!lessonPalette,
    table,
    calm,
    dab,
    aim,
    matchOne: openPicker,
    paintsOf: (id) => PALETTES.find((one) => one.id === id).paints.map(tubeNamed),
    hasRecipe: () => !!pile?.mixed,
    recipeSaved: () => saved.some(({ code }) => code === toCode(pile.parts)),
    saveRecipe: () => saveButton.click(),
    refresh,
    usePalette(id) {
      if (!matchPanel.hidden) matchPanel.hidden = true;
      matchButton.setAttribute('aria-expanded', 'false');
      if (!tintPanel.hidden) openTints(false);
      before ??= palette.chosen;
      setPalette(PALETTES.find((one) => one.id === id));
    },
    restorePalette() {
      if (before) setPalette(before);
      before = null;
    },
    /** A clear board and a clean knife. Undo brings the paint back. */
    clean() {
      cancelAnimationFrame(stirring);
      if (stirring) board.endStroke();
      stirring = 0;
      justSaved = null;
      emptyKnife();
      board.dirt = board.dirt.map(() => 0);
      wipe();
      showLoad();
    },
  });

  const openLink = () => {
    const played = /^#(?:game=([a-z-]+\/[a-z-]+)|(daily))$/.exec(location.hash);
    if (played && game.start(played[1] ?? played[2])) return;
    const wanted = /^#palette=([a-z-]+)(?:&|$)/.exec(location.hash);
    const offered = wanted && PALETTES.find(({ id }) => id === wanted[1]);
    if (offered) {
      game.leave();
      setPalette(offered);
    }
    const shared = /[#&]mix=(.+)$/.exec(location.hash);
    const parts = shared && fromCode(shared[1].replace(/%2c/gi, ',')); // some apps encode the commas
    if (parts) lay(parts);
  };
  openLink();
  addEventListener('hashchange', openLink);
}
