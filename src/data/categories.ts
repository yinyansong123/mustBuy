import { sortCategoriesByOrder } from '../domain/category';
import type { Category, CategoryKind } from '../domain/types';
import { getDb } from './db';

/** 全部分类（含已归档），按 order 升序 */
export async function listCategories(): Promise<readonly Category[]> {
  const db = await getDb();
  return sortCategoriesByOrder(await db.getAll('categories'));
}

/** 某类型（支出/收入）的全部分类，按 order 升序 */
export async function listCategoriesByKind(kind: CategoryKind): Promise<readonly Category[]> {
  return (await listCategories()).filter((c) => c.kind === kind);
}

/** 读取单个分类 */
export async function getCategory(id: string): Promise<Category | undefined> {
  const db = await getDb();
  return db.get('categories', id);
}

/** 新建或整体覆盖一个分类 */
export async function saveCategory(category: Category): Promise<Category> {
  const db = await getDb();
  await db.put('categories', category);
  return category;
}

/**
 * 物理删除分类；预置分类（isSystem）不可物理删除，仅可归档（SPEC §3 Category.isSystem）；
 * 存在引用该分类的交易时也拒绝删除，提示改为归档。
 * 引用检查与删除在同一个 readwrite 事务内完成，避免与并发写入的交易产生竞态。
 */
export async function deleteCategory(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['categories', 'transactions'], 'readwrite');
  const [category, transactions] = await Promise.all([
    tx.objectStore('categories').get(id),
    tx.objectStore('transactions').index('byCategory').getAll(id),
  ]);
  if (category?.isSystem) throw new Error('预置分类不可删除，请改为归档');
  if (transactions.length > 0) throw new Error('该分类存在关联交易，无法删除，请改为归档');
  await Promise.all([tx.objectStore('categories').delete(id), tx.done]);
}

/** 按给定 id 顺序重写 order（0, 1, 2…），未列出的分类不变 */
export async function updateCategoryOrder(orderedIds: readonly string[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('categories', 'readwrite');
  const store = tx.objectStore('categories');
  const current = await Promise.all(orderedIds.map((id) => store.get(id)));
  const writes = current.flatMap((c, order) => (c && c.order !== order ? [store.put({ ...c, order })] : []));
  await Promise.all([...writes, tx.done]);
}

/** 设置归档状态；分类不存在时返回 undefined */
export async function setCategoryArchived(id: string, archived: boolean): Promise<Category | undefined> {
  const db = await getDb();
  const tx = db.transaction('categories', 'readwrite');
  const prev = await tx.store.get(id);
  const next = prev ? { ...prev, archived } : undefined;
  await Promise.all([...(next ? [tx.store.put(next)] : []), tx.done]);
  return next;
}
