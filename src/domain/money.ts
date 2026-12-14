/**
 * 用户输入的元金额格式：整数部分任意位数，小数部分 0–2 位，不允许负号、不允许空串。
 * 例如 "123"、"123.4"、"123.45" 合法，"-1"、"1.234"、""、"abc" 非法。
 */
const YUAN_INPUT_RE = /^(\d+)(?:\.(\d{1,2}))?$/;

/** 将用户输入的元字符串解析为整数分；非法输入返回 null */
export function yuanToCents(input: string): number | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (trimmed === '') return null;
  const match = YUAN_INPUT_RE.exec(trimmed);
  if (!match) return null;
  const whole = match[1] ?? '';
  const fraction = match[2] ?? '';
  const centsFraction = fraction.length === 1 ? Number(fraction) * 10 : fraction.length === 2 ? Number(fraction) : 0;
  return Number(whole) * 100 + centsFraction;
}

/** 金额 / 余额安全上限（分），对应 10 亿元；超过此值视为明显不合理的输入 */
export const AMOUNT_CENTS_MAX = 1_000_000_000_00;

/** 整数分累加，全程整数运算，避免浮点误差 */
export function sumCents(amounts: readonly number[]): number {
  return amounts.reduce((sum, amount) => sum + amount, 0);
}

/** 格式化为 ¥123.45 形式，整数部分带千位分隔符；负数在 ¥ 前加负号 */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const fraction = abs % 100;
  const wholeWithSeparators = whole.toLocaleString('en-US');
  return `${sign}¥${wholeWithSeparators}.${String(fraction).padStart(2, '0')}`;
}
