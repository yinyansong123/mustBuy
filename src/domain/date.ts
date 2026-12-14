import type { LocalDate } from './types';

const LOCAL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const MS_PER_DAY = 86_400_000;

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** 将 Date 按设备本地时区转换为 YYYY-MM-DD，禁止用 UTC 截断 */
export function toLocalDate(d: Date): LocalDate {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 由年、月（1–12）、日构造本地日期字符串，越界会自动进位 */
export function makeLocalDate(year: number, month: number, day: number): LocalDate {
  return toLocalDate(new Date(year, month - 1, day));
}

/** 判断是否为合法的 YYYY-MM-DD 本地日期 */
export function isValidLocalDate(s: unknown): s is LocalDate {
  if (typeof s !== 'string') return false;
  const m = LOCAL_DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
}

/** 解析本地日期为 [年, 月(1–12), 日]，非法时抛错 */
export function parseLocalDate(s: LocalDate): readonly [number, number, number] {
  if (!isValidLocalDate(s)) throw new Error(`非法日期：${s}`);
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  return [y, m, d];
}

/** 两个本地日期相差的日历天数（end − start，可为负）；按 UTC 日序号计算，不受夏令时影响 */
export function daysBetweenLocalDates(start: LocalDate, end: LocalDate): number {
  const [sy, sm, sd] = parseLocalDate(start);
  const [ey, em, ed] = parseLocalDate(end);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / MS_PER_DAY);
}

/** 某月（1–12）的天数 */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** 某月的首日与末日（本地日期字符串） */
export function monthBounds(year: number, month: number): { readonly first: LocalDate; readonly last: LocalDate } {
  return { first: makeLocalDate(year, month, 1), last: makeLocalDate(year, month, daysInMonth(year, month)) };
}

/** 判断某本地日期是否落在指定年月内 */
export function isInMonth(date: LocalDate, year: number, month: number): boolean {
  const { first, last } = monthBounds(year, month);
  return date >= first && date <= last;
}

/** 生成备份文件名使用的 YYYYMMDD（本地时区） */
export function compactLocalDate(d: Date): string {
  return toLocalDate(d).replaceAll('-', '');
}

/**
 * 生成含当月在内、往前数 count 个月的 { year, month } 列表，按时间升序排列，
 * 用于近 N 个月趋势图。count ≤ 0 时返回空数组。
 */
export function recentMonths(count: number, today: Date): { year: number; month: number }[] {
  if (count <= 0) return [];
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  const result: { year: number; month: number }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    result.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return result;
}
