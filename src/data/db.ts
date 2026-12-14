import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Account, Category, Meta, Transaction, Wish } from '../domain/types';

export const DB_NAME = 'mustbuy';
export const DB_VERSION = 2;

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
  wishes: { key: string; value: Wish };
}

export type MustbuyDatabase = IDBPDatabase<MustbuyDB>;

let dbPromise: Promise<MustbuyDatabase> | null = null;

/** 打开（或复用）数据库连接 */
export function getDb(): Promise<MustbuyDatabase> {
  dbPromise ??= openDB<MustbuyDB>(DB_NAME, DB_VERSION, {
    // 按旧版本号增量升级：只创建缺失的存储，已有数据与存储保持不动
    // 旧标签页仍持有低版本连接时主动关闭，避免新版本升级被无限阻塞
    blocking() {
      void closeDb();
    },
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('accounts', { keyPath: 'id' });
        db.createObjectStore('categories', { keyPath: 'id' });
        const transactions = db.createObjectStore('transactions', { keyPath: 'id' });
        transactions.createIndex('byDate', 'date');
        transactions.createIndex('byAccount', 'accountId');
        transactions.createIndex('byCategory', 'categoryId');
        db.createObjectStore('meta');
      }
      if (oldVersion < 2) {
        db.createObjectStore('wishes', { keyPath: 'id' });
      }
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
