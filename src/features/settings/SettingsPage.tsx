import { PageHeader } from '../../ui/PageHeader';
import { AboutSection } from './AboutSection';
import { CategorySection } from './CategorySection';
import { DataSection } from './DataSection';
import './settings.css';

/** 设置页：分类管理 + 数据管理（Excel/备份导入导出）+ 关于（SPEC §6.5） */
export function SettingsPage() {
  return (
    <div class="settings-page">
      <PageHeader title="设置" />
      <CategorySection />
      <DataSection />
      <AboutSection />
    </div>
  );
}
