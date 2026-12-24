PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS events(
 cursor INTEGER PRIMARY KEY AUTOINCREMENT,
 account TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL,
 UNIQUE(account,id)
);
CREATE INDEX IF NOT EXISTS account_cursor ON events(account,cursor);
