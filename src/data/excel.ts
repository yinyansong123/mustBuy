import { EXCEL_HEADERS, transactionToRow, type ExcelRow } from '../domain/excelMapping';
import type { Account, Category, LocalDate, Transaction } from '../domain/types';

/** Excel 导出可选的时间范围，闭区间，缺省表示不限制该端 */
export interface ExcelDateRange {
  readonly start?: LocalDate;
  readonly end?: LocalDate;
}

/** 导入文件体积上限（字节）；超过直接拒绝，避免超大文件解析导致页面长时间无响应 */
export const EXCEL_IMPORT_MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;

/** 触发浏览器下载一个 Blob，下载完成后释放临时 URL */
function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** 触发浏览器下载一段文本内容（备份导出用） */
export function downloadJson(filename: string, content: string): void {
  downloadBlob(filename, new Blob([content], { type: 'application/json' }));
}

/** 文件名形如 mustbuy-transactions-YYYYMMDD.xlsx（本地日期） */
function transactionsFileName(now: Date): string {
  const pad2 = (n: number): string => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  return `mustbuy-transactions-${stamp}.xlsx`;
}

function inRange(date: LocalDate, range: ExcelDateRange | undefined): boolean {
  if (!range) return true;
  if (range.start && date < range.start) return false;
  if (range.end && date > range.end) return false;
  return true;
}

/**
 * 把交易导出为 .xlsx 并触发浏览器下载；按 EXCEL_HEADERS 固定表头顺序排列（SPEC §4.7）。
 * 仅在用户点击导出按钮时调用，内部动态 import('xlsx')，不计入首屏包体。
 */
export async function exportTransactionsToExcel(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
  categories: readonly Category[],
  dateRange?: ExcelDateRange,
): Promise<void> {
  const XLSX = await import('xlsx');
  const rows: readonly ExcelRow[] = transactions
    .filter((t) => inRange(t.date, dateRange))
    .map((t) => transactionToRow(t, accounts, categories));
  const sheet = XLSX.utils.json_to_sheet([...rows], { header: [...EXCEL_HEADERS] });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, '交易');
  const buffer = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  downloadBlob(transactionsFileName(new Date()), new Blob([buffer], { type: 'application/octet-stream' }));
}

/** 把一个单元格值规范化为字符串，供 rowToTransaction 做业务校验（本层不做任何业务校验） */
function cellToString(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  return String(value);
}

/** 导入文件解析后的行数上限；超过直接拒绝，避免配合 xlsx 解析超大/畸形文件导致页面长时间无响应 */
export const EXCEL_IMPORT_MAX_ROWS = 5000;

/** 解析出的行数超过 EXCEL_IMPORT_MAX_ROWS 时抛出，调用方据此与其它解析失败区分提示文案 */
export class ExcelImportTooManyRowsError extends Error {}

/**
 * 解析用户选择的 .xlsx 文件为与 EXCEL_HEADERS 对应的行对象数组（字符串值）。
 * 仅做文件解析与行数上限校验，不做任何业务校验，交由调用方逐行传给 domain/excelMapping.ts 的 rowToTransaction。
 */
export async function parseExcelFile(file: File): Promise<Record<string, string>[]> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return [];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  if (raw.length > EXCEL_IMPORT_MAX_ROWS) {
    throw new ExcelImportTooManyRowsError(`数据行数过多（超过 ${EXCEL_IMPORT_MAX_ROWS} 行），请拆分后导入`);
  }
  return raw.map((row) => {
    const result: Record<string, string> = {};
    for (const header of EXCEL_HEADERS) {
      result[header] = cellToString(row[header]);
    }
    return result;
  });
}
