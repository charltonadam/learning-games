CREATE TABLE kids (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  emoji TEXT NOT NULL,
  added INTEGER NOT NULL
);

-- One row per boy per game. rev changes on every write; a device sends back the
-- rev it last saw, which is how the Worker notices two devices disagreeing.
CREATE TABLE saves (
  kid    TEXT NOT NULL,
  key    TEXT NOT NULL,
  value  TEXT NOT NULL,
  rev    INTEGER NOT NULL,
  played INTEGER NOT NULL,
  PRIMARY KEY (kid, key)
);

-- Older copies: whichever side lost a disagreement, plus about one an hour.
CREATE TABLE history (
  id       INTEGER PRIMARY KEY,
  kid      TEXT NOT NULL,
  key      TEXT NOT NULL,
  value    TEXT NOT NULL,
  played   INTEGER NOT NULL,
  saved_at INTEGER NOT NULL,
  reason   TEXT NOT NULL
);
CREATE INDEX history_by_save ON history (kid, key, saved_at);
