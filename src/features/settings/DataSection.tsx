import { BackupTools } from './BackupTools';
import { ExcelTools } from './ExcelTools';
import './settings.css';

/** 数据管理：Excel 导入导出 + 完整备份导入导出（SPEC §6.5） */
export function DataSection() {
  return (
    <section class="settings-card" aria-label="数据管理">
      <div class="settings-card-head">
        <h2 class="settings-card-title">数据管理</h2>
      </div>
      <div class="settings-card-body">
        <ExcelTools />
        <BackupTools />
      </div>
    </section>
  );
}
