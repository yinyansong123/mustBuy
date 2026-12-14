import { describe, expect, it } from 'vitest';
import { makeAccount, makeCategory, makeTransaction } from './test-fixtures';
import { rowToTransaction, transactionToRow, type ExcelRow } from './excelMapping';
import { NOTE_MAX } from './transaction';

const cash = makeAccount({ id: 'cash', name: '现金' });
const card = makeAccount({ id: 'card', name: '招行卡' });
const dining = makeCategory({ id: 'dining', name: '餐饮', kind: 'expense' });
const salary = makeCategory({ id: 'salary', name: '工资', kind: 'income' });
const accounts = [cash, card];
const categories = [dining, salary];

describe('transactionToRow', () => {
  it('renders an expense row with the fixed header fields', () => {
    const tx = makeTransaction({ accountId: 'cash', categoryId: 'dining', amountCents: 12_345, date: '2024-01-05', note: '午饭' });
    expect(transactionToRow(tx, accounts, categories)).toEqual({
      日期: '2024-01-05',
      类型: '支出',
      金额: '123.45',
      分类: '餐饮',
      账户: '现金',
      转入账户: '',
      备注: '午饭',
    });
  });

  it('renders a transfer row with both account names and an empty category', () => {
    const tx = makeTransaction({ type: 'transfer', accountId: 'cash', toAccountId: 'card', categoryId: undefined, amountCents: 1_000 });
    expect(transactionToRow(tx, accounts, categories)).toMatchObject({ 类型: '转账', 分类: '', 账户: '现金', 转入账户: '招行卡' });
  });

  it('falls back to empty strings for dangling references', () => {
    const tx = makeTransaction({ accountId: 'zzz', categoryId: 'zzz' });
    expect(transactionToRow(tx, accounts, categories)).toMatchObject({ 账户: '', 分类: '' });
  });
});

function row(overrides: Partial<ExcelRow>): ExcelRow {
  return { 日期: '2024-01-05', 类型: '支出', 金额: '12.34', 分类: '餐饮', 账户: '现金', 转入账户: '', 备注: '', ...overrides };
}

describe('rowToTransaction', () => {
  it('parses a valid expense row', () => {
    const result = rowToTransaction(row({}), accounts, categories, 2);
    expect(result).toEqual({
      ok: true,
      value: { type: 'expense', amountCents: 1234, date: '2024-01-05', accountId: 'cash', categoryId: 'dining' },
    });
  });

  it('parses a valid income row', () => {
    const result = rowToTransaction(row({ 类型: '收入', 分类: '工资' }), accounts, categories, 3);
    expect(result).toEqual({
      ok: true,
      value: { type: 'income', amountCents: 1234, date: '2024-01-05', accountId: 'cash', categoryId: 'salary' },
    });
  });

  it('parses a valid transfer row and carries a note', () => {
    const result = rowToTransaction(row({ 类型: '转账', 分类: '', 转入账户: '招行卡', 备注: ' 备用金 ' }), accounts, categories, 4);
    expect(result).toEqual({
      ok: true,
      value: { type: 'transfer', amountCents: 1234, date: '2024-01-05', accountId: 'cash', toAccountId: 'card', note: '备用金' },
    });
  });

  it('rejects an invalid date with the row number', () => {
    expect(rowToTransaction(row({ 日期: '2024-13-01' }), accounts, categories, 5)).toEqual({
      ok: false,
      error: '第 5 行：日期格式不正确',
    });
  });

  it('rejects an unknown type', () => {
    expect(rowToTransaction(row({ 类型: '存款' }), accounts, categories, 6)).toEqual({
      ok: false,
      error: '第 6 行：类型只能是 支出/收入/转账',
    });
  });

  it.each([['0'], ['-1'], ['1.234'], ['abc'], ['']])('rejects an invalid amount %s', (amount) => {
    expect(rowToTransaction(row({ 金额: amount }), accounts, categories, 7).ok).toBe(false);
  });

  it('rejects an account name that does not exist', () => {
    expect(rowToTransaction(row({ 账户: '不存在的卡' }), accounts, categories, 8)).toEqual({
      ok: false,
      error: '第 8 行：账户「不存在的卡」不存在',
    });
  });

  it('rejects expense/income rows missing a category', () => {
    expect(rowToTransaction(row({ 分类: '' }), accounts, categories, 9).ok).toBe(false);
  });

  it('rejects a category name that does not exist for the given type', () => {
    expect(rowToTransaction(row({ 分类: '工资' }), accounts, categories, 10).ok).toBe(false);
  });

  it('rejects a transfer row missing the destination account', () => {
    expect(rowToTransaction(row({ 类型: '转账', 分类: '' }), accounts, categories, 11).ok).toBe(false);
  });

  it('rejects a transfer row whose destination account does not exist', () => {
    expect(rowToTransaction(row({ 类型: '转账', 分类: '', 转入账户: '不存在' }), accounts, categories, 12).ok).toBe(false);
  });

  it('rejects a transfer row where the destination equals the source account', () => {
    expect(rowToTransaction(row({ 类型: '转账', 分类: '', 转入账户: '现金' }), accounts, categories, 13)).toEqual({
      ok: false,
      error: '第 13 行：转入账户不能与转出账户相同',
    });
  });

  it('rejects a categorized row whose note exceeds the grapheme cap', () => {
    const note = '字'.repeat(NOTE_MAX + 1);
    expect(rowToTransaction(row({ 备注: note }), accounts, categories, 14)).toEqual({
      ok: false,
      error: `第 14 行：备注超过 ${NOTE_MAX} 字`,
    });
  });

  it('rejects a transfer row whose note exceeds the grapheme cap', () => {
    const note = '字'.repeat(NOTE_MAX + 1);
    const result = rowToTransaction(row({ 类型: '转账', 分类: '', 转入账户: '招行卡', 备注: note }), accounts, categories, 15);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(`第 15 行：备注超过 ${NOTE_MAX} 字`);
  });

  it('accepts a note exactly at the grapheme cap boundary', () => {
    const note = '字'.repeat(NOTE_MAX);
    const result = rowToTransaction(row({ 备注: note }), accounts, categories, 16);
    expect(result).toEqual({
      ok: true,
      value: { type: 'expense', amountCents: 1234, date: '2024-01-05', accountId: 'cash', categoryId: 'dining', note },
    });
  });
});
