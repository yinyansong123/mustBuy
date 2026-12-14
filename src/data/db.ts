import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Account, Category, Meta, Transaction } from '../domain/types';

export const DB_NAME = 'mustbuy';
export const DB_VERSION = 1;

/** meta 存储的键 */
export type MetaKey = keyof Meta;

/** IndexedDB 结构（SPEC §3） */
export interface MustbuyDB extends DBSchema {
  accounts: { key: string; value: Account };
  categories: { key: string; value: Category };
  transactions: {
    key: string;
    value: Transaction;
    indexes: { byDate: string; byAccount: string; byCategory: string };
  };
  meta: { key: MetaKey; value: Meta[MetaKey] };
}

export type MustbuyDatabase = IDBPDatabase<MustbuyDB>;

let dbPromise: Promise<MustbuyDatabase> | null = null;

/** 打开（或复用）数据库连接 */
export function getDb(): Promise<MustbuyDatabase> {
  dbPromise ??= openDB<MustbuyDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      db.createObjectStore('accounts', { keyPath: 'id' });
      db.createObjectStore('categories', { keyPath: 'id' });
      const transactions = db.createObjectStore('transactions', { keyPath: 'id' });
      transactions.createIndex('byDate', 'date');
      transactions.createIndex('byAccount', 'accountId');
      transactions.createIndex('byCategory', 'categoryId');
      db.createObjectStore('meta');
    },
  }).catch((err: unknown) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

/** 关闭连接并清除缓存（主要用于测试） */
export async function closeDb(): Promise<void> {
  const pending = dbPromise;
  dbPromise = null;
  if (pending) (await pending).close();
}
