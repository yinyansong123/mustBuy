import { parseLocalDate, type Account, type Category, type ColorKey, type LocalDate, type Transaction } from '../../domain';

export interface TransactionDescription {
  readonly icon: string;
  readonly title: string;
  /** 分类色键；转账与未知分类为 null（使用中性色） */
  readonly colorKey: ColorKey | null;
  /** 发生账户名；转账的账户已写在标题里，此处为空串 */
  readonly accountLabel: string;
}

const UNKNOWN_ACCOUNT = '未知账户';
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'] as const;

/** 生成交易的展示信息：图标、标题、分类色与账户名 */
export function describeTransaction(
  tx: Transaction,
  accounts: readonly Account[],
  categories: readonly Category[],
): TransactionDescription {
  if (tx.type === 'transfer') {
    const from = accounts.find((a) => a.id === tx.accountId)?.name ?? UNKNOWN_ACCOUNT;
    const to = accounts.find((a) => a.id === tx.toAccountId)?.name ?? UNKNOWN_ACCOUNT;
    return { icon: '🔁', title: `${from} → ${to}`, colorKey: null, accountLabel: '' };
  }
  const category = categories.find((c) => c.id === tx.categoryId);
  const account = accounts.find((a) => a.id === tx.accountId);
  return {
    icon: category?.icon ?? '📦',
    title: category?.name ?? '未知分类',
    colorKey: category?.color ?? null,
    accountLabel: account?.name ?? UNKNOWN_ACCOUNT,
  };
}

/** 「2024年3月2日 周六」 */
export function formatLongDate(date: LocalDate): string {
  const [year, month, day] = parseLocalDate(date);
  const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()];
  return `${year}年${month}月${day}日 周${weekday}`;
}
