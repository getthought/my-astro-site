// The site's only server code: the daily color leaderboard, a copy of each player's progress, and the paintings they save.
// Everything else is static files. A cookie remembers the player, and a passkey brings them back in another browser.
// A nickname is only needed for the leaderboard. No email and no addresses are kept.
import { DAILY, MATCHES } from '../src/lib/matches.ts';
import { dayNumber, pickDaily, starsFor } from '../src/scripts/daily.js';
import { MOST, mergeProgress } from '../src/scripts/mixer-titles.js';
import { TUBES, compare, fromCode } from '../src/scripts/pigment.js';
import { HOUSE_UNTIL, housePlayers } from './house.js';
import { checkName } from './names.js';
import * as paintings from './paintings.js';
import { save, saveOptions, signIn, signInOptions } from './passkeys.js';

const SHOWN = 25; // rows on the board
const LARGEST = 60000; // characters in a request, leaving out a painting
const COOKIE = '__Secure-getthought-player';
const REMEMBERED = 400 * 86400; // seconds, the longest a browser keeps a cookie. Every visit starts it again.

class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;
const total = (list) => list.reduce((sum, v) => sum + v, 0);
/** The latest day anywhere on Earth. Days go by the visitor's own calendar, so it can be a day ahead of UTC. */
const latestDay = () => dayNumber(Math.floor((Date.now() + 14 * 36e5) / 864e5) * 864e5);
const earliestToday = () => dayNumber(Math.floor((Date.now() - 12 * 36e5) / 864e5) * 864e5);

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const newSecret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (text) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));

/** On getthought.com the cookie is shared with www, and a preview keeps its own. */
function setCookie({ url, headers }, secret) {
  const shared = /(^|\.)getthought\.com$/.test(url.hostname) ? ' Domain=getthought.com;' : '';
  headers.set('set-cookie', `${COOKIE}=${secret}; Path=/;${shared} Max-Age=${secret ? REMEMBERED : 0}; HttpOnly; Secure; SameSite=Lax`);
}
/** The player this browser is remembered as, or null. */
async function whoIs({ env, place, secret }) {
  if (!secret) return null;
  return env.DB.prepare(
    `SELECT p.id, p.name, p.progress, EXISTS (SELECT 1 FROM passkeys k WHERE k.player = p.id) AS saved
     FROM sessions s JOIN players p ON p.id = s.player WHERE s.id = ? AND p.place = ?`,
  )
    .bind(await hash(secret), place)
    .first();
}
async function needPlayer(site) {
  const player = await whoIs(site);
  if (!player) throw new Problem('This browser isn’t remembered any more. Reload the page and try again.', 401);
  return player;
}
/** Remember this browser as a player from now on. */
async function startSession(site, id) {
  const secret = newSecret();
  await site.env.DB.prepare('INSERT INTO sessions (id, player) VALUES (?, ?)').bind(await hash(secret), id).run();
  setCookie(site, secret);
}
async function newPlayer(site, progress) {
  const { env, place } = site;
  await limitNew(site);
  const id = newSecret().slice(0, 32);
  const player = { id, name: '', progress: JSON.stringify(cleanProgress(progress)), saved: 0 };
  await env.DB.prepare('INSERT INTO players (id, place, name, name_key, progress, created) VALUES (?, ?, ?, ?, ?, ?)').bind(id, place, '', id, player.progress, Date.now()).run();
  await startSession(site, id);
  return player;
}
const busy = () => new Problem('That’s a lot of tries. Wait a minute and try again.', 429);
/** The check that a visitor is a person, from the token their browser was given. */
async function needPerson({ env, ip }, token) {
  const secret = await env.DB.prepare("SELECT value FROM settings WHERE name = 'turnstile_secret'").first('value');
  const answer = await fetch(env.VERIFY_URL ?? 'https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret, response: String(token ?? ''), remoteip: ip }),
  }).then((r) => r.json());
  if (!answer.success) throw new Problem('The check that you’re a person didn’t go through. Try again.', 403);
}
async function limitNew({ env, ip }) {
  if (!(await env.LIMIT_JOIN.limit({ key: ip })).success) throw busy();
}
/** Put a browser's progress together with what is kept, and answer with the two combined. */
async function mergeInto({ env }, player, progress) {
  const merged = mergeProgress(cleanProgress(JSON.parse(player.progress)), cleanProgress(progress));
  const text = JSON.stringify(merged);
  if (text !== player.progress) await env.DB.prepare('UPDATE players SET progress = ? WHERE id = ?').bind(text, player.id).run();
  return { player: { name: player.name, saved: !!player.saved }, progress: merged };
}
const forget = ({ env }, id) =>
  env.DB.batch(['scores', 'paintings', 'sessions', 'passkeys'].map((table) => env.DB.prepare(`DELETE FROM ${table} WHERE player = ?`).bind(id)).concat(env.DB.prepare('DELETE FROM players WHERE id = ?').bind(id)));

/** Keep only what progress is made of, so nothing else can be stored. */
function cleanProgress(given) {
  const time = (v) => (Number.isFinite(v) && v >= 0 && v < 1e14 ? Math.round(v) : undefined);
  const result = (r) =>
    r && whole(r.stars, 1, MOST) && whole(r.parts, 1, 500) ? { stars: r.stars, parts: r.parts, tries: whole(r.tries, 1, 1e5) ? r.tries : undefined, ms: time(r.ms), when: time(r.when) } : null;
  const best = {};
  for (const [key, colors] of Object.entries(MATCHES)) {
    const list = given?.best?.[key];
    if (Array.isArray(list)) best[key] = colors.map((_, i) => result(list[i]));
  }
  const days = {};
  const last = latestDay();
  for (const [day, r] of Object.entries(given?.days ?? {})) if (whole(+day, 1, last) && result(r)) days[+day] = result(r);
  const s = given?.streak;
  return { best, days, streak: s && whole(s.last, 1, last) && whole(s.days, 1, s.last) ? { last: s.last, days: s.days } : null };
}

async function board({ env, place }, day, id) {
  if (!whole(day, 1, latestDay())) throw new Problem('There is no board for that day.');
  const [top, count, mine] = await env.DB.batch([
    env.DB.prepare(
      `SELECT s.player, s.stars, s.tries, s.ms, CASE p.hidden WHEN 1 THEN 'Player' ELSE p.name END AS name FROM scores s JOIN players p ON p.id = s.player
       WHERE s.place = ? AND s.day = ? ORDER BY s.stars DESC, s.tries, s.ms, s.at LIMIT ?`,
    ).bind(place, day, SHOWN),
    env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE place = ? AND day = ?').bind(place, day),
    env.DB.prepare(
      `SELECT m.stars, m.tries, m.ms, p.name, (SELECT COUNT(*) FROM scores s WHERE s.place = m.place AND s.day = m.day
       AND (-s.stars, s.tries, s.ms, s.at) < (-m.stars, m.tries, m.ms, m.at)) AS ahead
       FROM scores m JOIN players p ON p.id = m.player WHERE m.place = ? AND m.day = ? AND m.player = ?`,
    ).bind(place, day, id ?? ''),
  ]);
  const players = count.results[0].n;
  const house = players < HOUSE_UNTIL ? housePlayers(day) : [];
  const ahead = (a, b) => b.stars - a.stars || a.tries - b.tries || a.ms - b.ms;
  const rows = top.results.map(({ player, ...row }) => ({ ...row, you: player === id || undefined }));
  // Sorting keeps the order of equals, so real players stay in front of the house.
  const list = [...rows, ...house].sort(ahead).slice(0, SHOWN);
  const me = mine.results[0];
  return {
    day,
    players,
    rows: list,
    you: me ? { name: me.name, stars: me.stars, tries: me.tries, ms: me.ms, rank: me.ahead + house.filter((h) => ahead(h, me) < 0).length + 1 } : null,
  };
}

const actions = {
  board: async (site, { day }) => board(site, day, (await whoIs(site))?.id),

  /**
   * Every visit and every match. Brings this browser and the server level, and remembers someone new once they have matched a color.
   * quiet: they asked to be forgotten, so don't start over.
   */
  async sync(site, { progress, quiet }) {
    let player = await whoIs(site);
    if (player) setCookie(site, site.secret);
    else {
      const { best, days } = cleanProgress(progress);
      if (quiet || !(Object.keys(days).length || Object.values(best).flat().some(Boolean))) return { player: null };
      player = await newPlayer(site, progress);
    }
    return mergeInto(site, player, progress);
  },

  /** A nickname for the leaderboard, or a new one. */
  async join(site, { name, token, progress }) {
    const { env } = site;
    const checked = checkName(name);
    if (checked.error) throw new Problem(checked.error);
    let player = await whoIs(site);
    if (!player?.name) {
      await limitNew(site);
      await needPerson(site, token);
    }
    player ??= await newPlayer(site, progress);
    await env.DB.prepare('UPDATE players SET name = ?, name_key = ? WHERE id = ?')
      .bind(checked.name, checked.key, player.id)
      .run()
      .catch((error) => {
        if (/UNIQUE/.test(String(error))) throw new Problem('That nickname is taken. Try another.', 409);
        throw error;
      });
    return { player: { name: checked.name, saved: !!player.saved } };
  },

  /** The day's match. The mix is worked out again here, so only one that really matches gets on the board. */
  async score(site, { day, mix, tries, ms, hinted }) {
    const { env, place } = site;
    const player = await needPlayer(site);
    if (!player.name) throw new Problem('Pick a nickname first.');
    if (!whole(day, Math.max(1, earliestToday()), latestDay())) throw new Problem('That day’s board has closed.');
    const target = pickDaily(DAILY, day);
    const amounts = TUBES.map(({ id }) => mix?.[id] ?? 0);
    const parts = Math.round(total(amounts));
    if (amounts.some((v) => !Number.isFinite(v) || v < 0) || parts < 1 || parts > 200) throw new Problem('That mix doesn’t add up.');
    const rgb = [1, 3, 5].map((i) => parseInt(target.hex.slice(i, i + 2), 16));
    if (!compare(amounts, rgb).matched) throw new Problem('That mix doesn’t match today’s color.');
    // Tries and time can only be taken on trust, within what a hand can do.
    if (!whole(tries, 1, 10000) || !whole(ms, 1500, 1728e5)) throw new Problem('That result doesn’t add up.');
    const stars = starsFor(parts, total(fromCode(target.recipe)), !!hinted);
    await env.DB.prepare('INSERT OR IGNORE INTO scores (place, day, player, stars, tries, ms, parts, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(place, day, player.id, stars, tries, ms, parts, Date.now())
      .run();
    return board(site, day, player.id);
  },

  /** Saving with a passkey takes two requests, before and after the browser asks for a face or a finger. So does signing in. */
  savestart: async (site) => saveOptions(site, await needPlayer(site)),
  async save(site, { response }) {
    const player = await needPlayer(site);
    if (!(await save(site, player, response))) throw new Problem('That didn’t go through. Try again.');
    return { player: { name: player.name, saved: true } };
  },
  signinstart: (site) => signInOptions(site),
  async signin(site, { response, progress }) {
    const id = await signIn(site, response);
    if (!id) throw new Problem('That passkey doesn’t belong to a player here.', 404);
    const before = await whoIs(site);
    if (before?.id !== id) {
      await startSession(site, id);
      if (before && !before.saved) await paintings.handOver(site, before.id, id);
      // With that, this browser's own unnamed player has nothing the other won't have in a moment.
      if (before && !before.name && !before.saved) await forget(site, before.id);
    }
    const player = await site.env.DB.prepare('SELECT id, name, progress, 1 AS saved FROM players WHERE id = ?').bind(id).first();
    return mergeInto(site, player, progress);
  },

  /** What someone has saved from Wet paint. check: the first one takes a check that they're a person. */
  async paintings(site) {
    const player = await whoIs(site);
    if (!player) return { player: null, paintings: [], most: paintings.MOST, check: true };
    setCookie(site, site.secret);
    const saved = await paintings.list(site, player.id);
    return { player: { name: player.name, saved: !!player.saved }, paintings: saved, most: paintings.MOST, check: !saved.length };
  },
  /** Comes as a line about the painting, then the painting. */
  async paint(site, { token, ...given }, data) {
    const label = paintings.cleanLabel(given);
    if (!label || !data) throw new Problem('That painting couldn’t be read.');
    if (!(await site.env.LIMIT_JOIN.limit({ key: site.ip })).success) throw busy();
    let player = await whoIs(site);
    if (!player || !(await paintings.list(site, player.id)).length) await needPerson(site, token);
    player ??= await newPlayer(site);
    const { id, problem } = await paintings.store(site, player.id, label, data);
    if (problem === 'full') throw new Problem(`You have ${paintings.MOST} saved paintings, which is as many as fit. Delete one to make room.`, 409);
    if (problem) throw new Problem('There’s no room for more paintings at the moment. Yours is still here, so you can finish it and save the picture.', 507);
    return { id, player: { name: player.name, saved: !!player.saved }, paintings: await paintings.list(site, player.id) };
  },
  async openpainting(site, { id }) {
    const data = await paintings.open(site, (await needPlayer(site)).id, id);
    if (!data) throw new Problem('That painting isn’t there any more.', 404);
    return new Response(data, { headers: { ...Object.fromEntries(site.headers), 'content-type': 'application/json' } });
  },
  async droppainting(site, { id }) {
    const player = await needPlayer(site);
    await paintings.remove(site, player.id, id);
    return { paintings: await paintings.list(site, player.id) };
  },

  /** Take a player off every board and forget them, in every browser. */
  async leave(site) {
    const player = await whoIs(site);
    if (player) await forget(site, player.id);
    setCookie(site, '');
    return { player: null };
  },
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const name = /^\/api\/([a-z]+)$/.exec(url.pathname)?.[1];
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const headers = new Headers({ 'cache-control': 'no-store' });
    const reply = (body, status = 200) => Response.json(body, { status, headers });
    if (!name || !Object.hasOwn(actions, name)) return reply({ error: 'Not found.' }, 404);
    if (request.method !== 'POST') return reply({ error: 'Not allowed.' }, 405);
    if (request.headers.get('origin') !== url.origin) return reply({ error: 'Not allowed.' }, 403);
    try {
      const ip = request.headers.get('cf-connecting-ip') ?? 'local'; // only for the limits, and never stored
      if (!(await env.LIMIT.limit({ key: ip })).success) throw busy();
      const text = await request.text();
      // Only a painting has a second part, after the first line.
      const [first, rest] = name === 'paint' && text.includes('\n') ? [text.slice(0, text.indexOf('\n')), text.slice(text.indexOf('\n') + 1)] : [text];
      if (first.length > LARGEST || rest?.length > paintings.LARGEST) throw new Problem('That’s too much to save.', 413);
      let body;
      try {
        body = JSON.parse(first);
      } catch {
        throw new Problem('That couldn’t be read.');
      }
      const place = /(^|\.)getthought\.com$/.test(url.hostname) ? 'live' : 'preview';
      const secret = new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})`).exec(request.headers.get('cookie') ?? '')?.[1];
      const answer = await actions[name]({ env, place, ip, url, headers, secret }, body ?? {}, rest);
      return answer instanceof Response ? answer : reply(answer);
    } catch (error) {
      if (error instanceof Problem) return reply({ error: error.message }, error.status);
      console.error(error);
      return reply({ error: 'The site isn’t answering. Try again later.' }, 500);
    }
  },
};
