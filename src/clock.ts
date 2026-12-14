import { toLocalDate } from './domain';

/** 本地日历日未变化时沿用旧的 Date 引用（避免无谓重渲染），跨日则采用新时间 */
export function advanceIfDayChanged(prev: Date, next: Date): Date {
  return toLocalDate(prev) === toLocalDate(next) ? prev : next;
}

export interface ViewedMonth {
  readonly year: number;
  readonly month: number;
}

/** 正在查看的月份若就是旧的「当前月」，则随时间跟进到新的当前月；查看历史月份时保持不变 */
export function followCurrentMonth(viewed: ViewedMonth, prevNow: Date, nextNow: Date): ViewedMonth {
  const wasCurrent = viewed.year === prevNow.getFullYear() && viewed.month === prevNow.getMonth() + 1;
  if (!wasCurrent) return viewed;
  return { year: nextNow.getFullYear(), month: nextNow.getMonth() + 1 };
}
