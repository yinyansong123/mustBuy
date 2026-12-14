import { describe, expect, it } from 'vitest';
import { makeTransaction } from '../../domain/test-fixtures';
import { selectRecent, selectRecentPool } from './recentList';

const list = [
  makeTransaction({ id: 'a', date: '2024-03-10', categoryId: 'food' }),
  makeTransaction({ id: 'b', date: '2024-03-09', categoryId: 'taxi' }),
  makeTransaction({ id: 'c', date: '2024-03-08', categoryId: 'food', type: 'income' }),
  makeTransaction({ id: 'd', date: '2024-02-20', categoryId: 'food' }),
];

describe('selectRecent', () => {
  it('returns the newest items up to the limit without a filter', () => {
    expect(selectRecent(list, { kind: 'expense', categoryId: null, year: 2024, month: 3, limit: 2 }).map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('sorts newest first even when the input is not ordered', () => {
    const shuffled = [list[3] as (typeof list)[number], list[0] as (typeof list)[number], list[1] as (typeof list)[number]];
    expect(selectRecent(shuffled, { kind: 'expense', categoryId: null, year: 2024, month: 3, limit: 5 }).map((t) => t.id)).toEqual(['a', 'b', 'd']);
  });

  it('restricts to kind, category and month when a category is selected', () => {
    const result = selectRecent(list, { kind: 'expense', categoryId: 'food', year: 2024, month: 3, limit: 10 });
    expect(result.map((t) => t.id)).toEqual(['a']);
  });

  it('applies the limit after filtering', () => {
    const many = Array.from({ length: 5 }, (_, i) =>
      makeTransaction({ id: `x${i}`, date: `2024-03-0${i + 1}`, categoryId: 'food' }),
    );
    const result = selectRecent([...many, makeTransaction({ id: 'other', date: '2024-03-20', categoryId: 'taxi' })], {
      kind: 'expense',
      categoryId: 'food',
      year: 2024,
      month: 3,
      limit: 3,
    });
    expect(result.map((t) => t.id)).toEqual(['x4', 'x3', 'x2']);
  });

  it('returns nothing for a limit of 0', () => {
    expect(selectRecent(list, { kind: 'expense', categoryId: null, year: 2024, month: 3, limit: 0 })).toEqual([]);
    expect(selectRecent(list, { kind: 'expense', categoryId: 'food', year: 2024, month: 3, limit: 0 })).toEqual([]);
  });

  it('returns nothing when no transaction matches the category', () => {
    expect(selectRecent(list, { kind: 'expense', categoryId: 'ghost', year: 2024, month: 3, limit: 5 })).toEqual([]);
    expect(selectRecent(list, { kind: 'income', categoryId: 'taxi', year: 2024, month: 3, limit: 5 })).toEqual([]);
  });

  it('includes the first and last day of the month but not the neighbours', () => {
    const edge = [
      makeTransaction({ id: 'apr1', date: '2024-04-01', categoryId: 'food' }),
      makeTransaction({ id: 'mar31', date: '2024-03-31', categoryId: 'food' }),
      makeTransaction({ id: 'mar1', date: '2024-03-01', categoryId: 'food' }),
      makeTransaction({ id: 'feb29', date: '2024-02-29', categoryId: 'food' }),
    ];
    const result = selectRecent(edge, { kind: 'expense', categoryId: 'food', year: 2024, month: 3, limit: 10 });
    expect(result.map((t) => t.id)).toEqual(['mar31', 'mar1']);
  });

  it('ignores the month window when no category is selected', () => {
    const result = selectRecent(list, { kind: 'expense', categoryId: null, year: 2030, month: 1, limit: 10 });
    expect(result).toHaveLength(4);
  });
});

describe('selectRecentPool', () => {
  it('returns the untruncated candidate list', () => {
    expect(selectRecentPool(list, { kind: 'expense', categoryId: null, year: 2024, month: 3, limit: 1 })).toHaveLength(4);
    expect(selectRecentPool(list, { kind: 'expense', categoryId: 'food', year: 2024, month: 3, limit: 1 }).map((t) => t.id)).toEqual(['a']);
  });
});
