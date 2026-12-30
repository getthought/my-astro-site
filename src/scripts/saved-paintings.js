// The panel in Wet paint where a visitor saves a painting and comes back to one. Paintings belong to the same player as the
// paint mixer's stars: a cookie remembers them here, and a passkey brings them back in another browser.
import { checkPerson } from './person-check.js';
import { ask, mountPlayer } from './player.js';
import { setSavedCount } from './saved-count.js';

const when = (time) => new Date(time).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** art is the painting on the paper, from wet-paint.js. */
export function mountSaved({ panel, art }) {
  const $ = (s) => panel.querySelector(s);
  const saveButton = $('[data-keep-save]'),
    newButton = $('[data-keep-new]'),
    note = $('[data-keep-note]'),
    list = $('[data-keep-list]'),
    passkey = $('[data-keep-passkey]'),
    signIn = $('[data-keep-sign-in]'),
    about = $('[data-keep-about]');
  let paintings = null, // null until the server has answered
    most = 6,
    check = true,
    busy = false;
  // The stars are the mixer's business. It brings them level on its next visit.
  const me = mountPlayer({ progress: () => ({}), take() {}, changed: () => refresh() });

  function refresh() {
    const { id, fresh, any, sketch, apart } = art.now(),
      known = !!paintings?.some((one) => one.id === id),
      full = !known && paintings?.length >= most;
    saveButton.disabled = busy || !paintings || !any || full || (known && !fresh);
    saveButton.textContent = known ? (fresh ? 'Save changes' : 'Saved') : 'Save this painting';
    newButton.hidden = !known && !apart;
    newButton.disabled = busy;
    $('[data-keep-full]').hidden = !full || !any;
    $('[data-keep-full]').textContent = `You have ${most} saved paintings, which is as many as fit. Delete one to make room.`;
    $('[data-keep-sketch]').hidden = !sketch;
    const some = !!paintings?.length;
    $('[data-keep-mine]').hidden = !some;
    passkey.hidden = !some || me.saved() || !me.canSave();
    signIn.hidden = me.saved() || !me.canSave();
    about.hidden = !some;
    about.textContent = me.saved()
      ? `${me.name() ? `Saved as ${me.name()}. ` : ''}Sign in on another device to open these there.`
      : `This browser remembers you${me.name() ? ` as ${me.name()}` : ''}.${me.canSave() ? ' To open these on another device too, add Face ID, your fingerprint or your screen lock.' : ''}`;
    for (const button of list.querySelectorAll('button')) button.disabled = busy;
    for (const item of list.children) item.classList.toggle('current', item.dataset.id === id);
  }
  function take(answer) {
    if (answer.player !== undefined) me.is(answer.player);
    paintings = answer.paintings;
    most = answer.most ?? most;
    check = !paintings.length;
    setSavedCount(paintings.length);
    list.replaceChildren(...paintings.map(row));
    refresh();
  }
  function row({ id, title, thumb, saved }) {
    const item = $('[data-keep-row]').content.cloneNode(true).firstElementChild,
      open = item.querySelector('[data-open]'),
      drop = item.querySelector('[data-drop]'),
      words = `${title}, ${when(saved)}`;
    item.dataset.id = id;
    item.querySelector('img').src = thumb;
    item.querySelector('strong').textContent = title;
    item.querySelector('small').textContent = when(saved);
    open.setAttribute('aria-label', `Open ${words}`);
    drop.setAttribute('aria-label', `Delete ${words}`);
    twice(open, () => art.now().any && art.now().fresh && 'Your painting isn’t saved. Press again to open this one anyway.', () => work('Opening…', async () => art.open(id, await ask('openpainting', { id }))));
    twice(drop, () => 'Press again to delete it for good.', () =>
      work('Deleting…', async () => {
        take(await ask('droppainting', { id }));
        art.dropped(id);
        return 'Deleted.';
      }),
    );
    return item;
  }
  /** A press that would lose something says so first. warn() gives the words, or nothing if there is no need. */
  function twice(button, warn, act) {
    let sure = false;
    button.addEventListener('blur', () => {
      // Not right away: the panel would move just as something else in it is being pressed.
      const words = note.textContent;
      if (sure) setTimeout(() => note.textContent === words && (note.textContent = ''), 400);
      sure = false;
      button.classList.remove('sure');
    });
    button.addEventListener('click', () => {
      const words = !sure && warn();
      if (words) {
        button.focus(); // Safari doesn't focus a button that is pressed
        sure = true;
        button.classList.add('sure');
        note.textContent = words;
        return;
      }
      sure = false;
      button.classList.remove('sure');
      act();
    });
  }
  /** Do one thing at a time, and say how it went. */
  async function work(saying, does) {
    if (busy) return;
    busy = true;
    note.textContent = saying;
    refresh();
    try {
      note.textContent = (await does()) ?? '';
    } catch (error) {
      note.textContent = error.message;
    }
    busy = false;
    refresh();
  }

  saveButton.addEventListener('click', () =>
    work('Saving…', async () => {
      const { title, thumb, data, done, failed } = art.pack();
      try {
        const token = check ? await checkPerson($('[data-keep-check]')) : '';
        const answer = await ask('paint', { id: art.now().id, title, thumb, token }, data);
        done(answer.id);
        take(answer);
      } catch (error) {
        failed();
        throw error;
      }
      return me.saved() ? 'Saved. You can open it on any device where you sign in.' : 'Saved. It will be here when you come back.';
    }),
  );
  twice(newButton, () => art.now().fresh && 'Your changes aren’t saved. Press again to start a new one anyway.', () => {
    art.clean();
    art.close();
    art.say('A new sheet. Your saved paintings are under Save.');
  });
  passkey.addEventListener('click', () =>
    work('', async () => {
      await me.save();
      return 'Done. On another device, press Save in Wet paint and choose “Sign in”.';
    }),
  );
  signIn.addEventListener('click', () =>
    work('', async () => {
      await me.signIn();
      take(await ask('paintings'));
      return `Welcome back${me.name() ? `, ${me.name()}` : ''}.${paintings.length ? '' : ' You have no saved paintings yet.'}`;
    }),
  );

  return {
    refresh,
    /** The panel opened, so see what the server has. */
    open() {
      refresh();
      if (busy) return;
      work(paintings ? '' : 'Getting your paintings…', async () => take(await ask('paintings')));
    },
  };
}
