/** Parse a user-entered dollar amount ("12.5", "$1,200.00") into integer cents. Returns null if invalid. */
export function toCents(input: string | number): number | null {
  if (typeof input === 'number')
    return Number.isFinite(input) && input >= 0 ? Math.round(input * 100) : null;
  const s = input.replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** Format cents for display: 18000 → "$180", 1250 → "$12.50", 0 → "Free" when freeLabel is set. */
export function formatCents(cents: number, opts: { freeLabel?: boolean } = {}): string {
  if (cents === 0 && opts.freeLabel) return 'Free';
  const neg = cents < 0;
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  const body = dollars.toLocaleString('en-US') + (rem ? `.${String(rem).padStart(2, '0')}` : '');
  return `${neg ? '-' : ''}$${body}`;
}

/** Decimal string for platform APIs: 18000 → "180.00". */
export function centsToDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * Round to a "nice" price: $5 steps under $100, $10 steps from $100 up.
 * Used for price suggestions and counter-offers (spec §10.3).
 */
export function niceRound(cents: number): number {
  const step = cents < 10_000 ? 500 : 1_000;
  const rounded = Math.round(cents / step) * step;
  return Math.max(rounded, cents > 0 ? step : 0);
}

/** Counter-offer: midpoint between offer and ask, nice-rounded, never below min, never above ask. */
export function counterPrice(
  offerCents: number,
  askCents: number,
  minCents?: number | null,
): number {
  let c = niceRound(Math.round((offerCents + askCents) / 2));
  if (minCents != null) c = Math.max(c, minCents);
  return Math.min(c, askCents);
}
