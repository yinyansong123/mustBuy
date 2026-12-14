import { daysBetweenLocalDates, isValidLocalDate, toLocalDate } from './date';
import { AMOUNT_CENTS_MAX } from './money';
import { graphemeLength, isIsoString, isRecord } from './text';
import { NOTE_MAX } from './transaction';
import {
  WISH_STATUSES,
  type LocalDate,
  type ValidationResult,
  type Wish,
  type WishStatus,
} from './types';

/** 心愿名称最大字数 */
export const WISH_NAME_MAX = 40;
/** 冷静期天数：想了这么久仍想买，才算真正的需要 */
export const WISH_COOLING_DAYS = 7;

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const isWishStatus = (v: unknown): v is WishStatus => (WISH_STATUSES as readonly string[]).includes(v as string);

/** 新建 / 编辑心愿表单提交的字段 */
export interface WishDraft {
  readonly name: string;
  /** 预估价格（分）；未填写为 null */
  readonly estimatedCents: number | null;
  readonly note?: string;
}

/** 汇总统计 */
export interface WishSummary {
  readonly pendingCount: number;
  /** 待决定心愿的预估价格合计，未填写价格按 0 计 */
  readonly pendingCents: number;
  /** 待决定合计占总资产的比例；总资产不大于 0 时为 null */
  readonly pendingRatioOfAssets: number | null;
  /** 已放弃心愿的预估价格合计，即省下的钱 */
  readonly savedCents: number;
  readonly boughtCount: number;
  readonly abandonedCount: number;
}

/** 校验并规范化心愿表单字段：名称、备注去首尾空白；预估价缺省视为 null；空备注省略 */
export function validateWishDraft(input: unknown): ValidationResult<WishDraft> {
  if (!isRecord(input)) return fail('心愿格式不正确');
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (graphemeLength(name) < 1 || graphemeLength(name) > WISH_NAME_MAX) {
    return fail(`名称需为 1–${WISH_NAME_MAX} 字`);
  }

  const estimate = input.estimatedCents ?? null;
  if (
    estimate !== null &&
    (typeof estimate !== 'number' || !Number.isSafeInteger(estimate) || estimate <= 0 || estimate >= AMOUNT_CENTS_MAX)
  ) {
    return fail('预估价格必须为正整数（分）');
  }

  if (input.note !== undefined && input.note !== null && typeof input.note !== 'string') {
    return fail(`备注需为不超过 ${NOTE_MAX} 字的文本`);
  }
  const note = typeof input.note === 'string' ? input.note.trim() : '';
  if (graphemeLength(note) > NOTE_MAX) return fail(`备注需为不超过 ${NOTE_MAX} 字的文本`);

  return { ok: true, value: note ? { name, estimatedCents: estimate, note } : { name, estimatedCents: estimate } };
}

/** 校验完整的 Wish（用于备份导入与撤销删除） */
export function validateWish(value: unknown): ValidationResult<Wish> {
  if (!isRecord(value)) return fail('心愿格式不正确');
  if (typeof value.id !== 'string' || value.id.length === 0) return fail('缺少心愿 id');
  if (value.estimatedCents === undefined) return fail('预估价格不正确');
  const draft = validateWishDraft(value);
  if (!draft.ok) return draft;
  if (!isWishStatus(value.status)) return fail('心愿状态不正确');
  if (!isIsoString(value.createdAt)) return fail('创建时间不正确');
  if (!isIsoString(value.updatedAt)) return fail('更新时间不正确');
  if (value.status === 'pending' ? value.resolvedAt !== null : !isIsoString(value.resolvedAt)) {
    return fail('处理时间与状态不一致');
  }
  return {
    ok: true,
    value: {
      ...draft.value,
      id: value.id,
      status: value.status,
      createdAt: value.createdAt,
      updatedAt: value.updatedAt,
      resolvedAt: value.resolvedAt as string | null,
    },
  };
}

/** 由表单字段创建待决定的心愿 */
export function createWish(draft: WishDraft, opts: { readonly id: string; readonly now: Date }): Wish {
  const stamp = opts.now.toISOString();
  return { ...draft, id: opts.id, status: 'pending', createdAt: stamp, updatedAt: stamp, resolvedAt: null };
}

/** 用表单字段更新心愿，保留 id、状态、创建时间与处理时间；表单未填备注则移除备注 */
export function applyWishDraft(existing: Wish, draft: WishDraft, now: Date): Wish {
  return {
    id: existing.id,
    name: draft.name,
    estimatedCents: draft.estimatedCents,
    ...(draft.note ? { note: draft.note } : {}),
    status: existing.status,
    createdAt: existing.createdAt,
    updatedAt: now.toISOString(),
    resolvedAt: existing.resolvedAt,
  };
}

/** 标记为已买 / 已放弃 */
export function resolveWish(wish: Wish, status: Exclude<WishStatus, 'pending'>, now: Date): Wish {
  const stamp = now.toISOString();
  return { ...wish, status, updatedAt: stamp, resolvedAt: stamp };
}

/** 撤回处理结果，回到待决定 */
export function reopenWish(wish: Wish, now: Date): Wish {
  return { ...wish, status: 'pending', updatedAt: now.toISOString(), resolvedAt: null };
}

/** 已想了几天：创建时间转为本地日期后与今天的日历天数之差，不小于 0 */
export function wishDaysThought(wish: Wish, today: LocalDate): number {
  const created = toLocalDate(new Date(wish.createdAt));
  if (!isValidLocalDate(created)) return 0;
  return Math.max(0, daysBetweenLocalDates(created, today));
}

/** 已想够冷静期天数 */
export function isCoolingDue(daysThought: number): boolean {
  return daysThought >= WISH_COOLING_DAYS;
}

/** 汇总待决定金额、占资产比例、省下的钱等 */
export function summarizeWishes(wishes: readonly Wish[], totalAssetsCents: number): WishSummary {
  const sumEstimated = (list: readonly Wish[]): number => list.reduce((sum, w) => sum + (w.estimatedCents ?? 0), 0);
  const pending = wishes.filter((w) => w.status === 'pending');
  const abandoned = wishes.filter((w) => w.status === 'abandoned');
  const pendingCents = sumEstimated(pending);
  return {
    pendingCount: pending.length,
    pendingCents,
    pendingRatioOfAssets: totalAssetsCents > 0 ? pendingCents / totalAssetsCents : null,
    savedCents: sumEstimated(abandoned),
    boughtCount: wishes.filter((w) => w.status === 'bought').length,
    abandonedCount: abandoned.length,
  };
}

/** 仅保留待决定的心愿，按创建时间由新到旧（返回新数组） */
export function sortPendingWishes(wishes: readonly Wish[]): readonly Wish[] {
  return wishes.filter((w) => w.status === 'pending').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 仅保留已买 / 已放弃的心愿，按处理时间由新到旧（返回新数组） */
export function sortResolvedWishes(wishes: readonly Wish[]): readonly Wish[] {
  return wishes
    .filter((w) => w.status !== 'pending')
    .sort((a, b) => (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? ''));
}
