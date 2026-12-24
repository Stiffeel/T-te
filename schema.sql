PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS sessions(keyhash TEXT PRIMARY KEY,account TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS resets(account TEXT PRIMARY KEY,version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS speech(account TEXT PRIMARY KEY,secret BLOB NOT NULL,region TEXT,voice TEXT,ceiling INTEGER,revision TEXT);
CREATE TABLE IF NOT EXISTS clips(account TEXT,text TEXT,voice TEXT,data BLOB,PRIMARY KEY(account,text,voice));
CREATE TABLE IF NOT EXISTS quota(account TEXT,day TEXT,used INTEGER,PRIMARY KEY(account,day));
CREATE TABLE IF NOT EXISTS events(
 cursor INTEGER PRIMARY KEY AUTOINCREMENT,
 account TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL,
 UNIQUE(account,id)
);
CREATE INDEX IF NOT EXISTS account_cursor ON events(account,cursor);
