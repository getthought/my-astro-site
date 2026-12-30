-- The leaderboard's database (Cloudflare D1, getthought-games). place keeps previews apart from the live site.
CREATE TABLE players (
  id TEXT PRIMARY KEY, -- a hash of the player's code; the code itself is never stored
  place TEXT NOT NULL,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL, -- the name without case, accents or punctuation, so no two look alike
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
-- Holds turnstile_secret, the bot check's private key.
CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
