// The daily color's leaderboard, and the player who can be on it: a nickname, and a code that brings them back elsewhere.
// The server side is in worker/index.js. Until someone picks a nickname, nothing about them leaves the browser.
const STORE = 'getthought-player';
const SITE_KEY = /(^|\.)(getthought\.com|g-251\.workers\.dev)$/.test(location.hostname) ? '0x4AAAAAAHJ9IxCfJ_NUSfCU' : '1x00000000000000000000AA'; // the second is Cloudflare's own for testing
const CHECK = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const ordinal = (n) => `${n}${{ one: 'st', two: 'nd', few: 'rd', other: 'th' }[new Intl.PluralRules('en', { type: 'ordinal' }).select(n)]}`;
const clockTime = (ms) => {
  const seconds = Math.max(1, Math.round(ms / 1000));
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  const two = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
};

async function ask(action, body) {
  let response, answer;
  try {
    response = await fetch(`/api/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    answer = await response.json();
  } catch {
    throw new Error('The leaderboard isn’t answering. Try again later.');
  }
  if (!response.ok) throw Object.assign(new Error(answer.error), { status: response.status });
  return answer;
}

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
 * game has { today(), progress(), take(progress), result(), early(), sent(), changed() }:
 *   result: today's match as the server wants it, or null. sent: called once it is on the board.
 *   early(): whether today's match was made before there was a board to send it to.
 *   take: adds progress from elsewhere to this browser's. changed: the player's name came or went.
 */
export function mountLeaderboard(dialog, game) {
  const $ = (s) => dialog.querySelector(s);
  const list = $('[data-board-rows]'),
    note = $('[data-board-note]'),
    form = $('[data-join]'),
    nameField = $('[data-join-name]'),
    joinButton = $('[data-join-send]'),
    formNote = $('[data-join-status]'),
    restoreForm = $('[data-restore]'),
    playerNote = $('[data-player-status]'),
    tabs = [...dialog.querySelectorAll('[data-board-day]')];
  let player = null; // { code, name }
  let token = '',
    widget = null,
    renaming = false,
    back = 0, // days before today
    turn = 0;

  try {
    player = JSON.parse(localStorage.getItem(STORE));
  } catch {
    // none, or none that can be read
  }
  function setPlayer(next) {
    player = next;
    try {
      if (next) localStorage.setItem(STORE, JSON.stringify(next));
      else localStorage.removeItem(STORE);
    } catch {
      // The code still shows on the page, to be written down.
    }
    showPlayer();
    game.changed();
  }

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
      const board = await ask('board', { day, code: player?.code });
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
    $('[data-player]').hidden = !player || renaming;
    form.hidden = !!player && !renaming;
    $('[data-restore-box]').hidden = !!player;
    $('[data-join-title]').textContent = renaming ? 'Change your nickname' : 'Put your name on the board';
    $('[data-join-about]').hidden = renaming;
    $('[data-join-cancel]').hidden = !renaming;
    joinButton.textContent = renaming ? 'Save' : 'Join';
    if (!player) return;
    $('[data-player-name]').textContent = player.name;
    $('[data-player-code]').textContent = player.code;
  }
  async function startCheck() {
    if (player || widget !== null || !dialog.open) return;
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
        const { name } = await ask('join', { name: nameField.value, code: player.code });
        renaming = false;
        setPlayer({ ...player, name });
      } else {
        await startCheck();
        await checked();
        if (!token) throw new Error('Still checking that you’re a person. Try again in a moment.');
        const joined = await ask('join', { name: nameField.value, token, progress: game.progress() });
        setPlayer(joined);
        await send().catch(() => {});
      }
      formNote.textContent = '';
      load().then(() => (list.querySelector('.mine') ?? dialog.firstElementChild).scrollIntoView({ block: 'center' }));
    } catch (error) {
      formNote.textContent = error.message;
    }
    // Each check is good for one try.
    if (widget && widget !== 'loading') {
      token = '';
      if (player) {
        window.turnstile.remove(widget);
        widget = null;
      } else window.turnstile.reset(widget);
    }
    joinButton.disabled = false;
  });
  $('[data-rename]').addEventListener('click', () => {
    renaming = true;
    nameField.value = player.name;
    showPlayer();
    nameField.focus();
  });
  $('[data-join-cancel]').addEventListener('click', () => {
    renaming = false;
    formNote.textContent = '';
    showPlayer();
  });
  $('[data-code-copy]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(player.code);
      playerNote.textContent = 'Copied. Keep it somewhere safe.';
    } catch {
      playerNote.textContent = 'Copying didn’t work here. Write the code down instead.';
    }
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
      await ask('leave', { code: player.code });
      setPlayer(null);
      formNote.textContent = 'Your player and scores are off the boards. Your stars are still in this browser.';
      load();
    } catch (error) {
      if (error.status === 404) setPlayer(null);
      else playerNote.textContent = error.message;
    }
  });
  restoreForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const field = restoreForm.elements.code,
      status = $('[data-restore-status]');
    status.textContent = 'Looking…';
    try {
      const code = field.value.toUpperCase().replace(/[^A-Z0-9]/g, '').match(/.{1,4}/g)?.join('-') ?? '';
      const { name, progress } = await ask('progress', { code, progress: game.progress() });
      game.take(progress, true);
      setPlayer({ code, name });
      await send().catch(() => {});
      field.value = status.textContent = '';
      playerNote.textContent = `Welcome back, ${name}. Your stars and titles are here too.`;
      load();
    } catch (error) {
      status.textContent = error.message;
    }
  });

  // ---- Keeping up ----------------------------------------------------------
  /** Send today's match, if there is one the board hasn't had. Resolves to the board, or null. */
  async function send() {
    const result = player && game.result();
    if (!result) return null;
    const board = await ask('score', { code: player.code, ...result });
    game.sent(result.day);
    return board;
  }
  /** Save the player's progress, and pick up any made in another browser. */
  async function sync() {
    if (!player) return;
    try {
      const { name, progress } = await ask('progress', { code: player.code, progress: game.progress() });
      game.take(progress);
      if (name !== player.name) setPlayer({ ...player, name });
    } catch (error) {
      if (error.status === 404) setPlayer(null); // deleted from another browser
    }
  }

  showPlayer();
  return {
    player: () => player,
    send,
    sync,
    /** Open on today's board, or at the player's part of it. */
    open(atPlayer) {
      back = 0;
      playerNote.textContent = formNote.textContent = '';
      dialog.showModal();
      dialog.scrollTop = 0;
      const ready = load();
      // Once the rows are in, or they would push it back down.
      if (!atPlayer) return;
      if (!player) nameField.focus({ preventScroll: true });
      ready.then(() => $('[data-player-part]').scrollIntoView({ block: 'start' }));
    },
  };
}
