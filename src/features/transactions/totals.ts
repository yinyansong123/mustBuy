import { formatCents, type Transaction } from '../../domain';

export interface IncomeExpense {
  readonly incomeCents: number;
  readonly expenseCents: number;
}

/** 汇总一组交易的收入与支出；转账不计入任何一方 */
export function sumIncomeExpense(transactions: readonly Transaction[]): IncomeExpense {
  let incomeCents = 0;
  let expenseCents = 0;
  for (const tx of transactions) {
    if (tx.type === 'income') incomeCents += tx.amountCents;
    else if (tx.type === 'expense') expenseCents += tx.amountCents;
  }
  return { incomeCents, expenseCents };
}

/** 小计文案：「支 ¥123.00 · 收 ¥50.00」，金额为 0 的部分省略，两者皆 0 时为空串 */
export function formatSubtotal(incomeCents: number, expenseCents: number): string {
  const parts: string[] = [];
  if (expenseCents > 0) parts.push(`支 ${formatCents(expenseCents)}`);
  if (incomeCents > 0) parts.push(`收 ${formatCents(incomeCents)}`);
  return parts.join(' · ');
}
