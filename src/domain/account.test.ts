import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_NAME_MAX,
  accountBalanceCents,
  applyAccountDraft,
  createAccount,
  moveAccount,
  nextAccountOrder,
  sortAccountsByOrder,
  totalAssetsCents,
  validateAccount,
  validateAccountDraft,
} from './account';
import { AMOUNT_CENTS_MAX } from './money';
import { makeAccount, makeTransaction } from './test-fixtures';

describe('validateAccountDraft', () => {
  const valid = { name: '现金', icon: '💵', color: 'sage', type: 'cash', initialBalanceCents: 1000 };

  it('accepts a valid draft and trims the name', () => {
    expect(validateAccountDraft({ ...valid, name: '  现金  ' })).toEqual({ ok: true, value: valid });
  });

  it.each([
    ['not a record', 'x'],
    ['empty name', { ...valid, name: '' }],
    ['name too long', { ...valid, name: '字'.repeat(ACCOUNT_NAME_MAX + 1) }],
    ['missing icon', { ...valid, icon: '' }],
    ['multi-char icon', { ...valid, icon: 'ab' }],
    ['bad color', { ...valid, color: 'neon' }],
    ['bad type', { ...valid, type: 'bank' }],
    ['fractional balance', { ...valid, initialBalanceCents: 1.5 }],
    ['balance not a number', { ...valid, initialBalanceCents: '100' }],
    ['balance beyond safe integer', { ...valid, initialBalanceCents: Number.MAX_SAFE_INTEGER + 2 }],
    ['balance magnitude at positive cap', { ...valid, initialBalanceCents: AMOUNT_CENTS_MAX }],
    ['balance magnitude at negative cap (credit debt)', { ...valid, initialBalanceCents: -AMOUNT_CENTS_MAX }],
  ])('rejects %s', (_, v) => {
    expect(validateAccountDraft(v).ok).toBe(false);
  });
});

describe('validateAccount', () => {
  const account = makeAccount();

  it('round-trips a valid account and ignores unknown fields', () => {
    expect(validateAccount({ ...account, extra: 1 })).toEqual({ ok: true, value: account });
  });

  it.each([
    ['not a record', 'x'],
    ['missing id', { ...account, id: '' }],
    ['invalid draft fields', { ...account, name: '' }],
    ['bad order', { ...account, order: Number.NaN }],
    ['fractional order', { ...account, order: 1.5 }],
    ['bad archived', { ...account, archived: 'no' }],
    ['bad createdAt', { ...account, createdAt: 'nope' }],
  ])('rejects %s', (_, v) => {
    expect(validateAccount(v).ok).toBe(false);
  });
});

describe('createAccount / applyAccountDraft', () => {
  it('creates a fresh, non-archived account from a draft', () => {
    const draft = validateAccountDraft({ name: '储蓄卡', icon: '💳', color: 'slate', type: 'debit', initialBalanceCents: 0 });
    if (!draft.ok) throw new Error(draft.error);
    const now = new Date(2024, 0, 1);
    const created = createAccount(draft.value, { id: 'a1', order: 2, now });
    expect(created).toEqual({ ...draft.value, id: 'a1', order: 2, archived: false, createdAt: now.toISOString() });
  });

  it('updates fields from a draft while preserving id/order/archived/createdAt', () => {
    const account = makeAccount({ id: 'a1', order: 3, archived: true });
    const draft = validateAccountDraft({ name: '新名字', icon: '🏦', color: 'teal', type: 'credit', initialBalanceCents: -500 });
    if (!draft.ok) throw new Error(draft.error);
    const updated = applyAccountDraft(account, draft.value);
    expect(updated).toEqual({ ...account, ...draft.value });
  });
});

describe('sortAccountsByOrder / nextAccountOrder / moveAccount', () => {
  const accounts = [makeAccount({ id: 'b', order: 1 }), makeAccount({ id: 'a', order: 0 }), makeAccount({ id: 'c', order: 2 })];

  it('sorts by order without mutating the input', () => {
    expect(sortAccountsByOrder(accounts).map((a) => a.id)).toEqual(['a', 'b', 'c']);
    expect(accounts.map((a) => a.id)).toEqual(['b', 'a', 'c']);
  });

  it('computes the next order as max+1, or 0 when empty', () => {
    expect(nextAccountOrder(accounts)).toBe(3);
    expect(nextAccountOrder([])).toBe(0);
  });

  it('moves an account up or down, leaving order unchanged at the boundary', () => {
    expect(moveAccount(accounts, 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveAccount(accounts, 'a', 1)).toEqual(['b', 'a', 'c']);
    expect(moveAccount(accounts, 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(moveAccount(accounts, 'c', 1)).toEqual(['a', 'b', 'c']);
    expect(moveAccount(accounts, 'zzz', 1)).toEqual(['a', 'b', 'c']);
  });
});

describe('accountBalanceCents / totalAssetsCents', () => {
  const cash = makeAccount({ id: 'cash', initialBalanceCents: 10_000 });
  const card = makeAccount({ id: 'card', type: 'credit', initialBalanceCents: -5_000 });
  const transactions = [
    makeTransaction({ id: 't1', type: 'income', accountId: 'cash', amountCents: 2_000, categoryId: 'cat1' }),
    makeTransaction({ id: 't2', type: 'expense', accountId: 'cash', amountCents: 500, categoryId: 'cat1' }),
    makeTransaction({ id: 't3', type: 'transfer', accountId: 'cash', toAccountId: 'card', amountCents: 1_000, categoryId: undefined }),
  ];

  it('applies the unified balance formula regardless of account type', () => {
    expect(accountBalanceCents(cash, transactions)).toBe(10_000 + 2_000 - 500 - 1_000);
    expect(accountBalanceCents(card, transactions)).toBe(-5_000 + 1_000);
  });

  it('sums balances directly for total assets, including negative credit balances', () => {
    expect(totalAssetsCents([cash, card], transactions)).toBe(
      accountBalanceCents(cash, transactions) + accountBalanceCents(card, transactions),
    );
  });
});
