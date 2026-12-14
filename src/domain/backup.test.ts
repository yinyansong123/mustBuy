import { describe, expect, it } from 'vitest';
import { makeAccount, makeCategory, makeTransaction, makeWish } from './test-fixtures';
import { backupFileName, createBackup, parseBackup, serializeBackup, validateBackup } from './backup';

const accounts = [makeAccount({ id: 'cash' }), makeAccount({ id: 'card', archived: true })];
const categories = [makeCategory({ id: 'dining', kind: 'expense' }), makeCategory({ id: 'salary', kind: 'income' })];
const transactions = [
  makeTransaction({ id: 't1', accountId: 'cash', categoryId: 'dining' }),
  makeTransaction({ id: 't2', type: 'transfer', accountId: 'cash', toAccountId: 'card', categoryId: undefined }),
];
const wishes = [
  makeWish({ id: 'w1' }),
  makeWish({ id: 'w2', status: 'abandoned', resolvedAt: '2024-02-01T00:00:00.000Z', estimatedCents: null, note: '算了' }),
];
const now = new Date(2024, 0, 9, 22, 30);
const backup = createBackup(accounts, categories, transactions, wishes, now);

describe('backup round trip', () => {
  it('serializes and parses back to identical data', () => {
    expect(parseBackup(serializeBackup(backup))).toEqual({ ok: true, value: backup });
  });

  it('names the file by local date', () => {
    expect(backupFileName(now)).toBe('mustbuy-backup-20240109.json');
  });

  it('accepts empty data', () => {
    expect(validateBackup(createBackup([], [], [], [], now)).ok).toBe(true);
  });

  it('allows a transaction to reference an account that is archived in the backup', () => {
    const historical = makeTransaction({ id: 'th', accountId: 'card', categoryId: 'dining' });
    const r = validateBackup(createBackup(accounts, categories, [historical], [], now));
    expect(r.ok).toBe(true);
  });

  it('carries wishes through serialization', () => {
    const r = parseBackup(serializeBackup(backup));
    expect(r.ok && r.value.wishes).toEqual(wishes);
  });
});

describe('validateBackup with wishes', () => {
  const raw = JSON.parse(serializeBackup(backup)) as Record<string, unknown>;

  it('accepts an old backup without wishes and outputs an empty list', () => {
    const { wishes: _omitted, ...legacy } = raw;
    const r = validateBackup(legacy);
    expect(r.ok && r.value.wishes).toEqual([]);
    expect(r.ok && r.value.version).toBe(1);
  });

  it('accepts an empty wishes array', () => {
    const r = validateBackup({ ...raw, wishes: [] });
    expect(r.ok && r.value.wishes).toEqual([]);
  });

  it.each([
    ['wishes not an array', { wishes: {} }],
    ['wishes null', { wishes: null }],
    ['wish not an object', { wishes: [1] }],
    ['wish with empty name', { wishes: [{ ...wishes[0], name: '' }] }],
    ['wish with unknown status', { wishes: [{ ...wishes[0], status: 'maybe' }] }],
    ['pending wish with resolvedAt', { wishes: [{ ...wishes[0], resolvedAt: '2024-02-01T00:00:00.000Z' }] }],
    ['duplicate wish id', { wishes: [wishes[0], wishes[0]] }],
  ])('rejects %s', (_, patch) => {
    const r = validateBackup({ ...raw, ...patch });
    expect(r.ok).toBe(false);
  });

  it('reports the position and reason in Chinese', () => {
    const bad = validateBackup({ ...raw, wishes: [wishes[0], { ...wishes[1], name: '' }] });
    expect(!bad.ok && bad.error).toBe('第 2 个心愿：名称需为 1–40 字');
    const dup = validateBackup({ ...raw, wishes: [wishes[0], wishes[0]] });
    expect(!dup.ok && dup.error).toBe('第 2 个心愿：id 重复');
  });
});

describe('validateBackup rejects invalid input', () => {
  const raw = JSON.parse(serializeBackup(backup)) as Record<string, unknown>;

  it.each([
    ['null', null],
    ['array', []],
    ['string', 'mustbuy'],
    ['wrong app', { ...raw, app: 'other' }],
    ['missing app', { ...raw, app: undefined }],
    ['wrong version', { ...raw, version: 2 }],
    ['version as string', { ...raw, version: '1' }],
    ['bad exportedAt', { ...raw, exportedAt: 'never' }],
    ['accounts not array', { ...raw, accounts: {} }],
    ['categories missing', { ...raw, categories: undefined }],
    ['transactions missing', { ...raw, transactions: undefined }],
    ['invalid account', { ...raw, accounts: [{ ...accounts[0], color: 'neon' }] }],
    ['duplicate account id', { ...raw, accounts: [accounts[0], accounts[0]] }],
    ['invalid category', { ...raw, categories: [{ ...categories[0], name: '' }] }],
    ['duplicate category id', { ...raw, categories: [categories[0], categories[0]] }],
    ['orphan transaction account', { ...raw, transactions: [{ ...transactions[0], accountId: 'zzz' }] }],
    ['orphan transaction category', { ...raw, transactions: [{ ...transactions[0], categoryId: 'zzz' }] }],
    ['transaction not an object', { ...raw, transactions: [42] }],
    ['duplicate transaction id', { ...raw, transactions: [transactions[0], transactions[0]] }],
    ['invalid transaction amount', { ...raw, transactions: [{ ...transactions[0], amountCents: 'one' }] }],
  ])('%s', (_, v) => {
    const r = validateBackup(v);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.length).toBeGreaterThan(0);
  });

  it('reports the position of the first invalid item', () => {
    const r = validateBackup({ ...raw, accounts: [accounts[0], { ...accounts[1], name: '' }] });
    expect(!r.ok && r.error).toContain('第 2 个账户');
  });

  it('rejects malformed JSON text', () => {
    expect(parseBackup('{not json')).toEqual({ ok: false, error: '文件不是有效的 JSON' });
  });
});
