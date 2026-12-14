import { validateAccount } from './account';
import { validateCategory } from './category';
import { compactLocalDate } from './date';
import { isIsoString, isRecord } from './text';
import { validateTransaction } from './transaction';
import type { Account, Backup, Category, Transaction, ValidationResult, Wish } from './types';
import { validateWish } from './wish';

export const BACKUP_APP = 'mustbuy';
export const BACKUP_VERSION = 1;

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** 生成备份对象 */
export function createBackup(
  accounts: readonly Account[],
  categories: readonly Category[],
  transactions: readonly Transaction[],
  wishes: readonly Wish[],
  now: Date,
): Backup {
  return buildBackup(now.toISOString(), accounts, categories, transactions, wishes);
}

/** 序列化备份为 JSON 文本 */
export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 2);
}

/** 备份文件名：mustbuy-backup-YYYYMMDD.json（本地日期） */
export function backupFileName(now: Date): string {
  return `mustbuy-backup-${compactLocalDate(now)}.json`;
}

/** 逐个校验账户，并检查 id 不重复 */
function validateAccountsList(list: unknown): ValidationResult<readonly Account[]> {
  if (!Array.isArray(list)) return fail('缺少账户列表');
  const result: Account[] = [];
  for (const [i, item] of list.entries()) {
    const r = validateAccount(item);
    if (!r.ok) return fail(`第 ${i + 1} 个账户：${r.error}`);
    if (result.some((a) => a.id === r.value.id)) return fail(`第 ${i + 1} 个账户：id 重复`);
    result.push(r.value);
  }
  return { ok: true, value: result };
}

/** 逐个校验分类，并检查 id 不重复 */
function validateCategoriesList(list: unknown): ValidationResult<readonly Category[]> {
  if (!Array.isArray(list)) return fail('缺少分类列表');
  const result: Category[] = [];
  for (const [i, item] of list.entries()) {
    const r = validateCategory(item);
    if (!r.ok) return fail(`第 ${i + 1} 个分类：${r.error}`);
    if (result.some((c) => c.id === r.value.id)) return fail(`第 ${i + 1} 个分类：id 重复`);
    result.push(r.value);
  }
  return { ok: true, value: result };
}

/**
 * 逐条校验交易，检查引用的账户/分类存在于本次备份内，并检查 id 不重复。
 * 不要求账户处于未归档状态，因为账户可能在记账之后才被归档。
 */
function validateTransactionsList(
  list: unknown,
  accounts: readonly Account[],
  categories: readonly Category[],
): ValidationResult<readonly Transaction[]> {
  if (!Array.isArray(list)) return fail('缺少交易列表');
  const seen = new Set<string>();
  const result: Transaction[] = [];
  for (const [i, item] of list.entries()) {
    const r = validateTransaction(item, accounts, categories, { requireUnarchivedAccounts: false });
    if (!r.ok) return fail(`第 ${i + 1} 条记录：${r.error}`);
    if (seen.has(r.value.id)) return fail(`第 ${i + 1} 条记录：id 重复`);
    seen.add(r.value.id);
    result.push(r.value);
  }
  return { ok: true, value: result };
}

/** 逐个校验心愿，并检查 id 不重复；旧备份没有该字段，视为空列表 */
function validateWishesList(list: unknown): ValidationResult<readonly Wish[]> {
  if (list === undefined) return { ok: true, value: [] };
  if (!Array.isArray(list)) return fail('心愿列表格式不正确');
  const seen = new Set<string>();
  const result: Wish[] = [];
  for (const [i, item] of list.entries()) {
    const r = validateWish(item);
    if (!r.ok) return fail(`第 ${i + 1} 个心愿：${r.error}`);
    if (seen.has(r.value.id)) return fail(`第 ${i + 1} 个心愿：id 重复`);
    seen.add(r.value.id);
    result.push(r.value);
  }
  return { ok: true, value: result };
}

/** 校验任意值是否为合法备份；通过时返回去除多余字段后的规范备份 */
export function validateBackup(value: unknown): ValidationResult<Backup> {
  if (!isRecord(value)) return fail('文件内容不是有效的备份');
  if (value.app !== BACKUP_APP) return fail('这不是墨账的备份文件');
  if (value.version !== BACKUP_VERSION) return fail('不支持的备份版本');
  if (!isIsoString(value.exportedAt)) return fail('备份时间不正确');
  const accounts = validateAccountsList(value.accounts);
  if (!accounts.ok) return accounts;
  const categories = validateCategoriesList(value.categories);
  if (!categories.ok) return categories;
  const transactions = validateTransactionsList(value.transactions, accounts.value, categories.value);
  if (!transactions.ok) return transactions;
  const wishes = validateWishesList(value.wishes);
  if (!wishes.ok) return wishes;
  return {
    ok: true,
    value: buildBackup(value.exportedAt, accounts.value, categories.value, transactions.value, wishes.value),
  };
}

const buildBackup = (
  exportedAt: string,
  accounts: readonly Account[],
  categories: readonly Category[],
  transactions: readonly Transaction[],
  wishes: readonly Wish[],
): Backup => ({ app: BACKUP_APP, version: BACKUP_VERSION, exportedAt, accounts, categories, transactions, wishes });

/** 解析 JSON 文本并校验 */
export function parseBackup(text: string): ValidationResult<Backup> {
  try {
    return validateBackup(JSON.parse(text) as unknown);
  } catch {
    return fail('文件不是有效的 JSON');
  }
}
