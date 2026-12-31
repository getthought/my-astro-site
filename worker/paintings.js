// Paintings from Wet paint, saved to a player so they can carry on in another browser.
// What a painting is made of is up to src/scripts/saved-format.js. Here it is only text, and it only goes back to whoever saved it.
export const MOST = 6; // paintings for each player
export const LARGEST = 1500000; // characters in one. The database takes 2 MB in a row.
const ROOM = 300e6; // characters in all. The database holds 500 MB, and the leaderboard needs its share.
const THUMB = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

/** A player's paintings, the latest first, without what they are made of. */
export const list = async ({ env }, player) =>
  (await env.DB.prepare('SELECT id, title, thumb, saved FROM paintings WHERE player = ? ORDER BY saved DESC').bind(player).all()).results;

/** The words and small picture that go with a painting, or null if they aren't right. */
export function cleanLabel({ id, title, thumb } = {}) {
  if (typeof thumb !== 'string' || thumb.length > 40000 || !THUMB.test(thumb)) return null;
  return { id: typeof id === 'string' ? id : '', title: String(title ?? '').slice(0, 60) || 'Painting', thumb };
}

/** Save over one of the player's paintings, or start a new one. Returns its id, or what stopped it: 'full' for the player, 'crowded' for the site. */
export async function store({ env }, player, { id, title, thumb }, data) {
  const now = Date.now();
  if (id) {
    const old = await env.DB.prepare('UPDATE paintings SET title = ?, thumb = ?, data = ?, size = ?, saved = ? WHERE id = ? AND player = ? RETURNING id')
      .bind(title, thumb, data, data.length + thumb.length, now, id, player)
      .first();
    if (old) return { id };
  }
  const { mine, all } = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM paintings WHERE player = ?) AS mine, (SELECT COALESCE(SUM(size), 0) FROM paintings) AS "all"').bind(player).first();
  if (mine >= MOST) return { problem: 'full' };
  if (all > ROOM) return { problem: 'crowded' };
  const fresh = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO paintings (id, player, title, thumb, data, size, saved) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(fresh, player, title, thumb, data, data.length + thumb.length, now).run();
  return { id: fresh };
}

export const open = ({ env }, player, id) => env.DB.prepare('SELECT data FROM paintings WHERE id = ? AND player = ?').bind(String(id), player).first('data');
export const remove = ({ env }, player, id) => env.DB.prepare('DELETE FROM paintings WHERE id = ? AND player = ?').bind(String(id), player).run();
/** Someone signed in, so what they saved in this browser before that goes with them, even if it makes more than MOST. */
export const handOver = ({ env }, from, to) => env.DB.prepare('UPDATE paintings SET player = ? WHERE player = ?').bind(to, from).run();
