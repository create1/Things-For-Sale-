import { Settings, SettingsPatch, SETTINGS_DEFAULTS } from '@listonce/shared';
import { settingsRepo } from '../db/repo/settings';
import type { RepoCtx } from '../db/repo/context';
import { audit, type Actor } from './audit';

const KNOWN_KEYS = new Set(Object.keys(Settings.shape));

/** Typed settings: DB values merged over defaults. Unknown keys in the DB (internal state) are ignored. */
export const settingsService = {
  get(ctx: RepoCtx, accountId: string): Settings {
    const raw = settingsRepo.all(ctx, accountId);
    const known = Object.fromEntries(Object.entries(raw).filter(([k]) => KNOWN_KEYS.has(k)));
    const parsed = Settings.safeParse({ ...SETTINGS_DEFAULTS, ...known });
    return parsed.success ? parsed.data : SETTINGS_DEFAULTS;
  },

  update(ctx: RepoCtx, accountId: string, patch: unknown, actor: Actor): Settings {
    const p = SettingsPatch.parse(patch);
    for (const [k, v] of Object.entries(p)) {
      if (v !== undefined) settingsRepo.set(ctx, accountId, k, v);
    }
    audit(ctx, accountId, actor, 'settings.update', 'settings', accountId, {
      keys: Object.keys(p),
    });
    return this.get(ctx, accountId);
  },

  /** Internal (non-user) state such as the worker heartbeat lives in the same table under "_" keys. */
  getInternal<T>(ctx: RepoCtx, accountId: string, key: `_${string}`): T | undefined {
    return settingsRepo.get<T>(ctx, accountId, key);
  },
  setInternal(ctx: RepoCtx, accountId: string, key: `_${string}`, value: unknown) {
    settingsRepo.set(ctx, accountId, key, value);
  },
};
