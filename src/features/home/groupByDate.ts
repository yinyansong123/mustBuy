import { parseLocalDate, toLocalDate, type LocalDate, type Transaction } from '../../domain';

export interface TransactionGroup {
  readonly label: string;
  readonly items: readonly Transaction[];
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

/**
 * 将交易按日期分组（今天/昨天/具体日期），假定传入列表已按日期降序排列（AppData 快照即如此）。
 * 不改变交易的相对顺序，只是按连续相同日期切片。
 */
export function groupTransactionsByDate(transactions: readonly Transaction[], now: Date): readonly TransactionGroup[] {
  const today = toLocalDate(now);
  const yesterday = yesterdayOf(now);
  const currentYear = now.getFullYear();
  const groups: TransactionGroup[] = [];
  for (const tx of transactions) {
    const label = groupLabel(tx.date, today, yesterday, currentYear);
    const last = groups.at(-1);
    if (last && last.label === label) {
      groups[groups.length - 1] = { label, items: [...last.items, tx] };
    } else {
      groups.push({ label, items: [tx] });
    }
  }
  return groups;
}
