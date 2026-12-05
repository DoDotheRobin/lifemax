import { describe, expect, it } from 'vitest';
import { SAYINGS, sayingOfDay } from '../../src/logic/sayings';

describe('sayings', () => {
  it('same day gives same saying', () => {
    expect(sayingOfDay(new Date(2026, 11, 5, 7))).toBe(sayingOfDay(new Date(2026, 11, 5, 23, 59)));
  });
  it('has 8 to 12 short Swiss-spelled sayings', () => {
    expect(SAYINGS.length).toBeGreaterThanOrEqual(8);
    expect(SAYINGS.length).toBeLessThanOrEqual(12);
    for (const s of SAYINGS) {
      expect(s).not.toContain('ß');
      expect(s.length).toBeLessThanOrEqual(60);
      for (const bad of ['musst', 'solltest', 'endlich', 'faul', 'versagt']) {
        expect(s.toLowerCase()).not.toContain(bad);
      }
    }
  });
  it('varies across days', () => {
    const set = new Set(Array.from({ length: 12 }, (_, i) => sayingOfDay(new Date(2026, 0, 1 + i))));
    expect(set.size).toBeGreaterThan(1);
  });
});
