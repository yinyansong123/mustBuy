import type { Category, ColorKey } from '../domain/types';
import { COLOR_KEYS } from '../domain/types';
import { getDb } from './db';

/** 默认分类清单（SPEC 子任务 2/6 需求），顺序即导出顺序，决定色键循环与组内 order */
const SEED_EXPENSE: readonly { readonly id: string; readonly name: string; readonly icon: string }[] = [
  { id: 'seed-expense-dining', name: '餐饮', icon: '🍜' },
  { id: 'seed-expense-transport', name: '交通', icon: '🚌' },
  { id: 'seed-expense-shopping', name: '购物', icon: '🛍️' },
  { id: 'seed-expense-housing', name: '居住', icon: '🏠' },
  { id: 'seed-expense-entertainment', name: '娱乐', icon: '🎮' },
  { id: 'seed-expense-medical', name: '医疗', icon: '💊' },
  { id: 'seed-expense-education', name: '教育', icon: '📚' },
  { id: 'seed-expense-social', name: '人情', icon: '🧧' },
  { id: 'seed-expense-other', name: '其他', icon: '📦' },
];

const SEED_INCOME: readonly { readonly id: string; readonly name: string; readonly icon: string }[] = [
  { id: 'seed-income-salary', name: '工资', icon: '💰' },
  { id: 'seed-income-bonus', name: '奖金', icon: '🎁' },
  { id: 'seed-income-investment', name: '理财', icon: '📈' },
  { id: 'seed-income-sidejob', name: '兼职', icon: '🧰' },
  { id: 'seed-income-other', name: '其他', icon: '📦' },
];

/** 分类色按支出列表、收入列表的拼接顺序循环使用 8 个 ColorKey */
function colorAt(index: number): ColorKey {
  return COLOR_KEYS[index % COLOR_KEYS.length]!;
}

/** 默认分类种子数据（纯函数，不直接写库） */
export function seedDefaultCategories(): readonly Category[] {
  const expense = SEED_EXPENSE.map((item, i) => ({
    id: item.id,
    name: item.name,
    icon: item.icon,
    color: colorAt(i),
    kind: 'expense' as const,
    isSystem: true,
    order: i,
    archived: false,
  }));
  const income = SEED_INCOME.map((item, i) => ({
    id: item.id,
    name: item.name,
    icon: item.icon,
    color: colorAt(SEED_EXPENSE.length + i),
    kind: 'income' as const,
    isSystem: true,
    order: i,
    archived: false,
  }));
  return [...expense, ...income];
}

/** 首次使用时写入默认分类；categories 表非空则跳过 */
export async function ensureSeeded(): Promise<void> {
  const db = await getDb();
  const existing = await db.count('categories');
  if (existing > 0) return;
  const tx = db.transaction('categories', 'readwrite');
  await Promise.all([...seedDefaultCategories().map((c) => tx.store.put(c)), tx.done]);
}
