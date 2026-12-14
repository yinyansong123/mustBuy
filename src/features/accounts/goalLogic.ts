import { AMOUNT_CENTS_MAX } from '../../domain';
import type { KeyValueStore } from '../entry/lastUsed';

/** 默认储蓄目标：150 万元（单位：分） */
export const DEFAULT_GOAL_CENTS = 1_500_000_00;

const STORAGE_KEY = 'mustbuy.savingsGoal';

export interface GoalProgress {
  /** 进度条填充比例，限制在 0–1 */
  readonly ratio: number;
  /** 完成百分比，保留一位小数，如 "12.3"；负资产按 0 处理，超额时可大于 100 */
  readonly percentText: string;
  /** 距离目标还差多少（分），已达成时为 0 */
  readonly remainingCents: number;
  readonly reached: boolean;
}

/** 目标额度需为正的安全整数分 */
function isValidGoal(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= AMOUNT_CENTS_MAX;
}

/** 读取目标额度；未设置或数据异常时回退到默认值 */
export function loadGoalCents(store: KeyValueStore | null): number {
  if (!store) return DEFAULT_GOAL_CENTS;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_GOAL_CENTS;
    const parsed: unknown = JSON.parse(raw);
    return isValidGoal(parsed) ? parsed : DEFAULT_GOAL_CENTS;
  } catch {
    return DEFAULT_GOAL_CENTS;
  }
}

/** 写入目标额度；非法值或存储不可用时返回 false */
export function saveGoalCents(store: KeyValueStore | null, goalCents: number): boolean {
  if (!store || !isValidGoal(goalCents)) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(goalCents));
    return true;
  } catch {
    return false;
  }
}

/** 计算总资产相对目标的进度；全程整数运算，百分比截断到一位小数 */
export function goalProgress(totalCents: number, goalCents: number): GoalProgress {
  const positive = Math.max(0, totalCents);
  const permille = Math.floor((positive * 1000) / goalCents);
  return {
    ratio: Math.min(1, positive / goalCents),
    percentText: (permille / 10).toFixed(1),
    remainingCents: Math.max(0, goalCents - positive),
    reached: positive >= goalCents,
  };
}
