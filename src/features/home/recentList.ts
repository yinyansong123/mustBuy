import { isInMonth, type CategoryKind, type Transaction } from '../../domain';
import { sortRecentFirst } from '../transactions/filterTransactions';

export interface RecentQuery {
  readonly kind: CategoryKind;
  /** 选中的分类；null 表示不筛选 */
  readonly categoryId: string | null;
  readonly year: number;
  readonly month: number;
  readonly limit: number;
}

/** 首页最近交易的候选池（未截断）：无分类筛选时为全部；选中分类时为该月该类型该分类，均按最新在前 */
export function selectRecentPool(transactions: readonly Transaction[], query: RecentQuery): readonly Transaction[] {
  const sorted = sortRecentFirst(transactions);
  const { categoryId } = query;
  if (categoryId === null) return sorted;
  return sorted.filter((t) => t.type === query.kind && t.categoryId === categoryId && isInMonth(t.date, query.year, query.month));
}

/** 首页最近交易：候选池截断到 limit 条 */
export function selectRecent(transactions: readonly Transaction[], query: RecentQuery): readonly Transaction[] {
  return selectRecentPool(transactions, query).slice(0, query.limit);
}
