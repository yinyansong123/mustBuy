import { sortAccountsByOrder } from '../domain/account';
import type { Account } from '../domain/types';
import { getDb } from './db';

/** 全部账户（含已归档），按 order 升序 */
export async function listAccounts(): Promise<readonly Account[]> {
  const db = await getDb();
  return sortAccountsByOrder(await db.getAll('accounts'));
}

/** 读取单个账户 */
export async function getAccount(id: string): Promise<Account | undefined> {
  const db = await getDb();
  return db.get('accounts', id);
}

/** 新建或整体覆盖一个账户 */
export async function saveAccount(account: Account): Promise<Account> {
  const db = await getDb();
  await db.put('accounts', account);
  return account;
}

/**
 * 物理删除账户；若存在引用该账户（发生账户或转入账户）的交易则拒绝，
 * 提示改为归档，以保留历史交易引用完整性（SPEC §6.4）。
 * 引用检查与删除在同一个 readwrite 事务内完成，避免与并发写入的交易产生竞态。
 */
export async function deleteAccount(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['accounts', 'transactions'], 'readwrite');
  const transactionsStore = tx.objectStore('transactions');
  const [byAccount, allTransactions] = await Promise.all([
    transactionsStore.index('byAccount').getAll(id),
    transactionsStore.getAll(),
  ]);
  const referencedAsTarget = allTransactions.some((t) => t.toAccountId === id);
  if (byAccount.length > 0 || referencedAsTarget) {
    throw new Error('该账户存在关联交易，无法删除，请改为归档');
  }
  await Promise.all([tx.objectStore('accounts').delete(id), tx.done]);
}

/** 按给定 id 顺序重写 order（0, 1, 2…），未列出的账户不变 */
export async function updateAccountOrder(orderedIds: readonly string[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('accounts', 'readwrite');
  const store = tx.objectStore('accounts');
  const current = await Promise.all(orderedIds.map((id) => store.get(id)));
  const writes = current.flatMap((a, order) => (a && a.order !== order ? [store.put({ ...a, order })] : []));
  await Promise.all([...writes, tx.done]);
}

/** 设置归档状态；账户不存在时返回 undefined */
export async function setAccountArchived(id: string, archived: boolean): Promise<Account | undefined> {
  const db = await getDb();
  const tx = db.transaction('accounts', 'readwrite');
  const prev = await tx.store.get(id);
  const next = prev ? { ...prev, archived } : undefined;
  await Promise.all([...(next ? [tx.store.put(next)] : []), tx.done]);
  return next;
}
