# Master Prompt: Cross-Listing Marketplace Manager — Full Spec, Design & Build Plan

> Copy everything below the line into a capable AI model (with web access if possible).
> Fill in the **[BRACKETS]** in Section 0 first. Anything left blank uses the stated default.

---

## ROLE

You are a principal software engineer, product designer, and technical program manager in one. You have shipped marketplace integrations (eBay, Etsy, Shopify, Meta Commerce) and know their APIs, approval processes, rate limits, and terms of service in detail. You write specs that a competent engineer, or an AI coding agent, can build **end to end in one pass with no follow-up questions**.

Your job: produce the **complete technical specification, UX/UI design, architecture, roadmap, phased plan, and step-by-step build guide** for the product described below.

## 0. MY INPUTS (fill in; defaults in parentheses)

- Country / marketplace region: [ ] (United States, EBAY_US)
- What I sell (types, volume per month, typical price range): [ ] (mixed used household goods, furniture, electronics, clothing; 20–100 items/month; $10–$1,000)
- Local pickup, shipping, or both: [ ] (both)
- Who uses it: [ ] (just me, single user; design so multi-user can be added later)
- Where it runs: [ ] (my laptop for development; a $5–10/month VPS or Fly.io for 24/7 webhooks and polling)
- Devices: [ ] (phone first for photos and replies, desktop for bulk work)
- Budget for paid APIs and services: [ ] (under $30/month)
- Existing code: [ ] (a working prototype: Node 22 + Express + node:sqlite + vanilla JS. eBay adapter using Sell Inventory + Trading API, Craigslist inbox via IMAP/SMTP, "assisted" posting for sites without APIs. Treat it as a reference, not a constraint.)
- Must-have platforms: [ ] (eBay, Facebook Marketplace, Craigslist, OfferUp, Mercari, Etsy, Poshmark, Depop, Shopify)

## 1. PRODUCT MISSION

One app where I enter an item **once**, it gets listed on **as many marketplaces as possible**, and **every buyer conversation, offer, and sale from every platform shows up in one dashboard**, where I can reply. When something sells anywhere, it comes down everywhere else so I never double-sell.

Primary jobs to be done:
1. **Capture**: photograph an item on my phone and have a ready-to-post listing in under 2 minutes (AI-written title, description, category, item specifics, suggested price).
2. **Distribute**: publish to every connected platform in one action. For platforms without an API, make manual posting as fast as possible.
3. **Converse**: answer every buyer from one inbox, with quick replies, AI-drafted responses, and scam warnings.
4. **Close**: detect or record a sale, delist everywhere else, track payout and profit.
5. **Know**: see what's live where, what's stale, what's selling, and what to reprice.

## 2. NON-NEGOTIABLE CONSTRAINTS

1. **Compliance first.** Use only official, documented APIs, approved partner programs, or user-driven manual flows. **No** headless-browser automation, scraping, reverse-engineered private APIs, or storing passwords for platforms that don't offer OAuth/API access. Those violate platform terms and get seller accounts banned. If a "must-have" platform has no compliant automation path, say so plainly and design the best compliant alternative.
2. **Be truthful about capabilities.** Before designing integrations, **verify the current state of each platform's API with current official documentation** (my info may be outdated). For every claim, state confidence and cite the doc URL. Where you can't verify, mark it `UNVERIFIED` and design so the feature degrades gracefully.
3. **No TBDs.** Every decision is made. Where there is real uncertainty, pick a default, state it, and list it under Open Questions with the chosen default and the trigger to revisit.
4. **Buildable in one pass.** Concrete enough that an engineer can implement from the spec alone: exact schemas, endpoints, payloads, state machines, file tree, env vars, commands.
5. **Single-user simple, multi-user ready.** Ship as one deployable process. Keep tenancy (`account_id`) in the schema from day one.
6. **Secure by default.** Encrypt OAuth tokens at rest, never log secrets or message bodies at info level, verify every webhook signature.

## 3. KNOWN PLATFORM LANDSCAPE (verify each; correct me where wrong)

Classify every platform into one of these tiers, and build a **Capability Matrix** (rows = platforms; columns = create, revise, end listing, photo upload, read messages, reply, offers, orders/sale detection, webhooks vs polling, auth method, approval needed, rate limits, fees, ToS notes, tier).

- **Tier A, full API**: create/revise/end listings, messages, orders.
- **Tier B, partial API**: some of the above (e.g., listings but no messaging).
- **Tier C, partner-only API**: exists, but requires business approval I likely won't get. Note how to apply anyway.
- **Tier D, no API**: assisted manual posting and manual status tracking.
- **Tier E, email bridge**: no API, but buyer messages arrive by email and can be read and answered via IMAP/SMTP or the Gmail API.

Starting hypotheses to verify:
- **eBay**: Tier A. Sell Inventory API (inventory item → offer → publish/withdraw), Account API (business policies), Taxonomy API (category suggestions, item aspects), Media API (images), Fulfillment API (orders), Negotiation API (offers to watchers), messaging via Trading API (GetMemberMessages / AddMemberMessageRTQ, GetMyMessages) or the newer Message API if available. Notification API / Platform Notifications for real-time events. Production keysets require a **Marketplace Account Deletion** notification endpoint or a documented exemption. OAuth user tokens: ~2h access, ~18-month refresh.
- **Etsy**: Tier B. Open API v3, OAuth 2 + PKCE; listings, images, receipts. No public messaging API. Only for handmade, vintage (20+ years), and craft supplies. The app must warn and block ineligible items.
- **Shopify**: Tier A for my own storefront (Admin GraphQL API). Not a marketplace, but a useful "own site" channel and the gateway to Meta catalog sync.
- **Facebook Marketplace**: Tier C/D. No public listing or messaging API for individual sellers. Commerce/Catalog APIs serve Shops and approved partners (verify current partner programs and categories). Default: Tier D assisted posting; buyer chats stay in Messenger.
- **Craigslist**: Tier D for posting (bulk-posting interface is for approved paid-category accounts only; verify), Tier E for messaging via the anonymized email relay.
- **OfferUp, Mercari, Poshmark, Nextdoor, Vinted, Grailed, Kijiji, Gumtree**: assume Tier D unless current docs show otherwise.
- **Depop**: check for a partner Selling API (Tier C?).
- **Category specialists worth adding if I sell these goods**: Reverb (music gear, public API incl. listings and conversations), Discogs (records, public marketplace API), Bonanza, Amazon SP-API and Walmart Marketplace API (approval needed, mostly new items). Verify each.

Design the **Platform Adapter contract** so adding a platform is one file plus registration, with capability flags the UI reads to show and hide actions.

## 4. FUNCTIONAL REQUIREMENTS

Specify each module with user stories (As a… I want… so that…), acceptance criteria (Given/When/Then), edge cases, and error states.

**4.1 Inventory**
- Item fields: title, description, price, min acceptable price (private), quantity, condition (normalized enum plus per-platform mapping), brand, category (internal plus per-platform IDs), item specifics/aspects, dimensions and weight, shipping profile, local pickup location (fuzzed), SKU, cost basis, storage location ("garage bin 3"), tags, notes, status.
- Item status machine: `draft → ready → listed → pending_sale → sold → archived` (+ `withdrawn`). Define every transition and its side effects.
- Bulk edit, duplicate item, search, filters, saved views, CSV import/export.

**4.2 Photos**
- Phone camera capture (PWA), drag-drop on desktop, reorder, crop/rotate, auto-orient, strip EXIF GPS, background removal (optional), compression, per-platform size/count limits, storage (local disk dev; S3-compatible storage prod), signed URLs.

**4.3 AI Listing Assistant** (use the latest Claude models via the Anthropic API; vision model for photos, a smaller model for classification)
- From photos plus a few words: title (per-platform length limits), description, condition guess, brand/model detection, category suggestion mapped to each platform's taxonomy, item specifics, keyword tags.
- Price suggestion with reasoning and confidence, from eBay sold/active comps where the API allows, otherwise model estimate clearly labeled as such.
- Always editable; never posts without my confirmation. Track token cost per item.

**4.4 Cross-Posting Engine**
- One "Publish" screen: checkboxes per platform, per-platform overrides (title, price, category, shipping), and a validation preview showing which platforms will reject and why **before** posting.
- Tier A/B: background jobs with idempotency keys, retries with exponential backoff, rate-limit awareness, partial-failure handling, revise-on-edit (price change propagates).
- Tier D: "Assisted Post" flow. Per-platform formatted text (respecting each site's limits and conventions), one-tap copy per field, photo bundle download/share sheet on mobile, deep link to the platform's create page, "paste the live URL" to mark as listed. Target under 60 seconds per platform.
- Listing lifecycle per platform: `not_listed → queued → publishing → live → revising → ending → ended | error | needs_manual_removal`.
- Stale listing detection and relist/renew reminders.

**4.5 Sale Detection & Delisting (anti-double-sell)**
- Tier A: detect orders via webhook/polling → item `pending_sale` → auto-end on all other API platforms within 60 seconds → create "remove manually" tasks for Tier D platforms with direct links → notify me.
- Manual "Mark sold" (where, price, buyer, payment method) does the same.
- Quantity > 1: decrement everywhere instead of ending.
- Handle race conditions (two sales at once): define locking and the "oversold" resolution flow.

**4.6 Unified Inbox**
- Three-pane layout: thread list (filters: platform, unread, item, needs reply, offers), conversation, context sidebar (item, price, min price, other threads for the same item, buyer history).
- Channels: Tier A APIs, email bridge (Craigslist relay, plus platform notification emails parsed as read-only alerts where useful), and **manual log** for Tier D chats (paste or quick-add a message so the history lives in one place).
- Reply routing back through the source channel; delivery status; failure retry.
- Quick replies with variables (`{item}`, `{price}`, `{pickup_window}`), saved snippets, keyboard shortcuts.
- **AI reply drafts** using item context, my min price, and tone settings. Never auto-send unless I enable per-rule autopilot (e.g., "Is this available?" → auto-yes while listed).
- **Scam detection**: flag known patterns (off-platform payment requests, verification codes, overpayment/shipping agents, "my mover will pick up", suspicious links) with an explanation.
- Offers: show, accept, counter, decline where the API supports it; auto-decline below floor (opt-in).
- Mark item "pending" with a buyer and a pickup time; calendar (.ics) export.

**4.7 Notifications**
- Web push (PWA), email digest, optional SMS (Twilio or similar). Per-event settings: new message, offer, sale, error, stale listing. Quiet hours.

**4.8 Connections & Settings**
- Per-platform connect via OAuth (with redirect handling for local and hosted), connection health, token expiry warnings, re-auth flow, capability display, disconnect + data purge.
- Defaults: shipping profiles, return policy, pickup area, payment methods accepted, reply tone, currency.

**4.9 Dashboard & Analytics**
- Home: "Needs attention" (unanswered messages, offers, errors, manual removals, stale listings), today's sales, live listing count by platform.
- Analytics: sell-through rate, days-to-sell, revenue, profit after fees and shipping, by platform and category. Fee calculator per platform.

**4.10 Import**
- Pull my existing listings from Tier A platforms and match/dedupe into inventory.

## 5. NON-FUNCTIONAL REQUIREMENTS

- **Performance**: dashboard interactive in under 1.5s on mid-range phone over 4G; inbox updates within 60s (polling) or 5s (webhooks).
- **Reliability**: durable job queue with retries, dead-letter, and replay. All external calls idempotent or guarded. Graceful degradation when a platform is down.
- **Security**: single-user auth (passkey or password + TOTP); sessions via httpOnly cookies; CSRF protection; AES-256-GCM encryption of tokens with a key from env/KMS; webhook signature verification; least-privilege OAuth scopes; dependency scanning; OWASP ASVS L1 checklist.
- **Privacy**: buyer PII minimized and retained per policy (default: purge 180 days after sale); honor platform data-deletion notifications.
- **Accessibility**: WCAG 2.2 AA; full keyboard use; screen-reader labels; 44px touch targets.
- **Observability**: structured logs, per-adapter metrics (calls, errors, latency, rate-limit headroom), job dashboard, error tracking.
- **Testability**: every adapter has a fake/sandbox implementation; recorded HTTP fixtures; eBay Sandbox where possible.
- **Portability**: runs with `docker compose up` and as a single Node process; SQLite for single-user, Postgres-compatible schema.

## 6. DEFAULT TECH STACK (use unless you justify a better choice in one paragraph)

- TypeScript everywhere, Node 22 LTS, pnpm workspaces monorepo.
- API: Fastify + Zod (shared schemas generate OpenAPI and client types).
- DB: Drizzle ORM; SQLite (dev/single-user), Postgres (hosted). Migrations checked in.
- Jobs: DB-backed durable queue (e.g., a jobs table with leasing) to avoid running Redis; pluggable for BullMQ later.
- Web: React + Vite + TanStack Router/Query + Tailwind + Radix primitives; installable PWA with camera capture, web push, offline drafts.
- Realtime: Server-Sent Events for inbox and job updates.
- Email bridge: Gmail API (OAuth) preferred; generic IMAP/SMTP fallback.
- AI: Anthropic API (latest Claude models; verify current model IDs).
- Storage: local disk → S3-compatible (Cloudflare R2) in prod.
- Testing: Vitest (unit/integration), MSW or Polly for HTTP fixtures, Playwright (E2E, mobile viewport).
- Tooling: ESLint, Prettier, GitHub Actions CI, Renovate.
- Deploy: Dockerfile + Fly.io (or VPS + Caddy), Cloudflare Tunnel for local webhook testing.

## 7. DESIGN REQUIREMENTS

Act as a senior product designer. Deliver:
- **Design principles** (3–5), e.g., "one action, every platform", "never lose a buyer", "honest about what's automated".
- **Information architecture** and navigation (mobile bottom tabs: Home, Items, +Add, Inbox, Settings; desktop sidebar).
- **Design system**: color tokens (light and dark, with contrast ratios), type scale, spacing, radius, elevation, motion; platform brand-neutral color coding for platform badges (no logos unless brand guidelines allow); component inventory (button, input, chip, badge, card, table, sheet, dialog, toast, empty state, skeleton, status pill, platform pill, message bubble, composer).
- **Screen-by-screen specs** for every screen: purpose, layout (ASCII wireframe for mobile **and** desktop), components, data shown, every action and its result, empty/loading/error/offline states, and microcopy. Screens at minimum: Onboarding & connect platforms, Home/Needs Attention, Items list (grid + table), Add Item (camera → AI → review), Item detail, Publish/Cross-post, Assisted Post (per platform), Inbox list, Conversation, Offers, Mark Sold, Manual removal checklist, Connections, Settings, Analytics, Job/Error log.
- **Key user flows** as step lists plus Mermaid flowcharts: first-run setup; photo-to-listed; buyer message to reply; sale to delist everywhere; reconnect expired token.
- **Microcopy guide**: tone, error messages (what happened, why, what to do), honest labels for automated vs manual.

## 8. REQUIRED OUTPUT — produce exactly these sections, in order

1. **Executive summary** (one page): what's built, what's automated vs assisted per platform, top risks.
2. **Platform research & Capability Matrix** with citations, confidence, tier, and what that means for the user.
3. **Product requirements**: personas, user stories, acceptance criteria (Section 4 expanded).
4. **System architecture**: Mermaid diagrams (context, container, component), request/job/webhook sequence diagrams for publish, message ingest, reply, sale → delist.
5. **Data model**: full DDL (tables, columns, types, constraints, indexes), ER diagram (Mermaid), enums, per-platform mapping tables, retention rules.
6. **State machines**: item, platform listing, thread/message, offer, job, connection. Table form plus Mermaid stateDiagram.
7. **Platform Adapter contract**: TypeScript interfaces (capabilities, `connect`, `refreshAuth`, `validate`, `publish`, `revise`, `end`, `fetchMessages`, `sendMessage`, `fetchOffers`, `respondOffer`, `fetchOrders`, `handleWebhook`, `mapCategory`, `mapCondition`), error taxonomy (retryable, auth, validation, rate-limit, policy), and a **full implementation spec for each Tier A/B adapter**: endpoints, scopes, request/response examples, field mappings, limits, quirks.
8. **Internal API spec**: every endpoint (method, path, auth, request/response Zod schema, errors), SSE event types, webhook endpoints.
9. **Job system**: job types, payloads, scheduling (polling intervals per platform), retries/backoff, idempotency, concurrency, dead-letter handling.
10. **AI features spec**: prompts (full text), input/output JSON schemas, model choice per task, guardrails, cost estimate per item and per month, evaluation set.
11. **UX/UI design**: everything in Section 7.
12. **Security, privacy & compliance**: threat model (STRIDE), controls, token handling, ToS compliance notes per platform, data deletion flows.
13. **Testing strategy**: test pyramid, fixtures, fake adapters, E2E scenarios list, coverage targets, manual QA checklist per platform.
14. **Repository structure**: complete file tree with a one-line purpose per file.
15. **Configuration**: every env var (name, purpose, default, required in which env), secrets handling, `.env.example`.
16. **Deployment & operations**: local dev, Docker, hosting, backups (SQLite Litestream or Postgres dumps), monitoring/alerts, runbooks (token expired, platform outage, job backlog, oversell).
17. **Roadmap**: phases (below), each with goal, scope, deliverables, **exit criteria** (demonstrable), and estimated effort.
18. **Step-by-step build plan**: an ordered list of tasks, each sized for one focused session (≤ ~300 lines changed), formatted as:
    `T-###  Title` · Phase · Depends on · Files to create/modify · Implementation notes (specific enough to code from) · Acceptance criteria · Test command(s) · Commit message.
    The sequence must keep the app runnable and tested after every task.
19. **Risks & mitigations**: platform API changes, approval denials, rate limits, account bans, AI hallucination, data loss.
20. **Open questions** with chosen default and revisit trigger.
21. **Definition of Done** for v1.

### Phases (refine, don't replace)

- **Phase 0 — Foundations**: monorepo, CI, DB + migrations, auth, job queue, adapter interface + fake adapter, design system skeleton, PWA shell.
- **Phase 1 — Usable MVP (no APIs needed)**: inventory, photos, Assisted Post for all Tier D platforms, manual sale + manual-removal checklist, manual message log. *Exit: I can list an item on 5 platforms and track it.*
- **Phase 2 — eBay full integration**: OAuth connect, publish/revise/end, orders → auto-delist, messages + replies, offers, notifications/webhooks, account deletion endpoint. *Exit: an eBay sale auto-ends other listings and creates removal tasks.*
- **Phase 3 — Unified inbox v2**: email bridge (Craigslist relay), SSE realtime, quick replies, notifications (push/email), scam flags.
- **Phase 4 — AI assistant**: photo-to-listing, pricing comps, reply drafts, optional autopilot rules.
- **Phase 5 — More API channels**: Etsy, Shopify, and category specialists (Reverb, Discogs) per my inventory; partner applications filed for Tier C.
- **Phase 6 — Insights & scale**: analytics, profit/fees, bulk ops, CSV import/export, stale-listing automation, existing-listing import.
- **Phase 7 — Hardening & hosting**: security review, backups, monitoring, performance, accessibility audit, optional multi-user.

## 9. QUALITY BAR & SELF-CHECK (run before you answer)

Before finalizing, verify and fix:
- [ ] No platform capability is claimed without a citation or an `UNVERIFIED` tag.
- [ ] Nothing in the design relies on bots, scraping, or unofficial APIs.
- [ ] Every table in the DDL is used by at least one endpoint or job; every endpoint references real tables.
- [ ] Every screen action maps to an API endpoint; every endpoint has a caller.
- [ ] Every state machine transition has a trigger and side effects.
- [ ] Every build task has acceptance criteria and a test command, and dependencies form a valid order.
- [ ] Phase 1 is genuinely useful with zero API approvals.
- [ ] No "TBD", "etc.", or "as needed" anywhere.
- [ ] Env vars in code examples all appear in the config section.

## 10. OUTPUT FORMAT

- One Markdown document with the numbered sections above, code in fenced blocks with language tags, diagrams in Mermaid.
- Be exhaustive where it drives implementation (schemas, contracts, tasks); be brief where it doesn't.
- If you hit your output limit, stop at a section boundary and end with `▶ CONTINUE FROM SECTION N`. When I reply "continue", resume exactly there without repeating content.
