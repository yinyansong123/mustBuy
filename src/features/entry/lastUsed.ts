import type { Account, Category, CategoryKind } from '../../domain';

/** 仅依赖 getItem/setItem 的最小存储接口，便于注入测试替身 */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface LastUsed {
  readonly accountId: string | null;
  readonly categoryByKind: Readonly<Record<CategoryKind, string | null>>;
}

export const EMPTY_LAST_USED: LastUsed = { accountId: null, categoryByKind: { expense: null, income: null } };

const STORAGE_KEY = 'mustbuy.entry.lastUsed';

const asId = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

/** 取浏览器 localStorage；隐私模式或被禁用时返回 null */
export function getBrowserStore(): KeyValueStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** 读取上次使用的账户/分类；任何异常都静默降级为空记忆 */
export function loadLastUsed(store: KeyValueStore | null): LastUsed {
  if (!store) return EMPTY_LAST_USED;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_LAST_USED;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return EMPTY_LAST_USED;
    const rec = parsed as Record<string, unknown>;
    const cats = typeof rec.categoryByKind === 'object' && rec.categoryByKind !== null ? (rec.categoryByKind as Record<string, unknown>) : {};
    return { accountId: asId(rec.accountId), categoryByKind: { expense: asId(cats.expense), income: asId(cats.income) } };
  } catch {
    return EMPTY_LAST_USED;
  }
}

export interface LastUsedPatch {
  readonly accountId: string;
  readonly categoryKind?: CategoryKind;
  readonly categoryId?: string;
}

/** 合并并写入记忆；转账不带分类，保留原有分类记忆 */
export function saveLastUsed(store: KeyValueStore | null, patch: LastUsedPatch): void {
  if (!store) return;
  try {
    const prev = loadLastUsed(store);
    const next: LastUsed = {
      accountId: patch.accountId,
      categoryByKind:
        patch.categoryKind && patch.categoryId
          ? { ...prev.categoryByKind, [patch.categoryKind]: patch.categoryId }
          : prev.categoryByKind,
    };
    store.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 存储不可用时静默忽略
  }
}

/** 新建时的默认选项：记忆仍有效（存在、未归档、类型匹配）则采用，否则回退到首个未归档账户 / 不预选分类 */
export function resolveDefaults(
  accounts: readonly Account[],
  categories: readonly Category[],
  memory: LastUsed,
  kind: CategoryKind,
): { readonly accountId: string | null; readonly categoryId: string | null } {
  const usable = accounts.filter((a) => !a.archived);
  const accountId = usable.find((a) => a.id === memory.accountId)?.id ?? usable[0]?.id ?? null;
  const rememberedCategory = memory.categoryByKind[kind];
  const categoryId = categories.find((c) => c.id === rememberedCategory && c.kind === kind && !c.archived)?.id ?? null;
  return { accountId, categoryId };
}
