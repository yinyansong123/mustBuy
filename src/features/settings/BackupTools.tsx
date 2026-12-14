import { useRef, useState } from 'preact/hooks';
import { backupFileName, createBackup, parseBackup, serializeBackup, type Backup } from '../../domain';
import { downloadJson } from '../../data/excel';
import { useAppData } from '../../state/AppData';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { useToast } from '../../ui/Toast';
import './settings.css';

/** 格式化上次备份时间；没有备份记录时展示提示文案 */
function formatLastBackup(lastBackupAt: string | null): string {
  if (!lastBackupAt) return '尚未备份过';
  return `上次备份：${new Date(lastBackupAt).toLocaleString('zh-CN')}`;
}

/** 完整数据备份的导出与导入（整体覆盖，需二次确认）（SPEC §4.6、§6.5） */
export function BackupTools() {
  const { accounts, categories, transactions, wishes, lastBackupAt, actions } = useAppData();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [exporting, setExporting] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<Backup | null>(null);
  const [restoring, setRestoring] = useState(false);

  async function handleExport() {
    setExporting(true);
    try {
      const now = new Date();
      const backup = createBackup(accounts, categories, transactions, wishes, now);
      downloadJson(backupFileName(now), serializeBackup(backup));
      await actions.markBackedUp(now);
      toast('已导出备份');
    } finally {
      setExporting(false);
    }
  }

  async function handleFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseBackup(text);
      if (!result.ok) {
        toast(result.error);
        return;
      }
      setPendingBackup(result.value);
    } catch {
      toast('文件读取失败，请确认文件未损坏');
    }
  }

  async function handleConfirmRestore() {
    if (!pendingBackup) return;
    setRestoring(true);
    const ok = await actions.restoreBackup(pendingBackup);
    setRestoring(false);
    if (ok) toast('已恢复备份');
    setPendingBackup(null);
  }

  return (
    <div class="settings-card-body">
      <p class="muted settings-hint">{formatLastBackup(lastBackupAt)}</p>
      <div class="settings-actions-row">
        <Button variant="ghost" disabled={exporting} onClick={() => void handleExport()}>
          {exporting ? '导出中…' : '导出备份'}
        </Button>
        <Button variant="ghost" onClick={() => fileInputRef.current?.click()}>
          导入备份
        </Button>
        <input ref={fileInputRef} type="file" accept=".json" class="visually-hidden" onChange={(e) => void handleFileChange(e)} />
      </div>

      <ConfirmDialog
        open={pendingBackup !== null}
        title="导入备份"
        message="这会覆盖当前全部数据，不可恢复，确定要导入这份备份吗？"
        confirmLabel="覆盖并导入"
        danger
        busy={restoring}
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setPendingBackup(null)}
      />
    </div>
  );
}
