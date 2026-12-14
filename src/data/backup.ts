import { createBackup } from '../domain/backup';
import type { Backup } from '../domain/types';
import { getDb } from './db';

/** 导出全部账户、分类、交易与心愿为备份对象 */
export async function exportAll(now: Date = new Date()): Promise<Backup> {
  const db = await getDb();
  const tx = db.transaction(['accounts', 'categories', 'transactions', 'wishes'], 'readonly');
  const [accounts, categories, transactions, wishes] = await Promise.all([
    tx.objectStore('accounts').getAll(),
    tx.objectStore('categories').getAll(),
    tx.objectStore('transactions').getAll(),
    tx.objectStore('wishes').getAll(),
    tx.done,
  ]);
  return createBackup(accounts, categories, transactions, wishes, now);
}

/**
 * 用备份整体替换账户、分类、交易与心愿（单个事务，失败则整体回滚）。
 * 调用方须先用 validateBackup 校验；meta（如上次备份时间）保持不变。
 */
export async function replaceAll(backup: Backup): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['accounts', 'categories', 'transactions', 'wishes'], 'readwrite');
  const accounts = tx.objectStore('accounts');
  const categories = tx.objectStore('categories');
  const transactions = tx.objectStore('transactions');
  const wishes = tx.objectStore('wishes');
  await Promise.all([accounts.clear(), categories.clear(), transactions.clear(), wishes.clear()]);
  await Promise.all([
    ...backup.accounts.map((a) => accounts.put(a)),
    ...backup.categories.map((c) => categories.put(c)),
    ...backup.transactions.map((t) => transactions.put(t)),
    ...backup.wishes.map((w) => wishes.put(w)),
    tx.done,
  ]);
}
