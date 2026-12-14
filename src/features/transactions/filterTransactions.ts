import type { Account, Category, Transaction } from '../../domain';

export interface LedgerFilter {
  /** 搜索词，空格分隔，所有词都需命中备注/分类名/账户名之一 */
  readonly query: string;
  /** 账户筛选；转账的转出与转入账户均算命中。null 表示全部 */
  readonly accountId: string | null;
}

/** 与数据层一致的排序：日期降序，同日按创建时间降序（不修改入参） */
export function sortRecentFirst(transactions: readonly Transaction[]): readonly Transaction[] {
  return [...transactions].sort((a, b) =>
    a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date),
  );
}

function searchableText(tx: Transaction, accounts: readonly Account[], categories: readonly Category[]): string {
  const names = [
    tx.note ?? '',
    categories.find((c) => c.id === tx.categoryId)?.name ?? '',
    accounts.find((a) => a.id === tx.accountId)?.name ?? '',
    accounts.find((a) => a.id === tx.toAccountId)?.name ?? '',
  ];
  return names.join('\n').toLowerCase();
}

/** 按账户与搜索词筛选交易，保持原有顺序 */
export function filterTransactions(
  transactions: readonly Transaction[],
  filter: LedgerFilter,
  accounts: readonly Account[],
  categories: readonly Category[],
): readonly Transaction[] {
  const terms = filter.query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0 && filter.accountId === null) return transactions;
  return transactions.filter((tx) => {
    if (filter.accountId !== null && tx.accountId !== filter.accountId && tx.toAccountId !== filter.accountId) {
      return false;
    }
    if (terms.length === 0) return true;
    const text = searchableText(tx, accounts, categories);
    return terms.every((term) => text.includes(term));
  });
}
