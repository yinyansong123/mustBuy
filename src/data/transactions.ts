import type { LocalDate, Transaction } from '../domain/types';
import { getDb } from './db';

/** 按日期降序、同日按创建时间降序排列（用于「最近交易」列表展示） */
function sortRecentFirst(transactions: readonly Transaction[]): readonly Transaction[] {
  return [...transactions].sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
}

/** 全部交易，按日期降序 */
export async function listTransactions(): Promise<readonly Transaction[]> {
  const db = await getDb();
  return sortRecentFirst(await db.getAll('transactions'));
}

/** 读取单条交易 */
export async function getTransaction(id: string): Promise<Transaction | undefined> {
  const db = await getDb();
  return db.get('transactions', id);
}

/** 新建或整体覆盖一条交易 */
export async function saveTransaction(transaction: Transaction): Promise<Transaction> {
  const db = await getDb();
  await db.put('transactions', transaction);
  return transaction;
}

/**
 * 批量写入一组交易（单个 IndexedDB 事务，任一条写入失败则整体回滚）。
 * 用于 Excel 导入等「全部合法才整体写入」场景，避免逐条独立事务写入时
 * 中途失败（存储配额耗尽、页面被关闭等）导致部分交易落盘、部分未落盘。
 *
 * 失败时显式调用 tx.abort()：单纯依赖 Promise.all 只能覆盖写入请求自身异步失败
 * 的场景（如配额耗尽），若某一条数据在调用 put() 时同步抛错（例如格式异常导致
 * 无法提取主键），之前已排队的写入并不会自动回滚，必须主动中止事务才能保证
 * 整体回滚；随后用 allSettled 消费所有已排队写入的结算结果，避免未处理的
 * Promise rejection。
 */
export async function saveTransactions(transactions: readonly Transaction[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('transactions', 'readwrite');
  const store = tx.objectStore('transactions');
  const puts: Promise<unknown>[] = [];
  try {
    for (const t of transactions) puts.push(store.put(t));
    await Promise.all([...puts, tx.done]);
  } catch (err) {
    try {
      tx.abort();
    } catch {
      // 事务可能已经因失败而自行结束，重复 abort 可忽略
    }
    await Promise.allSettled([...puts, tx.done]);
    throw err;
  }
}

/** 删除一条交易 */
export async function deleteTransaction(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('transactions', id);
}

/** 闭区间 [from, to] 内的全部交易，按日期降序 */
export async function listTransactionsByDateRange(from: LocalDate, to: LocalDate): Promise<readonly Transaction[]> {
  if (from > to) return [];
  const db = await getDb();
  const list = await db.getAllFromIndex('transactions', 'byDate', IDBKeyRange.bound(from, to));
  return sortRecentFirst(list);
}

/** 某账户作为发生账户的全部交易（不含作为转入账户的转账），按日期降序 */
export async function listTransactionsByAccount(accountId: string): Promise<readonly Transaction[]> {
  const db = await getDb();
  return sortRecentFirst(await db.getAllFromIndex('transactions', 'byAccount', accountId));
}

/** 某分类的全部交易，按日期降序 */
export async function listTransactionsByCategory(categoryId: string): Promise<readonly Transaction[]> {
  const db = await getDb();
  return sortRecentFirst(await db.getAllFromIndex('transactions', 'byCategory', categoryId));
}
