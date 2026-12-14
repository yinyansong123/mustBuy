import { describe, expect, it } from 'vitest';
import {
  CATEGORY_NAME_MAX,
  applyCategoryDraft,
  createCategory,
  moveCategory,
  nextCategoryOrder,
  sortCategoriesByOrder,
  validateCategory,
  validateCategoryDraft,
} from './category';
import { makeCategory } from './test-fixtures';

describe('validateCategoryDraft', () => {
  const valid = { name: '餐饮', icon: '🍜', color: 'terracotta', kind: 'expense' };

  it('accepts a valid draft and trims the name', () => {
    expect(validateCategoryDraft({ ...valid, name: ' 餐饮 ' })).toEqual({ ok: true, value: valid });
  });

  it.each([
    ['not a record', 'x'],
    ['empty name', { ...valid, name: '' }],
    ['name too long', { ...valid, name: '字'.repeat(CATEGORY_NAME_MAX + 1) }],
    ['missing icon', { ...valid, icon: '' }],
    ['multi-char icon', { ...valid, icon: 'ab' }],
    ['bad color', { ...valid, color: 'neon' }],
    ['bad kind', { ...valid, kind: 'transfer' }],
  ])('rejects %s', (_, v) => {
    expect(validateCategoryDraft(v).ok).toBe(false);
  });
});

describe('validateCategory', () => {
  const category = makeCategory();

  it('round-trips a valid category and ignores unknown fields', () => {
    expect(validateCategory({ ...category, extra: 1 })).toEqual({ ok: true, value: category });
  });

  it.each([
    ['not a record', 'x'],
    ['missing id', { ...category, id: '' }],
    ['invalid draft fields', { ...category, name: '' }],
    ['bad isSystem', { ...category, isSystem: 'yes' }],
    ['bad order', { ...category, order: Number.NaN }],
    ['fractional order', { ...category, order: 1.5 }],
    ['bad archived', { ...category, archived: 'no' }],
  ])('rejects %s', (_, v) => {
    expect(validateCategory(v).ok).toBe(false);
  });
});

describe('createCategory / applyCategoryDraft', () => {
  it('creates a fresh, non-archived, non-system category from a draft', () => {
    const draft = validateCategoryDraft({ name: '订阅', icon: '📺', color: 'plum', kind: 'expense' });
    if (!draft.ok) throw new Error(draft.error);
    const created = createCategory(draft.value, { id: 'c1', order: 5 });
    expect(created).toEqual({ ...draft.value, id: 'c1', isSystem: false, order: 5, archived: false });
  });

  it('updates fields from a draft while preserving id/isSystem/order/archived', () => {
    const category = makeCategory({ id: 'c1', order: 2, isSystem: true, archived: true });
    const draft = validateCategoryDraft({ name: '新名字', icon: '🎯', color: 'teal', kind: 'income' });
    if (!draft.ok) throw new Error(draft.error);
    const updated = applyCategoryDraft(category, draft.value);
    expect(updated).toEqual({ ...category, ...draft.value });
  });
});

describe('sortCategoriesByOrder / nextCategoryOrder / moveCategory', () => {
  const categories = [
    makeCategory({ id: 'e2', kind: 'expense', order: 1 }),
    makeCategory({ id: 'e1', kind: 'expense', order: 0 }),
    makeCategory({ id: 'i1', kind: 'income', order: 0 }),
  ];

  it('sorts by order without mutating the input', () => {
    expect(sortCategoriesByOrder(categories).map((c) => c.id)).toEqual(['e1', 'i1', 'e2']);
    expect(categories.map((c) => c.id)).toEqual(['e2', 'e1', 'i1']);
  });

  it('computes the next order per kind group', () => {
    expect(nextCategoryOrder(categories, 'expense')).toBe(2);
    expect(nextCategoryOrder(categories, 'income')).toBe(1);
    expect(nextCategoryOrder([], 'expense')).toBe(0);
  });

  it('moves a category within its own kind group only', () => {
    expect(moveCategory(categories, 'e2', -1)).toEqual(['e2', 'e1']);
    expect(moveCategory(categories, 'e1', -1)).toEqual(['e1', 'e2']);
    expect(moveCategory(categories, 'i1', 1)).toEqual(['i1']);
    expect(moveCategory(categories, 'zzz', 1)).toEqual(['e2', 'e1', 'i1']);
  });
});
