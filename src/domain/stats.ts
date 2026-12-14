import { monthBounds } from './date';
import { sumCents } from './money';
import type { Category, CategoryKind, Transaction } from './types';

/** 某月某类型（收入/支出）按分类汇总的一项 */
export interface CategoryBreakdownItem {
  readonly categoryId: string;
  readonly amountCents: number;
  readonly ratio: number;
}

/**
 * 某月某类型（收入/支出）按分类汇总金额与占比，按金额降序（SPEC §4.5）。
 * 只统计 categoryId 指向「kind 匹配」分类的交易，且日期落在该月内；占比为该分类金额 / 当月该类型总额。
 */
export function monthCategoryBreakdown(
  transactions: readonly Transaction[],
  categories: readonly Category[],
  year: number,
  month: number,
  kind: CategoryKind,
): readonly CategoryBreakdownItem[] {
  const { first, last } = monthBounds(year, month);
  const matchingCategoryIds = new Set(categories.filter((c) => c.kind === kind).map((c) => c.id));
  const matched = transactions.filter(
    (tx) =>
      tx.type === kind &&
      tx.date >= first &&
      tx.date <= last &&
      tx.categoryId !== undefined &&
      matchingCategoryIds.has(tx.categoryId),
  );
  const totalCents = sumCents(matched.map((tx) => tx.amountCents));
  const byCategory = new Map<string, number>();
  for (const tx of matched) {
    const categoryId = tx.categoryId as string;
    byCategory.set(categoryId, (byCategory.get(categoryId) ?? 0) + tx.amountCents);
  }
  const items = Array.from(byCategory.entries(), ([categoryId, amountCents]) => ({
    categoryId,
    amountCents,
    ratio: totalCents === 0 ? 0 : amountCents / totalCents,
  }));
  return items.sort((a, b) => b.amountCents - a.amountCents);
}

/** 某月收支汇总的一项 */
export interface MonthlyTrendItem {
  readonly year: number;
  readonly month: number;
  readonly incomeCents: number;
  readonly expenseCents: number;
}

/** 按月汇总收入/支出，用于近 N 个月趋势图（SPEC §4.5） */
export function monthlyTrend(
  transactions: readonly Transaction[],
  months: readonly { readonly year: number; readonly month: number }[],
): readonly MonthlyTrendItem[] {
  return months.map(({ year, month }) => {
    const { first, last } = monthBounds(year, month);
    const inMonth = transactions.filter((tx) => tx.date >= first && tx.date <= last);
    return {
      year,
      month,
      incomeCents: sumCents(inMonth.filter((tx) => tx.type === 'income').map((tx) => tx.amountCents)),
      expenseCents: sumCents(inMonth.filter((tx) => tx.type === 'expense').map((tx) => tx.amountCents)),
    };
  });
}
