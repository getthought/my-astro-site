// Press the color in use again, or hold any color, and its tints slide up from it, each with more white than the last.
// Lift and press one, or keep holding, slide up and let go on it. A right click, or Enter from the keyboard, opens them too.
// Until someone has opened them, the first color picked on a visit lets its tints peek out and tuck back in.

const LEVELS = [1, 2, 4, 8, 16]; // parts of white to one part of the color, as in the mixer
const HOLD = 420; // how long a press takes to count as holding, in ms
const SLIP = 10; // moving further than this first means a scroll or a drag instead
const PEEK = 1700; // how long the tints peek out for, in ms
const PEEK_SHARE = 0.55; // how much of the strip shows when it does
const STORE = 'getthought-tints-opened'; // set once this visitor has opened the tints

/**
 * colorAt(input) gives { hex, tube, code } for a color: a tube's name, a mix's recipe, or neither for a color from a photo.
 * pick({ hex, white, of, code, name }) is called with the chosen tint and returns its input. A photo color's tint has no code.
 */
export function mountTints({ root, shelf, colorAt, pick, say, opening }) {
  const strip = root.querySelector('[data-tints]');
  // The pigment math is only fetched once someone presses a color.
  let math = null;
  const pigment = () => (math ??= import('./pigment.js').catch((e) => ((math = null), Promise.reject(e))));
  let from = null, // the color the strip came out of
    asked = 0, // goes up with each opening or closing, so a slow answer can tell it is stale
    press = null,
    peek = null, // the peek's animation, while it plays
    peeked = false;
  let opened = false;
  try {
    opened = !!localStorage.getItem(STORE);
  } catch {
    // Private browsing can refuse. Then every visit counts as the first.
  }
  function learned() {
    opened = true;
    try {
      localStorage.setItem(STORE, '1');
    } catch {}
  }

  function close() {
    asked++;
    if (peek) {
      endPeek();
      say(from.matches(':focus-visible') ? 'Press Enter to see its tints.' : 'Press a color again to see its tints.');
    }
    strip.hidden = true;
    strip.style.animation = '';
    from?.closest('label').classList.remove('open');
    from = null;
  }

  async function open(input, byKey) {
    close();
    const mine = asked;
    input.checked = true;
    let made;
    try {
      made = tintsOf(await pigment(), colorAt(input));
    } catch {
      if (mine === asked) say("The tints didn't load. Try again.");
      return;
    }
    if (mine !== asked) return;
    opening();
    if (!made.length) {
      say('That is as white as it gets.');
      return;
    }
    learned();
    show(input, made, byKey);
    if (byKey) strip.lastElementChild.focus();
  }

  /** Let a color's tints slide partway out and back, once a visit, for people who haven't found them. */
  async function peekAt(input) {
    if (opened || peeked) return;
    close();
    const mine = asked;
    let made;
    try {
      made = tintsOf(await pigment(), colorAt(input));
    } catch {
      return; // nobody asked for it, so there is nothing to report
    }
    if (mine !== asked || !made.length) return;
    peeked = true;
    opening();
    show(input, made);
    strip.style.animation = 'none';
    const out = { maxHeight: `${strip.offsetHeight * PEEK_SHARE}px`, opacity: 1 },
      away = { maxHeight: '12px', opacity: 0 },
      easing = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    peek = strip.animate(still ? [out, out] : [{ ...away, easing }, { ...out, offset: 0.18 }, { ...out, offset: 0.84, easing: 'ease-in' }, away], PEEK);
    peek.onfinish = close;
  }
  function endPeek() {
    peek.onfinish = null;
    peek.cancel();
    peek = null;
  }
  // Pressing the tints while they peek out brings up the rest. That press doesn't choose one, since they were moving.
  let rising = false;
  strip.addEventListener('pointerdown', () => {
    rising = !!peek;
    if (!peek) return;
    const { maxHeight, opacity } = getComputedStyle(strip);
    endPeek();
    learned();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    strip.animate([{ maxHeight, opacity }, { maxHeight: `${strip.offsetHeight}px`, opacity: 1 }], { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  });
  strip.addEventListener(
    'click',
    (e) => {
      if (rising && e.detail) e.stopPropagation();
      rising = false;
    },
    true,
  );

  function show(input, made, byKey) {
    from = input;
    const label = input.closest('label');
    label.classList.add('open');
    strip.setAttribute('aria-label', `Tints of ${input.ariaLabel}`);
    strip.replaceChildren(
      ...made.map((tint) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.style.background = tint.hex;
        button.title = button.ariaLabel = `1 part color, ${tint.white} ${tint.white === 1 ? 'part' : 'parts'} white`;
        button.addEventListener('click', () => choose(tint, byKey));
        button.tint = tint;
        return button;
      }),
    );
    // Stand the strip on the color it came from, and shrink it if the sheet is short.
    const box = root.getBoundingClientRect(),
      spot = label.getBoundingClientRect(),
      header = parseFloat(getComputedStyle(root).getPropertyValue('--header')) || 0,
      room = spot.top - box.top - header - 24;
    strip.style.setProperty('--cell', `${Math.max(26, Math.min(44, room / made.length))}px`);
    strip.style.left = `${spot.left - box.left + spot.width / 2}px`;
    strip.style.bottom = `${box.bottom - spot.top + 4}px`;
    strip.hidden = false;
  }

  // Lightest first, so the strip reads upward from the color to nearly white.
  function tintsOf({ TUBES, fromCode, mixHex, toCode, toParts, whiten }, { hex, tube: name, code }) {
    const made = [],
      parts = code ? fromCode(code) : name && TUBES.map((tube) => +(tube.name === name));
    if (!parts) for (const white of LEVELS) made.unshift({ white, hex: whiten(hex, white), parts: null });
    else {
      const isWhite = (k) => TUBES[k].name.endsWith(' white');
      if (parts.every((n, k) => !n || isWhite(k))) return [];
      const own = parts.findIndex((n, k) => n && isWhite(k)),
        tube = own < 0 ? TUBES.findIndex((_, k) => isWhite(k)) : own,
        total = parts.reduce((sum, n) => sum + n, 0);
      for (const white of LEVELS) {
        const mix = toParts(parts.map((n, k) => (k === tube ? n + white * total : n)));
        // Tints of tints of tints end up with more parts than a recipe can hold.
        if (fromCode(toCode(mix))) made.unshift({ white, hex: mixHex(mix), parts: mix });
      }
    }
    return made;
  }

  async function choose(tint, byKey) {
    const { describe, toCode } = await pigment();
    const of = from ? (colorAt(from).tube?.toLowerCase() ?? 'that color') : 'that color';
    close();
    const input = pick({ ...tint, of, code: tint.parts && toCode(tint.parts), name: tint.parts && describe(tint.parts) });
    if (byKey) input.focus({ preventScroll: true });
  }

  const colorUnder = (e) => e.target.closest?.('label')?.querySelector('input[name="paint"]');
  shelf.addEventListener('pointerdown', (e) => {
    const input = colorUnder(e);
    if (!input || e.button) return;
    pigment().catch(() => {});
    // Pressing the color in use opens its tints, or puts them away if they are already out.
    const again = input.checked && (from !== input || !!peek);
    press = { x: e.clientX, y: e.clientY, id: e.pointerId, held: false, again: again && input };
    press.timer = setTimeout(() => {
      press.held = true;
      open(input);
    }, HOLD);
  });
  const over = (e) => {
    const button = document.elementFromPoint(e.clientX, e.clientY)?.closest('button');
    return button?.parentElement === strip ? button : null;
  };
  addEventListener('pointermove', (e) => {
    if (press?.id !== e.pointerId) return;
    if (!press.held) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLIP) letGo();
      return;
    }
    const button = over(e);
    for (const b of strip.children) b.classList.toggle('over', b === button);
  });
  const letGo = () => {
    clearTimeout(press?.timer);
    press = null;
  };
  addEventListener('pointerup', (e) => {
    if (press?.id !== e.pointerId) return;
    const { held, again } = press,
      button = held && over(e);
    letGo();
    if (button) choose(button.tint);
    else if (!held && again) open(again);
  });
  addEventListener('pointercancel', (e) => press?.id === e.pointerId && letGo());
  // While holding, a finger moves along the strip instead of scrolling the page.
  shelf.addEventListener('touchmove', (e) => press?.held && e.cancelable && e.preventDefault(), { passive: false });
  // Nor does a mouse select the words it passes over.
  document.addEventListener('selectstart', (e) => press && e.preventDefault());
  shelf.addEventListener('contextmenu', (e) => {
    const input = colorUnder(e);
    if (!input) return;
    e.preventDefault();
    // Some phones send this for a long press, which is already being dealt with.
    if (press?.held || (from === input && !peek)) return;
    letGo();
    open(input);
  });
  shelf.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.name !== 'paint') return;
    e.preventDefault();
    open(e.target, true);
  });
  strip.addEventListener('keydown', (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (step) {
      e.preventDefault();
      const all = [...strip.children];
      all[Math.min(all.length - 1, Math.max(0, all.indexOf(e.target) + step))].focus();
    }
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || strip.hidden) return;
    const input = from;
    close();
    input.focus({ preventScroll: true });
  });
  // Pressing anywhere else puts the strip away.
  // On the paper that is up to the toy, so the press doesn't leave paint as well. A peek never gets in the way of painting.
  const paper = root.querySelector('canvas');
  const isOpen = () => !strip.hidden && !peek;
  root.addEventListener('pointerdown', (e) => !(e.target === paper && isOpen()) && !strip.contains(e.target) && close());
  new ResizeObserver(close).observe(root);

  return { close, isOpen, peekAt };
}
