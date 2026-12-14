import { describe, expect, it } from 'vitest';
import { AMOUNT_CENTS_MAX } from './money';
import { makeAccount, makeCategory, makeTransaction } from './test-fixtures';
import { NOTE_MAX, signedAmountCents, validateTransaction } from './transaction';

const cash = makeAccount({ id: 'cash', archived: false });
const card = makeAccount({ id: 'card', archived: false });
const archivedAcc = makeAccount({ id: 'old', archived: true });
const dining = makeCategory({ id: 'dining', kind: 'expense' });
const salary = makeCategory({ id: 'salary', kind: 'income' });
const accounts = [cash, card, archivedAcc];
const categories = [dining, salary];

describe('validateTransaction', () => {
  it('accepts a valid expense', () => {
    const input = makeTransaction({ accountId: 'cash', categoryId: 'dining' });
    expect(validateTransaction(input, accounts, categories)).toEqual({ ok: true, value: input });
  });

  it('accepts a valid income', () => {
    const input = makeTransaction({ type: 'income', accountId: 'cash', categoryId: 'salary' });
    expect(validateTransaction(input, accounts, categories)).toEqual({ ok: true, value: input });
  });

  it('accepts a valid transfer without category', () => {
    const input = makeTransaction({
      type: 'transfer',
      accountId: 'cash',
      toAccountId: 'card',
      categoryId: undefined,
    });
    const result = validateTransaction(input, accounts, categories);
    expect(result).toEqual({ ok: true, value: { ...input, categoryId: undefined } });
  });

  it('accepts an amount just below the cents cap', () => {
    const input = makeTransaction({ accountId: 'cash', categoryId: 'dining', amountCents: AMOUNT_CENTS_MAX - 1 });
    expect(validateTransaction(input, accounts, categories)).toEqual({ ok: true, value: input });
  });

  it('accepts and preserves a note, and strips unknown fields', () => {
    const input = makeTransaction({ accountId: 'cash', categoryId: 'dining', note: '备注', extra: 'drop-me' } as never);
    const result = validateTransaction(input, accounts, categories);
    expect(result.ok).toBe(true);
    expect(result.ok && (result.value as unknown as Record<string, unknown>).extra).toBeUndefined();
    expect(result.ok && result.value.note).toBe('备注');
  });

  it.each([
    ['not a record', 'x'],
    ['missing id', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), id: '' }],
    ['bad type', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), type: 'other' }],
    ['zero amount', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), amountCents: 0 }],
    ['negative amount', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), amountCents: -100 }],
    ['fractional amount', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), amountCents: 10.5 }],
    ['amount beyond MAX_SAFE_INTEGER', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), amountCents: Number.MAX_SAFE_INTEGER + 2 }],
    ['amount at or above the cents cap', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), amountCents: AMOUNT_CENTS_MAX }],
    ['bad date', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), date: '2024-02-30' }],
    ['missing accountId', { ...makeTransaction({ categoryId: 'dining' }), accountId: '' }],
    ['unknown accountId', { ...makeTransaction({ categoryId: 'dining' }), accountId: 'zzz' }],
    ['archived account', { ...makeTransaction({ categoryId: 'dining' }), accountId: 'old' }],
    ['note too long', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), note: '字'.repeat(NOTE_MAX + 1) }],
    ['note not a string', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), note: 5 }],
    ['bad createdAt', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), createdAt: 'nope' }],
    ['bad updatedAt', { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), updatedAt: 'nope' }],
  ])('rejects %s', (_, input) => {
    expect(validateTransaction(input, accounts, categories).ok).toBe(false);
  });

  describe('expense / income specific rules', () => {
    it('rejects missing category', () => {
      const input = { ...makeTransaction({ accountId: 'cash' }), categoryId: undefined };
      expect(validateTransaction(input, accounts, categories).ok).toBe(false);
    });

    it('rejects unknown category', () => {
      const input = { ...makeTransaction({ accountId: 'cash' }), categoryId: 'zzz' };
      expect(validateTransaction(input, accounts, categories).ok).toBe(false);
    });

    it('rejects category whose kind does not match the transaction type', () => {
      const input = { ...makeTransaction({ accountId: 'cash' }), type: 'income', categoryId: 'dining' };
      expect(validateTransaction(input, accounts, categories).ok).toBe(false);
    });

    it('rejects a toAccountId on expense/income', () => {
      const input = { ...makeTransaction({ accountId: 'cash', categoryId: 'dining' }), toAccountId: 'card' };
      expect(validateTransaction(input, accounts, categories).ok).toBe(false);
    });
  });

  describe('transfer specific rules', () => {
    const transferBase = makeTransaction({ type: 'transfer', accountId: 'cash', toAccountId: 'card', categoryId: undefined });

    it('rejects a categoryId on transfer', () => {
      const input = { ...transferBase, categoryId: 'dining' };
      expect(validateTransaction(input, accounts, categories).ok).toBe(false);
    });

    it('rejects missing toAccountId', () => {
      const input = { ...transferBase, toAccountId: undefined };
      expect(validateTransaction(input, accounts, categories).ok).toBe(false);
    });

    it('rejects toAccountId equal to accountId', () => {
      const input = { ...transferBase, toAccountId: 'cash' };
      expect(validateTransaction(input, accounts, categories).ok).toBe(false);
    });

    it('rejects an unknown or archived toAccountId', () => {
      expect(validateTransaction({ ...transferBase, toAccountId: 'zzz' }, accounts, categories).ok).toBe(false);
      expect(validateTransaction({ ...transferBase, toAccountId: 'old' }, accounts, categories).ok).toBe(false);
    });
  });

  describe('requireUnarchivedAccounts option', () => {
    it('allows archived accounts when the flag is disabled (e.g. restoring historical backups)', () => {
      const input = makeTransaction({ accountId: 'old', categoryId: 'dining' });
      const result = validateTransaction(input, accounts, categories, { requireUnarchivedAccounts: false });
      expect(result).toEqual({ ok: true, value: input });
    });

    it('still rejects a wholly unknown account even when the flag is disabled', () => {
      const input = makeTransaction({ accountId: 'zzz', categoryId: 'dining' });
      expect(validateTransaction(input, accounts, categories, { requireUnarchivedAccounts: false }).ok).toBe(false);
    });
  });
});

describe('signedAmountCents', () => {
  it('is positive for income on the matching account, zero otherwise', () => {
    const tx = makeTransaction({ type: 'income', accountId: 'cash', amountCents: 500 });
    expect(signedAmountCents(tx, 'cash')).toBe(500);
    expect(signedAmountCents(tx, 'card')).toBe(0);
  });

  it('is negative for expense on the matching account', () => {
    const tx = makeTransaction({ type: 'expense', accountId: 'cash', amountCents: 500 });
    expect(signedAmountCents(tx, 'cash')).toBe(-500);
  });

  it('is negative for the source and positive for the destination of a transfer', () => {
    const tx = makeTransaction({ type: 'transfer', accountId: 'cash', toAccountId: 'card', amountCents: 500, categoryId: undefined });
    expect(signedAmountCents(tx, 'cash')).toBe(-500);
    expect(signedAmountCents(tx, 'card')).toBe(500);
    expect(signedAmountCents(tx, 'other')).toBe(0);
  });
});
