import { useState } from 'preact/hooks';
import { moveCategory, sortCategoriesByOrder, type Category, type CategoryKind } from '../../domain';
import { useAppData } from '../../state/AppData';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Icon } from '../../ui/Icon';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { colorToken } from '../../ui/colorToken';
import { CategoryEditSheet } from './CategoryEditSheet';
import './settings.css';

const KIND_OPTIONS: readonly { readonly value: CategoryKind; readonly label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
];

/** 分类管理：按支出/收入分组展示，支持新增/编辑/归档/排序；预置分类仅可归档不可删除（SPEC §6.5） */
export function CategorySection() {
  const { categories, actions } = useAppData();
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [editTarget, setEditTarget] = useState<Category | null | undefined>(undefined); // undefined=未打开，null=新增
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const list = sortCategoriesByOrder(categories.filter((c) => c.kind === kind));

  async function handleMove(id: string, direction: -1 | 1) {
    const orderedIds = moveCategory(categories, id, direction);
    await actions.reorderCategories(orderedIds);
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const ok = await actions.deleteCategory(pendingDelete.id);
    setDeleting(false);
    if (ok) setPendingDelete(null);
  }

  return (
    <section class="settings-card" aria-label="分类管理">
      <div class="settings-card-head">
        <h2 class="settings-card-title">分类管理</h2>
        <button type="button" class="icon-btn" aria-label="新增分类" onClick={() => setEditTarget(null)}>
          <Icon name="plus" />
        </button>
      </div>

      <SegmentedControl options={KIND_OPTIONS} value={kind} onChange={setKind} ariaLabel="切换分类分组" />

      {list.length === 0 ? (
        <p class="muted settings-empty">暂无{kind === 'expense' ? '支出' : '收入'}分类</p>
      ) : (
        <ul class="settings-list">
          {list.map((category, index) => (
            <li key={category.id} class={`settings-row${category.archived ? ' is-archived' : ''}`}>
              <span class="settings-row-icon" style={{ '--row-color': colorToken(category.color) }} aria-hidden="true">
                {category.icon}
              </span>
              <div class="settings-row-main">
                <span class="settings-row-name">
                  {category.name}
                  {category.isSystem && <span class="settings-badge">预置</span>}
                  {category.archived && <span class="settings-badge">已归档</span>}
                </span>
              </div>
              <div class="settings-row-actions">
                <button
                  type="button"
                  class="icon-btn"
                  aria-label="上移"
                  disabled={index === 0}
                  onClick={() => void handleMove(category.id, -1)}
                >
                  <Icon name="arrow-up" size={20} />
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label="下移"
                  disabled={index === list.length - 1}
                  onClick={() => void handleMove(category.id, 1)}
                >
                  <Icon name="arrow-down" size={20} />
                </button>
                <button type="button" class="icon-btn" aria-label="编辑" onClick={() => setEditTarget(category)}>
                  <Icon name="edit" size={20} />
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={category.archived ? '取消归档' : '归档'}
                  onClick={() => void actions.setCategoryArchived(category.id, !category.archived)}
                >
                  <Icon name={category.archived ? 'unarchive' : 'archive'} size={20} />
                </button>
                {!category.isSystem && (
                  <button type="button" class="icon-btn" aria-label="删除" onClick={() => setPendingDelete(category)}>
                    <Icon name="trash" size={20} />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <CategoryEditSheet
        open={editTarget !== undefined}
        onClose={() => setEditTarget(undefined)}
        category={editTarget ?? null}
        defaultKind={kind}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="删除分类"
        message={`确定要删除分类「${pendingDelete?.name ?? ''}」吗？此操作不可撤销。`}
        confirmLabel="删除"
        danger
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}
