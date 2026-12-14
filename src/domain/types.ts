/** 本地日期字符串，格式 YYYY-MM-DD */
export type LocalDate = string;

/** 分类色键，对应 SPEC §5.2 的 8 种颜色，与 `src/styles/tokens.css` 的 `--color-*` 变量一一对应 */
export const COLOR_KEYS = ['sage', 'terracotta', 'ochre', 'slate', 'plum', 'sand', 'teal', 'graphite'] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

/** 账户类型：现金 / 储蓄卡 / 信用卡（仅影响 UI 展示文案，余额公式统一） */
export const ACCOUNT_TYPES = ['cash', 'debit', 'credit'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** 账户 */
export interface Account {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly color: ColorKey;
  readonly type: AccountType;
  readonly initialBalanceCents: number;
  readonly order: number;
  readonly archived: boolean;
  readonly createdAt: string;
}

/** 分类类型：支出 / 收入 */
export const CATEGORY_KINDS = ['expense', 'income'] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

/** 分类 */
export interface Category {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly color: ColorKey;
  readonly kind: CategoryKind;
  readonly isSystem: boolean;
  readonly order: number;
  readonly archived: boolean;
}

/** 交易类型：支出 / 收入 / 转账 */
export const TRANSACTION_TYPES = ['expense', 'income', 'transfer'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** 交易 */
export interface Transaction {
  readonly id: string;
  readonly type: TransactionType;
  /** 金额，正整数分 */
  readonly amountCents: number;
  readonly date: LocalDate;
  /** expense/income 为发生账户；transfer 为转出账户 */
  readonly accountId: string;
  /** 仅 transfer 必填，且不可等于 accountId */
  readonly toAccountId?: string;
  /** 仅 expense/income 必填 */
  readonly categoryId?: string;
  /** 备注，≤200 字 */
  readonly note?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** 心愿状态：待决定 / 已买 / 已放弃 */
export const WISH_STATUSES = ['pending', 'bought', 'abandoned'] as const;
export type WishStatus = (typeof WISH_STATUSES)[number];

/** 心愿：临时想买的东西，先记下来冷静一段时间再决定 */
export interface Wish {
  readonly id: string;
  readonly name: string;
  /** 预估价格，正整数分；未填写为 null */
  readonly estimatedCents: number | null;
  /** 备注，≤200 字；为空时省略 */
  readonly note?: string;
  readonly status: WishStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** 变为已买/已放弃的时间；待决定时为 null */
  readonly resolvedAt: string | null;
}

/** 元数据 */
export interface Meta {
  readonly lastBackupAt: string | null;
}

/** 备份文件结构（SPEC §4.6） */
export interface Backup {
  readonly app: 'mustbuy';
  readonly version: 1;
  readonly exportedAt: string;
  readonly accounts: readonly Account[];
  readonly categories: readonly Category[];
  readonly transactions: readonly Transaction[];
  /** 导入旧备份时缺省视为空；输出的备份始终包含 */
  readonly wishes: readonly Wish[];
}

/** 校验结果 */
export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };
