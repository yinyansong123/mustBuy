import { describe, expect, it } from 'vitest';
import { yuanToCents } from '../../domain';
import { centsToYuanInput, getSubmitHint, shiftLocalDate } from './entryLogic';

describe('shiftLocalDate', () => {
  it('moves across month and year boundaries in local time', () => {
    expect(shiftLocalDate('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftLocalDate('2024-01-01', -1)).toBe('2023-12-31');
    expect(shiftLocalDate('2024-12-31', 1)).toBe('2025-01-01');
  });
});

describe('centsToYuanInput', () => {
  it.each([0, 5, 50, 100, 12850, 12805, 99999999])('round-trips %i cents', (cents) => {
    expect(yuanToCents(centsToYuanInput(cents))).toBe(cents);
  });

  it('trims trailing zeros', () => {
    expect(centsToYuanInput(12850)).toBe('128.5');
    expect(centsToYuanInput(12800)).toBe('128');
  });
});

describe('getSubmitHint', () => {
  const ok = { type: 'expense' as const, amountValid: true, accountId: 'a', toAccountId: null, categoryId: 'c' };

  it('returns null when everything is valid', () => {
    expect(getSubmitHint(ok)).toBeNull();
    expect(getSubmitHint({ ...ok, type: 'transfer', toAccountId: 'b', categoryId: null })).toBeNull();
  });

  it('reports in priority order', () => {
    expect(getSubmitHint({ ...ok, amountValid: false, categoryId: null })).toBe('请输入金额');
    expect(getSubmitHint({ ...ok, categoryId: null, accountId: null })).toBe('请选择分类');
    expect(getSubmitHint({ ...ok, accountId: null })).toBe('请选择账户');
  });

  it('handles transfer cases', () => {
    const t = { ...ok, type: 'transfer' as const, categoryId: null };
    expect(getSubmitHint({ ...t, accountId: null, toAccountId: 'b' })).toBe('请选择转出账户');
    expect(getSubmitHint({ ...t, toAccountId: null })).toBe('请选择转入账户');
    expect(getSubmitHint({ ...t, toAccountId: 'a' })).toBe('转入转出账户不能相同');
  });
});
