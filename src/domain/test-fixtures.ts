import type { Account, Category, Transaction, Wish } from './types';

/** 构造测试用账户 */
export function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 'acc1',
    name: '现金',
    icon: '💵',
    color: 'sage',
    type: 'cash',
    initialBalanceCents: 0,
    order: 0,
    archived: false,
    createdAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/** 构造测试用分类 */
export function makeCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: 'cat1',
    name: '餐饮',
    icon: '🍜',
    color: 'terracotta',
    kind: 'expense',
    isSystem: true,
    order: 0,
    archived: false,
    ...overrides,
  };
}

/** 构造测试用交易，默认是一笔合法的支出 */
export function makeTransaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx1',
    type: 'expense',
    amountCents: 1000,
    date: '2024-01-01',
    accountId: 'acc1',
    categoryId: 'cat1',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/** 构造测试用心愿，默认是一条待决定、有预估价的心愿 */
export function makeWish(overrides: Partial<Wish> = {}): Wish {
  return {
    id: 'wish1',
    name: '机械键盘',
    estimatedCents: 59900,
    status: 'pending',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    resolvedAt: null,
    ...overrides,
  };
}
