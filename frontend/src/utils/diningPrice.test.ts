import { describe, expect, it } from 'vitest';
import { priceOn } from './diningPrice';

describe('priceOn', () => {
  const prices = [
    { effectiveFrom: '2026-09-01', priceCents: 650 },
    { effectiveFrom: '2026-11-11', priceCents: 700 },
  ];

  it('uses the latest tier that has started', () => {
    expect(priceOn(prices, '2026-11-10')).toBe(650);
    expect(priceOn(prices, '2026-11-11')).toBe(700);
  });

  it('is null before the first tier', () => {
    expect(priceOn(prices, '2026-08-31')).toBeNull();
    expect(priceOn([], '2026-08-31')).toBeNull();
  });
});
