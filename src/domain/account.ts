import { graphemeLength, isIsoString, isRecord } from './text';
import { signedAmountCents } from './transaction';
import { AMOUNT_CENTS_MAX, sumCents } from './money';
import {
  ACCOUNT_TYPES,
  COLOR_KEYS,
  type Account,
  type AccountType,
  type ColorKey,
  type Transaction,
  type ValidationResult,
} from './types';

/** 账户名称最大字数（SPEC §3 Account.name） */
export const ACCOUNT_NAME_MAX = 20;

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const isAccountType = (v: unknown): v is AccountType => (ACCOUNT_TYPES as readonly string[]).includes(v as string);

/** 新建 / 编辑账户表单提交的字段 */
export interface AccountDraft {
  readonly name: string;
  readonly icon: string;
  readonly color: ColorKey;
  readonly type: AccountType;
  readonly initialBalanceCents: number;
}

/** 校验并规范化账户表单字段：去掉名称首尾空白 */
export function validateAccountDraft(v: unknown): ValidationResult<AccountDraft> {
  if (!isRecord(v)) return fail('账户格式不正确');
  const name = typeof v.name === 'string' ? v.name.trim() : '';
  if (graphemeLength(name) < 1 || graphemeLength(name) > ACCOUNT_NAME_MAX) {
    return fail(`名称需为 1–${ACCOUNT_NAME_MAX} 字`);
  }
  const icon = typeof v.icon === 'string' ? v.icon.trim() : '';
  if (graphemeLength(icon) !== 1) return fail('请选择一个 emoji 图标');
  if (!COLOR_KEYS.includes(v.color as ColorKey)) return fail('颜色不正确');
  if (!isAccountType(v.type)) return fail('账户类型需为现金、储蓄卡或信用卡');
  if (
    typeof v.initialBalanceCents !== 'number' ||
    !Number.isSafeInteger(v.initialBalanceCents) ||
    Math.abs(v.initialBalanceCents) >= AMOUNT_CENTS_MAX
  ) {
    return fail('起始余额必须为整数分');
  }
  return {
    ok: true,
    value: { name, icon, color: v.color as ColorKey, type: v.type, initialBalanceCents: v.initialBalanceCents },
  };
}

/** 校验完整的 Account（用于备份导入） */
export function validateAccount(v: unknown): ValidationResult<Account> {
  if (!isRecord(v)) return fail('账户格式不正确');
  if (typeof v.id !== 'string' || v.id.length === 0) return fail('缺少账户 id');
  const draft = validateAccountDraft(v);
  if (!draft.ok) return draft;
  if (typeof v.order !== 'number' || !Number.isInteger(v.order)) return fail('排序值不正确');
  if (typeof v.archived !== 'boolean') return fail('归档标记不正确');
  if (!isIsoString(v.createdAt)) return fail('创建时间不正确');
  return { ok: true, value: { ...draft.value, id: v.id, order: v.order, archived: v.archived, createdAt: v.createdAt } };
}

/** 由表单字段创建 Account */
export function createAccount(
  draft: AccountDraft,
  opts: { readonly id: string; readonly order: number; readonly now: Date },
): Account {
  return { ...draft, id: opts.id, order: opts.order, archived: false, createdAt: opts.now.toISOString() };
}

/** 用表单字段更新 Account，保留 id、排序、归档状态与创建时间 */
export function applyAccountDraft(account: Account, draft: AccountDraft): Account {
  return { ...account, ...draft };
}

/** 按 order 升序排列（返回新数组） */
export function sortAccountsByOrder(accounts: readonly Account[]): readonly Account[] {
  return [...accounts].sort((a, b) => a.order - b.order);
}

/** 排在最后的新 order 值 */
export function nextAccountOrder(accounts: readonly Account[]): number {
  return accounts.reduce((max, a) => Math.max(max, a.order), -1) + 1;
}

/** 将某账户上移（-1）或下移（1），返回新的 id 顺序；越界时顺序不变 */
export function moveAccount(accounts: readonly Account[], id: string, direction: -1 | 1): readonly string[] {
  const ids = sortAccountsByOrder(accounts).map((a) => a.id);
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  return ids.map((x, i) => (i === from ? ids[to]! : i === to ? ids[from]! : x));
}

/**
 * 账户余额（SPEC §4.4）：
 * initialBalanceCents + Σincome − Σexpense − Σ转出 + Σ转入，统一公式，信用卡不做特殊分支。
 */
export function accountBalanceCents(account: Account, transactions: readonly Transaction[]): number {
  return account.initialBalanceCents + sumCents(transactions.map((tx) => signedAmountCents(tx, account.id)));
}

/** 总资产：各账户余额直接求和（信用卡欠款已是负数） */
export function totalAssetsCents(accounts: readonly Account[], transactions: readonly Transaction[]): number {
  return sumCents(accounts.map((a) => accountBalanceCents(a, transactions)));
}
