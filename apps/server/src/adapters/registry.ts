import platformsJson from '@listonce/shared/platforms.json' with { type: 'json' };
import { PLATFORM_IDS } from '@listonce/shared';
import { API_CAPABILITIES, assistedCapabilities } from './capabilities';
import { AssistedAdapter, InfoOnlyAdapter } from './assisted';
import { FakeAdapter } from './fake';
import type { Capabilities, PlatformAdapter, PlatformId, PlatformInfo } from './types';

interface PlatformJson {
  id: string;
  name: string;
  mode: 'api' | 'assisted';
  tier: PlatformInfo['tier'];
  auth: PlatformInfo['auth'];
  createUrl?: string;
  listingUrlPattern?: string;
  messageChannel?: 'gmail' | 'imap';
  limits: Capabilities['limits'];
  tips: string[];
  unverified: string[];
}

export function infoFromJson(p: PlatformJson): PlatformInfo {
  const capabilities =
    p.mode === 'api'
      ? API_CAPABILITIES[p.id as keyof typeof API_CAPABILITIES](p.limits)
      : assistedCapabilities(p.limits, p.messageChannel ? 'email' : 'manual');
  return {
    id: p.id as PlatformId,
    name: p.name,
    mode: p.mode,
    tier: p.tier,
    auth: p.auth,
    createUrl: p.createUrl,
    listingUrlPattern: p.listingUrlPattern ? new RegExp(p.listingUrlPattern) : undefined,
    messageChannel: p.messageChannel,
    capabilities,
    tips: p.tips,
    unverified: p.unverified,
  };
}

export class AdapterRegistry {
  private adapters = new Map<PlatformId, PlatformAdapter>();

  constructor(
    entries: PlatformJson[] = platformsJson as PlatformJson[],
    fake: FakeAdapter = new FakeAdapter(),
  ) {
    for (const p of entries) {
      const info = infoFromJson(p);
      this.adapters.set(
        info.id,
        p.mode === 'assisted' ? new AssistedAdapter(info) : new InfoOnlyAdapter(info),
      );
    }
    this.adapters.set('fake', fake);
    const missing = PLATFORM_IDS.filter((id) => !this.adapters.has(id));
    if (missing.length) throw new Error(`platforms.json is missing: ${missing.join(', ')}`);
  }

  /** Replace an entry, e.g. when the real eBay adapter is constructed with credentials config. */
  register(adapter: PlatformAdapter) {
    this.adapters.set(adapter.info.id, adapter);
  }
  get(id: string): PlatformAdapter {
    const a = this.adapters.get(id as PlatformId);
    if (!a) throw new Error(`Unknown platform "${id}"`);
    return a;
  }
  has(id: string) {
    return this.adapters.has(id as PlatformId);
  }
  list(opts: { includeFake?: boolean } = {}): PlatformAdapter[] {
    return [...this.adapters.values()].filter(
      (a) => opts.includeFake !== false || a.info.id !== 'fake',
    );
  }
  /** The assisted adapter for a platform, or null if it's automated. */
  assistedFor(id: string): AssistedAdapter | null {
    const a = this.adapters.get(id as PlatformId);
    return a instanceof AssistedAdapter && !(a instanceof InfoOnlyAdapter) ? a : null;
  }
  /** Poll schedule for a connection (spec §9.3), consumed by the Scheduler. */
  pollPlan = (c: { platform: string }) => {
    if (!this.has(c.platform)) return [];
    const p = this.get(c.platform).info.capabilities.pollIntervals;
    const plan: { type: string; everySec: number }[] = [];
    if (p.messagesSec) plan.push({ type: 'messages.poll', everySec: p.messagesSec });
    if (p.ordersSec) plan.push({ type: 'orders.poll', everySec: p.ordersSec });
    if (p.offersSec) plan.push({ type: 'offers.poll', everySec: p.offersSec });
    return plan;
  };
}
