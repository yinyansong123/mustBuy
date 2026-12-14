import { describe, expect, it } from 'vitest';
import { graphemeLength, isIsoString, isRecord, splitGraphemes, truncateGraphemes } from './text';

describe('graphemeLength / splitGraphemes / truncateGraphemes', () => {
  it('counts plain ascii and emoji as single graphemes', () => {
    expect(graphemeLength('abc')).toBe(3);
    expect(graphemeLength('🍜')).toBe(1);
    expect(graphemeLength('早餐🍜')).toBe(3);
  });

  it('truncates by grapheme, not by UTF-16 code unit', () => {
    expect(truncateGraphemes('字'.repeat(10), 3)).toBe('字字字');
    expect(truncateGraphemes('abc', 10)).toBe('abc');
  });

  it('falls back to Array.from when Intl.Segmenter is unavailable', () => {
    const mutableIntl = Intl as unknown as Record<string, unknown>;
    const original = mutableIntl.Segmenter;
    delete mutableIntl.Segmenter;
    try {
      expect(splitGraphemes('abc')).toEqual(['a', 'b', 'c']);
    } finally {
      mutableIntl.Segmenter = original;
    }
  });
});

describe('isIsoString', () => {
  it('accepts valid ISO strings', () => {
    expect(isIsoString('2024-01-01T00:00:00.000Z')).toBe(true);
    expect(isIsoString('2024-06-15T08:30:00.000Z')).toBe(true);
  });

  it('rejects non-strings, empty strings and unparsable dates', () => {
    expect(isIsoString(123)).toBe(false);
    expect(isIsoString('')).toBe(false);
    expect(isIsoString('not a date')).toBe(false);
  });

  it('rejects non-canonical but Date.parse-able formats', () => {
    expect(isIsoString('2024-01-01')).toBe(false);
    expect(isIsoString('2024-01-01 00:00:00.000Z')).toBe(false);
    expect(isIsoString('2024-01-01T00:00:00Z')).toBe(false);
    expect(isIsoString('Jan 1, 2024')).toBe(false);
  });
});

describe('isRecord', () => {
  it('accepts plain objects only', () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord('x')).toBe(false);
  });
});
