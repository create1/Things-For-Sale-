// Craigslist inbox: buyer replies come through Craigslist's anonymizing email relay.
// We pull them over IMAP and reply over SMTP, so the conversation lives in the dashboard.
const { ImapFlow } = require('imapflow');
const nodemailer = require('nodemailer');
const { simpleParser } = require('mailparser');
const { db, ingestMessage } = require('../db');

const env = (k, d = '') => process.env[k] || d;
const SYSTEM_SENDERS = /^(robot|noreply|no-reply|donotreply)@/i;

function matchItem(subject) {
  const items = db.prepare("SELECT id, title FROM items WHERE status='active'").all();
  const s = (subject || '').toLowerCase();
  return items.sort((a, b) => b.title.length - a.title.length).find((i) => s.includes(i.title.toLowerCase()))?.id;
}

// Strip quoted history so the inbox shows just the new text.
function cleanBody(text = '') {
  const lines = text.split(/\r?\n/);
  const cut = lines.findIndex((l) => /^On .+wrote:$/.test(l.trim()) || /^-{2,}\s*Original Message/i.test(l) || l.startsWith('>'));
  return (cut > 0 ? lines.slice(0, cut) : lines).join('\n').trim();
}

module.exports = {
  id: 'craigslist',
  name: 'Craigslist',
  mode: 'assisted',            // posting is manual (no API); messaging is automated via email
  postUrl: 'https://post.craigslist.org/',
  messaging: true,
  enabled: () => !!(env('EMAIL_USER') && env('EMAIL_PASS')),

  async fetchMessages() {
    const client = new ImapFlow({
      host: env('EMAIL_IMAP_HOST', 'imap.gmail.com'),
      port: Number(env('EMAIL_IMAP_PORT', 993)),
      secure: true,
      auth: { user: env('EMAIL_USER'), pass: env('EMAIL_PASS') },
      logger: false,
    });
    await client.connect();
    let n = 0;
    const lock = await client.getMailboxLock('INBOX');
    try {
      const since = new Date(Date.now() - 14 * 864e5);
      const uids = await client.search({ since, from: 'craigslist.org' }, { uid: true });
      if (uids?.length) {
        for await (const msg of client.fetch(uids, { source: true }, { uid: true })) {
          const mail = await simpleParser(msg.source);
          const from = mail.from?.value?.[0];
          if (!from?.address || SYSTEM_SENDERS.test(from.address)) continue;
          n += ingestMessage({
            platform: 'craigslist',
            threadKey: from.address.toLowerCase(),
            itemId: matchItem(mail.subject),
            buyer: from.name || from.address,
            subject: mail.subject,
            meta: { replyTo: (mail.replyTo?.value?.[0]?.address || from.address), subject: mail.subject, inReplyTo: mail.messageId },
            body: cleanBody(mail.text) || '(empty message)',
            externalId: `email:${mail.messageId || msg.uid}`,
            sentAt: (mail.date || new Date()).toISOString(),
          }) ? 1 : 0;
        }
      }
    } finally {
      lock.release();
      await client.logout();
    }
    return n;
  },

  async reply(thread, text) {
    const m = JSON.parse(thread.meta);
    const transport = nodemailer.createTransport({
      host: env('EMAIL_SMTP_HOST', 'smtp.gmail.com'),
      port: Number(env('EMAIL_SMTP_PORT', 465)),
      secure: Number(env('EMAIL_SMTP_PORT', 465)) === 465,
      auth: { user: env('EMAIL_USER'), pass: env('EMAIL_PASS') },
    });
    const subject = m.subject?.toLowerCase().startsWith('re:') ? m.subject : `Re: ${m.subject || ''}`;
    await transport.sendMail({
      from: env('EMAIL_USER'), to: m.replyTo, subject, text,
      inReplyTo: m.inReplyTo, references: m.inReplyTo,
    });
  },
};
