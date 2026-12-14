import { useRef, useState } from 'preact/hooks';
import { rowToTransaction, toLocalDate, type ExcelRow, type LocalDate, type TransactionInput } from '../../domain';
import {
  EXCEL_IMPORT_MAX_FILE_SIZE_BYTES,
  ExcelImportTooManyRowsError,
  exportTransactionsToExcel,
  parseExcelFile,
} from '../../data/excel';
import { useAppData } from '../../state/AppData';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import { ExcelImportResultSheet, type ExcelImportResult } from './ExcelImportResultSheet';
import './settings.css';

/** 汇总一组交易草稿的时间范围，用于导入预览展示 */
function rangeLabel(inputs: readonly TransactionInput[]): string {
  const dates = inputs.map((i) => i.date).sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (!first || !last) return '无';
  return first === last ? first : `${first} ~ ${last}`;
}

/** Excel 导出（可选时间范围）与导入（校验全部合法才整体写入）工具（SPEC §4.7、§6.5） */
export function ExcelTools() {
  const { accounts, categories, transactions, actions } = useAppData();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [rangeStart, setRangeStart] = useState<LocalDate | ''>('');
  const [rangeEnd, setRangeEnd] = useState<LocalDate | ''>('');
  const [exporting, setExporting] = useState(false);

  const [parsing, setParsing] = useState(false);
  const [importResult, setImportResult] = useState<ExcelImportResult | null>(null);
  const [validInputs, setValidInputs] = useState<readonly TransactionInput[]>([]);
  const [importing, setImporting] = useState(false);

  async function handleExportConfirm() {
    setExporting(true);
    try {
      const dateRange = rangeStart || rangeEnd ? { start: rangeStart || undefined, end: rangeEnd || undefined } : undefined;
      await exportTransactionsToExcel(transactions, accounts, categories, dateRange);
      toast('已导出 Excel');
      setExportOpen(false);
    } catch {
      toast('导出失败，请再试一次');
    } finally {
      setExporting(false);
    }
  }

  async function handleFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // 清空，确保重新选择同一文件也能触发 change
    if (!file) return;
    if (file.size > EXCEL_IMPORT_MAX_FILE_SIZE_BYTES) {
      toast('文件过大（超过 20MB），请拆分后导入');
      return;
    }
    setParsing(true);
    try {
      const rows = await parseExcelFile(file);
      if (rows.length === 0) {
        toast('文件中没有可导入的记录');
        return;
      }
      const errors: string[] = [];
      const inputs: TransactionInput[] = [];
      rows.forEach((row, index) => {
        const result = rowToTransaction(row as ExcelRow, accounts, categories, index + 1);
        if (result.ok) inputs.push(result.value);
        else errors.push(result.error);
      });
      if (errors.length > 0) {
        setValidInputs([]);
        setImportResult({ kind: 'errors', errors });
      } else {
        setValidInputs(inputs);
        setImportResult({ kind: 'preview', count: inputs.length, rangeLabel: rangeLabel(inputs) });
      }
    } catch (err) {
      toast(
        err instanceof ExcelImportTooManyRowsError ? err.message : '文件解析失败，请确认选择的是导出格式的 .xlsx 文件',
      );
    } finally {
      setParsing(false);
    }
  }

  async function handleImportConfirm() {
    setImporting(true);
    const result = await actions.importTransactions(validInputs);
    setImporting(false);
    if (result.ok) {
      toast(`已导入 ${result.savedCount} 条记录`);
      setImportResult(null);
      setValidInputs([]);
    }
  }

  return (
    <div class="settings-actions-row">
      <Button variant="ghost" onClick={() => setExportOpen(true)}>
        导出 Excel
      </Button>
      <Button variant="ghost" disabled={parsing} onClick={() => fileInputRef.current?.click()}>
        {parsing ? '解析中…' : '导入 Excel'}
      </Button>
      <input ref={fileInputRef} type="file" accept=".xlsx" class="visually-hidden" onChange={(e) => void handleFileChange(e)} />

      <Sheet
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        label="导出 Excel"
        title="导出 Excel"
        subtitle="不选择时间范围则导出全部记录"
        footer={
          <Button variant="primary" block disabled={exporting} onClick={() => void handleExportConfirm()}>
            {exporting ? '导出中…' : '导出'}
          </Button>
        }
      >
        <div class="settings-card-body">
          <label class="settings-field">
            <span class="field-label">开始日期</span>
            <input
              type="date"
              class="settings-input"
              value={rangeStart}
              max={rangeEnd || toLocalDate(new Date())}
              onInput={(e) => setRangeStart((e.currentTarget as HTMLInputElement).value as LocalDate)}
            />
          </label>
          <label class="settings-field">
            <span class="field-label">结束日期</span>
            <input
              type="date"
              class="settings-input"
              value={rangeEnd}
              min={rangeStart || undefined}
              max={toLocalDate(new Date())}
              onInput={(e) => setRangeEnd((e.currentTarget as HTMLInputElement).value as LocalDate)}
            />
          </label>
        </div>
      </Sheet>

      <ExcelImportResultSheet
        open={importResult !== null}
        onClose={() => setImportResult(null)}
        result={importResult}
        busy={importing}
        onConfirm={() => void handleImportConfirm()}
      />
    </div>
  );
}
