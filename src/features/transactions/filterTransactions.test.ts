import { describe, expect, it } from 'vitest';
import { makeAccount, makeCategory, makeTransaction } from '../../domain/test-fixtures';
import { filterTransactions, sortRecentFirst } from './filterTransactions';

const accounts = [
  makeAccount({ id: 'cash', name: '现金钱包' }),
  makeAccount({ id: 'bank', name: '招商银行' }),
];
const categories = [
  makeCategory({ id: 'food', name: '餐饮' }),
  makeCategory({ id: 'taxi', name: '交通' }),
];

const lunch = makeTransaction({ id: 'lunch', categoryId: 'food', accountId: 'cash', note: '和同事吃火锅', date: '2024-03-02' });
const ride = makeTransaction({ id: 'ride', categoryId: 'taxi', accountId: 'bank', note: 'Uber', date: '2024-03-01' });
const move = makeTransaction({
  id: 'move',
  type: 'transfer',
  categoryId: undefined,
  accountId: 'bank',
  toAccountId: 'cash',
  date: '2024-03-03',
});
const all = [move, lunch, ride];

describe('sortRecentFirst', () => {
  it('orders by date desc then createdAt desc without mutating the input', () => {
    const a = makeTransaction({ id: 'a', date: '2024-01-01', createdAt: '2024-01-01T10:00:00.000Z' });
    const b = makeTransaction({ id: 'b', date: '2024-01-02', createdAt: '2024-01-02T09:00:00.000Z' });
    const c = makeTransaction({ id: 'c', date: '2024-01-02', createdAt: '2024-01-02T11:00:00.000Z' });
    const input = [a, b, c];
    expect(sortRecentFirst(input).map((t) => t.id)).toEqual(['c', 'b', 'a']);
    expect(input.map((t) => t.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('filterTransactions', () => {
  it('returns everything when no filter is set', () => {
    expect(filterTransactions(all, { query: '', accountId: null }, accounts, categories)).toEqual(all);
  });

  it('matches note text', () => {
    const result = filterTransactions(all, { query: '火锅', accountId: null }, accounts, categories);
    expect(result.map((t) => t.id)).toEqual(['lunch']);
  });

  it('matches category name', () => {
    const result = filterTransactions(all, { query: '交通', accountId: null }, accounts, categories);
    expect(result.map((t) => t.id)).toEqual(['ride']);
  });

  it('matches account name, including the transfer target', () => {
    const result = filterTransactions(all, { query: '现金', accountId: null }, accounts, categories);
    expect(result.map((t) => t.id)).toEqual(['move', 'lunch']);
  });

  it('is case-insensitive and trims whitespace', () => {
    const result = filterTransactions(all, { query: '  uber ', accountId: null }, accounts, categories);
    expect(result.map((t) => t.id)).toEqual(['ride']);
  });

  it('requires every whitespace-separated term to match', () => {
    expect(filterTransactions(all, { query: '餐饮 火锅', accountId: null }, accounts, categories).map((t) => t.id)).toEqual(['lunch']);
    expect(filterTransactions(all, { query: '餐饮 uber', accountId: null }, accounts, categories)).toEqual([]);
  });

  it('filters by account on either side of a transfer', () => {
    const result = filterTransactions(all, { query: '', accountId: 'cash' }, accounts, categories);
    expect(result.map((t) => t.id)).toEqual(['move', 'lunch']);
  });

  it('treats a whitespace-only query like an empty one when combined with an account', () => {
    const result = filterTransactions(all, { query: '   ', accountId: 'bank' }, accounts, categories);
    expect(result.map((t) => t.id)).toEqual(['move', 'ride']);
  });

  it('matches a transfer by its target account name', () => {
    const result = filterTransactions([move], { query: '现金钱包', accountId: null }, accounts, categories);
    expect(result).toEqual([move]);
  });

  it('matches a transfer by its source account name and returns none for an unrelated name', () => {
    expect(filterTransactions([move], { query: '招商', accountId: null }, accounts, categories)).toEqual([move]);
    expect(filterTransactions([move], { query: '微信', accountId: null }, accounts, categories)).toEqual([]);
  });

  it('combines query and account filters', () => {
    const result = filterTransactions(all, { query: '火锅', accountId: 'bank' }, accounts, categories);
    expect(result).toEqual([]);
  });

  it('tolerates unknown categories and accounts', () => {
    const orphan = makeTransaction({ id: 'orphan', categoryId: 'gone', accountId: 'gone' });
    expect(filterTransactions([orphan], { query: '火锅', accountId: null }, accounts, categories)).toEqual([]);
    expect(filterTransactions([orphan], { query: '', accountId: null }, accounts, categories)).toEqual([orphan]);
  });
});
