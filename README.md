# ListOnce

List an item once, publish it everywhere you sell, and answer every buyer from one inbox.

- **Automated** where a platform has an official API: eBay, Etsy, Shopify, Reverb, and Craigslist messages through your email.
- **Assisted** where it doesn't (Facebook Marketplace, OfferUp, Mercari, Poshmark, Depop, Nextdoor): ListOnce formats the listing, you paste it, and it tracks the rest.
- No scraping, bots or unofficial APIs.

Full spec, design and build plan: [docs/SPEC.md](docs/SPEC.md).

## Status

Phase 0 (foundations) is done: auth, database, job queue and worker, live updates, platform registry, design system, app shell and PWA. Item management starts in Phase 1.

## Run locally

Requires Node 22.13+ and pnpm 9 (`corepack enable`).

```bash
pnpm install
cp .env.example .env
pnpm dev            # API on :3000, web on :5173 (proxies /api)
```

Open http://localhost:5173 and create your account. Dev secrets are generated into `apps/server/data/.secrets.json`.

| Command                        | What it does                                             |
| ------------------------------ | -------------------------------------------------------- |
| `pnpm test`                    | Unit and integration tests (Vitest)                      |
| `pnpm e2e`                     | Builds the app and runs Playwright on mobile and desktop |
| `pnpm lint` / `pnpm typecheck` | Static checks                                            |
| `pnpm build`                   | Web → `apps/server/public`, server → `apps/server/dist`  |

## Deploy

### Docker

```bash
docker compose up --build   # http://localhost:3000
```

Set real `SESSION_SECRET` and `ENCRYPTION_KEY` in `.env` before exposing it.

### Fly.io (default)

```bash
fly launch --no-deploy --copy-config
fly volumes create data --size 1
fly secrets set SESSION_SECRET=$(openssl rand -base64 48) \
  ENCRYPTION_KEY=$(openssl rand -base64 32) PUBLIC_URL=https://<app>.fly.dev
fly deploy
```

Backups: set `LITESTREAM_BUCKET`, `LITESTREAM_ENDPOINT`, `LITESTREAM_ACCESS_KEY_ID` and `LITESTREAM_SECRET_ACCESS_KEY` (Cloudflare R2 works) and the database replicates continuously. See [docs/runbooks.md](docs/runbooks.md).

## Layout

```
apps/server     Fastify API, job worker, platform adapters (SQLite + Drizzle)
apps/web        React PWA (Vite, TanStack Router/Query, Tailwind)
packages/shared Types, Zod schemas, money helpers, platform config
e2e             Playwright tests
legacy/prototype  The first throwaway prototype
```
