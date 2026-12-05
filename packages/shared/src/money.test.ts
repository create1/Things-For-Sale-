import { describe, expect, it } from 'vitest';
import { centsToDecimal, counterPrice, formatCents, niceRound, toCents } from './money';

describe('money', () => {
  it('parses dollar strings', () => {
    expect(toCents('12.5')).toBe(1250);
    expect(toCents('$1,200.00')).toBe(120000);
    expect(toCents('180')).toBe(18000);
    expect(toCents('1.234')).toBeNull();
    expect(toCents('abc')).toBeNull();
    expect(toCents(-1)).toBeNull();
  });
  it('formats cents', () => {
    expect(formatCents(18000)).toBe('$180');
    expect(formatCents(1250)).toBe('$12.50');
    expect(formatCents(123456)).toBe('$1,234.56');
    expect(formatCents(0, { freeLabel: true })).toBe('Free');
    expect(centsToDecimal(18000)).toBe('180.00');
  });
  it('rounds to nice prices', () => {
    expect(niceRound(1234)).toBe(1000); // $12.34 → $10
    expect(niceRound(4780)).toBe(5000); // $47.80 → $50
    expect(niceRound(14300)).toBe(14000); // $143 → $140
    expect(niceRound(100)).toBe(500); // never rounds a positive price to 0
    expect(niceRound(0)).toBe(0);
  });
  it('computes counter-offers within bounds', () => {
    expect(counterPrice(12000, 18000)).toBe(15000);
    expect(counterPrice(10000, 18000, 16000)).toBe(16000);
    expect(counterPrice(17900, 18000)).toBe(18000);
  });
});
