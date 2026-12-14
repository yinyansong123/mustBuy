import { describe, expect, it } from 'vitest';
import {
  compactLocalDate,
  daysBetweenLocalDates,
  daysInMonth,
  isInMonth,
  isValidLocalDate,
  makeLocalDate,
  monthBounds,
  parseLocalDate,
  recentMonths,
  toLocalDate,
} from './date';

describe('toLocalDate / makeLocalDate', () => {
  it('formats using local time fields, not UTC', () => {
    expect(toLocalDate(new Date(2024, 0, 5))).toBe('2024-01-05');
    expect(toLocalDate(new Date(2024, 11, 31, 23, 59))).toBe('2024-12-31');
  });

  it('rolls over when day/month overflow', () => {
    expect(makeLocalDate(2024, 1, 32)).toBe('2024-02-01');
    expect(makeLocalDate(2024, 13, 1)).toBe('2025-01-01');
  });
});

describe('isValidLocalDate', () => {
  it.each([['2024-01-01'], ['2024-12-31'], ['2024-02-29']])('accepts %s', (s) => {
    expect(isValidLocalDate(s)).toBe(true);
  });

  it.each([
    [123],
    ['2024-13-01'],
    ['2024-02-30'],
    ['2024-1-1'],
    ['not a date'],
    [''],
    [null],
    [undefined],
  ])('rejects %j', (s) => {
    expect(isValidLocalDate(s)).toBe(false);
  });
});

describe('parseLocalDate', () => {
  it('parses year/month/day as numbers', () => {
    expect(parseLocalDate('2024-03-05')).toEqual([2024, 3, 5]);
  });

  it('throws on invalid input', () => {
    expect(() => parseLocalDate('bad')).toThrow();
  });
});

describe('daysInMonth / monthBounds / isInMonth', () => {
  it('computes days in month including leap years', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2023, 2)).toBe(28);
    expect(daysInMonth(2024, 4)).toBe(30);
  });

  it('computes first/last day of month', () => {
    expect(monthBounds(2024, 2)).toEqual({ first: '2024-02-01', last: '2024-02-29' });
  });

  it('checks whether a date falls within a month', () => {
    expect(isInMonth('2024-02-15', 2024, 2)).toBe(true);
    expect(isInMonth('2024-03-01', 2024, 2)).toBe(false);
    expect(isInMonth('2024-01-31', 2024, 2)).toBe(false);
  });
});

describe('compactLocalDate', () => {
  it('strips dashes from the local date', () => {
    expect(compactLocalDate(new Date(2024, 0, 9))).toBe('20240109');
  });
});

describe('recentMonths', () => {
  it('includes the current month and counts backward', () => {
    expect(recentMonths(3, new Date(2024, 2, 15))).toEqual([
      { year: 2024, month: 1 },
      { year: 2024, month: 2 },
      { year: 2024, month: 3 },
    ]);
  });

  it('crosses year boundaries', () => {
    expect(recentMonths(2, new Date(2024, 0, 1))).toEqual([
      { year: 2023, month: 12 },
      { year: 2024, month: 1 },
    ]);
  });

  it('returns a single-item list for count=1 and empty list for count<=0', () => {
    expect(recentMonths(1, new Date(2024, 5, 1))).toEqual([{ year: 2024, month: 6 }]);
    expect(recentMonths(0, new Date(2024, 5, 1))).toEqual([]);
    expect(recentMonths(-1, new Date(2024, 5, 1))).toEqual([]);
  });
});

describe('daysBetweenLocalDates', () => {
  it('counts calendar days across month and leap-year boundaries', () => {
    expect(daysBetweenLocalDates('2024-01-30', '2024-03-01')).toBe(31);
    expect(daysBetweenLocalDates('2023-01-30', '2023-03-01')).toBe(30);
    expect(daysBetweenLocalDates('2023-12-31', '2024-01-01')).toBe(1);
  });

  it('is zero for the same day and negative when end precedes start', () => {
    expect(daysBetweenLocalDates('2024-05-05', '2024-05-05')).toBe(0);
    expect(daysBetweenLocalDates('2024-05-06', '2024-05-05')).toBe(-1);
  });

  it('is unaffected by daylight saving shifts', () => {
    expect(daysBetweenLocalDates('2024-03-09', '2024-03-11')).toBe(2);
    expect(daysBetweenLocalDates('2024-10-31', '2024-11-04')).toBe(4);
  });
});
