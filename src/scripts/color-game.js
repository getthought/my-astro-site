// The mixer's color games: match five colors from a painting with its painter's paints, or one color a day.
// Results stay in this browser. The mixer passes in what a game needs from it, and asks it what to say.
import { mountReveal } from './color-reveal.js';
import { TUBES, compare, fromCode, inWords, nextPart } from './pigment.js';

const STORE = 'getthought-color-games';
const FIRST_DAY = Date.UTC(2026, 11, 29) / 864e5; // daily color 1
const MOST = 3; // stars for one color
const TRAIL = 12; // squares in a shared result

const sum = (list) => list.reduce((total, v) => total + v, 0);
const partsOf = (recipe) => sum(fromCode(recipe));
const inParts = (n) => `${n} ${n === 1 ? 'part' : 'parts'}`;
const starText = (n) => '★'.repeat(n) + '☆'.repeat(MOST - n);
const inStars = (n) => `${n} ${n === 1 ? 'star' : 'stars'}`;

/** Today's number by the visitor's own calendar, so the color changes at their midnight. */
function today() {
  const now = new Date();
  return Math.max(1, Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5 - FIRST_DAY + 1);
}

function read() {
  try {
    const kept = JSON.parse(localStorage.getItem(STORE));
    return { paintings: kept.paintings ?? {}, day: kept.day ?? null, streak: kept.streak ?? null };
  } catch {
    return { paintings: {}, day: null, streak: null }; // nothing kept yet, or nothing readable
  }
}

/** Three for the shortest recipe, two for up to half as many parts again, and a hint costs one. */
function starsFor(parts, best, hinted) {
  const stars = parts <= best ? 3 : parts <= Math.ceil(best * 1.5) ? 2 : 1;
  return hinted ? Math.min(2, stars) : stars;
}

/**
 * mixer has { table, calm, usePalette(id), restorePalette(), aim(rgb or null), clean(), refresh() }.
 * Returns what the mixer calls as the visitor works.
 */
export function mountGame(root, mixer) {
  const $ = (s) => root.querySelector(s);
  const { paintings, daily } = JSON.parse($('[data-games]').textContent);
  const picker = $('[data-game-picker]'),
    panel = $('[data-game]'),
    invite = $('[data-game-invite]'),
    canvas = $('[data-game-picture]'),
    pictureButton = $('[data-game-zoom]'),
    list = $('[data-game-colors]'),
    won = $('[data-game-won]'),
    nextButton = $('[data-game-next]'),
    againButton = $('[data-game-again]'),
    shareButton = $('[data-game-share]'),
    goal = $('[data-game-goal]');
  const reveal = mountReveal(canvas, mixer.calm);
  const narrow = matchMedia('(max-width: 720px)');
  let kept = read();
  let round = null; // the game being played: { key, day, painting, colors, results }
  let at = 0; // which color
  let hinted = []; // colors that took a hint this time
  let just = null; // the match just made, as { stars, parts, score }
  let resting = false; // showing a result, with nothing left to do for this color
  let retrying = false; // having another go at a matched color
  let trail = [];
  let lastTry = '';

  function keep() {
    try {
      localStorage.setItem(STORE, JSON.stringify(kept));
    } catch {
      // Private browsing can refuse. The game still works until the page closes.
    }
  }

  const color = () => round.colors[at];
  const matched = () => round.results.map(Boolean);
  const over = () => round.results.every(Boolean);
  const resultsOf = (painting) => painting.colors.map((_, i) => kept.paintings[painting.key]?.[i] ?? null);

  // ---- Choosing a game -----------------------------------------------------
  function fillPicker() {
    const n = today();
    const color = daily[(n - 1) % daily.length];
    const done = kept.day?.n === n && kept.day.stars;
    for (const swatch of root.querySelectorAll('[data-daily-swatch]')) swatch.style.background = `rgb(${color.rgb})`;
    $('[data-daily-name]').textContent = `Daily color ${n}`;
    $('[data-daily-note]').textContent = done
      ? `Matched in ${inParts(kept.day.parts)}, ${inStars(done)}. A new one comes tomorrow.`
      : 'One color, the same for everyone today.';
    for (const button of picker.querySelectorAll('[data-painting]')) {
      const painting = paintings.find(({ key }) => key === button.dataset.painting);
      const results = resultsOf(painting).filter(Boolean);
      button.style.setProperty('--gray', 1 - results.length / painting.colors.length);
      button.querySelector('[data-progress]').textContent = !results.length
        ? ''
        : results.length < painting.colors.length
          ? `${results.length} of ${painting.colors.length} colors`
          : `${sum(results.map(({ stars }) => stars))} of ${MOST * painting.colors.length} stars`;
    }
  }
  function openPicker() {
    fillPicker();
    if (won.open) won.close();
    picker.showModal();
    picker.scrollTop = 0;
  }
  for (const button of root.querySelectorAll('[data-play]')) button.addEventListener('click', openPicker);
  for (const button of picker.querySelectorAll('[data-painting]'))
    button.addEventListener('click', () => {
      picker.close();
      start(button.dataset.painting);
    });
  for (const button of root.querySelectorAll('[data-daily]'))
    button.addEventListener('click', () => {
      picker.close();
      start('daily');
    });
  for (const dialog of [picker, won]) {
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
    // Escape closes the dialog. Keep it from also emptying the knife.
    dialog.addEventListener('keydown', (event) => event.key === 'Escape' && event.stopPropagation());
  }

  // ---- Playing -------------------------------------------------------------
  /** Start a painting by its key, or 'daily'. Returns false if there is no such game. */
  function start(key) {
    if (key === 'daily') {
      const n = today();
      const one = daily[(n - 1) % daily.length];
      if (kept.day?.n !== n) kept.day = { n, trail: [], hinted: false };
      round = {
        key,
        day: n,
        painting: paintings.find((painting) => painting.key === one.from),
        colors: [{ ...one, name: 'Today’s color' }],
        results: [kept.day.stars ? { stars: kept.day.stars, parts: kept.day.parts } : null],
      };
      trail = [...kept.day.trail];
      hinted = [kept.day.hinted];
    } else {
      const painting = paintings.find((one) => one.key === key);
      if (!painting) return false;
      round = { key, painting, colors: painting.colors, results: resultsOf(painting) };
      hinted = [];
    }
    at = 0;
    just = null;
    const { painting } = round;
    $('[data-game-title]').textContent = round.day ? `Daily color ${round.day}` : painting.name;
    $('[data-game-note]').textContent = round.day ? `From ${painting.name}, with ${painting.whose} paints` : `With ${painting.whose} paints`;
    canvas.setAttribute('aria-label', painting.alt);
    list.replaceChildren(
      ...round.colors.map(({ name, rgb }, i) => {
        const item = $('[data-game-color]').content.cloneNode(true).firstElementChild;
        item.querySelector('i').style.background = `rgb(${rgb})`;
        item.querySelector('[data-name]').textContent = name;
        item.addEventListener('click', () => {
          just = null;
          pick(i);
          mixer.refresh();
        });
        return item;
      }),
    );
    panel.hidden = false;
    invite.hidden = true;
    mixer.usePalette(painting.painter);
    mixer.clean();
    const first = round.results.findIndex((result) => !result);
    pick(Math.max(0, first));
    reveal.open(painting.picture, round.colors.map(({ rgb }) => rgb), matched());
    history.replaceState(null, '', round.day ? '#daily' : `#game=${key}`);
    mixer.refresh();
    if (narrow.matches) mixer.table.scrollIntoView({ block: 'start' }); // leaves room for the line under the board
    return true;
  }

  function pick(i) {
    at = i;
    lastTry = '';
    retrying = false;
    zoom(false);
    mixer.aim(color().rgb);
    showList();
  }

  function showList() {
    [...list.children].forEach((item, i) => {
      const result = round.results[i];
      item.classList.toggle('done', !!result);
      item.setAttribute('aria-current', String(i === at));
      item.querySelector('[data-stars]').textContent = result ? starText(result.stars) : '';
      item.setAttribute('aria-label', `${round.colors[i].name}, ${result ? `matched, ${inStars(result.stars)}` : 'not matched yet'}`);
    });
    reveal.show(matched(), over() && just ? null : color());
  }

  function leave() {
    if (!round) return;
    round = just = null;
    zoom(false);
    panel.hidden = true;
    if (/^#(daily|game=)/.test(location.hash)) history.replaceState(null, '', location.pathname);
    mixer.aim(null);
    mixer.restorePalette();
  }
  $('[data-game-leave]').addEventListener('click', () => {
    leave();
    $('.play').focus({ preventScroll: true });
  });

  /** The picture can open over the board, for a proper look. */
  function zoom(open) {
    panel.classList.toggle('big', open);
    pictureButton.setAttribute('aria-expanded', String(open));
    reveal.draw();
  }
  pictureButton.addEventListener('click', () => zoom(!panel.classList.contains('big')));
  narrow.addEventListener('change', () => zoom(false));

  /** Look at a pile the visitor has finished moving. */
  function check(pile, moving) {
    if (!round || !pile?.settled) return;
    const { score, matched: hit } = compare(pile.amounts, color().rgb);
    const parts = Math.max(1, Math.round(sum(pile.amounts)));
    const code = `${parts} ${pile.hex}`;
    if (round.day && !round.results[0] && (hit || !moving) && code !== lastTry) {
      lastTry = code;
      trail.push(hit ? '🟩' : score >= 88 ? '🟨' : score >= 72 ? '🟧' : '⬜');
      kept.day.trail = trail;
      keep();
    }
    if (!hit) {
      just = null; // they carried on past the match
      return;
    }
    const before = round.results[at];
    if (just && just.parts === parts) return;
    if (round.day && before) return; // the first match of the day is the one that counts
    const stars = starsFor(parts, partsOf(color().recipe), hinted[at]);
    just = { stars, parts, score };
    retrying = false;
    if (!before || stars > before.stars || (stars === before.stars && parts < before.parts)) {
      round.results[at] = { stars, parts };
      if (round.day) {
        const run = kept.streak?.last === round.day - 1 ? kept.streak.days + 1 : 1;
        kept.streak = { last: round.day, days: run };
        kept.day = { n: round.day, trail, hinted: !!hinted[0], stars, parts };
      } else kept.paintings[round.key] = round.results;
      keep();
    }
    showList();
    splash();
    if (narrow.matches && !before) zoom(true);
    // The button for the next color can be below the fold on a phone.
    if (narrow.matches) requestAnimationFrame(() => root.querySelector('.readout').scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  /** Drops of the matched color fly off the board. */
  function splash() {
    if (mixer.calm.matches) return;
    const box = mixer.table.getBoundingClientRect(),
      board = mixer.table.querySelector('[data-board]').getBoundingClientRect();
    const x = board.left - box.left + board.width / 2,
      y = board.top - box.top + board.height / 2;
    for (let i = 0; i < 16; i++) {
      const drop = document.createElement('i');
      const size = 8 + Math.random() * 22;
      drop.className = 'game-drop';
      drop.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:rgb(${color().rgb})`;
      mixer.table.append(drop);
      const angle = ((i + Math.random()) / 16) * 2 * Math.PI,
        far = (0.35 + Math.random() * 0.65) * Math.min(board.width, 640) * 0.5;
      const to = `translate(${Math.cos(angle) * far}px, ${Math.sin(angle) * far * 0.7}px)`;
      drop.animate(
        [
          { transform: 'translate(0, 0) scale(0.3)', opacity: 1 },
          { transform: `${to} scale(1)`, opacity: 1, offset: 0.55, easing: 'linear' },
          { transform: `${to} scale(0.9)`, opacity: 0 },
        ],
        { duration: 900 + Math.random() * 300, easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
      ).onfinish = () => drop.remove();
    }
  }

  // ---- What to say ---------------------------------------------------------
  /** The line under the board, given the score line the mixer would show. Also sets the game's buttons. */
  function line(usual, hasPile) {
    const result = round?.results[at];
    const showing = !!round && !!(just || (result && !hasPile && !retrying));
    resting = showing;
    nextButton.hidden = !result || !!round.day;
    againButton.hidden = !showing || !!round.day || result.stars === MOST;
    shareButton.hidden = !result || !round.day;
    goal.hidden = !round || showing || (!!round.day && !!result);
    if (!round) return usual;
    const best = partsOf(color().recipe);
    goal.textContent = hinted[at] ? `Two stars for ${inParts(Math.ceil(best * 1.5))} or fewer` : `Three stars for ${inParts(best)} or fewer`;
    nextButton.textContent = over() ? 'See the painting' : 'Next color';
    if (!showing) return usual;
    const { stars, parts } = just ?? result;
    const tomorrow = round.day ? `${kept.streak?.days > 1 ? ` ${kept.streak.days} days in a row.` : ''} A new color comes tomorrow.` : '';
    // Only a painting can be played again, so only there does it help to know what three stars take.
    const more = stars === MOST || round.day ? '' : ` Three takes ${inParts(best)} or fewer${hinted[at] || parts <= best ? ' and no hints' : ''}.`;
    return `${just ? `${just.score}% match` : 'Matched'} in ${inParts(parts)}, ${starText(stars)}.${more}${tomorrow}`;
  }

  /** A paint to add, from a recipe that is known to work, or what to do if the pile can't get there. */
  function hint(amounts) {
    if (!hinted[at]) {
      hinted[at] = true;
      if (round.day && !round.results[0]) {
        kept.day.hinted = true;
        keep();
      }
    }
    const recipe = fromCode(color().recipe);
    const name = (k) => inWords(TUBES[k].name);
    if (!amounts) return `Start with ${name(recipe.indexOf(Math.max(...recipe)))}.`;
    const stray = amounts.findIndex((v, k) => v > 0.4 && !recipe[k]);
    if (stray >= 0) {
      const set = [...new Set(recipe.map((n, k) => (n ? k : -1)).filter((k) => k >= 0))];
      const next = nextPart(amounts, color().rgb, set);
      return next === null ? `This color doesn’t need ${name(stray)}. Wipe the board and start a new pile.` : `Try one more part of ${name(next)}.`;
    }
    // The smallest batch of the recipe that this pile can still grow into.
    const batch = Math.max(1, ...recipe.map((n, k) => (n ? Math.ceil((amounts[k] - 0.4) / n) : 0)));
    const short = recipe.map((n, k) => (n * batch - amounts[k]) / (n * batch || 1));
    const next = short.indexOf(Math.max(...short));
    return short[next] * recipe[next] * batch < 0.4 ? 'The parts are right. Mix the pile until it is one color.' : `Try one more part of ${name(next)}.`;
  }

  nextButton.addEventListener('click', () => {
    if (over()) return showWon();
    just = null;
    mixer.clean();
    const after = round.results.findIndex((result, i) => !result && i > at);
    pick(after >= 0 ? after : round.results.findIndex((result) => !result));
    mixer.refresh();
  });
  againButton.addEventListener('click', () => {
    just = null;
    hinted[at] = false;
    retrying = true;
    mixer.clean();
    zoom(false);
    mixer.refresh();
  });

  // ---- The finished painting -----------------------------------------------
  function showWon() {
    const { painting, results, colors } = round;
    const picture = won.querySelector('[data-won-picture]');
    picture.src = painting.picture;
    picture.alt = painting.alt;
    won.querySelector('[data-won-name]').textContent = painting.name;
    won.querySelector('[data-won-stars]').textContent = `${sum(results.map(({ stars }) => stars))} of ${MOST * colors.length} stars`;
    const credit = won.querySelector('[data-won-credit]');
    credit.href = painting.source;
    credit.textContent = `Public domain, ${painting.credit}`;
    won.querySelector('[data-won-details]').textContent = `${painting.details}. `;
    won.querySelector('[data-won-colors]').replaceChildren(
      ...colors.map(({ name, rgb }, i) => {
        const item = $('[data-won-color]').content.cloneNode(true).firstElementChild;
        item.querySelector('i').style.background = `rgb(${rgb})`;
        item.querySelector('[data-name]').textContent = name;
        item.querySelector('[data-result]').textContent = `${starText(results[i].stars)} ${inParts(results[i].parts)}`;
        return item;
      }),
    );
    won.showModal();
  }
  won.querySelector('[data-won-again]').addEventListener('click', () => {
    won.close();
    delete kept.paintings[round.key];
    keep();
    start(round.key);
  });

  // ---- Sharing the day's result --------------------------------------------
  shareButton.addEventListener('click', async () => {
    const { n, stars, parts, trail } = kept.day;
    const squares = trail.length > TRAIL ? `…${trail.slice(-TRAIL).join('')}` : trail.join('');
    const text = `Getthought daily color ${n}\n${starText(stars)} ${inParts(parts)}\n${squares}\n${location.origin}${location.pathname}#daily`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ text });
      } catch {
        // Closing the share menu lands here too.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      shareButton.textContent = 'Copied';
      setTimeout(() => (shareButton.textContent = 'Share result'), 2000);
    } catch {
      goal.hidden = false;
      goal.textContent = text;
    }
  });

  $('[data-invite-close]').addEventListener('click', () => {
    invite.hidden = true;
    mixer.table.querySelector('[data-board]').focus({ preventScroll: true });
  });
  fillPicker();
  invite.hidden = false;

  return {
    start,
    /** Once there is paint about, the invitation makes way. The button in the bar stays. */
    begin: () => (invite.hidden = true),
    leave,
    check,
    line,
    hint,
    playing: () => !!round,
    resting: () => resting,
    /** The pile on the board has matched, even if a streak is left at its edge. */
    hit: () => !!just,
    /** A hint costs a star only until one is taken or the color is matched. */
    hintCosts: () => !!round && !hinted[at] && (!round.results[at] || retrying),
  };
}
