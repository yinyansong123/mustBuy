import { AMOUNT_CENTS_MAX, NOTE_MAX, formatCents, truncateGraphemes, yuanToCents, type Wish } from '../../domain';

/** 价格输入解析结果：valid=false 表示非空但格式或范围不合法；空输入合法，视为未填写价格 */
export interface PriceParse {
  readonly valid: boolean;
  readonly cents: number | null;
}

/** 解析预估价格输入（元）：留空表示不填，非空时必须是大于 0 且不超过上限的金额 */
export function parsePriceInput(input: string): PriceParse {
  if (input.trim() === '') return { valid: true, cents: null };
  const cents = yuanToCents(input);
  if (cents === null || cents <= 0 || cents >= AMOUNT_CENTS_MAX) return { valid: false, cents: null };
  return { valid: true, cents };
}

/** 「已想了 N 天」文案；当天创建显示「今天想到」 */
export function formatDaysThought(days: number): string {
  return days <= 0 ? '今天想到' : `已想了 ${days} 天`;
}

/** 待买合计占总资产的百分比文案：不足 10% 保留一位小数，其余取整，极小但大于 0 显示「<0.1%」；比例为空或为 0 时返回 null */
export function formatAssetRatio(ratio: number | null): string | null {
  if (ratio === null || !Number.isFinite(ratio) || ratio <= 0) return null;
  const percent = ratio * 100;
  if (percent < 0.05) return '<0.1%';
  if (percent < 9.95) return `${percent.toFixed(1)}%`;
  return `${Math.round(percent)}%`;
}

/** 「买了」流程交给记一笔的预填内容：心愿名称作备注（截断到备注上限），预估价格作金额 */
export function buildBuyPrefill(wish: Wish): { readonly note: string; readonly amountCents: number | null } {
  return { note: truncateGraphemes(wish.name, NOTE_MAX), amountCents: wish.estimatedCents };
}

/** 「不买了」后的提示文案：有预估价格时告知省下的金额 */
export function formatAbandonToast(wish: Wish): string {
  return wish.estimatedCents === null ? '已划掉' : `已划掉，省下 ${formatCents(wish.estimatedCents)}`;
}

/** 把处理时间（ISO）按本地时区格式化为「M月D日」 */
export function formatResolvedDate(iso: string | null): string {
  if (iso === null) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}
