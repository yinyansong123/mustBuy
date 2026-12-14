import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup } from '../domain/backup';
import { makeAccount, makeCategory, makeTransaction } from '../domain/test-fixtures';
import type { Transaction } from '../domain/types';
import { closeDb } from './db';
import {
  deleteAccount,
  deleteCategory,
  deleteTransaction,
  ensureSeeded,
  exportAll,
  getAccount,
  getCategory,
  getMeta,
  getTransaction,
  listAccounts,
  listCategories,
  listCategoriesByKind,
  listTransactions,
  listTransactionsByAccount,
  listTransactionsByCategory,
  listTransactionsByDateRange,
  replaceAll,
  saveAccount,
  saveCategory,
  saveTransaction,
  saveTransactions,
  seedDefaultCategories,
  setAccountArchived,
  setCategoryArchived,
  setMeta,
  updateAccountOrder,
  updateCategoryOrder,
} from './index';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

afterEach(async () => {
  await closeDb();
});

describe('accounts repository', () => {
  it('saves, lists by order, archives and deletes when unreferenced', async () => {
    await saveAccount(makeAccount({ id: 'a', order: 1 }));
    await saveAccount(makeAccount({ id: 'b', order: 0 }));
    expect((await listAccounts()).map((a) => a.id)).toEqual(['b', 'a']);

    await updateAccountOrder(['a', 'b', 'missing']);
    expect((await listAccounts()).map((a) => a.id)).toEqual(['a', 'b']);

    expect((await setAccountArchived('a', true))?.archived).toBe(true);
    expect(await setAccountArchived('zzz', true)).toBeUndefined();

    await deleteAccount('a');
    expect(await getAccount('a')).toBeUndefined();
  });

  it('refuses to delete an account referenced by a transaction as source or destination', async () => {
    await saveAccount(makeAccount({ id: 'cash' }));
    await saveAccount(makeAccount({ id: 'card' }));
    await saveCategory(makeCategory({ id: 'dining', kind: 'expense' }));
    await saveTransaction(makeTransaction({ id: 't1', accountId: 'cash', categoryId: 'dining' }));
    await expect(deleteAccount('cash')).rejects.toThrow();

    await saveTransaction(
      makeTransaction({ id: 't2', type: 'transfer', accountId: 'cash', toAccountId: 'card', categoryId: undefined }),
    );
    await expect(deleteAccount('card')).rejects.toThrow();
  });
});

describe('categories repository', () => {
  it('saves, lists by kind, archives and reorders', async () => {
    await saveCategory(makeCategory({ id: 'e1', kind: 'expense', order: 1 }));
    await saveCategory(makeCategory({ id: 'e2', kind: 'expense', order: 0 }));
    await saveCategory(makeCategory({ id: 'i1', kind: 'income', order: 0 }));
    // listCategories 按全局 order 排序（order 值按 kind 分组各自从 0 计），
    // 跨组展示需调用方自行按 kind 分别渲染，这里只校验不丢数据
    expect((await listCategories()).map((c) => c.id).sort()).toEqual(['e1', 'e2', 'i1']);
    expect((await listCategoriesByKind('expense')).map((c) => c.id)).toEqual(['e2', 'e1']);
    expect((await listCategoriesByKind('income')).map((c) => c.id)).toEqual(['i1']);

    await updateCategoryOrder(['e1', 'e2']);
    expect((await listCategoriesByKind('expense')).map((c) => c.id)).toEqual(['e1', 'e2']);

    expect((await setCategoryArchived('e1', true))?.archived).toBe(true);
    expect(await setCategoryArchived('zzz', true)).toBeUndefined();
  });

  it('refuses to physically delete a system category', async () => {
    await saveCategory(makeCategory({ id: 'sys', isSystem: true }));
    await expect(deleteCategory('sys')).rejects.toThrow();
  });

  it('refuses to delete a category referenced by a transaction, but allows it once unreferenced', async () => {
    await saveAccount(makeAccount({ id: 'cash' }));
    await saveCategory(makeCategory({ id: 'c1', isSystem: false }));
    await saveTransaction(makeTransaction({ id: 't1', accountId: 'cash', categoryId: 'c1' }));
    await expect(deleteCategory('c1')).rejects.toThrow();

    await deleteTransaction('t1');
    await deleteCategory('c1');
    expect(await getCategory('c1')).toBeUndefined();
  });
});

describe('transactions repository', () => {
  it('saves, queries by date range, account and category', async () => {
    await saveAccount(makeAccount({ id: 'cash' }));
    await saveAccount(makeAccount({ id: 'card' }));
    await saveCategory(makeCategory({ id: 'dining', kind: 'expense' }));
    await saveTransaction(makeTransaction({ id: 't1', accountId: 'cash', categoryId: 'dining', date: '2024-01-02' }));
    await saveTransaction(makeTransaction({ id: 't2', accountId: 'cash', categoryId: 'dining', date: '2024-01-05' }));
    await saveTransaction(
      makeTransaction({ id: 't3', type: 'transfer', accountId: 'cash', toAccountId: 'card', categoryId: undefined, date: '2024-01-03' }),
    );

    expect((await listTransactions()).map((t) => t.id)).toEqual(['t2', 't3', 't1']);
    expect((await getTransaction('t1'))?.id).toBe('t1');
    expect((await listTransactionsByDateRange('2024-01-02', '2024-01-03')).map((t) => t.id)).toEqual(['t3', 't1']);
    expect(await listTransactionsByDateRange('2024-02-01', '2024-01-01')).toEqual([]);
    expect((await listTransactionsByAccount('cash')).map((t) => t.id)).toEqual(['t2', 't3', 't1']);
    expect((await listTransactionsByCategory('dining')).map((t) => t.id)).toEqual(['t2', 't1']);

    await deleteTransaction('t1');
    expect(await getTransaction('t1')).toBeUndefined();
  });
});

describe('transaction delete then restore', () => {
  it('writes the original record back with its timestamps and list position', async () => {
    const original = makeTransaction({
      id: 't1',
      date: '2024-01-02',
      createdAt: '2023-05-01T08:00:00.000Z',
      updatedAt: '2023-06-01T09:00:00.000Z',
    });
    await saveTransaction(original);
    await saveTransaction(makeTransaction({ id: 't2', date: '2024-01-02', createdAt: '2024-01-02T10:00:00.000Z' }));
    await deleteTransaction('t1');
    await saveTransaction(original);

    expect(await getTransaction('t1')).toEqual(original);
    expect((await listTransactions()).map((t) => t.id)).toEqual(['t2', 't1']);
  });
});

describe('saveTransactions (batch import)', () => {
  it('writes every transaction in a single transaction when all are valid', async () => {
    await saveAccount(makeAccount({ id: 'cash' }));
    await saveCategory(makeCategory({ id: 'dining', kind: 'expense' }));
    await saveTransactions([
      makeTransaction({ id: 't1', accountId: 'cash', categoryId: 'dining' }),
      makeTransaction({ id: 't2', accountId: 'cash', categoryId: 'dining' }),
    ]);
    expect((await listTransactions()).map((t) => t.id).sort()).toEqual(['t1', 't2']);
  });

  it('rolls back the whole batch when one record is malformed, leaving none of them written', async () => {
    const valid = makeTransaction({ id: 't1' });
    // 缺少主键 id：写入时触发同步异常，用于验证整体事务回滚而非部分落盘
    const malformed = { note: '格式异常，没有 id' } as unknown as Transaction;
    await expect(saveTransactions([valid, malformed])).rejects.toThrow();
    expect(await listTransactions()).toEqual([]);
  });
});

describe('meta repository', () => {
  it('returns the default and stores values', async () => {
    expect(await getMeta('lastBackupAt')).toBeNull();
    await setMeta('lastBackupAt', '2024-01-01T00:00:00.000Z');
    expect(await getMeta('lastBackupAt')).toBe('2024-01-01T00:00:00.000Z');
  });
});

describe('seed', () => {
  it('writes default categories only when the table is empty', async () => {
    await ensureSeeded();
    const seeded = await listCategories();
    expect(seeded.map((c) => c.id).sort()).toEqual(seedDefaultCategories().map((c) => c.id).sort());
    expect(seeded.every((c) => c.isSystem)).toBe(true);

    await setCategoryArchived(seeded[0]!.id, true);
    await ensureSeeded();
    expect((await getCategory(seeded[0]!.id))?.archived).toBe(true);
  });
});

describe('backup import / export', () => {
  it('export then import restores identical data and keeps meta', async () => {
    const account = makeAccount({ id: 'cash' });
    const category = makeCategory({ id: 'dining', kind: 'expense' });
    const transaction = makeTransaction({ id: 't1', accountId: 'cash', categoryId: 'dining', note: '午饭' });
    await saveAccount(account);
    await saveCategory(category);
    await saveTransaction(transaction);
    await setMeta('lastBackupAt', '2024-01-02T00:00:00.000Z');
    const exported = await exportAll(new Date(2024, 0, 3));

    await saveAccount(makeAccount({ id: 'other' }));
    await saveTransaction(makeTransaction({ id: 'other-tx', accountId: 'other', categoryId: 'dining' }));

    const parsed = parseBackup(serializeBackup(exported));
    if (!parsed.ok) throw new Error(parsed.error);
    await replaceAll(parsed.value);

    const again = await exportAll(new Date(2024, 0, 3));
    expect(again).toEqual(exported);
    expect(await getMeta('lastBackupAt')).toBe('2024-01-02T00:00:00.000Z');
  });
});
