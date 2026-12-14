import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseBackup, serializeBackup } from '../domain/backup';
import { makeAccount, makeCategory, makeTransaction, makeWish } from '../domain/test-fixtures';
import { DB_NAME, DB_VERSION, closeDb, getDb } from './db';
import {
  deleteWish,
  exportAll,
  listAccounts,
  listCategories,
  listTransactions,
  listWishes,
  replaceAll,
  saveWish,
} from './index';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

afterEach(async () => {
  await closeDb();
});

describe('wishes repository', () => {
  it('starts empty, saves, overwrites and deletes', async () => {
    expect(await listWishes()).toEqual([]);

    const wish = makeWish({ id: 'w1' });
    expect(await saveWish(wish)).toEqual(wish);
    await saveWish(makeWish({ id: 'w2', name: '耳机' }));
    expect((await listWishes()).map((w) => w.id).sort()).toEqual(['w1', 'w2']);

    const edited = makeWish({ id: 'w1', name: '改名', status: 'bought', resolvedAt: '2024-02-01T00:00:00.000Z' });
    await saveWish(edited);
    expect((await listWishes()).find((w) => w.id === 'w1')).toEqual(edited);

    await deleteWish('w1');
    expect((await listWishes()).map((w) => w.id)).toEqual(['w2']);
    await deleteWish('missing');
    expect(await listWishes()).toHaveLength(1);
  });

  it('writes a deleted wish back as-is', async () => {
    const wish = makeWish({ id: 'w1', note: '备注' });
    await saveWish(wish);
    await deleteWish('w1');
    await saveWish(wish);
    expect(await listWishes()).toEqual([wish]);
  });
});

describe('backup with wishes', () => {
  it('exports wishes and restores them through replaceAll', async () => {
    const wish = makeWish({ id: 'w1', note: '备注' });
    await saveWish(wish);
    const exported = await exportAll(new Date(2024, 0, 3));
    expect(exported.wishes).toEqual([wish]);

    await saveWish(makeWish({ id: 'extra' }));
    const parsed = parseBackup(serializeBackup(exported));
    if (!parsed.ok) throw new Error(parsed.error);
    await replaceAll(parsed.value);

    expect(await listWishes()).toEqual([wish]);
    expect(await exportAll(new Date(2024, 0, 3))).toEqual(exported);
  });

  it('clears existing wishes when importing an old backup without wishes', async () => {
    await saveWish(makeWish({ id: 'w1' }));
    const legacy = {
      app: 'mustbuy',
      version: 1,
      exportedAt: new Date(2024, 0, 3).toISOString(),
      accounts: [makeAccount({ id: 'cash' })],
      categories: [makeCategory({ id: 'dining' })],
      transactions: [makeTransaction({ id: 't1', accountId: 'cash', categoryId: 'dining' })],
    };
    const parsed = parseBackup(JSON.stringify(legacy));
    if (!parsed.ok) throw new Error(parsed.error);
    await replaceAll(parsed.value);

    expect(await listWishes()).toEqual([]);
    expect((await listAccounts()).map((a) => a.id)).toEqual(['cash']);
    expect((await listTransactions()).map((t) => t.id)).toEqual(['t1']);
  });
});

describe('schema migration v1 to v2', () => {
  async function createLegacyV1Database(): Promise<void> {
    const legacy = await openDB(DB_NAME, 1, {
      upgrade(db) {
        db.createObjectStore('accounts', { keyPath: 'id' });
        db.createObjectStore('categories', { keyPath: 'id' });
        const transactions = db.createObjectStore('transactions', { keyPath: 'id' });
        transactions.createIndex('byDate', 'date');
        transactions.createIndex('byAccount', 'accountId');
        transactions.createIndex('byCategory', 'categoryId');
        db.createObjectStore('meta');
      },
    });
    await legacy.put('accounts', makeAccount({ id: 'cash' }));
    await legacy.put('categories', makeCategory({ id: 'dining' }));
    await legacy.put('transactions', makeTransaction({ id: 't1', accountId: 'cash', categoryId: 'dining', date: '2024-01-02' }));
    await legacy.put('meta', '2024-01-01T00:00:00.000Z', 'lastBackupAt');
    legacy.close();
  }

  it('keeps v1 rows intact and adds a usable wishes store', async () => {
    expect(DB_VERSION).toBe(2);
    await createLegacyV1Database();

    const db = await getDb();
    expect(db.version).toBe(2);
    expect([...db.objectStoreNames].sort()).toEqual(['accounts', 'categories', 'meta', 'transactions', 'wishes']);

    expect((await listAccounts()).map((a) => a.id)).toEqual(['cash']);
    expect((await listCategories()).map((c) => c.id)).toEqual(['dining']);
    expect((await listTransactions()).map((t) => t.id)).toEqual(['t1']);
    expect(await db.get('meta', 'lastBackupAt')).toBe('2024-01-01T00:00:00.000Z');
    expect(await db.getAllFromIndex('transactions', 'byDate', '2024-01-02')).toHaveLength(1);

    expect(await listWishes()).toEqual([]);
    await saveWish(makeWish({ id: 'w1' }));
    expect((await listWishes()).map((w) => w.id)).toEqual(['w1']);
  });

  it('creates every store for a brand-new database', async () => {
    const db = await getDb();
    expect(db.version).toBe(2);
    expect([...db.objectStoreNames].sort()).toEqual(['accounts', 'categories', 'meta', 'transactions', 'wishes']);
  });
});
