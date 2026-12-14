import { describe, expect, it } from 'vitest';
import { formatCents, sumCents, yuanToCents } from './money';

describe('yuanToCents', () => {
  it.each([
    ['123', 12300],
    ['123.4', 12340],
    ['123.45', 12345],
    ['0', 0],
    ['0.1', 10],
    ['0.01', 1],
    ['  10.5  ', 1050],
  ])('parses %s as %i cents', (input, cents) => {
    expect(yuanToCents(input)).toBe(cents);
  });

  it.each([['-1'], ['1.234'], [''], ['   '], ['abc'], ['1.'], ['.5'], ['1-2'], ['1e5']])(
    'rejects invalid input %s',
    (input) => {
      expect(yuanToCents(input)).toBeNull();
    },
  );

  it('avoids classic floating point drift for repeated additions', () => {
    const a = yuanToCents('0.1')!;
    const b = yuanToCents('0.2')!;
    expect(a + b).toBe(30);
  });
});

describe('sumCents', () => {
  it('sums integers exactly, including empty and negative values', () => {
    expect(sumCents([])).toBe(0);
    expect(sumCents([100, 200, 300])).toBe(600);
    expect(sumCents([100, -50])).toBe(50);
  });
});

describe('formatCents', () => {
  it.each([
    [0, '¥0.00'],
    [12345, '¥123.45'],
    [100, '¥1.00'],
    [123456789, '¥1,234,567.89'],
    [-500, '-¥5.00'],
    [5, '¥0.05'],
  ])('formats %i as %s', (cents, expected) => {
    expect(formatCents(cents)).toBe(expected);
  });
});
