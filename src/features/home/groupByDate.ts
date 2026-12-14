import { parseLocalDate, toLocalDate, type LocalDate, type Transaction } from '../../domain';
import { sumIncomeExpense, type IncomeExpense } from '../transactions/totals';

export interface TransactionGroup {
  readonly label: string;
  /** 分组日期 YYYY-MM-DD，可作为稳定 key */
  readonly dateKey: LocalDate;
  readonly items: readonly Transaction[];
  /** 当日收入合计（不含转账） */
  readonly incomeCents: number;
  /** 当日支出合计（不含转账） */
  readonly expenseCents: number;
}

/** 今天的前一天（本地日历日，正确处理月/年边界与 DST，不做 UTC 毫秒截断） */
function yesterdayOf(today: Date): LocalDate {
  const d = new Date(today);
  d.setDate(d.getDate() - 1);
  return toLocalDate(d);
}

/** 日期分组标题：今天 / 昨天 / 具体日期（跨年时带年份） */
function groupLabel(date: LocalDate, today: LocalDate, yesterday: LocalDate, currentYear: number): string {
  if (date === today) return '今天';
  if (date === yesterday) return '昨天';
  const [year, month, day] = parseLocalDate(date);
  return year === currentYear ? `${month}月${day}日` : `${year}年${month}月${day}日`;
}

/** 按日期汇总完整列表的收支，仅统计 wanted 中出现的日期 */
function totalsByDate(full: readonly Transaction[], wanted: ReadonlySet<LocalDate>): ReadonlyMap<LocalDate, IncomeExpense> {
  const byDate = new Map<LocalDate, Transaction[]>();
  for (const tx of full) {
    if (!wanted.has(tx.date)) continue;
    const list = byDate.get(tx.date);
    if (list) list.push(tx);
    else byDate.set(tx.date, [tx]);
  }
  return new Map([...byDate].map(([date, list]) => [date, sumIncomeExpense(list)]));
}

/**
 * 将交易按日期分组（今天/昨天/具体日期），假定传入列表已按日期降序排列。
 * 不改变交易的相对顺序，只是按连续相同日期切片。
 * 小计默认按分组内的交易计算；列表被截断时传入 fullList（同一筛选条件下的完整列表），
 * 则每组小计取自该日在完整列表中的全部交易，避免被截断的一天小计偏小。
 */
export function groupTransactionsByDate(
  transactions: readonly Transaction[],
  now: Date,
  fullList?: readonly Transaction[],
): readonly TransactionGroup[] {
  const today = toLocalDate(now);
  const yesterday = yesterdayOf(now);
  const currentYear = now.getFullYear();
  const buckets: { dateKey: LocalDate; items: Transaction[] }[] = [];
  for (const tx of transactions) {
    const last = buckets.at(-1);
    if (last && last.dateKey === tx.date) last.items.push(tx);
    else buckets.push({ dateKey: tx.date, items: [tx] });
  }
  const fullTotals = fullList ? totalsByDate(fullList, new Set(buckets.map((b) => b.dateKey))) : null;
  return buckets.map(({ dateKey, items }) => ({
    label: groupLabel(dateKey, today, yesterday, currentYear),
    dateKey,
    items,
    ...(fullTotals?.get(dateKey) ?? sumIncomeExpense(items)),
  }));
}
