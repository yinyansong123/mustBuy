import { describe, expect, it } from 'vitest';
import { makeTransaction } from '../../domain/test-fixtures';
import { groupTransactionsByDate } from './groupByDate';

const NOW = new Date(2024, 2, 15, 12, 0, 0);

describe('groupTransactionsByDate', () => {
  it('returns no groups for an empty list', () => {
    expect(groupTransactionsByDate([], NOW)).toEqual([]);
  });

  it('labels today, yesterday and older dates', () => {
    const groups = groupTransactionsByDate(
      [
        makeTransaction({ id: 'a', date: '2024-03-15' }),
        makeTransaction({ id: 'b', date: '2024-03-14' }),
        makeTransaction({ id: 'c', date: '2024-03-02' }),
      ],
      NOW,
    );
    expect(groups.map((g) => g.label)).toEqual(['今天', '昨天', '3月2日']);
    expect(groups.map((g) => g.dateKey)).toEqual(['2024-03-15', '2024-03-14', '2024-03-02']);
  });

  it('adds the year for other years', () => {
    const groups = groupTransactionsByDate([makeTransaction({ date: '2023-12-31' })], NOW);
    expect(groups[0]?.label).toBe('2023年12月31日');
  });

  it('handles the year boundary for yesterday', () => {
    const groups = groupTransactionsByDate([makeTransaction({ date: '2023-12-31' })], new Date(2024, 0, 1));
    expect(groups[0]?.label).toBe('昨天');
  });

  it('keeps same-day items together in order', () => {
    const groups = groupTransactionsByDate(
      [makeTransaction({ id: 'a', date: '2024-03-15' }), makeTransaction({ id: 'b', date: '2024-03-15' })],
      NOW,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]?.items.map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('computes per-day income and expense, excluding transfers', () => {
    const groups = groupTransactionsByDate(
      [
        makeTransaction({ id: 'a', date: '2024-03-15', type: 'expense', amountCents: 1000 }),
        makeTransaction({ id: 'b', date: '2024-03-15', type: 'expense', amountCents: 250 }),
        makeTransaction({ id: 'c', date: '2024-03-15', type: 'income', amountCents: 8000, categoryId: 'inc' }),
        makeTransaction({ id: 'd', date: '2024-03-15', type: 'transfer', amountCents: 5000, toAccountId: 'acc2', categoryId: undefined }),
        makeTransaction({ id: 'e', date: '2024-03-14', type: 'expense', amountCents: 400 }),
      ],
      NOW,
    );
    expect(groups[0]).toMatchObject({ incomeCents: 8000, expenseCents: 1250 });
    expect(groups[1]).toMatchObject({ incomeCents: 0, expenseCents: 400 });
  });

  it('does not mutate the input', () => {
    const input = [makeTransaction({ id: 'a', date: '2024-03-15' })];
    groupTransactionsByDate(input, NOW);
    expect(input).toHaveLength(1);
  });

  it('uses the full list for day totals when the visible slice is truncated', () => {
    const full = [
      makeTransaction({ id: 'a', date: '2024-03-15', type: 'expense', amountCents: 1000 }),
      makeTransaction({ id: 'b', date: '2024-03-15', type: 'expense', amountCents: 500 }),
      makeTransaction({ id: 'c', date: '2024-03-15', type: 'income', amountCents: 300, categoryId: 'inc' }),
      makeTransaction({ id: 'd', date: '2024-03-14', type: 'expense', amountCents: 700 }),
    ];
    const groups = groupTransactionsByDate(full.slice(0, 2), NOW, full);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.items.map((t) => t.id)).toEqual(['a', 'b']);
    expect(groups[0]).toMatchObject({ expenseCents: 1500, incomeCents: 300 });
  });

  it('computes totals from the visible items when no full list is given', () => {
    const full = [
      makeTransaction({ id: 'a', date: '2024-03-15', amountCents: 1000 }),
      makeTransaction({ id: 'b', date: '2024-03-15', amountCents: 500 }),
    ];
    expect(groupTransactionsByDate(full.slice(0, 1), NOW)[0]).toMatchObject({ expenseCents: 1000 });
  });

  it('ignores full-list days that are not visible', () => {
    const full = [
      makeTransaction({ id: 'a', date: '2024-03-15', amountCents: 100 }),
      makeTransaction({ id: 'b', date: '2024-03-14', amountCents: 900 }),
    ];
    const groups = groupTransactionsByDate(full.slice(0, 1), NOW, full);
    expect(groups.map((g) => g.dateKey)).toEqual(['2024-03-15']);
    expect(groups[0]).toMatchObject({ expenseCents: 100 });
  });
});
