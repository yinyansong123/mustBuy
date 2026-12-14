import type { ComponentChildren } from 'preact';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import './settings.css';

export type ExcelImportResult =
  | { readonly kind: 'errors'; readonly errors: readonly string[] }
  | { readonly kind: 'preview'; readonly count: number; readonly rangeLabel: string };

interface ExcelImportResultSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly result: ExcelImportResult | null;
  readonly busy: boolean;
  /** 仅在 result.kind === 'preview' 时触发：确认写入 */
  readonly onConfirm: () => void;
}

function footerFor(result: ExcelImportResult | null, busy: boolean, onConfirm: () => void, onClose: () => void): ComponentChildren {
  if (result?.kind === 'preview') {
    return (
      <>
        <Button variant="quiet" disabled={busy} onClick={onClose}>
          取消
        </Button>
        <Button variant="primary" disabled={busy} onClick={onConfirm}>
          确认导入
        </Button>
      </>
    );
  }
  return (
    <Button variant="primary" block onClick={onClose}>
      知道了
    </Button>
  );
}

/**
 * Excel 导入的结果展示：全部合法时展示预览（条数、时间范围）等待确认；
 * 存在任意一行非法时展示完整错误列表（行号 + 原因），此时不提供「确认导入」（SPEC §4.7/§6.5：全部合法才整体导入）。
 */
export function ExcelImportResultSheet({ open, onClose, result, busy, onConfirm }: ExcelImportResultSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} label="导入 Excel" title="导入 Excel" footer={footerFor(result, busy, onConfirm, onClose)}>
      {result?.kind === 'errors' && (
        <div class="settings-card-body">
          <p class="muted settings-hint">
            发现 {result.errors.length} 处问题，本次未写入任何数据，请修正 Excel 文件后重新导入。
          </p>
          <ul class="settings-error-list">
            {result.errors.map((error, index) => (
              <li key={index} class="settings-error-item">
                {error}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result?.kind === 'preview' && (
        <div class="settings-card-body">
          <p class="muted settings-hint">全部记录校验通过，确认后将写入以下内容：</p>
          <div class="settings-preview">
            <p>共 {result.count} 条记录</p>
            <p class="muted">时间范围：{result.rangeLabel}</p>
          </div>
        </div>
      )}
    </Sheet>
  );
}
