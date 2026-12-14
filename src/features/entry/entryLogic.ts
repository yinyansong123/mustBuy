import { makeLocalDate, parseLocalDate, type LocalDate, type TransactionType } from '../../domain';

/** 按本地时区平移若干天（负数为往前） */
export function shiftLocalDate(date: LocalDate, days: number): LocalDate {
  const [y, m, d] = parseLocalDate(date);
  return makeLocalDate(y, m, d + days);
}

/** 整数分转为输入框里的元字符串，去掉多余的末尾 0（用于编辑预填） */
export function centsToYuanInput(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, '0').replace(/0+$/, '');
  return fraction === '' ? String(whole) : `${whole}.${fraction}`;
}

interface HintInput {
  readonly type: TransactionType;
  readonly amountValid: boolean;
  readonly accountId: string | null;
  readonly toAccountId: string | null;
  readonly categoryId: string | null;
}

/** 「完成」不可用时给出缺失项说明，按填写顺序取第一项；全部满足返回 null */
export function getSubmitHint({ type, amountValid, accountId, toAccountId, categoryId }: HintInput): string | null {
  if (!amountValid) return '请输入金额';
  if (type === 'transfer') {
    if (accountId === null) return '请选择转出账户';
    if (toAccountId === null) return '请选择转入账户';
    if (accountId === toAccountId) return '转入转出账户不能相同';
    return null;
  }
  if (categoryId === null) return '请选择分类';
  if (accountId === null) return '请选择账户';
  return null;
}
