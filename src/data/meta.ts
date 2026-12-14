import type { Meta } from '../domain/types';
import { getDb, type MetaKey } from './db';

const DEFAULT_META: Meta = { lastBackupAt: null };

/** 读取单个元数据，未设置时返回默认值 */
export async function getMeta<K extends MetaKey>(key: K): Promise<Meta[K]> {
  const db = await getDb();
  const value = (await db.get('meta', key)) as Meta[K] | undefined;
  return value ?? DEFAULT_META[key];
}

/** 写入单个元数据 */
export async function setMeta<K extends MetaKey>(key: K, value: Meta[K]): Promise<void> {
  const db = await getDb();
  await db.put('meta', value, key);
}
