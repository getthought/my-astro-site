// Who is playing. A cookie from the server remembers them in this browser from their first match on. It can't be read here,
// and unlike everything else a page keeps, Safari doesn't clear it after a week away. A passkey brings them back in another browser.
// The server side is in worker/index.js.
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';

const STORE = 'getthought-player'; // what the server last said, so the page can show it right away

/** more: text to send after the first line, for a painting. */
export async function ask(action, body = {}, more) {
  let response, answer;
  try {
    response = await fetch(`/api/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) + (more ? `\n${more}` : '') });
    answer = await response.json();
  } catch {
    throw new Error('The site isn’t answering. Try again later.');
  }
  if (!response.ok) throw Object.assign(new Error(answer.error), { status: response.status });
  return answer;
}

/** game has { progress(), take(progress, signedIn), changed() }. take adds progress from elsewhere to this browser's. changed: the player did. */
export function mountPlayer(game) {
  let player = null; // { name, saved }, where name is empty until they join the leaderboard
  let quiet = false; // they asked to be forgotten
  let line = Promise.resolve(); // one request at a time, so a new visitor doesn't become two players

  try {
    ({ player = null, quiet = false } = JSON.parse(localStorage.getItem(STORE)) ?? {});
  } catch {
    // none, or none that can be read
  }
  function set(next) {
    const same = JSON.stringify(next) === JSON.stringify(player);
    player = next;
    if (next) quiet = false;
    try {
      localStorage.setItem(STORE, JSON.stringify({ player, quiet }));
    } catch {
      // The cookie still does its work.
    }
    if (!same) game.changed();
  }
  const inLine = (step) => {
    const mine = line.then(step);
    line = mine.catch(() => {});
    return mine;
  };
  const settle = ({ player: next, progress }, signedIn) => {
    if (progress) game.take(progress, signedIn);
    set(next);
  };

  /** What went wrong with a passkey, in words for the visitor. */
  const explain = (error, cancelled) => (error.name === 'NotAllowedError' || error.name === 'AbortError' ? new Error(cancelled) : error.status || !error.name || error.name === 'Error' ? error : new Error('That didn’t work in this browser.'));

  return {
    known: () => !!player,
    name: () => player?.name ?? '',
    saved: () => !!player?.saved,
    /** The server answered some other request with who this is. */
    is: (next) => set(next),
    canSave: () => !!window.PublicKeyCredential,
    sync: () => inLine(async () => settle(await ask('sync', { progress: game.progress(), quiet }))),
    join: (name, token) => inLine(async () => settle(await ask('join', { name, token, progress: game.progress() }))),
    /** Keep the progress behind a passkey: Face ID, a fingerprint or whatever unlocks the device. */
    async save() {
      if (!player) await this.sync();
      if (!player) throw new Error('Match a color first, so there is something to save.');
      const optionsJSON = await ask('savestart');
      let response;
      try {
        response = await startRegistration({ optionsJSON });
      } catch (error) {
        if (error.name === 'InvalidStateError') return set({ ...player, saved: true }); // this device has one already
        throw explain(error, 'Nothing was saved. Try again whenever you like.');
      }
      settle(await ask('save', { response }));
    },
    async signIn() {
      const optionsJSON = await ask('signinstart');
      let response;
      try {
        response = await startAuthentication({ optionsJSON });
      } catch (error) {
        throw explain(error, 'You’re not signed in. This works if you saved your progress before.');
      }
      await inLine(async () => settle(await ask('signin', { response, progress: game.progress() }), true));
    },
    async leave() {
      settle(await ask('leave'));
      quiet = true;
      set(null);
    },
  };
}
