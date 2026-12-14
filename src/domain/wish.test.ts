import { describe, expect, it } from 'vitest';
import { AMOUNT_CENTS_MAX } from './money';
import { makeWish } from './test-fixtures';
import { NOTE_MAX } from './transaction';
import {
  WISH_COOLING_DAYS,
  WISH_NAME_MAX,
  applyWishDraft,
  createWish,
  isCoolingDue,
  reopenWish,
  resolveWish,
  sortPendingWishes,
  sortResolvedWishes,
  summarizeWishes,
  validateWish,
  validateWishDraft,
  wishDaysThought,
} from './wish';

const now = new Date(2024, 5, 10, 12, 0, 0);
const later = new Date(2024, 5, 20, 9, 30, 0);

describe('validateWishDraft', () => {
  it('trims the name and normalizes missing estimate and note', () => {
    const r = validateWishDraft({ name: '  耳机  ' });
    expect(r).toEqual({ ok: true, value: { name: '耳机', estimatedCents: null } });
  });

  it('keeps a valid estimate and trimmed note', () => {
    const r = validateWishDraft({ name: '耳机', estimatedCents: 129900, note: '  降噪的  ' });
    expect(r).toEqual({ ok: true, value: { name: '耳机', estimatedCents: 129900, note: '降噪的' } });
  });

  it('treats null estimate and blank note as none', () => {
    const r = validateWishDraft({ name: '耳机', estimatedCents: null, note: '   ' });
    expect(r).toEqual({ ok: true, value: { name: '耳机', estimatedCents: null } });
  });

  it('accepts the name and note length boundaries', () => {
    expect(validateWishDraft({ name: '字'.repeat(WISH_NAME_MAX) }).ok).toBe(true);
    expect(validateWishDraft({ name: '字', note: '字'.repeat(NOTE_MAX) }).ok).toBe(true);
  });

  it('counts emoji clusters as one character', () => {
    expect(validateWishDraft({ name: '👨‍👩‍👧'.repeat(WISH_NAME_MAX) }).ok).toBe(true);
  });

  it('accepts the estimate boundaries 1 and AMOUNT_CENTS_MAX - 1', () => {
    expect(validateWishDraft({ name: 'x', estimatedCents: 1 }).ok).toBe(true);
    expect(validateWishDraft({ name: 'x', estimatedCents: AMOUNT_CENTS_MAX - 1 }).ok).toBe(true);
  });

  it.each([
    ['not an object', 'x'],
    ['null', null],
    ['array', []],
    ['missing name', {}],
    ['blank name', { name: '   ' }],
    ['name not a string', { name: 42 }],
    ['name too long', { name: '字'.repeat(WISH_NAME_MAX + 1) }],
    ['estimate zero', { name: 'x', estimatedCents: 0 }],
    ['estimate negative', { name: 'x', estimatedCents: -1 }],
    ['estimate fractional', { name: 'x', estimatedCents: 1.5 }],
    ['estimate NaN', { name: 'x', estimatedCents: Number.NaN }],
    ['estimate at max', { name: 'x', estimatedCents: AMOUNT_CENTS_MAX }],
    ['estimate above max', { name: 'x', estimatedCents: AMOUNT_CENTS_MAX + 1 }],
    ['estimate as string', { name: 'x', estimatedCents: '100' }],
    ['note not a string', { name: 'x', note: 5 }],
    ['note too long', { name: 'x', note: '字'.repeat(NOTE_MAX + 1) }],
  ])('rejects %s', (_, input) => {
    const r = validateWishDraft(input);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.length).toBeGreaterThan(0);
  });
});

describe('createWish / applyWishDraft', () => {
  it('creates a pending wish with matching timestamps', () => {
    const wish = createWish({ name: '耳机', estimatedCents: 100 }, { id: 'w1', now });
    expect(wish).toEqual({
      id: 'w1',
      name: '耳机',
      estimatedCents: 100,
      status: 'pending',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      resolvedAt: null,
    });
  });

  it('keeps the note when provided', () => {
    const wish = createWish({ name: '耳机', estimatedCents: null, note: '降噪' }, { id: 'w1', now });
    expect(wish.note).toBe('降噪');
  });

  it('keeps identity, status and resolution when applying a draft, and bumps updatedAt', () => {
    const existing = makeWish({ status: 'bought', resolvedAt: '2024-02-01T00:00:00.000Z', note: '旧备注' });
    const next = applyWishDraft(existing, { name: '新名字', estimatedCents: null }, later);
    expect(next).toEqual({
      id: existing.id,
      name: '新名字',
      estimatedCents: null,
      status: 'bought',
      createdAt: existing.createdAt,
      updatedAt: later.toISOString(),
      resolvedAt: '2024-02-01T00:00:00.000Z',
    });
    expect('note' in next).toBe(false);
    expect(existing.name).toBe('机械键盘');
  });
});

describe('resolveWish / reopenWish', () => {
  it('marks a wish bought or abandoned with resolvedAt and updatedAt', () => {
    const wish = makeWish();
    const bought = resolveWish(wish, 'bought', later);
    expect(bought).toMatchObject({ status: 'bought', resolvedAt: later.toISOString(), updatedAt: later.toISOString() });
    expect(resolveWish(wish, 'abandoned', later).status).toBe('abandoned');
    expect(wish.status).toBe('pending');
  });

  it('round-trips back to the original record apart from updatedAt', () => {
    const wish = makeWish({ note: '备注' });
    const back = reopenWish(resolveWish(wish, 'abandoned', later), later);
    expect(back).toEqual({ ...wish, updatedAt: later.toISOString() });
  });

  it('can switch directly between resolved states', () => {
    const bought = resolveWish(makeWish(), 'bought', now);
    const abandoned = resolveWish(bought, 'abandoned', later);
    expect(abandoned).toMatchObject({ status: 'abandoned', resolvedAt: later.toISOString() });
  });
});

describe('validateWish', () => {
  const pending = makeWish();
  const resolved = makeWish({ status: 'bought', resolvedAt: '2024-02-01T00:00:00.000Z', note: '好用' });

  it('accepts a full pending and a full resolved record', () => {
    expect(validateWish(pending)).toEqual({ ok: true, value: pending });
    expect(validateWish(resolved)).toEqual({ ok: true, value: resolved });
  });

  it('accepts a null estimate and drops unknown fields', () => {
    const r = validateWish({ ...pending, estimatedCents: null, extra: 1 });
    expect(r).toEqual({ ok: true, value: { ...pending, estimatedCents: null } });
  });

  it.each([
    ['not an object', 7],
    ['missing id', { ...pending, id: undefined }],
    ['empty id', { ...pending, id: '' }],
    ['bad name', { ...pending, name: '' }],
    ['bad estimate', { ...pending, estimatedCents: 0 }],
    ['estimate missing', { ...pending, estimatedCents: undefined }],
    ['bad note', { ...pending, note: 3 }],
    ['unknown status', { ...pending, status: 'done' }],
    ['bad createdAt', { ...pending, createdAt: '2024-01-01' }],
    ['bad updatedAt', { ...pending, updatedAt: 'x' }],
    ['pending with resolvedAt', { ...pending, resolvedAt: '2024-02-01T00:00:00.000Z' }],
    ['resolved without resolvedAt', { ...resolved, resolvedAt: null }],
    ['resolved with bad resolvedAt', { ...resolved, resolvedAt: 'yesterday' }],
    ['resolvedAt undefined', { ...pending, resolvedAt: undefined }],
  ])('rejects %s', (_, v) => {
    const r = validateWish(v);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.length).toBeGreaterThan(0);
  });
});

describe('wishDaysThought', () => {
  it('counts local calendar days, not elapsed hours, across midnight', () => {
    const wish = makeWish({ createdAt: new Date(2024, 0, 9, 23, 59).toISOString() });
    expect(wishDaysThought(wish, '2024-01-09')).toBe(0);
    expect(wishDaysThought(wish, '2024-01-10')).toBe(1);
  });

  it('treats a wish created just after local midnight as the same day', () => {
    const wish = makeWish({ createdAt: new Date(2024, 0, 9, 0, 0, 1).toISOString() });
    expect(wishDaysThought(wish, '2024-01-09')).toBe(0);
    expect(wishDaysThought(wish, '2024-01-16')).toBe(7);
  });

  it('spans month boundaries including leap February', () => {
    const wish = makeWish({ createdAt: new Date(2024, 0, 30, 10).toISOString() });
    expect(wishDaysThought(wish, '2024-03-01')).toBe(31);
  });

  it('never goes negative', () => {
    const wish = makeWish({ createdAt: new Date(2024, 0, 9, 10).toISOString() });
    expect(wishDaysThought(wish, '2024-01-01')).toBe(0);
  });

  it('returns 0 for an unparsable createdAt', () => {
    expect(wishDaysThought(makeWish({ createdAt: 'bad' }), '2024-01-01')).toBe(0);
  });
});

describe('isCoolingDue', () => {
  it('turns true at the cooling threshold', () => {
    expect(WISH_COOLING_DAYS).toBe(7);
    expect(isCoolingDue(WISH_COOLING_DAYS - 1)).toBe(false);
    expect(isCoolingDue(WISH_COOLING_DAYS)).toBe(true);
    expect(isCoolingDue(30)).toBe(true);
  });
});

describe('summarizeWishes', () => {
  const wishes = [
    makeWish({ id: 'p1', estimatedCents: 10000 }),
    makeWish({ id: 'p2', estimatedCents: null }),
    makeWish({ id: 'p3', estimatedCents: 5000 }),
    makeWish({ id: 'b1', status: 'bought', resolvedAt: '2024-02-01T00:00:00.000Z', estimatedCents: 3000 }),
    makeWish({ id: 'a1', status: 'abandoned', resolvedAt: '2024-02-02T00:00:00.000Z', estimatedCents: 7000 }),
    makeWish({ id: 'a2', status: 'abandoned', resolvedAt: '2024-02-03T00:00:00.000Z', estimatedCents: null }),
  ];

  it('sums pending and abandoned estimates, counting null as zero', () => {
    expect(summarizeWishes(wishes, 150000)).toEqual({
      pendingCount: 3,
      pendingCents: 15000,
      pendingRatioOfAssets: 0.1,
      savedCents: 7000,
      boughtCount: 1,
      abandonedCount: 2,
    });
  });

  it('returns a null ratio when assets are zero or negative', () => {
    expect(summarizeWishes(wishes, 0).pendingRatioOfAssets).toBeNull();
    expect(summarizeWishes(wishes, -500).pendingRatioOfAssets).toBeNull();
  });

  it('handles an empty list', () => {
    expect(summarizeWishes([], 100)).toEqual({
      pendingCount: 0,
      pendingCents: 0,
      pendingRatioOfAssets: 0,
      savedCents: 0,
      boughtCount: 0,
      abandonedCount: 0,
    });
  });
});

describe('sorting helpers', () => {
  it('lists only pending wishes, newest created first, without mutating input', () => {
    const list = [
      makeWish({ id: 'old', createdAt: '2024-01-01T00:00:00.000Z' }),
      makeWish({ id: 'done', status: 'bought', resolvedAt: '2024-03-01T00:00:00.000Z' }),
      makeWish({ id: 'new', createdAt: '2024-02-01T00:00:00.000Z' }),
    ];
    expect(sortPendingWishes(list).map((w) => w.id)).toEqual(['new', 'old']);
    expect(list.map((w) => w.id)).toEqual(['old', 'done', 'new']);
  });

  it('lists only resolved wishes, most recently resolved first', () => {
    const list = [
      makeWish({ id: 'p' }),
      makeWish({ id: 'a', status: 'abandoned', resolvedAt: '2024-02-01T00:00:00.000Z' }),
      makeWish({ id: 'b', status: 'bought', resolvedAt: '2024-03-01T00:00:00.000Z' }),
    ];
    expect(sortResolvedWishes(list).map((w) => w.id)).toEqual(['b', 'a']);
  });
});
