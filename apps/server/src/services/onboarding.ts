import { count } from 'drizzle-orm';
import { quickReplies, shippingProfiles, users } from '../db/schema';
import type { AppCtx } from '../context';
import { accountsRepo } from '../db/repo/accounts';
import { ulid } from '../lib/ids';
import { hashPassword } from '../auth/password';
import { audit } from './audit';

export const DEFAULT_QUICK_REPLIES = [
  { label: 'Available', body: 'Yes, still available!' },
  { label: 'Sold', body: 'Sorry, this has sold.' },
  { label: 'Price firm', body: 'Thanks for asking. The price is firm.' },
  { label: 'Pickup time', body: 'I can meet {pickup_window}. What time works for you?' },
  { label: 'Payment', body: 'Cash or Venmo at pickup works for me.' },
];

export const onboarding = {
  hasUser(ctx: AppCtx): boolean {
    return (ctx.db.select({ n: count() }).from(users).get()?.n ?? 0) > 0;
  },

  /** Create the owner account + user and seed defaults. Only valid when no user exists. */
  async createOwner(ctx: AppCtx, email: string, password: string) {
    const passwordHash = await hashPassword(password);
    return ctx.db.transaction((tx) => {
      const now = ctx.clock.now().toISOString();
      const account = accountsRepo.create({ ...ctx, db: tx as unknown as AppCtx['db'] }, 'My shop');
      const user = {
        id: ulid(),
        accountId: account.id,
        email: email.toLowerCase(),
        passwordHash,
        createdAt: now,
      };
      tx.insert(users).values(user).run();
      DEFAULT_QUICK_REPLIES.forEach((q, i) =>
        tx
          .insert(quickReplies)
          .values({ id: ulid(), accountId: account.id, label: q.label, body: q.body, position: i })
          .run(),
      );
      tx.insert(shippingProfiles)
        .values({
          id: ulid(),
          accountId: account.id,
          name: 'Local pickup',
          mode: 'pickup_only',
          isDefault: true,
        })
        .run();
      audit(ctx, account.id, `user:${user.id}`, 'account.create', 'account', account.id);
      return { account, user };
    });
  },
};
