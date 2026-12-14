import { isValidLocalDate } from './date';
import { AMOUNT_CENTS_MAX } from './money';
import { graphemeLength, isIsoString, isRecord } from './text';
import {
  TRANSACTION_TYPES,
  type Account,
  type Category,
  type Transaction,
  type TransactionType,
  type ValidationResult,
} from './types';

/** 备注最大字数（SPEC §3 Transaction.note） */
export const NOTE_MAX = 200;

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

const isTransactionType = (v: unknown): v is TransactionType =>
  (TRANSACTION_TYPES as readonly string[]).includes(v as string);

/** 校验 validateTransaction 时是否要求引用的账户必须处于未归档状态 */
export interface ValidateTransactionOptions {
  /**
   * 默认 true：新建/编辑交易时，发生账户与转入账户都必须存在且未归档。
   * 校验备份文件中的历史交易时传 false：只要求账户存在于备份内，不要求未归档，
   * 因为账户可能在记账之后才被归档。
   */
  readonly requireUnarchivedAccounts?: boolean;
}

function findUsableAccount(
  accounts: readonly Account[],
  id: string,
  requireUnarchived: boolean,
): Account | undefined {
  return accounts.find((a) => a.id === id && (!requireUnarchived || !a.archived));
}

/** 校验任意输入是否为合法的完整交易记录（SPEC §4.3） */
export function validateTransaction(
  input: unknown,
  accounts: readonly Account[],
  categories: readonly Category[],
  opts: ValidateTransactionOptions = {},
): ValidationResult<Transaction> {
  const requireUnarchived = opts.requireUnarchivedAccounts ?? true;
  if (!isRecord(input)) return fail('交易记录格式不正确');
  if (typeof input.id !== 'string' || input.id.length === 0) return fail('缺少交易 id');
  if (!isTransactionType(input.type)) return fail('交易类型需为支出、收入或转账');
  if (
    typeof input.amountCents !== 'number' ||
    !Number.isSafeInteger(input.amountCents) ||
    input.amountCents <= 0 ||
    input.amountCents >= AMOUNT_CENTS_MAX
  ) {
    return fail('金额必须为正整数（分）');
  }
  if (!isValidLocalDate(input.date)) return fail('日期格式不正确');
  if (typeof input.accountId !== 'string' || input.accountId.length === 0) return fail('缺少账户');
  if (!findUsableAccount(accounts, input.accountId, requireUnarchived)) return fail('账户不存在或已归档');

  const typed = input.type === 'transfer'
    ? validateTransferFields(input, accounts, requireUnarchived)
    : validateCategorizedFields(input, categories);
  if (!typed.ok) return typed;

  if (input.note !== undefined && (typeof input.note !== 'string' || graphemeLength(input.note) > NOTE_MAX)) {
    return fail(`备注需为不超过 ${NOTE_MAX} 字的文本`);
  }
  if (!isIsoString(input.createdAt)) return fail('创建时间不正确');
  if (!isIsoString(input.updatedAt)) return fail('更新时间不正确');

  const base = {
    id: input.id,
    type: input.type,
    amountCents: input.amountCents,
    date: input.date,
    accountId: input.accountId,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  };
  const value: Transaction = typeof input.note === 'string' ? { ...base, ...typed.value, note: input.note } : { ...base, ...typed.value };
  return { ok: true, value };
}

/** transfer 类型字段校验：必须有合法 toAccountId，不应有 categoryId */
function validateTransferFields(
  input: Record<string, unknown>,
  accounts: readonly Account[],
  requireUnarchived: boolean,
): ValidationResult<{ readonly toAccountId: string }> {
  if (input.categoryId !== undefined) return fail('转账记录不应填写分类');
  if (typeof input.toAccountId !== 'string' || input.toAccountId.length === 0) return fail('转账必须选择转入账户');
  if (input.toAccountId === input.accountId) return fail('转入账户不能与转出账户相同');
  if (!findUsableAccount(accounts, input.toAccountId, requireUnarchived)) return fail('转入账户不存在或已归档');
  return { ok: true, value: { toAccountId: input.toAccountId } };
}

/** expense/income 类型字段校验：必须有合法 categoryId，且分类类型与交易类型一致 */
function validateCategorizedFields(
  input: Record<string, unknown>,
  categories: readonly Category[],
): ValidationResult<{ readonly categoryId: string }> {
  if (input.toAccountId !== undefined) return fail('该类型不应填写转入账户');
  if (typeof input.categoryId !== 'string' || input.categoryId.length === 0) return fail('缺少分类');
  const category = categories.find((c) => c.id === input.categoryId);
  if (!category) return fail('分类不存在');
  if (category.kind !== input.type) return fail('分类与交易类型不匹配');
  return { ok: true, value: { categoryId: input.categoryId } };
}

const ACCOUNT_DELETED = '无法撤销：原账户已被删除';
const CATEGORY_DELETED = '无法撤销：原分类已被删除';

/**
 * 校验撤销删除时要还原的交易：保留原有 createdAt/updatedAt；
 * 引用的账户/分类若已被删除则给出明确原因，账户已归档仍允许还原。
 */
export function validateRestoredTransaction(
  tx: Transaction,
  accounts: readonly Account[],
  categories: readonly Category[],
): ValidationResult<Transaction> {
  const accountExists = (id: string | undefined) => accounts.some((a) => a.id === id);
  if (!accountExists(tx.accountId)) return fail(ACCOUNT_DELETED);
  if (tx.type === 'transfer') {
    if (!accountExists(tx.toAccountId)) return fail(ACCOUNT_DELETED);
  } else if (!categories.some((c) => c.id === tx.categoryId)) {
    return fail(CATEGORY_DELETED);
  }
  return validateTransaction(tx, accounts, categories, { requireUnarchivedAccounts: false });
}

/**
 * 交易对某账户的带符号金额：income 为正、expense 为负；
 * transfer 对转出账户为负、对转入账户为正，与账户无关时为 0。
 */
export function signedAmountCents(tx: Transaction, accountId: string): number {
  if (tx.type === 'income') return tx.accountId === accountId ? tx.amountCents : 0;
  if (tx.type === 'expense') return tx.accountId === accountId ? -tx.amountCents : 0;
  if (tx.accountId === accountId) return -tx.amountCents;
  if (tx.toAccountId === accountId) return tx.amountCents;
  return 0;
}
