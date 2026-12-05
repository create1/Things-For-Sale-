# Things For Sale

Enter an item once, list it on multiple marketplaces, and answer buyers from one inbox.

```bash
npm install
cp .env.example .env   # fill in what you use
npm start              # http://localhost:3000
```

Needs Node 22.13+. Data (SQLite + photos) lives in `./data`.

## What each platform supports

| Platform | Posting | Buyer messages in dashboard |
|---|---|---|
| **eBay** | Automatic (Sell Inventory API). Ends the listing when you mark it sold. | Yes: buyer questions pulled in, replies sent back (Trading API) |
| **Craigslist** | Assisted: copy text, open post page, paste back URL | Yes: buyer replies come through Craigslist's email relay; the app reads them over IMAP and replies over SMTP |
| **Facebook Marketplace** | Assisted | No |
| **OfferUp / Mercari / Nextdoor** | Assisted | No |

Facebook Marketplace, Craigslist, OfferUp, Mercari and Nextdoor don't offer public
posting or messaging APIs for individual sellers. Tools that claim to automate them
use browser bots, which break those sites' terms and get accounts banned. "Assisted"
means the app formats the listing, opens the right page, and tracks the URL. When an
item sells, those listings are flagged for you to remove by hand.

## Setup

**eBay**
1. Create a production keyset at developer.ebay.com → *My Keys*.
2. *User Tokens* → sign in with your seller account → copy the **refresh token**.
3. In Seller Hub, opt into Business Policies and create one shipping, payment and return policy.
4. Fill in `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_REFRESH_TOKEN`, `EBAY_POSTAL_CODE`.

The category is guessed from the title. If eBay rejects it, enter a category ID on the item.

**Craigslist inbox (email)**
Use the email address you post with. For Gmail, enable 2FA and create an App Password,
then set `EMAIL_USER` and `EMAIL_PASS`. Messages from `*.craigslist.org` relay addresses
are pulled in and matched to items by title.

## Layout

```
src/server.js            API + polling loop
src/db.js                SQLite schema
src/platforms/ebay.js    eBay adapter
src/platforms/email.js   Craigslist email adapter
src/platforms/index.js   platform registry (add new ones here)
public/                  dashboard (plain HTML/JS)
```

To add a platform that gets an API later, write an adapter with `publish`, `end`,
`fetchMessages` and `reply`, set `mode: 'api'`, and register it in `index.js`.
