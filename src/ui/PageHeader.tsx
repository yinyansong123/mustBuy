import type { ComponentChildren } from 'preact';
import './pageheader.css';

interface PageHeaderProps {
  readonly title: string;
  readonly subtitle?: ComponentChildren;
  /** 右侧操作区（按钮等） */
  readonly actions?: ComponentChildren;
}

/** 页面顶部标题栏：主标题 + 可选副标题 + 右侧操作槽；顶部安全区由外层 app-shell 统一处理 */
export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header class="page-header">
      <div class="page-heading">
        <h1 class="page-title">{title}</h1>
        {subtitle && <p class="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div class="page-actions">{actions}</div>}
    </header>
  );
}
