// eBay: posting via Sell Inventory API, buyer questions via Trading API.
const fs = require('node:fs');
const path = require('node:path');
const { XMLParser } = require('fast-xml-parser');
const { db, UPLOAD_DIR, ingestMessage } = require('../db');

const env = (k, d = '') => process.env[k] || d;
const API = 'https://api.ebay.com';
const SCOPES = [
  'https://api.ebay.com/oauth/api_scope',
  'https://api.ebay.com/oauth/api_scope/sell.inventory',
  'https://api.ebay.com/oauth/api_scope/sell.account',
].join(' ');

const CONDITIONS = {
  new: 'NEW', like_new: 'USED_EXCELLENT', good: 'USED_GOOD',
  fair: 'USED_ACCEPTABLE', parts: 'FOR_PARTS_OR_NOT_WORKING',
};

let token = null, tokenExp = 0;
async function accessToken() {
  if (token && Date.now() < tokenExp - 60_000) return token;
  const basic = Buffer.from(`${env('EBAY_CLIENT_ID')}:${env('EBAY_CLIENT_SECRET')}`).toString('base64');
  const res = await fetch(`${API}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: env('EBAY_REFRESH_TOKEN'), scope: SCOPES }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(`eBay auth failed: ${j.error_description || JSON.stringify(j)}`);
  token = j.access_token;
  tokenExp = Date.now() + j.expires_in * 1000;
  return token;
}

async function rest(method, url, body, headers = {}) {
  const res = await fetch(url.startsWith('http') ? url : API + url, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      'Content-Type': 'application/json',
      'Content-Language': 'en-US',
      'Accept-Language': 'en-US',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const msg = data.errors?.map((e) => e.longMessage || e.message).join('; ') || text;
    const err = new Error(`eBay ${method} ${url}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return { data, res };
}

async function trading(call, innerXml) {
  const res = await fetch(`${API}/ws/api.dll`, {
    method: 'POST',
    headers: {
      'X-EBAY-API-CALL-NAME': call,
      'X-EBAY-API-SITEID': '0',
      'X-EBAY-API-COMPATIBILITY-LEVEL': '1193',
      'X-EBAY-API-IAF-TOKEN': await accessToken(),
      'Content-Type': 'text/xml',
    },
    body: `<?xml version="1.0" encoding="utf-8"?><${call}Request xmlns="urn:ebay:apis:eBLBaseComponents">${innerXml}</${call}Request>`,
  });
  const parsed = new XMLParser({ ignoreAttributes: true, parseTagValue: false }).parse(await res.text());
  const r = parsed[`${call}Response`];
  if (!r || r.Ack === 'Failure') {
    const errs = [].concat(r?.Errors || []).map((e) => e.LongMessage).join('; ');
    throw new Error(`eBay ${call} failed: ${errs || 'unknown error'}`);
  }
  return r;
}

const xmlEscape = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);

// ---------- setup helpers ----------
let cachedPolicies = null;
async function policies() {
  if (cachedPolicies) return cachedPolicies;
  const mk = env('EBAY_MARKETPLACE', 'EBAY_US');
  const pick = async (kind, envKey, listKey) => {
    if (env(envKey)) return env(envKey);
    const { data } = await rest('GET', `/sell/account/v1/${kind}_policy?marketplace_id=${mk}`);
    const first = data[listKey]?.[0];
    if (!first) throw new Error(`No eBay ${kind} policy found. Create one in eBay Seller Hub > Business policies.`);
    return first[`${kind.replace(/_(\w)/g, (_, c) => c.toUpperCase())}PolicyId`];
  };
  cachedPolicies = {
    fulfillmentPolicyId: await pick('fulfillment', 'EBAY_FULFILLMENT_POLICY_ID', 'fulfillmentPolicies'),
    paymentPolicyId: await pick('payment', 'EBAY_PAYMENT_POLICY_ID', 'paymentPolicies'),
    returnPolicyId: await pick('return', 'EBAY_RETURN_POLICY_ID', 'returnPolicies'),
  };
  return cachedPolicies;
}

let locationReady = false;
async function ensureLocation() {
  if (locationReady) return env('EBAY_LOCATION_KEY', 'home');
  const key = env('EBAY_LOCATION_KEY', 'home');
  try {
    await rest('GET', `/sell/inventory/v1/location/${key}`);
  } catch (e) {
    if (e.status !== 404) throw e;
    if (!env('EBAY_POSTAL_CODE')) throw new Error('Set EBAY_POSTAL_CODE so an eBay inventory location can be created.');
    await rest('POST', `/sell/inventory/v1/location/${key}`, {
      location: { address: { postalCode: env('EBAY_POSTAL_CODE'), country: 'US' } },
      name: 'Home', merchantLocationStatus: 'ENABLED', locationTypes: ['WAREHOUSE'],
    });
  }
  locationReady = true;
  return key;
}

async function categoryFor(item) {
  if (item.ebay_category_id) return item.ebay_category_id;
  const { data } = await rest('GET', `/commerce/taxonomy/v1/category_tree/0/get_category_suggestions?q=${encodeURIComponent(item.title)}`);
  const id = data.categorySuggestions?.[0]?.category?.categoryId;
  if (!id) throw new Error('Could not guess an eBay category. Enter an eBay category ID on the item.');
  return id;
}

async function imageUrls(item) {
  const photos = JSON.parse(item.photos);
  if (!photos.length) throw new Error('eBay requires at least one photo.');
  if (env('PUBLIC_BASE_URL')) return photos.map((p) => `${env('PUBLIC_BASE_URL').replace(/\/$/, '')}/uploads/${p}`);
  const urls = [];
  for (const p of photos.slice(0, 24)) {
    const form = new FormData();
    form.append('image', new Blob([fs.readFileSync(path.join(UPLOAD_DIR, p))]), p);
    const res = await fetch('https://apim.ebay.com/commerce/media/v1_beta/image/create_image_from_file', {
      method: 'POST', headers: { Authorization: `Bearer ${await accessToken()}` }, body: form,
    });
    const body = await res.text();
    if (!res.ok) throw new Error(`eBay photo upload failed: ${body}`);
    let url = body ? JSON.parse(body).imageUrl : null;
    if (!url && res.headers.get('location')) url = (await rest('GET', res.headers.get('location'))).data.imageUrl;
    if (!url) throw new Error('eBay photo upload returned no URL');
    urls.push(url);
  }
  return urls;
}

// ---------- adapter ----------
module.exports = {
  id: 'ebay',
  name: 'eBay',
  mode: 'api',
  enabled: () => !!(env('EBAY_CLIENT_ID') && env('EBAY_CLIENT_SECRET') && env('EBAY_REFRESH_TOKEN')),

  async publish(item) {
    const sku = `tfs-${item.id}`;
    await rest('PUT', `/sell/inventory/v1/inventory_item/${sku}`, {
      availability: { shipToLocationAvailability: { quantity: 1 } },
      condition: CONDITIONS[item.condition] || 'USED_GOOD',
      product: { title: item.title.slice(0, 80), description: item.description || item.title, imageUrls: await imageUrls(item) },
    });
    const offer = {
      sku,
      marketplaceId: env('EBAY_MARKETPLACE', 'EBAY_US'),
      format: 'FIXED_PRICE',
      availableQuantity: 1,
      categoryId: await categoryFor(item),
      listingDescription: item.description || item.title,
      listingPolicies: await policies(),
      pricingSummary: { price: { value: item.price.toFixed(2), currency: env('EBAY_CURRENCY', 'USD') } },
      merchantLocationKey: await ensureLocation(),
    };
    // Reuse an existing offer for this SKU if a previous attempt created one.
    let offerId;
    try {
      const { data } = await rest('GET', `/sell/inventory/v1/offer?sku=${sku}`);
      offerId = data.offers?.[0]?.offerId;
    } catch { /* none yet */ }
    if (offerId) await rest('PUT', `/sell/inventory/v1/offer/${offerId}`, offer);
    else offerId = (await rest('POST', '/sell/inventory/v1/offer', offer)).data.offerId;
    const { data } = await rest('POST', `/sell/inventory/v1/offer/${offerId}/publish`);
    return { externalId: data.listingId, extra: { offerId }, url: `https://www.ebay.com/itm/${data.listingId}` };
  },

  async end(listing) {
    const { offerId } = JSON.parse(listing.extra || '{}');
    if (offerId) await rest('POST', `/sell/inventory/v1/offer/${offerId}/withdraw`);
  },

  async fetchMessages() {
    const end = new Date(), start = new Date(end - 7 * 864e5);
    const r = await trading('GetMemberMessages',
      `<MailMessageType>AskSellerQuestion</MailMessageType><StartCreationTime>${start.toISOString()}</StartCreationTime><EndCreationTime>${end.toISOString()}</EndCreationTime>`);
    const exchanges = [].concat(r.MemberMessage?.MemberMessageExchange || []);
    let n = 0;
    for (const ex of exchanges) {
      const q = ex.Question;
      if (!q?.MessageID) continue;
      const itemId = ex.Item?.ItemID;
      const local = itemId && db.prepare("SELECT item_id FROM listings WHERE platform='ebay' AND external_id=?").get(itemId);
      n += ingestMessage({
        platform: 'ebay',
        threadKey: `${itemId}:${q.SenderID}`,
        itemId: local?.item_id,
        buyer: q.SenderID,
        subject: q.Subject || ex.Item?.Title,
        meta: { ebayItemId: itemId, recipient: q.SenderID, parentMessageId: q.MessageID },
        body: q.Body,
        externalId: `ebay:${q.MessageID}`,
        sentAt: ex.CreationDate,
      }) ? 1 : 0;
    }
    return n;
  },

  async reply(thread, text) {
    const m = JSON.parse(thread.meta);
    await trading('AddMemberMessageRTQ',
      `<ItemID>${xmlEscape(m.ebayItemId)}</ItemID><MemberMessage><Body>${xmlEscape(text)}</Body><ParentMessageID>${xmlEscape(m.parentMessageId)}</ParentMessageID><RecipientID>${xmlEscape(m.recipient)}</RecipientID></MemberMessage>`);
  },
};
