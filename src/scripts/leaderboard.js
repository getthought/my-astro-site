// The daily color's leaderboard, where a player goes by a nickname. The server side is in worker/index.js.
import { ask } from './player.js';

const SITE_KEY = /(^|\.)(getthought\.com|g-251\.workers\.dev)$/.test(location.hostname) ? '0x4AAAAAAHJ9IxCfJ_NUSfCU' : '1x00000000000000000000AA'; // the second is Cloudflare's own for testing
const CHECK = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const ordinal = (n) => `${n}${{ one: 'st', two: 'nd', few: 'rd', other: 'th' }[new Intl.PluralRules('en', { type: 'ordinal' }).select(n)]}`;
const clockTime = (ms) => {
  const seconds = Math.max(1, Math.round(ms / 1000));
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  const two = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
};

let loading = null;
/** Cloudflare's check that a visitor is a person. Only loaded for someone who is picking a nickname. */
const loadCheck = () =>
  (loading ??= new Promise((done, fail) => {
    const script = document.createElement('script');
    script.src = CHECK;
    script.onload = () => done(window.turnstile);
    script.onerror = () => {
      loading = null;
      script.remove();
      fail(new Error('The check that you’re a person couldn’t load. An ad blocker may be stopping it.'));
    };
    document.head.append(script);
  }));

/**
 * me is the player, from player.js. game has { today(), result(), early(), sent(day) }:
 *   result(again): today's match as the server wants it, or null if there is none or it has been sent. again: even if it has.
 *   early(): whether today's match was made before there was a board to send it to.
 *   sent: called once the match is on the board.
 */
export function mountLeaderboard(dialog, me, game) {
  const $ = (s) => dialog.querySelector(s);
  const list = $('[data-board-rows]'),
    note = $('[data-board-note]'),
    form = $('[data-join]'),
    nameField = $('[data-join-name]'),
    joinButton = $('[data-join-send]'),
    formNote = $('[data-join-status]'),
    playerNote = $('[data-player-status]'),
    tabs = [...dialog.querySelectorAll('[data-board-day]')];
  let token = '',
    widget = null,
    renaming = false,
    back = 0, // days before today
    turn = 0;

  // ---- The board -----------------------------------------------------------
  function drawRows({ rows, you, players, day }) {
    const row = ({ name, stars, tries, ms, house, you: mine }, place) => {
      const item = $('[data-board-row]').content.cloneNode(true).firstElementChild;
      item.classList.toggle('mine', !!mine);
      item.querySelector('[data-place]').textContent = place;
      item.querySelector('[data-name]').textContent = name;
      item.querySelector('[data-house]').hidden = !house;
      item.querySelector('[data-stars]').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      item.querySelector('[data-stars]').setAttribute('aria-label', `${stars} of 3 stars`);
      item.querySelector('[data-tries]').textContent = `${tries} ${tries === 1 ? 'try' : 'tries'}`;
      item.querySelector('[data-time]').textContent = clockTime(ms);
      return item;
    };
    list.replaceChildren(...rows.map((one, i) => row(one, i + 1)));
    if (you && !rows.some((one) => one.you)) list.append(row({ ...you, you: true }, you.rank));
    const count = players ? `${players} ${players === 1 ? 'player' : 'players'}${day === game.today() ? ' so far' : ''}. ` : day === game.today() ? 'No players yet today, so be the first. ' : 'No players that day. ';
    note.textContent = count + (rows.some((one) => one.house) ? 'The ones marked House are made up by us, to give you someone to beat.' : '');
    if (day === game.today() && !you && game.early()) note.textContent += ' You matched today’s color before the board opened, so your first place on it can be tomorrow’s.';
  }
  async function load() {
    const mine = ++turn;
    const day = game.today() - back;
    $('[data-board-title]').textContent = `Daily color ${day}`;
    tabs.forEach((tab) => {
      tab.setAttribute('aria-pressed', String(+tab.dataset.boardDay === back));
      tab.hidden = game.today() - tab.dataset.boardDay < 1;
    });
    list.replaceChildren();
    note.textContent = 'Getting the scores…';
    try {
      const board = await ask('board', { day });
      if (mine === turn) drawRows(board);
    } catch (error) {
      if (mine === turn) note.textContent = error.message;
    }
  }
  tabs.forEach((tab) =>
    tab.addEventListener('click', () => {
      back = +tab.dataset.boardDay;
      load();
    }),
  );

  // ---- The player ----------------------------------------------------------
  function showPlayer() {
    const name = me.name();
    $('[data-player]').hidden = !name || renaming;
    form.hidden = !!name && !renaming;
    $('[data-join-title]').textContent = renaming ? 'Change your nickname' : 'Put your name on the board';
    $('[data-join-about]').hidden = renaming;
    $('[data-join-cancel]').hidden = !renaming;
    joinButton.textContent = renaming ? 'Save' : 'Join';
    $('[data-player-name]').textContent = name;
    $('[data-player-about]').textContent = me.saved() ? 'Your progress is saved. Sign in on another device to carry on there.' : 'This browser remembers you. Save your progress to carry on in another one.';
  }
  async function startCheck() {
    if (me.name() || widget !== null || !dialog.open) return;
    widget = 'loading';
    try {
      const turnstile = await loadCheck();
      widget = turnstile.render($('[data-check]'), {
        sitekey: SITE_KEY,
        action: 'join',
        appearance: 'interaction-only',
        callback: (given) => (token = given),
        'expired-callback': () => (token = ''),
        'error-callback': () => {
          token = '';
          formNote.textContent = 'The check that you’re a person didn’t go through. Reload the page and try again.';
          return true;
        },
      });
    } catch (error) {
      widget = null;
      formNote.textContent = error.message;
    }
  }
  const checked = async () => {
    for (let i = 0; i < 100 && !token; i++) await new Promise((next) => setTimeout(next, 100));
  };

  nameField.addEventListener('focus', startCheck);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    joinButton.disabled = true;
    formNote.textContent = renaming ? '' : 'Joining…';
    try {
      if (renaming) {
        await me.join(nameField.value);
        renaming = false;
        showPlayer();
      } else {
        await startCheck();
        await checked();
        if (!token) throw new Error('Still checking that you’re a person. Try again in a moment.');
        await me.join(nameField.value, token);
        await send(true).catch(() => {});
      }
      formNote.textContent = '';
      load().then(() => (list.querySelector('.mine') ?? dialog.firstElementChild).scrollIntoView({ block: 'center' }));
    } catch (error) {
      formNote.textContent = error.message;
    }
    // Each check is good for one try.
    if (widget && widget !== 'loading') {
      token = '';
      if (me.name()) {
        window.turnstile.remove(widget);
        widget = null;
      } else window.turnstile.reset(widget);
    }
    joinButton.disabled = false;
  });
  $('[data-rename]').addEventListener('click', () => {
    renaming = true;
    nameField.value = me.name();
    showPlayer();
    nameField.focus();
  });
  $('[data-join-cancel]').addEventListener('click', () => {
    renaming = false;
    formNote.textContent = '';
    showPlayer();
  });
  const leaveButton = $('[data-leave-board]');
  const calmLeave = () => {
    leaveButton.dataset.sure = '';
    leaveButton.textContent = 'Delete my player';
  };
  leaveButton.addEventListener('blur', calmLeave);
  leaveButton.addEventListener('click', async () => {
    if (!leaveButton.dataset.sure) {
      leaveButton.dataset.sure = 'yes';
      leaveButton.textContent = 'Delete it? Press again';
      return;
    }
    calmLeave();
    try {
      await me.leave();
      formNote.textContent = 'Your player and scores are gone. Your stars are still in this browser.';
      load();
    } catch (error) {
      playerNote.textContent = error.message;
    }
  });

  // ---- Keeping up ----------------------------------------------------------
  /** Send today's match, if there is one the board hasn't had. Resolves to the board, or null. */
  async function send(again) {
    const result = me.name() && game.result(again);
    if (!result) return null;
    const board = await ask('score', result);
    game.sent(result.day);
    return board;
  }

  showPlayer();
  return {
    send,
    /** The player changed. */
    refresh() {
      showPlayer();
      if (dialog.open) load();
    },
    /** Open on today's board, or at the player's part of it. */
    open(atPlayer) {
      back = 0;
      playerNote.textContent = formNote.textContent = '';
      dialog.showModal();
      dialog.scrollTop = 0;
      const ready = load();
      // Once the rows are in, or they would push it back down.
      if (!atPlayer) return;
      if (!me.name()) nameField.focus({ preventScroll: true });
      ready.then(() => $('[data-player-part]').scrollIntoView({ block: 'start' }));
    },
  };
}
