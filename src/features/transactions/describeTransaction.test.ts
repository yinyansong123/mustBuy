import { describe, expect, it } from 'vitest';
import { makeAccount, makeCategory, makeTransaction } from '../../domain/test-fixtures';
import { describeTransaction, formatLongDate } from './describeTransaction';

const accounts = [makeAccount({ id: 'cash', name: '现金' }), makeAccount({ id: 'bank', name: '招商银行' })];
const categories = [makeCategory({ id: 'food', name: '餐饮', icon: '🍜', color: 'terracotta' })];

describe('describeTransaction', () => {
  it('uses the category for expense and income', () => {
    const d = describeTransaction(makeTransaction({ categoryId: 'food', accountId: 'cash' }), accounts, categories);
    expect(d).toMatchObject({ icon: '🍜', title: '餐饮', colorKey: 'terracotta', accountLabel: '现金' });
  });

  it('falls back for a missing category', () => {
    const d = describeTransaction(makeTransaction({ categoryId: 'gone' }), accounts, categories);
    expect(d).toMatchObject({ icon: '📦', title: '未知分类', colorKey: null });
  });

  it('describes a transfer as from → to with a neutral colour', () => {
    const tx = makeTransaction({ type: 'transfer', categoryId: undefined, accountId: 'bank', toAccountId: 'cash' });
    const d = describeTransaction(tx, accounts, categories);
    expect(d).toMatchObject({ icon: '🔁', title: '招商银行 → 现金', colorKey: null, accountLabel: '' });
  });

  it('falls back for unknown accounts on either side of a transfer', () => {
    const tx = makeTransaction({ type: 'transfer', categoryId: undefined, accountId: 'gone', toAccountId: 'also-gone' });
    expect(describeTransaction(tx, accounts, categories).title).toBe('未知账户 → 未知账户');
    const half = makeTransaction({ type: 'transfer', categoryId: undefined, accountId: 'cash', toAccountId: 'gone' });
    expect(describeTransaction(half, accounts, categories).title).toBe('现金 → 未知账户');
  });

  it('falls back for unknown accounts', () => {
    const d = describeTransaction(makeTransaction({ categoryId: 'food', accountId: 'gone' }), accounts, categories);
    expect(d.accountLabel).toBe('未知账户');
  });
});

describe('formatLongDate', () => {
  it('formats date with weekday', () => {
    expect(formatLongDate('2024-03-02')).toBe('2024年3月2日 周六');
  });
});
