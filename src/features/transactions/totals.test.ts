import { describe, expect, it } from 'vitest';
import { makeTransaction } from '../../domain/test-fixtures';
import { formatSubtotal, sumIncomeExpense } from './totals';

describe('sumIncomeExpense', () => {
  it('returns zeros for an empty list', () => {
    expect(sumIncomeExpense([])).toEqual({ incomeCents: 0, expenseCents: 0 });
  });

  it('sums income and expense separately and ignores transfers', () => {
    const list = [
      makeTransaction({ id: 'a', type: 'expense', amountCents: 1200 }),
      makeTransaction({ id: 'b', type: 'expense', amountCents: 300 }),
      makeTransaction({ id: 'c', type: 'income', amountCents: 5000, categoryId: 'inc' }),
      makeTransaction({ id: 'd', type: 'transfer', amountCents: 99999, toAccountId: 'acc2', categoryId: undefined }),
    ];
    expect(sumIncomeExpense(list)).toEqual({ incomeCents: 5000, expenseCents: 1500 });
  });
});

describe('formatSubtotal', () => {
  it('shows both parts, expense first', () => {
    expect(formatSubtotal(5000, 12300)).toBe('支 ¥123.00 · 收 ¥50.00');
  });

  it('omits zero parts', () => {
    expect(formatSubtotal(0, 12300)).toBe('支 ¥123.00');
    expect(formatSubtotal(5000, 0)).toBe('收 ¥50.00');
  });

  it('returns an empty string when both are zero', () => {
    expect(formatSubtotal(0, 0)).toBe('');
  });
});
