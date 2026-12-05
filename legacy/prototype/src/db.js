const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'app.db'));
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price REAL NOT NULL,
  condition TEXT NOT NULL DEFAULT 'good',
  ebay_category_id TEXT,
  photos TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',        -- active | sold
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  status TEXT NOT NULL,                          -- posted | ended | error | remove_manually
  external_id TEXT,
  extra TEXT,
  url TEXT,
  error TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(item_id, platform)
);
CREATE TABLE IF NOT EXISTS threads (
  id INTEGER PRIMARY KEY,
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,                     -- platform-specific conversation key
  item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
  buyer TEXT,
  subject TEXT,
  meta TEXT NOT NULL DEFAULT '{}',               -- whatever the adapter needs to reply
  unread INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(platform, external_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,                       -- in | out
  body TEXT NOT NULL,
  external_id TEXT UNIQUE,
  sent_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

/** Insert an inbound message, creating/updating its thread. Returns true if new. */
function ingestMessage({ platform, threadKey, itemId, buyer, subject, meta, body, externalId, sentAt }) {
  if (externalId && db.prepare('SELECT 1 FROM messages WHERE external_id = ?').get(externalId)) return false;
  let thread = db.prepare('SELECT * FROM threads WHERE platform = ? AND external_id = ?').get(platform, threadKey);
  if (!thread) {
    const r = db.prepare(
      'INSERT INTO threads (platform, external_id, item_id, buyer, subject, meta) VALUES (?,?,?,?,?,?)'
    ).run(platform, threadKey, itemId ?? null, buyer ?? null, subject ?? null, JSON.stringify(meta || {}));
    thread = { id: Number(r.lastInsertRowid) };
  } else {
    const merged = { ...JSON.parse(thread.meta), ...(meta || {}) };
    db.prepare("UPDATE threads SET unread = 1, updated_at = datetime('now'), meta = ?, item_id = COALESCE(item_id, ?) WHERE id = ?")
      .run(JSON.stringify(merged), itemId ?? null, thread.id);
  }
  db.prepare('INSERT INTO messages (thread_id, direction, body, external_id, sent_at) VALUES (?,?,?,?,?)')
    .run(thread.id, 'in', body, externalId ?? null, sentAt || new Date().toISOString());
  return true;
}

module.exports = { db, UPLOAD_DIR, ingestMessage };
