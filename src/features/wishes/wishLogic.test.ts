import { describe, expect, it } from 'vitest';
import { NOTE_MAX, type Wish } from '../../domain';
import {
  buildBuyPrefill,
  formatAbandonToast,
  formatAssetRatio,
  formatDaysThought,
  formatResolvedDate,
  parsePriceInput,
} from './wishLogic';

function makeWish(overrides: Partial<Wish> = {}): Wish {
  return {
    id: 'w1',
    name: '耳机',
    estimatedCents: 39900,
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    resolvedAt: null,
    ...overrides,
  };
}

describe('parsePriceInput', () => {
  it('treats blank input as no price', () => {
    expect(parsePriceInput('')).toEqual({ valid: true, cents: null });
    expect(parsePriceInput('   ')).toEqual({ valid: true, cents: null });
  });

  it('parses valid yuan amounts', () => {
    expect(parsePriceInput('399')).toEqual({ valid: true, cents: 39900 });
    expect(parsePriceInput('12.5')).toEqual({ valid: true, cents: 1250 });
  });

  it.each(['0', '0.00', 'abc', '-5', '1.234', '99999999999'])('rejects %s', (input) => {
    expect(parsePriceInput(input)).toEqual({ valid: false, cents: null });
  });
});

describe('formatDaysThought', () => {
  it('uses a special label on the day of creation', () => {
    expect(formatDaysThought(0)).toBe('今天想到');
    expect(formatDaysThought(-2)).toBe('今天想到');
  });

  it('counts days otherwise', () => {
    expect(formatDaysThought(1)).toBe('已想了 1 天');
    expect(formatDaysThought(12)).toBe('已想了 12 天');
  });
});

describe('formatAssetRatio', () => {
  it('hides the figure when the ratio is unknown or zero', () => {
    expect(formatAssetRatio(null)).toBeNull();
    expect(formatAssetRatio(0)).toBeNull();
    expect(formatAssetRatio(Number.NaN)).toBeNull();
  });

  it('flags tiny positive ratios', () => {
    expect(formatAssetRatio(0.00001)).toBe('<0.1%');
  });

  it('keeps one decimal below 10 percent', () => {
    expect(formatAssetRatio(0.001)).toBe('0.1%');
    expect(formatAssetRatio(0.0456)).toBe('4.6%');
  });

  it('rounds to an integer from 10 percent upward', () => {
    expect(formatAssetRatio(0.1)).toBe('10%');
    expect(formatAssetRatio(0.0996)).toBe('10%');
    expect(formatAssetRatio(0.4949)).toBe('49%');
    expect(formatAssetRatio(1.5)).toBe('150%');
  });
});

describe('buildBuyPrefill', () => {
  it('uses the wish name as the note and the estimate as the amount', () => {
    expect(buildBuyPrefill(makeWish())).toEqual({ note: '耳机', amountCents: 39900 });
  });

  it('keeps a missing price as null', () => {
    expect(buildBuyPrefill(makeWish({ estimatedCents: null })).amountCents).toBeNull();
  });

  it('truncates a name longer than the note limit', () => {
    const prefill = buildBuyPrefill(makeWish({ name: 'a'.repeat(NOTE_MAX + 10) }));
    expect(prefill.note).toHaveLength(NOTE_MAX);
  });
});

describe('formatAbandonToast', () => {
  it('mentions the saved amount when a price exists', () => {
    expect(formatAbandonToast(makeWish())).toBe('已划掉，省下 ¥399.00');
  });

  it('stays short without a price', () => {
    expect(formatAbandonToast(makeWish({ estimatedCents: null }))).toBe('已划掉');
  });
});

describe('formatResolvedDate', () => {
  it('formats as month and day in local time', () => {
    expect(formatResolvedDate(new Date(2026, 11, 3, 10).toISOString())).toBe('12月3日');
    expect(formatResolvedDate(new Date(2026, 0, 15, 23, 30).toISOString())).toBe('1月15日');
  });

  it('returns empty text for missing or invalid values', () => {
    expect(formatResolvedDate(null)).toBe('');
    expect(formatResolvedDate('not-a-date')).toBe('');
  });
});
