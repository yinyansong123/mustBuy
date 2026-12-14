import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact';
import { Button } from './Button';
import { useEscape, usePresence, useScrollLock } from './usePresence';
import './dialog.css';

interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly message: ComponentChildren;
  readonly confirmLabel: string;
  /** 危险操作（如删除、整体覆盖数据）时高亮确认按钮 */
  readonly danger?: boolean;
  /** 确认中：禁用两个按钮，避免重复提交 */
  readonly busy?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** 通用二次确认对话框：删除账户/分类、整体覆盖备份等高风险操作统一复用 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { open, title, message, confirmLabel, danger = false, busy = false, onConfirm, onCancel } = props;
  const phase = usePresence(open);
  useScrollLock(phase !== 'closed');
  useEscape(open, onCancel);
  if (phase === 'closed') return null;

  return createPortal(
    <div class={`dialog-layer is-${phase}`}>
      <div class="dialog-scrim" onClick={onCancel} />
      <section class="dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <h2 class="dialog-title">{title}</h2>
        <div class="dialog-message">{message}</div>
        <div class="dialog-actions">
          <Button variant="quiet" onClick={onCancel} disabled={busy}>
            取消
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </Button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
