import { describe, expect, it } from 'vitest';
import { makeCategory, makeTransaction } from './test-fixtures';
import { monthCategoryBreakdown, monthlyTrend } from './stats';

const dining = makeCategory({ id: 'dining', kind: 'expense' });
const transport = makeCategory({ id: 'transport', kind: 'expense' });
const salary = makeCategory({ id: 'salary', kind: 'income' });
const categories = [dining, transport, salary];

describe('monthCategoryBreakdown', () => {
  const transactions = [
    makeTransaction({ id: 't1', type: 'expense', categoryId: 'dining', amountCents: 3_000, date: '2024-01-05' }),
    makeTransaction({ id: 't2', type: 'expense', categoryId: 'dining', amountCents: 1_000, date: '2024-01-20' }),
    makeTransaction({ id: 't3', type: 'expense', categoryId: 'transport', amountCents: 2_000, date: '2024-01-10' }),
    makeTransaction({ id: 't4', type: 'expense', categoryId: 'dining', amountCents: 9_999, date: '2024-02-01' }),
    makeTransaction({ id: 't5', type: 'income', categoryId: 'salary', amountCents: 5_000, date: '2024-01-15' }),
    makeTransaction({
      id: 't6',
      type: 'transfer',
      categoryId: undefined,
      toAccountId: 'acc2',
      amountCents: 500,
      date: '2024-01-15',
    }),
  ];

  it('sums per category within the month, sorted by amount descending, with correct ratios', () => {
    const result = monthCategoryBreakdown(transactions, categories, 2024, 1, 'expense');
    expect(result).toEqual([
      { categoryId: 'dining', amountCents: 4_000, ratio: 4_000 / 6_000 },
      { categoryId: 'transport', amountCents: 2_000, ratio: 2_000 / 6_000 },
    ]);
  });

  it('excludes other months, other kinds and transfers', () => {
    const result = monthCategoryBreakdown(transactions, categories, 2024, 1, 'income');
    expect(result).toEqual([{ categoryId: 'salary', amountCents: 5_000, ratio: 1 }]);
  });

  it('returns an empty list and avoids division by zero when nothing matches', () => {
    expect(monthCategoryBreakdown(transactions, categories, 2024, 3, 'expense')).toEqual([]);
  });

  it('ignores transactions whose category kind does not match the requested kind', () => {
    const stale = makeTransaction({ id: 't7', type: 'expense', categoryId: 'salary', amountCents: 100, date: '2024-01-01' });
    const result = monthCategoryBreakdown([stale], categories, 2024, 1, 'expense');
    expect(result).toEqual([]);
  });
});

describe('monthlyTrend', () => {
  const transactions = [
    makeTransaction({ id: 't1', type: 'income', amountCents: 5_000, date: '2024-01-10', categoryId: 'salary' }),
    makeTransaction({ id: 't2', type: 'expense', amountCents: 2_000, date: '2024-01-20', categoryId: 'dining' }),
    makeTransaction({ id: 't3', type: 'income', amountCents: 6_000, date: '2024-02-05', categoryId: 'salary' }),
  ];

  it('sums income/expense per requested month, excluding transfers', () => {
    const months = [
      { year: 2024, month: 1 },
      { year: 2024, month: 2 },
      { year: 2024, month: 3 },
    ];
    expect(monthlyTrend(transactions, months)).toEqual([
      { year: 2024, month: 1, incomeCents: 5_000, expenseCents: 2_000 },
      { year: 2024, month: 2, incomeCents: 6_000, expenseCents: 0 },
      { year: 2024, month: 3, incomeCents: 0, expenseCents: 0 },
    ]);
  });

  it('returns an empty list when no months are requested', () => {
    expect(monthlyTrend(transactions, [])).toEqual([]);
  });
});
