# Runbooks

Short, do-this-now procedures. Full background is in [SPEC.md §16](SPEC.md#16-deployment--operations).

## 1. Token expired / needs reauth
Open **Connections → Reconnect**. If eBay refresh keeps failing with a fresh token, check the keyset status in the eBay developer portal (account-deletion compliance) and the machine's clock.

## 2. Platform outage
The connection shows `error` and jobs retry with backoff. Nothing to do; they resume on their own. If it lasts more than 6 hours, pause that platform in **Settings → Platforms** so the scheduler skips it.

## 3. Job backlog
**Activity** shows more than 100 queued or running jobs. Check `WORKER_CONCURRENCY`, rate-limit errors in the logs, and dead jobs. Fix the cause, then replay the dead jobs.

## 4. Oversell
Open the oversell task, decide which buyer keeps the item, and cancel the other order on its platform (prefer cancelling the off-eBay sale; cancelling on eBay can hurt seller metrics). Message the buyer from the inbox, then tap **Resolved**.

## 5. Restore from backup
```bash
fly ssh console            # or stop the container
litestream restore -config /etc/litestream.yml -o /data/app.db /data/app.db
```
Start the app, then check `/api/health` and the item count.

## 6. Rotate the encryption key
1. Set `ENCRYPTION_KEY_PREVIOUS=<old>` and `ENCRYPTION_KEY=<new>`, then deploy.
2. **Activity → Re-encrypt credentials** (job `crypto.rotate`).
3. Remove `ENCRYPTION_KEY_PREVIOUS` and deploy again.
