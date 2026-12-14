import type { Category, CategoryKind } from '../domain';
import { colorToken } from './colorToken';
import './categorygrid.css';

interface CategoryGridProps {
  /** 传入全量分类列表，组件内部按 kind 过滤并隐藏已归档分类（已选中的除外，编辑旧记录时仍可见） */
  readonly categories: readonly Category[];
  readonly kind: CategoryKind;
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly emptyHint?: string;
}

/** 按 kind 过滤的分类网格选择器：图标 + 名称，选中态高亮 */
export function CategoryGrid({ categories, kind, selectedId, onSelect, emptyHint = '暂无可用分类' }: CategoryGridProps) {
  const options = categories.filter((c) => c.kind === kind && (!c.archived || c.id === selectedId));
  if (options.length === 0) {
    return <p class="muted category-grid-empty">{emptyHint}</p>;
  }
  return (
    <div class="category-grid" role="radiogroup">
      {options.map((category) => (
        <button
          key={category.id}
          type="button"
          class={`category-cell${selectedId === category.id ? ' is-selected' : ''}`}
          role="radio"
          aria-checked={selectedId === category.id}
          style={{ '--cell-color': colorToken(category.color) }}
          onClick={() => onSelect(category.id)}
        >
          <span class="category-cell-icon" aria-hidden="true">
            {category.icon}
            {selectedId === category.id && <span class="category-cell-check">✓</span>}
          </span>
          <span class="category-cell-name">{category.name}</span>
        </button>
      ))}
    </div>
  );
}
