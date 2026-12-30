// The site's only server code: the daily color leaderboard, and a copy of a player's progress they can bring back with a code.
// Everything else is static files. A player is a nickname and a hash of their code. No email and no addresses are kept.
import { DAILY, MATCHES } from '../src/lib/matches.ts';
import { dayNumber, pickDaily, starsFor } from '../src/scripts/daily.js';
import { MOST, mergeProgress } from '../src/scripts/mixer-titles.js';
import { TUBES, compare, fromCode } from '../src/scripts/pigment.js';
import { HOUSE_UNTIL, housePlayers } from './house.js';
import { checkName } from './names.js';

const SHOWN = 25; // rows on the board
const LARGEST = 40000; // characters in a request
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // none that look alike
const CODE = 16; // letters in a code, close to 80 bits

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

function newCode() {
  let code = '';
  while (code.length < CODE) for (const byte of crypto.getRandomValues(new Uint8Array(32))) if (byte < 248 && code.length < CODE) code += LETTERS[byte % 31];
  return code.match(/.{4}/g).join('-');
}
async function idFor(code) {
  const plain = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (plain.length !== CODE) return null;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(plain));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function playerFor({ env, place }, code) {
  const id = await idFor(code);
  const player = id && (await env.DB.prepare('SELECT id, name, progress FROM players WHERE id = ? AND place = ?').bind(id, place).first());
  if (!player) throw new Problem('That code doesn’t match a player. Check it and try again.', 404);
  return player;
}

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
  board: async (site, { day, code }) => board(site, day, code ? await idFor(code) : null),

  /** A new player, or a new name for one with a code. */
  async join(site, { name, code, token, progress }) {
    const { env, place, ip } = site;
    const checked = checkName(name);
    if (checked.error) throw new Problem(checked.error);
    const taken = (error) => {
      if (/UNIQUE/.test(String(error))) throw new Problem('That nickname is taken. Try another.', 409);
      throw error;
    };
    if (code) {
      const player = await playerFor(site, code);
      await env.DB.prepare('UPDATE players SET name = ?, name_key = ? WHERE id = ?').bind(checked.name, checked.key, player.id).run().catch(taken);
      return { name: checked.name };
    }
    const secret = await env.DB.prepare("SELECT value FROM settings WHERE name = 'turnstile_secret'").first('value');
    const answer = await fetch(env.VERIFY_URL ?? 'https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret, response: String(token ?? ''), remoteip: ip }),
    }).then((r) => r.json());
    if (!answer.success) throw new Problem('The check that you’re a person didn’t go through. Try again.', 403);
    const fresh = newCode();
    await env.DB.prepare('INSERT INTO players (id, place, name, name_key, progress, created) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(await idFor(fresh), place, checked.name, checked.key, JSON.stringify(cleanProgress(progress)), Date.now())
      .run()
      .catch(taken);
    return { name: checked.name, code: fresh };
  },

  /** The day's match. The mix is worked out again here, so only one that really matches gets on the board. */
  async score(site, { code, day, mix, tries, ms, hinted }) {
    const { env, place } = site;
    const player = await playerFor(site, code);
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

  /** Put this browser's progress together with what is kept, and send back the two combined. */
  async progress(site, { code, progress }) {
    const player = await playerFor(site, code);
    const merged = mergeProgress(cleanProgress(JSON.parse(player.progress)), cleanProgress(progress));
    const text = JSON.stringify(merged);
    if (text !== player.progress) await site.env.DB.prepare('UPDATE players SET progress = ? WHERE id = ?').bind(text, player.id).run();
    return { name: player.name, progress: merged };
  },

  /** Take a player off every board and forget them. */
  async leave(site, { code }) {
    const { id } = await playerFor(site, code);
    await site.env.DB.batch([site.env.DB.prepare('DELETE FROM scores WHERE player = ?').bind(id), site.env.DB.prepare('DELETE FROM players WHERE id = ?').bind(id)]);
    return {};
  },
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const name = /^\/api\/([a-z]+)$/.exec(url.pathname)?.[1];
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
    if (!name || !Object.hasOwn(actions, name)) return reply({ error: 'Not found.' }, 404);
    if (request.method !== 'POST') return reply({ error: 'Not allowed.' }, 405);
    if (request.headers.get('origin') !== url.origin) return reply({ error: 'Not allowed.' }, 403);
    try {
      const ip = request.headers.get('cf-connecting-ip') ?? 'local'; // only for the limits, and never stored
      const limits = [env.LIMIT.limit({ key: ip })];
      if (name === 'join') limits.push(env.LIMIT_JOIN.limit({ key: ip }));
      if ((await Promise.all(limits)).some(({ success }) => !success)) throw new Problem('That’s a lot of tries. Wait a minute and try again.', 429);
      const text = await request.text();
      if (text.length > LARGEST) throw new Problem('That’s too much to save.', 413);
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        throw new Problem('That couldn’t be read.');
      }
      const place = /(^|\.)getthought\.com$/.test(url.hostname) ? 'live' : 'preview';
      return reply(await actions[name]({ env, place, ip }, body ?? {}));
    } catch (error) {
      if (error instanceof Problem) return reply({ error: error.message }, error.status);
      console.error(error);
      return reply({ error: 'The leaderboard isn’t answering. Try again later.' }, 500);
    }
  },
};
