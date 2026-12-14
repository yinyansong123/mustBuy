import type { ComponentChildren } from 'preact';
import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as repo from '../data';
import {
  applyAccountDraft,
  applyCategoryDraft,
  applyWishDraft,
  createAccount,
  createCategory,
  createWish,
  generateId,
  isRecord,
  nextAccountOrder,
  nextCategoryOrder,
  reopenWish,
  resolveWish,
  validateAccountDraft,
  validateCategoryDraft,
  validateRestoredTransaction,
  validateTransaction,
  validateWish,
  validateWishDraft,
  type Account,
  type Backup,
  type Category,
  type Transaction,
  type Wish,
  type WishStatus,
} from '../domain';
import { requestPersistentStorage } from '../pwa';
import { useToast } from '../ui/Toast';

/** 应用数据写操作；是记一笔、账户、分类、备份与 Excel 导入的唯一数据访问入口 */
export interface AppActions {
  /** 从数据库重新载入全部快照；成功返回 true */
  readonly reload: () => Promise<boolean>;
  /** 新建或编辑一笔交易：内部补全 id/createdAt/updatedAt 后交由 validateTransaction 校验，
   * 校验失败会 toast 具体原因并返回 false，不写入数据库。 */
  readonly saveTransaction: (input: unknown) => Promise<boolean>;
  readonly deleteTransaction: (id: string) => Promise<boolean>;
  /** 撤销删除：原样写回已删除的交易（保留 id 与 createdAt/updatedAt）；账户已归档仍可还原，
   * 账户或分类已被删除则 toast 具体原因并返回 false。 */
  readonly restoreTransaction: (tx: Transaction) => Promise<boolean>;
  /** 新建或编辑一个账户：内部走 validateAccountDraft 校验 */
  readonly saveAccount: (draft: unknown) => Promise<boolean>;
  /** 删除账户；若存在关联交易会被拒绝，失败原因（data 层抛出的具体文案）会 toast 展示 */
  readonly deleteAccount: (id: string) => Promise<boolean>;
  readonly setAccountArchived: (id: string, archived: boolean) => Promise<boolean>;
  readonly reorderAccounts: (orderedIds: readonly string[]) => Promise<void>;
  /** 新建或编辑一个分类：内部走 validateCategoryDraft 校验 */
  readonly saveCategory: (draft: unknown) => Promise<boolean>;
  /** 删除分类；预置分类或存在关联交易会被拒绝，失败原因会 toast 展示 */
  readonly deleteCategory: (id: string) => Promise<boolean>;
  readonly setCategoryArchived: (id: string, archived: boolean) => Promise<boolean>;
  readonly reorderCategories: (orderedIds: readonly string[]) => Promise<void>;
  /** 新建或编辑一个心愿：内部走 validateWishDraft 校验；draft 带 id 且已存在时为编辑，
   * 校验失败会 toast 具体原因并返回 false，不写入数据库。 */
  readonly saveWish: (draft: unknown) => Promise<boolean>;
  /** 变更心愿状态：pending 撤回为待决定，bought/abandoned 标记处理时间；
   * 心愿不存在时 toast 并返回 false，状态未变化时不写库直接返回 true。 */
  readonly setWishStatus: (id: string, status: WishStatus) => Promise<boolean>;
  readonly deleteWish: (id: string) => Promise<boolean>;
  /** 撤销删除：原样写回已删除的心愿（保留 id 与各时间戳）；数据不合法时 toast 并返回 false */
  readonly restoreWish: (wish: Wish) => Promise<boolean>;
  readonly markBackedUp: (at: Date) => Promise<void>;
  /** 用备份整体替换现有数据，调用方需先自行用 domain.validateBackup 校验 */
  readonly restoreBackup: (backup: Backup) => Promise<boolean>;
  /** 批量写入一组已校验过的交易草稿（Excel 导入用）；只要有一条非法，整体不写入，返回 savedCount: 0 */
  readonly importTransactions: (inputs: readonly unknown[]) => Promise<{ readonly ok: boolean; readonly savedCount: number }>;
}

export interface AppData {
  readonly status: 'loading' | 'ready' | 'error';
  readonly accounts: readonly Account[];
  readonly categories: readonly Category[];
  readonly transactions: readonly Transaction[];
  readonly wishes: readonly Wish[];
  readonly lastBackupAt: string | null;
  readonly actions: AppActions;
}

interface Snapshot {
  readonly accounts: readonly Account[];
  readonly categories: readonly Category[];
  readonly transactions: readonly Transaction[];
  readonly wishes: readonly Wish[];
  readonly lastBackupAt: string | null;
}

const EMPTY: Snapshot = { accounts: [], categories: [], transactions: [], wishes: [], lastBackupAt: null };

const AppDataContext = createContext<AppData | null>(null);

/** 一次性载入全部快照；载入前确保默认分类已写入（首次使用场景） */
async function loadSnapshot(): Promise<Snapshot> {
  await repo.ensureSeeded();
  const [accounts, categories, transactions, wishes, lastBackupAt] = await Promise.all([
    repo.listAccounts(),
    repo.listCategories(),
    repo.listTransactions(),
    repo.listWishes(),
    repo.getMeta('lastBackupAt'),
  ]);
  return { accounts, categories, transactions, wishes, lastBackupAt };
}

function upsertById<T extends { readonly id: string }>(list: readonly T[], item: T): readonly T[] {
  const index = list.findIndex((x) => x.id === item.id);
  if (index === -1) return [...list, item];
  return list.map((x, i) => (i === index ? item : x));
}

function removeById<T extends { readonly id: string }>(list: readonly T[], id: string): readonly T[] {
  return list.filter((x) => x.id !== id);
}

/** 优先使用抛出的 Error.message（data/domain 层的具体失败原因），否则退回通用文案 */
function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * 应用数据：一次性载入账户/分类/交易/心愿到内存快照；所有写操作统一为先等待数据库写入成功、
 * 再更新内存快照，写入失败时通过 reload 从数据库重新载入以保持内存快照与数据库一致，
 * 并通过 toast 提示具体失败原因。
 */
export function AppDataProvider({ children }: { readonly children: ComponentChildren }) {
  const toast = useToast();
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [status, setStatus] = useState<AppData['status']>('loading');
  const snapRef = useRef<Snapshot>(EMPTY);

  /** 同步更新内存快照，保证连续操作时总是基于最新数据计算 */
  const commit = useCallback<Commit>((fn) => {
    snapRef.current = fn(snapRef.current);
    setSnap(snapRef.current);
  }, []);

  const reload = useCallback(async (): Promise<boolean> => {
    try {
      const loaded = await loadSnapshot();
      commit(() => loaded);
      setStatus('ready');
      return true;
    } catch {
      setStatus('error');
      return false;
    }
  }, [commit]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // 请求持久化存储授权：仅在 Provider 挂载时触发一次，best-effort，不阻塞渲染
  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  /** 执行写操作；失败时 toast 具体原因（或退回通用文案）并从数据库重新载入以回滚内存快照 */
  const guard = useCallback<Guard>(
    async (task, fallbackText) => {
      try {
        await task();
        return true;
      } catch (err) {
        toast(errorMessage(err, fallbackText));
        await reload();
        return false;
      }
    },
    [toast, reload],
  );

  const actions = useMemo(
    () => createActions({ commit, read: () => snapRef.current, guard, reload, toast }),
    [commit, guard, reload, toast],
  );

  const value = useMemo<AppData>(() => ({ status, ...snap, actions }), [status, snap, actions]);

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

type Commit = (fn: (s: Snapshot) => Snapshot) => void;
type Guard = (task: () => Promise<void>, fallbackText: string) => Promise<boolean>;

interface ActionDeps {
  readonly commit: Commit;
  readonly read: () => Snapshot;
  readonly guard: Guard;
  readonly reload: () => Promise<boolean>;
  readonly toast: (text: string) => void;
}

// 写入已成功、仅刷新失败时的提示，避免误报为写入失败
const REFRESH_FAILED = '已保存，但界面刷新失败，请重新打开';

function createActions({ commit, read, guard, reload, toast }: ActionDeps): AppActions {
  /** 写入成功后刷新；刷新失败单独提示 */
  const refreshAfterWrite = async (written: boolean): Promise<boolean> => {
    if (!written) return false;
    if (!(await reload())) toast(REFRESH_FAILED);
    return true;
  };

  return {
    reload,

    saveTransaction: async (input) => {
      const now = new Date();
      const snap = read();
      const record = isRecord(input) ? input : {};
      const existingId = typeof record.id === 'string' && record.id.length > 0 ? record.id : undefined;
      const existing = existingId ? snap.transactions.find((t) => t.id === existingId) : undefined;
      const candidate = {
        ...record,
        id: existing?.id ?? existingId ?? generateId(),
        createdAt: existing?.createdAt ?? now.toISOString(),
        updatedAt: now.toISOString(),
      };
      const result = validateTransaction(candidate, snap.accounts, snap.categories);
      if (!result.ok) {
        toast(result.error);
        return false;
      }
      const tx = result.value;
      return guard(async () => {
        await repo.saveTransaction(tx);
        commit((s) => ({ ...s, transactions: upsertById(s.transactions, tx) }));
      }, '保存失败，请再试一次');
    },

    deleteTransaction: (id) =>
      guard(async () => {
        await repo.deleteTransaction(id);
        commit((s) => ({ ...s, transactions: removeById(s.transactions, id) }));
      }, '删除失败，请再试一次'),

    restoreTransaction: async (tx) => {
      const snap = read();
      const result = validateRestoredTransaction(tx, snap.accounts, snap.categories);
      if (!result.ok) {
        toast(result.error);
        return false;
      }
      const restored = result.value;
      return guard(async () => {
        await repo.saveTransaction(restored);
        commit((s) => ({ ...s, transactions: upsertById(s.transactions, restored) }));
      }, '撤销失败，请再试一次');
    },

    saveAccount: async (draft) => {
      const parsed = validateAccountDraft(draft);
      if (!parsed.ok) {
        toast(parsed.error);
        return false;
      }
      const snap = read();
      const existingId = isRecord(draft) && typeof draft.id === 'string' ? draft.id : undefined;
      const existing = existingId ? snap.accounts.find((a) => a.id === existingId) : undefined;
      const account = existing
        ? applyAccountDraft(existing, parsed.value)
        : createAccount(parsed.value, { id: generateId(), order: nextAccountOrder(snap.accounts), now: new Date() });
      return guard(async () => {
        await repo.saveAccount(account);
        commit((s) => ({ ...s, accounts: upsertById(s.accounts, account) }));
      }, '保存账户失败，请再试一次');
    },

    deleteAccount: (id) =>
      guard(async () => {
        await repo.deleteAccount(id);
        commit((s) => ({ ...s, accounts: removeById(s.accounts, id) }));
      }, '删除账户失败，请再试一次'),

    setAccountArchived: (id, archived) =>
      guard(async () => {
        const next = await repo.setAccountArchived(id, archived);
        if (next) commit((s) => ({ ...s, accounts: upsertById(s.accounts, next) }));
      }, '操作失败，请再试一次'),

    reorderAccounts: async (orderedIds) => {
      const written = await guard(() => repo.updateAccountOrder(orderedIds), '调整顺序失败，请再试一次');
      await refreshAfterWrite(written);
    },

    saveCategory: async (draft) => {
      const parsed = validateCategoryDraft(draft);
      if (!parsed.ok) {
        toast(parsed.error);
        return false;
      }
      const snap = read();
      const existingId = isRecord(draft) && typeof draft.id === 'string' ? draft.id : undefined;
      const existing = existingId ? snap.categories.find((c) => c.id === existingId) : undefined;
      const category = existing
        ? applyCategoryDraft(existing, parsed.value)
        : createCategory(parsed.value, { id: generateId(), order: nextCategoryOrder(snap.categories, parsed.value.kind) });
      return guard(async () => {
        await repo.saveCategory(category);
        commit((s) => ({ ...s, categories: upsertById(s.categories, category) }));
      }, '保存分类失败，请再试一次');
    },

    deleteCategory: (id) =>
      guard(async () => {
        await repo.deleteCategory(id);
        commit((s) => ({ ...s, categories: removeById(s.categories, id) }));
      }, '删除分类失败，请再试一次'),

    setCategoryArchived: (id, archived) =>
      guard(async () => {
        const next = await repo.setCategoryArchived(id, archived);
        if (next) commit((s) => ({ ...s, categories: upsertById(s.categories, next) }));
      }, '操作失败，请再试一次'),

    reorderCategories: async (orderedIds) => {
      const written = await guard(() => repo.updateCategoryOrder(orderedIds), '调整顺序失败，请再试一次');
      await refreshAfterWrite(written);
    },

    saveWish: async (draft) => {
      const parsed = validateWishDraft(draft);
      if (!parsed.ok) {
        toast(parsed.error);
        return false;
      }
      const now = new Date();
      const existingId = isRecord(draft) && typeof draft.id === 'string' ? draft.id : undefined;
      const existing = existingId ? read().wishes.find((w) => w.id === existingId) : undefined;
      const wish = existing
        ? applyWishDraft(existing, parsed.value, now)
        : createWish(parsed.value, { id: generateId(), now });
      return guard(async () => {
        await repo.saveWish(wish);
        commit((s) => ({ ...s, wishes: upsertById(s.wishes, wish) }));
      }, '保存心愿失败，请再试一次');
    },

    setWishStatus: async (id, status) => {
      const existing = read().wishes.find((w) => w.id === id);
      if (!existing) {
        toast('心愿不存在或已被删除');
        return false;
      }
      if (existing.status === status) return true;
      const now = new Date();
      const next = status === 'pending' ? reopenWish(existing, now) : resolveWish(existing, status, now);
      return guard(async () => {
        await repo.saveWish(next);
        commit((s) => ({ ...s, wishes: upsertById(s.wishes, next) }));
      }, '操作失败，请再试一次');
    },

    deleteWish: (id) =>
      guard(async () => {
        await repo.deleteWish(id);
        commit((s) => ({ ...s, wishes: removeById(s.wishes, id) }));
      }, '删除心愿失败，请再试一次'),

    restoreWish: async (wish) => {
      const result = validateWish(wish);
      if (!result.ok) {
        toast(`无法撤销：${result.error}`);
        return false;
      }
      const restored = result.value;
      return guard(async () => {
        await repo.saveWish(restored);
        commit((s) => ({ ...s, wishes: upsertById(s.wishes, restored) }));
      }, '撤销失败，请再试一次');
    },

    markBackedUp: async (at) => {
      await guard(async () => {
        await repo.setMeta('lastBackupAt', at.toISOString());
        commit((s) => ({ ...s, lastBackupAt: at.toISOString() }));
      }, '没能记录备份时间');
    },

    restoreBackup: async (backup) => {
      const written = await guard(() => repo.replaceAll(backup), '导入失败，现有数据未改动');
      return refreshAfterWrite(written);
    },

    importTransactions: async (inputs) => {
      const now = new Date();
      const snap = read();
      const built: Transaction[] = [];
      for (const input of inputs) {
        const record = isRecord(input) ? input : {};
        const candidate = { ...record, id: generateId(), createdAt: now.toISOString(), updatedAt: now.toISOString() };
        const result = validateTransaction(candidate, snap.accounts, snap.categories);
        if (!result.ok) {
          toast(result.error);
          return { ok: false, savedCount: 0 };
        }
        built.push(result.value);
      }
      if (built.length === 0) return { ok: true, savedCount: 0 };
      const written = await guard(async () => {
        await repo.saveTransactions(built);
        commit((s) => ({ ...s, transactions: [...s.transactions, ...built] }));
      }, '导入失败，请再试一次');
      return { ok: written, savedCount: written ? built.length : 0 };
    },
  };
}

/** 读取应用数据；必须在 AppDataProvider 内使用 */
export function useAppData(): AppData {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData 必须在 AppDataProvider 内使用');
  return ctx;
}
