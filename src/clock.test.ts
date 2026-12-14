import { describe, expect, it } from 'vitest';
import { advanceIfDayChanged, followCurrentMonth } from './clock';

describe('advanceIfDayChanged', () => {
  it('keeps the previous reference within the same local day', () => {
    const prev = new Date(2024, 2, 15, 0, 0, 1);
    expect(advanceIfDayChanged(prev, new Date(2024, 2, 15, 23, 59, 59))).toBe(prev);
  });

  it('adopts the new time once the local day changes', () => {
    const prev = new Date(2024, 2, 15, 23, 59, 59);
    const next = new Date(2024, 2, 16, 0, 0, 1);
    expect(advanceIfDayChanged(prev, next)).toBe(next);
  });

  it('detects a month and year change', () => {
    const next = new Date(2025, 0, 1, 0, 0, 1);
    expect(advanceIfDayChanged(new Date(2024, 11, 31, 23, 59), next)).toBe(next);
  });
});

describe('followCurrentMonth', () => {
  it('moves to the new current month when the user was on the old current month', () => {
    const result = followCurrentMonth({ year: 2024, month: 3 }, new Date(2024, 2, 31), new Date(2024, 3, 1));
    expect(result).toEqual({ year: 2024, month: 4 });
  });

  it('crosses the year boundary', () => {
    const result = followCurrentMonth({ year: 2024, month: 12 }, new Date(2024, 11, 31), new Date(2025, 0, 1));
    expect(result).toEqual({ year: 2025, month: 1 });
  });

  it('keeps a historical month untouched', () => {
    const viewed = { year: 2024, month: 1 };
    expect(followCurrentMonth(viewed, new Date(2024, 2, 31), new Date(2024, 3, 1))).toBe(viewed);
  });

  it('returns the same month when the month did not change', () => {
    const result = followCurrentMonth({ year: 2024, month: 3 }, new Date(2024, 2, 10), new Date(2024, 2, 11));
    expect(result).toEqual({ year: 2024, month: 3 });
  });
});
