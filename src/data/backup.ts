import { createBackup } from '../domain/backup';
import type { Backup } from '../domain/types';
import { getDb } from './db';

/** 导出全部账户、分类与交易为备份对象 */
export async function exportAll(now: Date = new Date()): Promise<Backup> {
  const db = await getDb();
  const tx = db.transaction(['accounts', 'categories', 'transactions'], 'readonly');
  const [accounts, categories, transactions] = await Promise.all([
    tx.objectStore('accounts').getAll(),
    tx.objectStore('categories').getAll(),
    tx.objectStore('transactions').getAll(),
    tx.done,
  ]);
  return createBackup(accounts, categories, transactions, now);
}

/**
 * 用备份整体替换账户、分类与交易（单个事务，失败则整体回滚）。
 * 调用方须先用 validateBackup 校验；meta（如上次备份时间）保持不变。
 */
export async function replaceAll(backup: Backup): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['accounts', 'categories', 'transactions'], 'readwrite');
  const accounts = tx.objectStore('accounts');
  const categories = tx.objectStore('categories');
  const transactions = tx.objectStore('transactions');
  await Promise.all([accounts.clear(), categories.clear(), transactions.clear()]);
  await Promise.all([
    ...backup.accounts.map((a) => accounts.put(a)),
    ...backup.categories.map((c) => categories.put(c)),
    ...backup.transactions.map((t) => transactions.put(t)),
    tx.done,
  ]);
}
