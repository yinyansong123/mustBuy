import { isValidLocalDate } from './date';
import { yuanToCents } from './money';
import { graphemeLength } from './text';
import { NOTE_MAX } from './transaction';
import type { Account, Category, LocalDate, TransactionType, Transaction, ValidationResult } from './types';

/** 固定表头顺序（SPEC §4.7） */
export const EXCEL_HEADERS = ['日期', '类型', '金额', '分类', '账户', '转入账户', '备注'] as const;
export type ExcelHeader = (typeof EXCEL_HEADERS)[number];

/** 一行导出/导入数据，键为固定表头 */
export type ExcelRow = Readonly<Record<ExcelHeader, string>>;

/** 导入时用于写入数据库的交易草稿（不含 id/createdAt/updatedAt，由调用方补全） */
export interface TransactionInput {
  readonly type: TransactionType;
  readonly amountCents: number;
  readonly date: LocalDate;
  readonly accountId: string;
  readonly toAccountId?: string;
  readonly categoryId?: string;
  readonly note?: string;
}

const TYPE_TO_LABEL: Record<TransactionType, string> = { expense: '支出', income: '收入', transfer: '转账' };
const LABEL_TO_TYPE: Record<string, TransactionType> = { 支出: 'expense', 收入: 'income', 转账: 'transfer' };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** 校验导入行的备注是否超过字数上限，空字符串视为无备注 */
function validateNote(note: string, rowIndex: number): ValidationResult<string | undefined> {
  if (note === '') return { ok: true, value: undefined };
  if (graphemeLength(note) > NOTE_MAX) return fail(`第 ${rowIndex} 行：备注超过 ${NOTE_MAX} 字`);
  return { ok: true, value: note };
}

/** 整数分转为两位小数的元字符串，例如 12345 → "123.45" */
function centsToYuanString(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;
  return `${whole}.${String(fraction).padStart(2, '0')}`;
}

/** 将交易转换为一行导出数据 */
export function transactionToRow(
  tx: Transaction,
  accounts: readonly Account[],
  categories: readonly Category[],
): ExcelRow {
  const accountName = accounts.find((a) => a.id === tx.accountId)?.name ?? '';
  const toAccountName = tx.type === 'transfer' ? accounts.find((a) => a.id === tx.toAccountId)?.name ?? '' : '';
  const categoryName = tx.type === 'transfer' ? '' : categories.find((c) => c.id === tx.categoryId)?.name ?? '';
  return {
    日期: tx.date,
    类型: TYPE_TO_LABEL[tx.type],
    金额: centsToYuanString(tx.amountCents),
    分类: categoryName,
    账户: accountName,
    转入账户: toAccountName,
    备注: tx.note ?? '',
  };
}

/** 将一行导入数据逐项校验并转换为可写入的交易草稿（SPEC §4.7），rowIndex 为从 1 开始的行号 */
export function rowToTransaction(
  row: ExcelRow,
  accounts: readonly Account[],
  categories: readonly Category[],
  rowIndex: number,
): ValidationResult<TransactionInput> {
  const date = row.日期;
  if (!isValidLocalDate(date)) return fail(`第 ${rowIndex} 行：日期格式不正确`);

  const type = LABEL_TO_TYPE[row.类型];
  if (!type) return fail(`第 ${rowIndex} 行：类型只能是 支出/收入/转账`);

  const amountCents = yuanToCents(row.金额);
  if (amountCents === null || amountCents <= 0) return fail(`第 ${rowIndex} 行：金额不合法`);

  const accountName = row.账户.trim();
  const account = accounts.find((a) => a.name === accountName);
  if (!account) return fail(`第 ${rowIndex} 行：账户「${accountName}」不存在`);

  return type === 'transfer'
    ? rowToTransferInput(row, accounts, account.id, date, amountCents, rowIndex)
    : rowToCategorizedInput(row, categories, type, account.id, date, amountCents, rowIndex);
}

function rowToTransferInput(
  row: ExcelRow,
  accounts: readonly Account[],
  accountId: string,
  date: LocalDate,
  amountCents: number,
  rowIndex: number,
): ValidationResult<TransactionInput> {
  const toAccountName = row.转入账户.trim();
  if (toAccountName === '') return fail(`第 ${rowIndex} 行：缺少转入账户`);
  const toAccount = accounts.find((a) => a.name === toAccountName);
  if (!toAccount) return fail(`第 ${rowIndex} 行：账户「${toAccountName}」不存在`);
  if (toAccount.id === accountId) return fail(`第 ${rowIndex} 行：转入账户不能与转出账户相同`);
  const note = row.备注.trim();
  const noteResult = validateNote(note, rowIndex);
  if (!noteResult.ok) return noteResult;
  const base = { type: 'transfer' as const, amountCents, date, accountId, toAccountId: toAccount.id };
  return { ok: true, value: noteResult.value === undefined ? base : { ...base, note: noteResult.value } };
}

function rowToCategorizedInput(
  row: ExcelRow,
  categories: readonly Category[],
  type: 'expense' | 'income',
  accountId: string,
  date: LocalDate,
  amountCents: number,
  rowIndex: number,
): ValidationResult<TransactionInput> {
  const categoryName = row.分类.trim();
  if (categoryName === '') return fail(`第 ${rowIndex} 行：缺少分类`);
  const category = categories.find((c) => c.name === categoryName && c.kind === type);
  if (!category) return fail(`第 ${rowIndex} 行：分类「${categoryName}」不存在`);
  const note = row.备注.trim();
  const noteResult = validateNote(note, rowIndex);
  if (!noteResult.ok) return noteResult;
  const base = { type, amountCents, date, accountId, categoryId: category.id };
  return { ok: true, value: noteResult.value === undefined ? base : { ...base, note: noteResult.value } };
}
