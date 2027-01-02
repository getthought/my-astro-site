// The mixer's color games: match five colors from a painting with its painter's paints, or one color a day.
// Results are kept in this browser, and player.js keeps a copy on the server. The mixer passes in what a game needs from it, and asks it what to say.
import { mountReveal } from './color-reveal.js';
import { mountFinish } from './painting-finish.js';
import { dayNumber, pickDaily, starsFor } from './daily.js';
import { mountLeaderboard, ordinal } from './leaderboard.js';
import { mountPlayer } from './player.js';
import { MOST, better, mergeProgress, paintingTitle, standing, starsIn } from './mixer-titles.js';
import { TUBES, compare, describe, fromCode, inWords, nextPart, shortest } from './pigment.js';
import { SITE } from './places.js';
import { mountShareCard } from './share-card.js';

const STORE = 'getthought-color-games';
const FEW = 3; // more parts than this to put a pile right, and a hint says to start again
const RIGHT = 'The parts are right. Mix the pile until it is one color.';
const TRAIL = 12; // squares in a shared result

const sum = (list) => list.reduce((total, v) => total + v, 0);
const partsOf = (recipe) => sum(fromCode(recipe));
const inParts = (n) => `${n} ${n === 1 ? 'part' : 'parts'}`;
const starText = (n) => '★'.repeat(n) + '☆'.repeat(MOST - n);
const PAGE = `${SITE}/experiments/paint-mixer/`;
const named = ({ article, name }) => `${article} ${name}`; // a title, as in 'a Colorist'
const inStars = (n) => `${n} ${n === 1 ? 'star' : 'stars'}`;

const BADGE = 'Most efficient mix';
const SAVED = 'Saved. On another device, choose “Sign in” in Color games.';

/** What is in a pile, by paint, for the server to check. */
const mixOf = (amounts) => Object.fromEntries(amounts.flatMap((v, k) => (v > 0.0005 ? [[TUBES[k].id, +v.toFixed(3)]] : [])));

/** Today's number by the visitor's own calendar, so the color changes at their midnight. */
function today() {
  const now = new Date();
  return Math.max(1, dayNumber(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

/**
 * What this browser remembers. A result is { stars, parts, tries, ms, when }, though older ones only have the first two.
 *   paintings: the results so far for each painting being matched, cleared by starting it over
 *   effort: the tries and time spent on each of those colors, as { tries, ms }
 *   best: the best result ever for each color, which is what titles are worked out from
 *   day: today's color as it stands. days: the result for every daily color matched. streak: { last, days }
 */
function read() {
  let kept = {};
  try {
    kept = JSON.parse(localStorage.getItem(STORE)) ?? {};
  } catch {
    // nothing readable
  }
  const { paintings = {}, effort = {}, day = null, streak = null } = kept;
  // Visitors who played before titles start with what they had.
  const best = kept.best ?? structuredClone(paintings);
  const days = kept.days ?? (day?.stars ? { [day.n]: { stars: day.stars, parts: day.parts } } : {});
  return { paintings, effort, best, day, days, streak };
}

/**
 * mixer has { table, calm, dab, usePalette(id), restorePalette(), aim(rgb or null), matchOne(), clean(), refresh() }.
 * Returns what the mixer calls as the visitor works.
 */
export function mountGame(root, mixer) {
  const $ = (s) => root.querySelector(s);
  const { paintings, daily } = JSON.parse($('[data-games]').textContent);
  const picker = $('[data-game-picker]'),
    panel = $('[data-game]'),
    strip = $('[data-game-strip]'),
    award = $('[data-game-award]'),
    awardSave = award.querySelector('[data-award-save]'),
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
  const finish = mountFinish(won, mixer.calm);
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
  let saves = true; // whether the browser lets results be kept
  let live = false; // working on a color, so tries and time count
  let since = null; // when the clock last started, or null while it is stopped
  const me = mountPlayer({
    progress: () => ({ best: kept.best, days: kept.days, streak: kept.streak }),
    take(progress, signedIn) {
      const fresh = signedIn || !Object.keys(kept.best).length;
      Object.assign(kept, mergeProgress({ best: kept.best, days: kept.days, streak: kept.streak }, progress));
      // In a browser that is new to this player, the paintings pick up where they were.
      if (fresh) for (const [key, results] of Object.entries(kept.best)) if (key !== round?.key) kept.paintings[key] ??= structuredClone(results);
      keep();
      fillPicker();
    },
    changed() {
      fillPicker();
      board.refresh();
      if (invite.dataset.fresh) fillInvite();
      if (!round) return;
      if (!me.name()) round.place = null;
      if (round.day && !award.hidden) showPlace();
    },
  });
  const board = mountLeaderboard($('[data-board-dialog]'), me, {
    today,
    result(again) {
      const { n, stars, mix, hinted, sent } = kept.day ?? {};
      if (!stars || !mix || (sent && !again) || n !== today()) return null;
      const { tries, ms } = kept.days[n] ?? {};
      return { day: n, mix, tries, ms, hinted };
    },
    early: () => kept.day?.n === today() && !!kept.day.stars && !kept.day.mix,
    sent(day) {
      if (kept.day?.n === day) kept.day.sent = true;
      keep();
    },
  });
  const openCard = mountShareCard($('[data-card-dialog]'), mixer.dab);

  function keep() {
    try {
      localStorage.setItem(STORE, JSON.stringify(kept));
      saves = true;
    } catch {
      saves = false;
      // Private browsing can refuse. The game still works until the page closes.
    }
  }

  const color = () => round.colors[at];
  const matched = () => round.results.map(Boolean);
  const over = () => round.results.every(Boolean);
  const resultsOf = (painting) => painting.colors.map((_, i) => kept.paintings[painting.key]?.[i] ?? null);

  const effort = () => (round.effort[at] ??= { tries: 0, ms: 0 });
  /** Add up the time so far, and carry on counting if the visitor is working on a color with the page in view. */
  function clock(on = live) {
    const now = performance.now();
    if (since !== null) effort().ms += Math.round(now - since);
    live = on;
    since = live && !document.hidden ? now : null;
  }
  document.addEventListener('visibilitychange', () => {
    if (!round) return;
    clock();
    if (document.hidden) keep();
  });
  // Another tab may be playing too. Take in what it saved, so that saving here doesn't undo it.
  addEventListener('storage', (event) => {
    if (event.key !== STORE) return;
    kept = read();
    if (picker.open) fillPicker();
    fillStanding();
    if (!round) return;
    if (round.day) {
      if (kept.day?.n !== round.day) return;
      round.effort = kept.day.effort ??= [];
      trail = [...kept.day.trail];
      round.results = [kept.day.stars ? { stars: kept.day.stars, parts: kept.day.parts } : null];
    } else {
      round.effort = kept.effort[round.key] ??= [];
      round.results = resultsOf(round.painting);
    }
    showList();
    fillStanding();
    mixer.refresh();
  });
  const now = () => standing(kept, paintings, today());

  // ---- Choosing a game -----------------------------------------------------
  const starsTo = ({ left, name }) => `${inStars(left)} to ${name}.`;
  const nextLine = ({ title, next }) => (next ? starsTo(next) : 'The top title.');
  /** Everywhere the title shows outside the board: the games button, the dialog and the strip over a game. */
  function fillStanding() {
    const status = now();
    const { stars, all, title, full, colors, paintings: matched, streak } = status;
    const some = !!stars || !!Object.keys(kept.days).length;
    $('[data-play-title]').textContent = title ? `${title.name}, ${inStars(stars)}` : 'Earn a title';
    fillStrip(status);
    $('[data-standing-share]').hidden = !title;
    $('[data-standing]').hidden = !title;
    $('[data-totals]').hidden = !some;
    $('[data-standing-title]').textContent = title?.name ?? 'No title yet';
    $('[data-standing-next]').textContent = nextLine(status);
    $('[data-standing-bar]').style.setProperty('--full', full);
    $('[data-standing-saved]').textContent = me.saved()
      ? 'Saved after every match. Sign in on another device to carry on there.'
      : me.known()
        ? 'Saved after every match, and this browser remembers you. Save your progress to carry on in another one, too.'
        : saves
          ? 'Your stars save themselves in this browser after every match.'
          : 'This browser won’t save your progress, so it lasts until you close the page.';
    for (const button of root.querySelectorAll('[data-save-progress]')) button.hidden = me.saved() || !some || !me.canSave();
    $('[data-standing-how]').hidden = me.saved() || !me.canSave();
    fillSave();
    for (const button of root.querySelectorAll('[data-sign-in]')) button.hidden = me.saved() || !me.canSave() || (!!me.name() && button.closest('[data-board-dialog]'));
    $('[data-total-stars]').textContent = `${stars} of ${all}`;
    $('[data-total-colors]').textContent = colors;
    $('[data-total-paintings]').textContent = `${matched} of ${paintings.length}`;
    $('[data-total-streak]').textContent = `${streak} ${streak === 1 ? 'day' : 'days'}`;
  }
  function fillStrip(status) {
    if (!round) return;
    const { stars, title, full, streak } = status;
    const daily = !!round.day,
      done = daily && round.results[0];
    $('[data-strip-title]').textContent = daily ? (streak ? `${streak} day streak` : 'Daily color') : (title?.name ?? 'No title yet');
    $('[data-strip-next]').textContent = !daily
      ? nextLine(status)
      : done
        ? 'Come back tomorrow to keep it going.'
        : `Match today’s color to ${streak ? 'keep it going' : 'start a streak'}.`;
    const bar = $('[data-strip-bar]');
    bar.hidden = daily;
    bar.style.setProperty('--full', full);
    $('[data-strip-saved]').textContent = !saves
      ? 'This browser won’t save your progress.'
      : daily
        ? 'Saves itself in this browser.'
        : stars
          ? `${inStars(stars)}, saved in this browser`
          : 'Stars save themselves in this browser.';
  }
  function fillPicker() {
    fillStanding();
    const n = today();
    const color = pickDaily(daily, n);
    const done = kept.day?.n === n && kept.day.stars;
    for (const swatch of root.querySelectorAll('[data-daily-swatch]')) swatch.style.background = `rgb(${color.rgb})`;
    $('[data-daily-note]').textContent = done ? `Matched, ${inStars(done)}` : 'The same for everyone';
    for (const button of picker.querySelectorAll('[data-painting]')) {
      const painting = paintings.find(({ key }) => key === button.dataset.painting);
      const results = resultsOf(painting).filter(Boolean);
      button.style.setProperty('--gray', 1 - results.length / painting.colors.length);
      const title = paintingTitle(kept.best[painting.key], painting.colors.length);
      const all = painting.colors.length;
      button.querySelector('[data-painting-title]').textContent = title ?? '';
      button.querySelector('[data-progress]').textContent =
        results.length && results.length < all
          ? `${results.length} of ${all} colors`
          : title
            ? `${starsIn(kept.best[painting.key])} of ${MOST * all} stars`
            : '';
    }
  }
  function openPicker() {
    fillPicker();
    if (won.open) won.close();
    picker.showModal();
    picker.scrollTop = 0;
  }
  /** The card on the board: an invitation, a welcome back, or what was kept from the painting just left. */
  function fillInvite(left) {
    invite.dataset.fresh = left ? '' : 'yes';
    const status = now();
    const { title, stars } = status;
    const done = left && left.results.filter(Boolean).length;
    const name = left && (left.day ? `Daily color ${left.day}` : left.painting.name);
    $('[data-invite-title]').textContent = left
      ? done
        ? `${name} is saved`
        : `You left ${left.day ? 'today’s color' : name}`
      : title
        ? `You’re ${named(title)}`
        : 'Can you mix a masterpiece?';
    const progress = title ? `${inStars(stars)} so far. ${nextLine(status)}` : nextLine(status);
    $('[data-invite-note]').textContent = left
      ? `${left.day ? (done ? 'Matched for today.' : 'Not matched yet.') : `${done || 'None'} of ${left.colors.length} colors matched${done ? '' : ' yet'}.`} ${title ? `You’re ${named(title)}. ` : ''}${nextLine(status)}`
      : title
        ? `${progress} It’s all saved in this browser.`
        : 'Match colors from famous paintings with their painters’ own paints. Every match earns stars toward a title.';
    const back = $('[data-invite-back]');
    back.hidden = !left || (!!left.day && !!done);
    back.dataset.key = left?.key ?? '';
    $('[data-invite-pick]').classList.toggle('main', back.hidden);
    $('[data-invite-pick]').textContent = left && !left.day ? 'Pick another painting' : 'Pick a painting';
    $('[data-invite-daily]').hidden = !!left;
    $('[data-invite-one]').hidden = !left;
    for (const image of invite.querySelectorAll('img')) image.src = (left?.painting ?? paintings[0]).thumb;
  }
  $('[data-invite-back]').addEventListener('click', (event) => start(event.currentTarget.dataset.key));

  for (const button of root.querySelectorAll('[data-play]')) button.addEventListener('click', openPicker);
  for (const button of picker.querySelectorAll('[data-painting]'))
    button.addEventListener('click', () => {
      picker.close();
      start(button.dataset.painting);
    });
  // Out of a game, if there is one, and over to matching any color.
  for (const button of root.querySelectorAll('[data-match-one]'))
    button.addEventListener('click', () => {
      picker.close();
      leave();
      mixer.matchOne();
    });
  for (const button of root.querySelectorAll('[data-daily]'))
    button.addEventListener('click', () => {
      picker.close();
      start('daily');
    });
  for (const dialog of [picker, won, $('[data-board-dialog]'), $('[data-card-dialog]')]) {
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
    // Escape closes the dialog. Keep it from also emptying the knife.
    dialog.addEventListener('keydown', (event) => event.key === 'Escape' && event.stopPropagation());
  }

  // ---- Playing -------------------------------------------------------------
  /** Start a painting by its key, or 'daily'. Returns false if there is no such game. */
  function start(key) {
    clock(false);
    since = null;
    if (key === 'daily') {
      const n = today();
      const one = pickDaily(daily, n);
      if (kept.day?.n !== n) kept.day = { n, trail: [], hinted: false };
      round = {
        key,
        day: n,
        painting: paintings.find((painting) => painting.key === one.from),
        colors: [{ ...one, name: 'Today’s color' }],
        results: [kept.day.stars ? { stars: kept.day.stars, parts: kept.day.parts } : null],
      };
      round.effort = kept.day.effort ??= [];
      trail = [...kept.day.trail];
      hinted = [kept.day.hinted];
    } else {
      const painting = paintings.find((one) => one.key === key);
      if (!painting) return false;
      round = { key, painting, colors: painting.colors, results: resultsOf(painting), effort: (kept.effort[key] ??= []) };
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
    panel.hidden = strip.hidden = false;
    invite.hidden = award.hidden = true;
    $('[data-game-switch]').textContent = round.day ? 'Pick a painting' : 'Switch painting';
    fillStanding();
    mixer.usePalette(painting.painter);
    mixer.clean();
    const first = round.results.findIndex((result) => !result);
    pick(Math.max(0, first));
    reveal.open(painting.picture, round.colors.map(({ rgb }) => rgb), matched());
    history.replaceState(null, '', round.day ? '#daily' : `#game=${key}`);
    mixer.refresh();
    if (round.day && round.results[0]) showAward();
    if (narrow.matches) mixer.table.scrollIntoView({ block: 'start' }); // leaves room for the line under the board
    return true;
  }

  function pick(i) {
    clock(false);
    at = i;
    clock(!round.results[at]);
    lastTry = '';
    retrying = false;
    award.hidden = true;
    zoom(false);
    mixer.aim(color().rgb);
    showList();
    // Worked out before it is needed, as it can take a moment.
    const { painting } = round,
      wanted = color();
    setTimeout(() => efficient(wanted, painting), 400);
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
    clock(false);
    keep();
    round = just = null;
    zoom(false);
    panel.hidden = strip.hidden = award.hidden = true;
    fillStanding();
    if (/^#(daily|game=)/.test(location.hash)) history.replaceState(null, '', location.pathname);
    mixer.aim(null);
    mixer.restorePalette();
  }
  $('[data-game-leave]').addEventListener('click', () => {
    const left = round;
    leave();
    fillInvite(left);
    invite.hidden = false;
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
    if (!round) return;
    if (!pile) award.hidden = true; // wiped away
    if (!pile?.settled) return;
    const { score, matched: hit } = compare(pile.amounts, color().rgb);
    const parts = Math.max(pile.kinds, Math.round(sum(pile.amounts))); // a piece torn off a pile can hold less than a load of each
    const code = `${parts} ${pile.hex}`;
    if (live && (hit || !moving) && code !== lastTry) {
      lastTry = code;
      effort().tries++;
      if (round.day) trail.push(hit ? '🟩' : score >= 88 ? '🟨' : score >= 72 ? '🟧' : '⬜');
      if (round.day) kept.day.trail = trail;
      clock();
      keep();
    }
    if (!hit) {
      just = null; // they carried on past the match
      award.hidden = true;
      return;
    }
    const before = round.results[at];
    if (just && just.parts === parts) return;
    if (round.day && before) return; // the first match of the day is the one that counts
    const stars = starsFor(parts, partsOf(color().recipe), hinted[at]);
    const best = sum(efficient(color(), round.painting));
    // The card shows the best mix after a color is solved. Mixing it then still earns stars, but only finding it is worth telling people.
    const solved = !round.day && !!kept.best[round.key]?.[at];
    just = { stars, parts, score, found: parts <= best && !solved && !hinted[at], mix: pile.parts };
    clock(false);
    const result = { stars, parts, ...effort(), when: Date.now() };
    retrying = false;
    if (!before || stars > before.stars || (stars === before.stars && parts < before.parts)) {
      round.results[at] = result;
      if (round.day) {
        const run = kept.streak?.last === round.day - 1 ? kept.streak.days + 1 : 1;
        kept.streak = { last: round.day, days: run };
        kept.day = { n: round.day, trail, hinted: !!hinted[0], stars, parts, found: just.found, effort: round.effort, mix: mixOf(pile.amounts) };
        kept.days[round.day] = result;
      } else kept.paintings[round.key] = round.results;
    }
    if (!round.day) {
      const { rank, stars: had } = now();
      const best = (kept.best[round.key] ??= []);
      best[at] = better(best[at], result);
      const after = now();
      if (after.rank > rank) round.promoted = after;
      just.gained = after.stars - had;
      just.promoted = after.rank > rank;
    }
    keep();
    fillStanding();
    showAward();
    me.sync().catch(() => {});
    showList();
  }

  // ---- The match -----------------------------------------------------------
  let shown = null; // what the card is about: { onNext, onShare, single }
  let shownAt = 0;
  const awardMain = $('[data-award-main]'),
    awardNote = $('[data-award-note]');

  const known = new Map();
  /** The fewest parts that make a color of this game, as amounts. The stored recipe is sometimes a part or two longer. */
  function efficient({ rgb, recipe }, painting) {
    const key = `${rgb} ${recipe}`;
    if (!known.has(key)) known.set(key, shortest(rgb, mixer.paintsOf(painting.painter), partsOf(recipe) - 1) ?? fromCode(recipe));
    return known.get(key);
  }

  /**
   * Flood the board with the matched color, under a card that says how it went and what comes next.
   * best is the most efficient mix, or null if there is nothing to say about it, and perfect is whether they used as few parts.
   */
  function announce({ rgb, what, stars, result, note, best, perfect, next, onNext, onShare, again, single }) {
    shown = { onNext, onShare, single };
    award.style.setProperty('--match', `rgb(${rgb})`);
    $('[data-award-title]').textContent = perfect ? 'Perfect mix!' : 'Congratulations!';
    $('[data-award-what]').textContent = `You matched ${what}`;
    const row = $('[data-award-stars]');
    row.hidden = !stars;
    row.setAttribute('aria-label', `${stars} of ${MOST} stars`);
    [...row.children].forEach((star, i) => {
      star.classList.toggle('lit', i < stars);
      star.style.setProperty('--i', i);
    });
    $('[data-award-result]').textContent = result;
    awardNote.textContent = note;
    const dots = best ? best.flatMap((n, k) => Array(n).fill(TUBES[k].hex)) : [];
    $('[data-award-best]').hidden = !best;
    if (best) {
      $('[data-best-title]').textContent = perfect ? 'You used the most efficient mix there is' : `The most efficient mix takes ${inParts(dots.length)}`;
      $('[data-best-dots]').replaceChildren(...dots.map((hex) => Object.assign(document.createElement('i'), { style: `background:${hex}` })));
      $('[data-best-recipe]').textContent = describe(best);
    }
    // Kept away from the middle, where the card is.
    const paints = dots.length ? [...new Set(dots)] : ['#fff'];
    $('[data-award-splats]').replaceChildren(
      ...Array.from({ length: perfect ? 34 : 20 }, (_, i) => {
        const turn = i * 2.4,
          far = 0.72 + Math.random() * 0.5;
        const splat = document.createElement('i');
        splat.style.cssText = `--x:${Math.cos(turn) * far};--y:${Math.sin(turn) * far};--size:${18 + Math.random() * 62}px;--turn:${Math.random() * 360}deg;--late:${Math.random() * 0.2}s;background:${paints[i % paints.length]}`;
        return splat;
      }),
    );
    awardMain.textContent = next;
    $('[data-award-again]').hidden = !again;
    award.querySelector('[data-answer]').textContent = '';
    fillSave();
    award.hidden = false;
    award.scrollTop = 0;
    shownAt = performance.now();
    // Someone mixing with the keyboard is taken to the button. A mouse or finger is still on the board.
    if (mixer.table.querySelector('[data-board]').matches(':focus-visible')) awardMain.focus({ preventScroll: true });
  }
  /** The card's Save button. A single color has no stars to save, so there it saves the recipe. */
  function fillSave() {
    const recipe = !shown || shown.single || !me.canSave();
    awardSave.hidden = recipe && !mixer.hasRecipe();
    if (awardSave.hidden) return;
    const done = recipe ? mixer.recipeSaved() : me.saved();
    awardSave.disabled = done;
    awardSave.textContent = recipe ? (done ? 'Recipe saved' : 'Save recipe') : done ? 'Progress saved' : 'Save my progress';
  }
  // The match can come in the middle of a stroke, so a press meant for the paint doesn't count here.
  // Only the buttons close the card, since someone may go on stirring for a while.
  award.addEventListener(
    'click',
    (event) => {
      if (performance.now() - shownAt < 600) event.stopPropagation();
    },
    true,
  );
  const dismiss = () => {
    award.hidden = true;
    mixer.table.querySelector('[data-board]').focus({ preventScroll: true });
  };
  award.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation(); // Escape also empties the knife
    dismiss();
  });
  $('[data-award-close]').addEventListener('click', dismiss);
  awardMain.addEventListener('click', () => shown.onNext());
  $('[data-award-share]').addEventListener('click', () => shown.onShare());
  $('[data-award-again]').addEventListener('click', () => againButton.click());
  awardSave.addEventListener('click', async () => {
    const answer = award.querySelector('[data-answer]');
    if (shown.single || !me.canSave()) {
      mixer.saveRecipe();
      answer.textContent = 'It’s in your recipes, under the board.';
      return fillSave();
    }
    awardSave.disabled = true;
    answer.textContent = '';
    try {
      await me.save();
      answer.textContent = SAVED;
    } catch (error) {
      answer.textContent = error.message;
    }
    fillSave();
    answer.scrollIntoView({ block: 'nearest' }); // the card can be taller than the board
  });

  /** The color just matched, or the day's color matched earlier. */
  function showAward() {
    const { stars, parts, score, mix } = just ?? { ...round.results[0], mix: TUBES.map(({ id }) => Math.round(kept.day.mix?.[id] ?? 0)) };
    const best = efficient(color(), round.painting);
    const perfect = parts <= sum(best);
    const match = {
      rgb: color().rgb,
      stars,
      result: `${score ? `${score}% match` : 'Matched'} in ${inParts(parts)}`,
      best: perfect && sum(mix) === parts ? mix : best, // there can be more than one with as few parts
      perfect,
    };
    if (round.day) {
      announce({ ...match, what: 'today’s color', note: '', next: '', onShare: shareDay, onNext: () => board.open(!me.name()) });
      return showPlace();
    }
    const status = now();
    const earned = just.gained ? `+${inStars(just.gained)}. ` : '';
    announce({
      ...match,
      what: `${color().name} from ${round.painting.name}`,
      note: `${just.promoted ? `You’re ${named(status.title)} now. ` : ''}${earned}${nextLine(status)}`,
      next: over() ? 'See the painting' : 'Next color',
      onNext: () => nextButton.click(),
      onShare: shareColor,
      again: stars < MOST,
    });
  }

  /** The day's match on the leaderboard, or a way onto it. */
  async function showPlace() {
    const { day } = round;
    awardMain.textContent = me.name() ? 'See the leaderboard' : 'Add it to the leaderboard';
    if (!me.name()) {
      awardNote.textContent = 'Pick a nickname to put it on today’s leaderboard.';
      return;
    }
    if (!round.place) awardNote.textContent = 'Putting it on the leaderboard…';
    let trouble = '';
    try {
      const place = (await board.send())?.you?.rank;
      if (round?.day === day) round.place = place ?? round.place;
    } catch (error) {
      trouble = error.message;
    }
    if (round?.day !== day || award.hidden) return;
    awardNote.textContent = trouble || (round.place ? `You’re ${ordinal(round.place)} on today’s leaderboard.` : 'It’s on today’s leaderboard.');
  }

  let one = null; // the single color last matched, so it is announced once
  /** The same for a color that isn't part of a game. match has { rgb, score, parts, paints }, the amounts and the paints on offer, or is null. */
  function single(match) {
    if (!match) {
      if (one) award.hidden = true;
      one = null;
      return;
    }
    if (one === match.rgb) return;
    one = match.rgb;
    const parts = sum(match.parts);
    // Past eight parts the search gets slow, so a longer mix is only told about a shorter one if there is one.
    const found = shortest(match.rgb, match.paints, Math.min(parts, 8));
    const perfect = found ? parts <= sum(found) : parts <= 8;
    announce({
      rgb: match.rgb,
      what: 'the color',
      stars: 0,
      result: `${match.score}% match in ${inParts(parts)}`,
      note: '',
      best: perfect ? match.parts : found,
      perfect,
      single: true,
      next: 'Match another color',
      onNext: mixer.matchOne,
      onShare: () =>
        openCard({
          heading: 'Share your match',
          title: perfect ? 'Perfect mix!' : 'It’s a match!',
          line: `${match.score}% match in ${inParts(parts)}`,
          dab: { amounts: match.parts, badge: perfect && BADGE },
          alt: `A dab of the mixed color, a ${match.score}% match`,
          file: 'paint-mixer-match.png',
          text: perfect ? `I matched this color with the most efficient mix there is, ${inParts(parts)}. Can you?` : `I matched this color in ${inParts(parts)}. Can you?`,
          link: PAGE,
        }),
    });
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
    $('[data-game-board]').hidden = !round?.day;
    goal.hidden = !round || showing || (!!round.day && !!result);
    if (!round) return usual;
    const best = partsOf(color().recipe);
    goal.textContent = hinted[at] ? `Two stars for ${inParts(Math.ceil(best * 1.5))} or fewer` : `Three stars for ${inParts(best)} or fewer`;
    goal.dataset.short = hinted[at] ? `★★☆ in ${Math.ceil(best * 1.5)} parts` : `★★★ in ${inParts(best)}`;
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
    const again = `Wipe the board and start with ${name(recipe.indexOf(Math.max(...recipe)))}.`;
    const stray = amounts.findIndex((v, k) => v > 0.4 && !recipe[k]);
    if (stray >= 0) {
      if (compare(amounts, color().rgb).matched) return RIGHT;
      // Worth saving only if a few more parts get it there. Otherwise one hint after another leads nowhere.
      const set = recipe.flatMap((n, k) => (n ? [k] : []));
      let pile = amounts;
      let first = null;
      for (let i = 0; i < FEW; i++) {
        const next = nextPart(pile, color().rgb, set);
        if (next === null) break;
        first ??= next;
        pile = pile.map((v, k) => (k === next ? v + 1 : v));
        if (compare(pile, color().rgb).matched) return `Try one more part of ${name(first)}.`;
      }
      return `This color doesn’t need ${name(stray)}. ${again}`;
    }
    // The smallest batch of the recipe that this pile can still grow into.
    const over = recipe.map((n, k) => (n ? Math.ceil((amounts[k] - 0.4) / n) : 0));
    const batch = Math.max(1, ...over);
    const short = recipe.map((n, k) => Math.round(n * batch - amounts[k]));
    if (sum(short) <= 0) return RIGHT;
    if (batch > 1 && sum(short) > FEW) return `There’s too much ${name(over.indexOf(batch))}. ${again}`;
    const next = short.indexOf(Math.max(...short));
    return `Add ${short[next] === 1 ? 'one more part' : `${short[next]} more parts`} of ${name(next)}.`;
  }

  nextButton.addEventListener('click', () => {
    award.hidden = true;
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
    award.hidden = true;
    clock(true);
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
    const stars = starsIn(results),
      all = MOST * colors.length;
    won.querySelector('[data-won-title]').textContent = paintingTitle(results, colors.length);
    won.querySelector('[data-won-row]').replaceChildren(
      ...Array.from({ length: all }, (_, i) => {
        const star = document.createElement('span');
        star.textContent = '★';
        star.classList.toggle('lit', i < stars);
        star.style.setProperty('--i', i);
        return star;
      }),
    );
    won.querySelector('[data-won-stars]').textContent = `${stars} of ${all} stars.${stars < all ? ` ${all - stars} more ${all - stars === 1 ? 'makes' : 'make'} it a Masterpiece.` : ''}`;
    const rise = won.querySelector('[data-won-rise]');
    rise.hidden = !round.promoted;
    if (round.promoted) rise.textContent = `You’re ${named(round.promoted.title)} now.`;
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
    won.scrollTop = 0;
    finish.play(painting.picture, colors.map(({ rgb }) => rgb));
  }
  won.querySelector('[data-won-again]').addEventListener('click', () => {
    won.close();
    delete kept.paintings[round.key];
    delete kept.effort[round.key]; // the best results and the titles stay
    keep();
    start(round.key);
  });

  // ---- Sharing -------------------------------------------------------------
  function shareTitle() {
    const { title, stars, all, colors } = now();
    openCard({
      heading: `You’re ${named(title)}`,
      title: title.name,
      line: `${stars} of ${all} stars for matching colors in famous paintings`,
      chart: paintings.map(({ key, colors }) => colors.map(({ recipe }, i) => (kept.best[key]?.[i] ? fromCode(recipe) : null))),
      alt: `${title.name}, ${stars} of ${all} stars, above a dab of paint for each color matched`,
      file: `paint-mixer-${title.name.toLowerCase().replaceAll(' ', '-')}.png`,
      text: `I’m ${named(title)} in the paint mixer: ${colors} ${colors === 1 ? 'color' : 'colors'} matched and ${stars} of ${all} stars. What title can you get?`,
      link: PAGE,
    });
  }
  function sharePainting() {
    const { painting, results, colors, key } = round;
    const title = paintingTitle(results, colors.length);
    const score = `${starsIn(results)} of ${MOST * colors.length} stars`;
    openCard({
      heading: `Share your ${title === 'Finished' ? 'finished painting' : title}`,
      title,
      line: `${painting.name}, ${score}`,
      picture: painting.picture,
      results: colors.map(({ recipe }, i) => ({ amounts: fromCode(recipe), stars: results[i].stars })),
      alt: `${title}: ${painting.name}, ${score}, with a dab of each color`,
      file: `paint-mixer-${key.replace('/', '-')}.png`,
      text: `I matched five colors from ${painting.name} with ${painting.whose} paints and got ${score}. Can you beat that?`,
      link: `${PAGE}#game=${key}`,
    });
  }
  function shareColor() {
    const { painting, key } = round;
    const { name, recipe } = color();
    const { stars, parts, found } = just ?? round.results[at];
    openCard({
      heading: 'Share your match',
      title: name,
      line: `From ${painting.name}, matched in ${inParts(parts)}`,
      dab: { amounts: fromCode(recipe), stars, badge: found && BADGE },
      alt: `${name} from ${painting.name}, matched in ${inParts(parts)} for ${inStars(stars)}`,
      file: `paint-mixer-${name.toLowerCase().replace(/[^a-z]+/g, '-')}.png`,
      text: found
        ? `I found the most efficient mix for a color from ${painting.name}, in just ${inParts(parts)} of ${painting.whose} own paints. Can you?`
        : `I matched a color from ${painting.name} with ${painting.whose} own paints. ${starText(stars)} in ${inParts(parts)}. Can you?`,
      link: `${PAGE}#game=${key}`,
    });
  }
  function shareDay() {
    const { n, stars, parts, trail, found } = kept.day;
    const last = trail.slice(-TRAIL);
    const text = `Getthought daily color ${n}\n${starText(stars)} ${inParts(parts)}${found ? ', the most efficient mix' : ''}\n${trail.length > TRAIL ? '…' : ''}${last.join('')}`;
    const link = `${PAGE}#daily`;
    openCard({
      heading: 'Share today’s result',
      title: `Daily color ${n}`,
      line: `Matched in ${inParts(parts)}`,
      dab: { amounts: fromCode(round.colors[0].recipe), stars, trail: last, badge: found && BADGE },
      alt: `Daily color ${n}, matched in ${inParts(parts)} for ${inStars(stars)}`,
      file: `daily-color-${n}.png`,
      text,
      link,
      copyText: `${text}\n${link}`,
    });
  }
  shareButton.addEventListener('click', shareDay);
  for (const button of root.querySelectorAll('[data-board-open]')) button.addEventListener('click', () => board.open());
  // ---- Saving and signing in ------------------------------------------------
  /** Each of these buttons sits in a part of the page with its own line to answer on. */
  function passkeyButtons(selector, act, done) {
    for (const button of root.querySelectorAll(selector)) {
      const answer = button.closest('[data-answers]').querySelector('[data-answer]');
      button.addEventListener('click', async () => {
        button.disabled = true;
        answer.textContent = '';
        try {
          await act();
          answer.textContent = done();
        } catch (error) {
          answer.textContent = error.message;
        }
        button.disabled = false;
      });
    }
  }
  passkeyButtons('[data-save-progress]', () => me.save(), () => SAVED);
  passkeyButtons(
    '[data-sign-in]',
    async () => {
      await me.signIn();
      board.send().catch(() => {});
    },
    () => `Welcome back${me.name() ? `, ${me.name()}` : ''}.${now().stars ? ` You have ${inStars(now().stars)}.` : ''}`,
  );
  won.querySelector('[data-won-share]').addEventListener('click', sharePainting);
  $('[data-standing-share]').addEventListener('click', shareTitle);

  $('[data-invite-close]').addEventListener('click', () => {
    invite.hidden = true;
    mixer.table.querySelector('[data-board]').focus({ preventScroll: true });
  });
  keep(); // finds out whether this browser allows it
  fillPicker();
  fillInvite();
  // A lesson opens straight onto the board. The Color games button in the bar still opens it.
  invite.hidden = !!mixer.quiet;
  // Find out who this is, and send anything the server missed last time.
  me.sync()
    .then(() => board.send())
    .catch(() => {});

  return {
    start,
    /** Once there is paint about, the invitation makes way. The button in the bar stays. */
    begin() {
      invite.hidden = award.hidden = true;
      // Fresh paint on a color that is already matched is another go at it.
      if (round && !live && !(round.day && round.results[0])) clock(true);
    },
    leave,
    check,
    single,
    line,
    hint,
    playing: () => !!round,
    resting: () => resting,
    /** The pile on the board has matched, even if a streak is left at its edge. */
    hit: () => !!just,
    /** The match card is up, so the stroke that made it is over. */
    celebrating: () => !award.hidden,
    /** A hint costs a star only until one is taken or the color is matched. */
    hintCosts: () => !!round && !hinted[at] && (!round.results[at] || retrying),
  };
}
