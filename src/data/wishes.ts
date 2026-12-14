import type { Wish } from '../domain/types';
import { getDb } from './db';

/** 全部心愿（不保证顺序，排序由 domain 层完成） */
export async function listWishes(): Promise<readonly Wish[]> {
  const db = await getDb();
  return db.getAll('wishes');
}

/** 新建或整体覆盖一个心愿 */
export async function saveWish(wish: Wish): Promise<Wish> {
  const db = await getDb();
  await db.put('wishes', wish);
  return wish;
}

/** 物理删除心愿；id 不存在时视为成功 */
export async function deleteWish(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('wishes', id);
}
