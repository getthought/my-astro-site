-- The leaderboard's database (Cloudflare D1, getthought-games). place keeps previews apart from the live site.
CREATE TABLE players (
  id TEXT PRIMARY KEY,
  place TEXT NOT NULL,
  name TEXT NOT NULL, -- empty until they pick a nickname
  name_key TEXT NOT NULL, -- the name without case, accents or punctuation, so no two look alike. The id until there is one.
  hidden INTEGER NOT NULL DEFAULT 0, -- set to 1 to blank out a name on the board
  progress TEXT NOT NULL DEFAULT '{}',
  created INTEGER NOT NULL,
  UNIQUE (place, name_key)
);
CREATE TABLE scores (
  place TEXT NOT NULL,
  day INTEGER NOT NULL,
  player TEXT NOT NULL REFERENCES players (id),
  stars INTEGER NOT NULL,
  tries INTEGER NOT NULL,
  ms INTEGER NOT NULL,
  parts INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (place, day, player)
) WITHOUT ROWID;
CREATE INDEX scores_ranked ON scores (place, day, stars DESC, tries, ms, at);
CREATE INDEX scores_player ON scores (player);
-- The browsers a player is remembered in. id is a hash of the cookie; the cookie itself is never stored.
CREATE TABLE sessions (id TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players (id)) WITHOUT ROWID;
CREATE INDEX sessions_player ON sessions (player);
-- What a player signs in with elsewhere. Only the public half; Face ID and fingerprints never leave their device.
CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,
  player TEXT NOT NULL REFERENCES players (id),
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL,
  transports TEXT NOT NULL DEFAULT '[]'
) WITHOUT ROWID;
CREATE INDEX passkeys_player ON passkeys (player);
-- Each passkey prompt answers a fresh challenge, used once. player is empty for signing in.
CREATE TABLE challenges (id TEXT PRIMARY KEY, player TEXT NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID;
-- Holds turnstile_secret, the bot check's private key.
CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
-- Paintings saved from Wet paint. data is text only the browser reads (src/scripts/saved-format.js), size is its length.
CREATE TABLE paintings (
  id TEXT PRIMARY KEY,
  player TEXT NOT NULL REFERENCES players (id),
  title TEXT NOT NULL,
  thumb TEXT NOT NULL,
  size INTEGER NOT NULL,
  saved INTEGER NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX paintings_player ON paintings (player, saved);
CREATE INDEX paintings_size ON paintings (size);
