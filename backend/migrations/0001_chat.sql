PRAGMA foreign_keys = ON;
CREATE TABLE chats (id TEXT PRIMARY KEY, created INTEGER NOT NULL);
CREATE TABLE responses (
  chat TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  response TEXT PRIMARY KEY, created INTEGER NOT NULL
);
CREATE INDEX responses_chat ON responses(chat, created);
CREATE TABLE actions (
  id TEXT PRIMARY KEY, chat TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  type TEXT NOT NULL, status TEXT NOT NULL, provider_id TEXT, created INTEGER NOT NULL
);
CREATE UNIQUE INDEX one_confirmed_action ON actions(chat, type);
CREATE TABLE limits (key TEXT PRIMARY KEY, total INTEGER NOT NULL, expires INTEGER NOT NULL);
