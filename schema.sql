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
CREATE TABLE IF NOT EXISTS ai_config(account TEXT PRIMARY KEY,secret BLOB NOT NULL,model TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS libraries(account TEXT PRIMARY KEY,rev INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS books(account TEXT,id TEXT,title TEXT,enabled INTEGER,PRIMARY KEY(account,id));
CREATE TABLE IF NOT EXISTS chapters(account TEXT,id TEXT,book TEXT,title TEXT,enabled INTEGER,PRIMARY KEY(account,id));
CREATE TABLE IF NOT EXISTS private_words(account TEXT,id TEXT,spelling TEXT,payload TEXT,PRIMARY KEY(account,id),UNIQUE(account,spelling));
CREATE TABLE IF NOT EXISTS membership(account TEXT,chapter TEXT,word TEXT,PRIMARY KEY(account,chapter,word));
