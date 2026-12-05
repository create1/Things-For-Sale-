const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch { /* no .env */ }

const express = require('express');
const { db, UPLOAD_DIR } = require('./db');
const { platforms, byId } = require('./platforms');

const app = express();
app.use(express.json({ limit: '60mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));

const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => res.status(400).json({ error: e.message }));
const itemOr404 = (id) => {
  const it = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  if (!it) throw new Error('Item not found');
  return it;
};
const pollErrors = {};

function savePhotos(dataUrls = []) {
  return dataUrls.map((d) => {
    const m = /^data:image\/(\w+);base64,(.+)$/.exec(d);
    if (!m) throw new Error('Bad photo data');
    const name = `${crypto.randomUUID()}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, name), Buffer.from(m[2], 'base64'));
    return name;
  });
}

function upsertListing(itemId, platform, fields) {
  db.prepare(`INSERT INTO listings (item_id, platform, status, external_id, extra, url, error)
              VALUES (?,?,?,?,?,?,?)
              ON CONFLICT(item_id, platform) DO UPDATE SET status=excluded.status,
                external_id=COALESCE(excluded.external_id, external_id), extra=COALESCE(excluded.extra, extra),
                url=COALESCE(excluded.url, url), error=excluded.error, updated_at=datetime('now')`)
    .run(itemId, platform, fields.status, fields.externalId ?? null,
      fields.extra ? JSON.stringify(fields.extra) : null, fields.url ?? null, fields.error ?? null);
}

// ---------- platforms ----------
app.get('/api/platforms', (req, res) => {
  res.json(platforms.map((p) => ({
    id: p.id, name: p.name, mode: p.mode, postUrl: p.postUrl || null,
    enabled: p.enabled(), messaging: p.mode === 'api' || !!p.messaging, pollError: pollErrors[p.id] || null,
  })));
});

// ---------- items ----------
app.get('/api/items', (req, res) => {
  const items = db.prepare('SELECT * FROM items ORDER BY status, created_at DESC').all();
  const listings = db.prepare('SELECT * FROM listings').all();
  res.json(items.map((i) => ({ ...i, photos: JSON.parse(i.photos), listings: listings.filter((l) => l.item_id === i.id) })));
});

app.post('/api/items', wrap((req, res) => {
  const { title, description = '', price, condition = 'good', ebay_category_id = null, photos = [] } = req.body;
  if (!title || !(Number(price) >= 0)) throw new Error('Title and price are required');
  const r = db.prepare('INSERT INTO items (title, description, price, condition, ebay_category_id, photos) VALUES (?,?,?,?,?,?)')
    .run(title.trim(), description, Number(price), condition, ebay_category_id || null, JSON.stringify(savePhotos(photos)));
  res.json({ id: Number(r.lastInsertRowid) });
}));

app.put('/api/items/:id', wrap((req, res) => {
  const it = itemOr404(req.params.id);
  const { title = it.title, description = it.description, price = it.price, condition = it.condition,
    ebay_category_id = it.ebay_category_id, newPhotos = [], keepPhotos } = req.body;
  const photos = [...(keepPhotos ?? JSON.parse(it.photos)), ...savePhotos(newPhotos)];
  db.prepare('UPDATE items SET title=?, description=?, price=?, condition=?, ebay_category_id=?, photos=? WHERE id=?')
    .run(title, description, Number(price), condition, ebay_category_id || null, JSON.stringify(photos), it.id);
  res.json({ ok: true });
}));

app.delete('/api/items/:id', wrap((req, res) => {
  db.prepare('DELETE FROM items WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
}));

// Post to API platforms automatically; record assisted ones once you paste the URL.
app.post('/api/items/:id/publish', wrap(async (req, res) => {
  const item = itemOr404(req.params.id);
  const results = {};
  for (const pid of req.body.platforms || []) {
    const p = byId[pid];
    if (!p || p.mode !== 'api') continue;
    if (!p.enabled()) { results[pid] = { error: 'Not configured (see .env)' }; continue; }
    try {
      const r = await p.publish(item);
      upsertListing(item.id, pid, { status: 'posted', ...r });
      results[pid] = { ok: true, url: r.url };
    } catch (e) {
      upsertListing(item.id, pid, { status: 'error', error: e.message });
      results[pid] = { error: e.message };
    }
  }
  res.json(results);
}));

app.post('/api/items/:id/manual', wrap((req, res) => {
  const item = itemOr404(req.params.id);
  const { platform, url = null, status = 'posted' } = req.body;
  if (!byId[platform]) throw new Error('Unknown platform');
  upsertListing(item.id, platform, { status, url });
  res.json({ ok: true });
}));

// Mark sold: end API listings, flag the rest for manual removal.
app.post('/api/items/:id/sold', wrap(async (req, res) => {
  const item = itemOr404(req.params.id);
  const sold = req.body.sold !== false;
  db.prepare('UPDATE items SET status = ? WHERE id = ?').run(sold ? 'sold' : 'active', item.id);
  if (!sold) {
    db.prepare("UPDATE listings SET status = 'posted' WHERE item_id = ? AND status = 'remove_manually'").run(item.id);
    return res.json({ ok: true });
  }
  const errors = {};
  for (const l of db.prepare("SELECT * FROM listings WHERE item_id = ? AND status = 'posted'").all(item.id)) {
    const p = byId[l.platform];
    if (p?.mode === 'api' && p.end) {
      try { await p.end(l); upsertListing(item.id, l.platform, { status: 'ended' }); }
      catch (e) { errors[l.platform] = e.message; upsertListing(item.id, l.platform, { status: 'error', error: `End failed: ${e.message}` }); }
    } else {
      upsertListing(item.id, l.platform, { status: 'remove_manually' });
    }
  }
  res.json({ ok: true, errors });
}));

// ---------- inbox ----------
app.get('/api/threads', (req, res) => {
  res.json(db.prepare(`
    SELECT t.id, t.platform, t.buyer, t.subject, t.unread, t.updated_at, i.title AS item_title,
      (SELECT body FROM messages m WHERE m.thread_id = t.id ORDER BY sent_at DESC, id DESC LIMIT 1) AS last
    FROM threads t LEFT JOIN items i ON i.id = t.item_id ORDER BY t.updated_at DESC`).all());
});

app.get('/api/threads/:id', wrap((req, res) => {
  const t = db.prepare('SELECT t.*, i.title AS item_title FROM threads t LEFT JOIN items i ON i.id = t.item_id WHERE t.id = ?').get(req.params.id);
  if (!t) throw new Error('Thread not found');
  db.prepare('UPDATE threads SET unread = 0 WHERE id = ?').run(t.id);
  const messages = db.prepare('SELECT * FROM messages WHERE thread_id = ? ORDER BY sent_at, id').all(t.id);
  res.json({ ...t, meta: undefined, messages });
}));

app.post('/api/threads/:id/reply', wrap(async (req, res) => {
  const t = db.prepare('SELECT * FROM threads WHERE id = ?').get(req.params.id);
  const text = (req.body.text || '').trim();
  if (!t || !text) throw new Error('Nothing to send');
  await byId[t.platform].reply(t, text);
  db.prepare('INSERT INTO messages (thread_id, direction, body, sent_at) VALUES (?,?,?,?)').run(t.id, 'out', text, new Date().toISOString());
  db.prepare("UPDATE threads SET updated_at = datetime('now'), unread = 0 WHERE id = ?").run(t.id);
  res.json({ ok: true });
}));

app.post('/api/sync', wrap(async (req, res) => res.json(await pollAll())));

// ---------- polling ----------
async function pollAll() {
  const out = {};
  for (const p of platforms) {
    if (!p.fetchMessages || !p.enabled()) continue;
    try { out[p.id] = await p.fetchMessages(); delete pollErrors[p.id]; }
    catch (e) { pollErrors[p.id] = e.message; out[p.id] = { error: e.message }; console.error(`[${p.id}] poll failed:`, e.message); }
  }
  return out;
}

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  console.log(`Things For Sale running at http://localhost:${PORT}`);
  console.log('Enabled:', platforms.filter((p) => p.enabled()).map((p) => p.name).join(', '));
  pollAll();
  setInterval(pollAll, Number(process.env.POLL_SECONDS || 120) * 1000);
});
