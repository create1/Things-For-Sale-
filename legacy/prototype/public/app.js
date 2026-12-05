const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, '')}`;
const CONDITION = { new: 'New', like_new: 'Like new', good: 'Good', fair: 'Fair', parts: 'For parts' };
const STATUS = { posted: 'live', ended: 'ended', error: 'error', remove_manually: 'remove!' };
const QUICK_REPLIES = [
  'Yes, still available!',
  'Sorry, this has sold.',
  'Price is firm, thanks.',
  'I can meet today or tomorrow. What time works for you?',
  'Cash or Venmo at pickup.',
];

let platforms = [], items = [], threads = [], editing = null, currentThread = null;

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json' },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

function toast(msg, ms = 3500) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}

// ---------- views ----------
document.querySelectorAll('nav button').forEach((b) => b.onclick = () => {
  document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('active', x === b));
  $('#itemsView').hidden = b.dataset.view !== 'items';
  $('#inboxView').hidden = b.dataset.view !== 'inbox';
  if (b.dataset.view === 'inbox') loadThreads();
});

async function loadPlatforms() {
  platforms = await api('/api/platforms');
  $('#platformBar').innerHTML = platforms.map((p) => {
    const cls = p.pollError ? 'bad' : p.mode === 'api' || p.messaging ? (p.enabled ? 'on' : 'off') : 'on';
    const what = p.mode === 'api' ? 'auto post + messages' : p.messaging ? 'manual post, messages via email' : 'manual post';
    const title = p.pollError ? `Error: ${p.pollError}` : !p.enabled ? 'Not configured — see .env' : what;
    return `<span class="pchip ${cls}" title="${esc(title)}">${esc(p.name)} <span class="muted">· ${what}${!p.enabled ? ' (off)' : ''}</span></span>`;
  }).join('');
}

// ---------- items ----------
async function loadItems() {
  items = await api('/api/items');
  const show = items.filter((i) => $('#showSold').checked || i.status !== 'sold');
  $('#itemGrid').innerHTML = show.length ? show.map((i) => `
    <div class="card ${i.status}" data-id="${i.id}">
      ${i.photos[0] ? `<img src="/uploads/${esc(i.photos[0])}" alt="">` : '<div class="noimg">No photo</div>'}
      <div class="body">
        <h3>${esc(i.title)}</h3>
        <div><span class="price">${money(i.price)}</span> <span class="muted">· ${i.status === 'sold' ? 'SOLD' : CONDITION[i.condition]}</span></div>
        <div class="tags">${i.listings.map((l) => `<span class="tag ${l.status}">${esc(pname(l.platform))}: ${STATUS[l.status] || l.status}</span>`).join('') || '<span class="muted" style="font-size:12px">Not listed anywhere yet</span>'}</div>
      </div>
    </div>`).join('') : '<p class="muted center">No items yet. Click “+ New item”.</p>';
  document.querySelectorAll('.card').forEach((c) => c.onclick = () => openDetail(Number(c.dataset.id)));
}
$('#showSold').onchange = loadItems;
const pname = (id) => platforms.find((p) => p.id === id)?.name || id;

// Shrink photos client-side so uploads stay small.
function resize(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

function openForm(item = null) {
  editing = item;
  const f = $('#itemForm');
  f.reset();
  $('#itemFormTitle').textContent = item ? 'Edit item' : 'New item';
  if (item) for (const k of ['title', 'price', 'condition', 'description', 'ebay_category_id']) f[k].value = item[k] ?? '';
  $('#photoPreview').innerHTML = (item?.photos || []).map((p) => `<img src="/uploads/${esc(p)}">`).join('');
  $('#detailDialog').close();
  $('#itemDialog').showModal();
}
$('#newItemBtn').onclick = () => openForm();
$('#cancelItem').onclick = () => $('#itemDialog').close();
$('#itemForm').photos.onchange = (e) => {
  const existing = (editing?.photos || []).map((p) => `<img src="/uploads/${esc(p)}">`).join('');
  $('#photoPreview').innerHTML = existing + [...e.target.files].map((f) => `<img src="${URL.createObjectURL(f)}">`).join('');
};
$('#itemForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  const btn = f.querySelector('[type=submit]'); btn.disabled = true;
  try {
    const photos = await Promise.all([...f.photos.files].map((x) => resize(x)));
    const body = { title: f.title.value, price: f.price.value, condition: f.condition.value,
      description: f.description.value, ebay_category_id: f.ebay_category_id.value };
    let id = editing?.id;
    if (editing) await api(`/api/items/${id}`, { method: 'PUT', body: { ...body, newPhotos: photos } });
    else id = (await api('/api/items', { method: 'POST', body: { ...body, photos } })).id;
    $('#itemDialog').close();
    await loadItems();
    openDetail(id);
  } catch (err) { toast(err.message); } finally { btn.disabled = false; }
};

function listingText(i) {
  return `${i.title}\n\nPrice: ${money(i.price)}\nCondition: ${CONDITION[i.condition]}\n\n${i.description}`.trim();
}

function openDetail(id) {
  const i = items.find((x) => x.id === id);
  if (!i) return;
  const L = Object.fromEntries(i.listings.map((l) => [l.platform, l]));
  const rows = platforms.map((p) => {
    const l = L[p.id];
    const status = l ? `<span class="tag ${l.status}">${STATUS[l.status] || l.status}</span>` : '';
    const link = l?.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">view</a>` : '';
    let body;
    if (i.status === 'sold') {
      body = l?.status === 'remove_manually'
        ? `<span class="muted">Delete or mark sold on ${esc(p.name)}, then</span> <button data-act="removed" data-p="${p.id}">Done</button>` : '';
    } else if (p.mode === 'api') {
      body = p.enabled
        ? `<button class="primary" data-act="publish" data-p="${p.id}">${l?.status === 'posted' ? 'Update listing' : 'Post now'}</button>`
        : '<span class="muted">Not configured — add credentials to .env</span>';
    } else {
      body = `
        <button data-act="copy">Copy listing text</button>
        <a href="${esc(p.postUrl)}" target="_blank" rel="noopener"><button type="button">Open ${esc(p.name)}</button></a>
        <input placeholder="Paste live listing URL" data-url="${p.id}" value="${esc(l?.url || '')}">
        <button data-act="manual" data-p="${p.id}">${l ? 'Save' : 'Mark posted'}</button>`;
    }
    return `<div class="plat">
      <div class="plat-head"><strong>${esc(p.name)}</strong>${status} ${link}</div>
      ${body ? `<div class="plat-body">${body}</div>` : ''}
      ${l?.error ? `<div class="err">${esc(l.error)}</div>` : ''}
    </div>`;
  }).join('');

  $('#detail').innerHTML = `
    <div class="plat-head"><h2 style="flex:1;margin:0">${esc(i.title)}</h2><button class="ghost" data-act="close">✕</button></div>
    <p><strong>${money(i.price)}</strong> · ${CONDITION[i.condition]}${i.status === 'sold' ? ' · <strong>SOLD</strong>' : ''}</p>
    <div class="thumbs">${i.photos.map((p) => `<a href="/uploads/${esc(p)}" download><img src="/uploads/${esc(p)}" title="Click to download"></a>`).join('')}</div>
    <p class="muted" style="white-space:pre-wrap">${esc(i.description)}</p>
    <h3>Platforms</h3>
    ${rows}
    <div class="actions">
      <button class="danger ghost" data-act="delete">Delete</button>
      <button data-act="edit">Edit</button>
      ${i.status === 'sold' ? '<button data-act="unsold">Mark available</button>' : '<button class="primary" data-act="sold">Mark sold everywhere</button>'}
    </div>`;

  $('#detail').onclick = async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act, p = b.dataset.p;
    try {
      b.disabled = true;
      if (act === 'close') return $('#detailDialog').close();
      if (act === 'edit') return openForm(i);
      if (act === 'copy') { await navigator.clipboard.writeText(listingText(i)); return toast('Copied. Paste it into the post form and upload the photos above.'); }
      if (act === 'publish') {
        toast(`Posting to ${pname(p)}…`, 20000);
        const r = (await api(`/api/items/${i.id}/publish`, { method: 'POST', body: { platforms: [p] } }))[p];
        toast(r?.error ? `${pname(p)}: ${r.error}` : `Live on ${pname(p)}`, 6000);
      }
      if (act === 'manual') {
        const url = $(`[data-url="${p}"]`).value.trim() || null;
        await api(`/api/items/${i.id}/manual`, { method: 'POST', body: { platform: p, url } });
      }
      if (act === 'removed') await api(`/api/items/${i.id}/manual`, { method: 'POST', body: { platform: p, status: 'ended' } });
      if (act === 'sold' || act === 'unsold') {
        const r = await api(`/api/items/${i.id}/sold`, { method: 'POST', body: { sold: act === 'sold' } });
        const errs = Object.entries(r.errors || {});
        toast(errs.length ? `Couldn't end: ${errs.map(([k, v]) => `${pname(k)} (${v})`).join(', ')}` : act === 'sold' ? 'Marked sold. Remove the highlighted manual listings.' : 'Marked available');
      }
      if (act === 'delete') {
        if (!confirm('Delete this item? (Live listings on other sites are not removed.)')) return;
        await api(`/api/items/${i.id}`, { method: 'DELETE' });
        $('#detailDialog').close();
        return loadItems();
      }
      await loadItems();
      openDetail(i.id);
    } catch (err) { toast(err.message); } finally { b.disabled = false; }
  };
  if (!$('#detailDialog').open) $('#detailDialog').showModal();
}

// ---------- inbox ----------
async function loadThreads() {
  threads = await api('/api/threads');
  const unread = threads.filter((t) => t.unread).length;
  $('#unread').hidden = !unread; $('#unread').textContent = unread;
  $('#threadList').innerHTML = threads.length ? threads.map((t) => `
    <li data-id="${t.id}" class="${t.unread ? 'unread' : ''} ${t.id === currentThread ? 'active' : ''}">
      <div class="who"><span>${esc(t.buyer || 'Buyer')}</span><span class="tag">${esc(pname(t.platform))}</span></div>
      <div class="snippet">${esc(t.item_title || t.subject || '')}</div>
      <div class="snippet">${esc(t.last || '')}</div>
    </li>`).join('') : '<li class="muted">No messages yet. Messages from connected platforms show up here automatically.</li>';
  document.querySelectorAll('#threadList li[data-id]').forEach((li) => li.onclick = () => openThread(Number(li.dataset.id)));
}

async function openThread(id) {
  currentThread = id;
  const t = await api(`/api/threads/${id}`);
  $('#threadPane').innerHTML = `
    <div class="thread-head"><strong>${esc(t.buyer || 'Buyer')}</strong> <span class="tag">${esc(pname(t.platform))}</span>
      <div class="muted">${esc(t.item_title || t.subject || '')}</div></div>
    <div class="msgs">${t.messages.map((m) => `<div class="msg ${m.direction}">${esc(m.body)}<time>${new Date(m.sent_at).toLocaleString()}</time></div>`).join('')}</div>
    <div class="quick">${QUICK_REPLIES.map((q) => `<button type="button">${esc(q)}</button>`).join('')}</div>
    <form class="composer"><textarea rows="2" placeholder="Reply…" required></textarea><button class="primary">Send</button></form>`;
  const msgs = $('#threadPane .msgs'); msgs.scrollTop = msgs.scrollHeight;
  const ta = $('#threadPane textarea');
  $('#threadPane .quick').onclick = (e) => { if (e.target.tagName === 'BUTTON') { ta.value = e.target.textContent; ta.focus(); } };
  ta.onkeydown = (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('#threadPane form').requestSubmit(); };
  $('#threadPane form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try { await api(`/api/threads/${id}/reply`, { method: 'POST', body: { text: ta.value } }); await openThread(id); }
    catch (err) { toast(err.message); } finally { btn.disabled = false; }
  };
  loadThreads();
}

$('#syncBtn').onclick = async () => {
  $('#syncBtn').disabled = true;
  try {
    const r = await api('/api/sync', { method: 'POST' });
    const parts = Object.entries(r).map(([k, v]) => `${pname(k)}: ${typeof v === 'number' ? `${v} new` : v.error}`);
    toast(parts.length ? parts.join(' · ') : 'No messaging platforms configured yet (see .env)', 6000);
    await Promise.all([loadThreads(), loadPlatforms()]);
    if (currentThread && !$('#inboxView').hidden) openThread(currentThread);
  } catch (err) { toast(err.message); } finally { $('#syncBtn').disabled = false; }
};

(async () => {
  await loadPlatforms();
  await Promise.all([loadItems(), loadThreads()]);
  setInterval(() => { loadThreads(); loadPlatforms(); }, 60_000);
})();
