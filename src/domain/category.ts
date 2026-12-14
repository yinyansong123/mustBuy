import { graphemeLength, isRecord } from './text';
import { CATEGORY_KINDS, COLOR_KEYS, type Category, type CategoryKind, type ColorKey, type ValidationResult } from './types';

/** 分类名称最大字数（SPEC §3 Category.name） */
export const CATEGORY_NAME_MAX = 10;

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const isCategoryKind = (v: unknown): v is CategoryKind => (CATEGORY_KINDS as readonly string[]).includes(v as string);

/** 新建 / 编辑分类表单提交的字段 */
export interface CategoryDraft {
  readonly name: string;
  readonly icon: string;
  readonly color: ColorKey;
  readonly kind: CategoryKind;
}

/** 校验并规范化分类表单字段：去掉名称首尾空白 */
export function validateCategoryDraft(v: unknown): ValidationResult<CategoryDraft> {
  if (!isRecord(v)) return fail('分类格式不正确');
  const name = typeof v.name === 'string' ? v.name.trim() : '';
  if (graphemeLength(name) < 1 || graphemeLength(name) > CATEGORY_NAME_MAX) {
    return fail(`名称需为 1–${CATEGORY_NAME_MAX} 字`);
  }
  const icon = typeof v.icon === 'string' ? v.icon.trim() : '';
  if (graphemeLength(icon) !== 1) return fail('请选择一个 emoji 图标');
  if (!COLOR_KEYS.includes(v.color as ColorKey)) return fail('颜色不正确');
  if (!isCategoryKind(v.kind)) return fail('分类类型需为支出或收入');
  return { ok: true, value: { name, icon, color: v.color as ColorKey, kind: v.kind } };
}

/** 校验完整的 Category（用于备份导入） */
export function validateCategory(v: unknown): ValidationResult<Category> {
  if (!isRecord(v)) return fail('分类格式不正确');
  if (typeof v.id !== 'string' || v.id.length === 0) return fail('缺少分类 id');
  const draft = validateCategoryDraft(v);
  if (!draft.ok) return draft;
  if (typeof v.isSystem !== 'boolean') return fail('预置标记不正确');
  if (typeof v.order !== 'number' || !Number.isInteger(v.order)) return fail('排序值不正确');
  if (typeof v.archived !== 'boolean') return fail('归档标记不正确');
  return { ok: true, value: { ...draft.value, id: v.id, isSystem: v.isSystem, order: v.order, archived: v.archived } };
}

/** 由表单字段创建 Category（用户新建的分类一律非预置） */
export function createCategory(
  draft: CategoryDraft,
  opts: { readonly id: string; readonly order: number },
): Category {
  return { ...draft, id: opts.id, isSystem: false, order: opts.order, archived: false };
}

/** 用表单字段更新 Category，保留 id、预置标记、排序与归档状态 */
export function applyCategoryDraft(category: Category, draft: CategoryDraft): Category {
  return { ...category, ...draft };
}

/** 按 order 升序排列（返回新数组） */
export function sortCategoriesByOrder(categories: readonly Category[]): readonly Category[] {
  return [...categories].sort((a, b) => a.order - b.order);
}

/** 排在最后的新 order 值（同一 kind 分组内） */
export function nextCategoryOrder(categories: readonly Category[], kind: CategoryKind): number {
  return categories.filter((c) => c.kind === kind).reduce((max, c) => Math.max(max, c.order), -1) + 1;
}

/** 将某分类在同 kind 分组内上移（-1）或下移（1），返回该分组新的 id 顺序；越界时顺序不变 */
export function moveCategory(categories: readonly Category[], id: string, direction: -1 | 1): readonly string[] {
  const target = categories.find((c) => c.id === id);
  if (!target) return categories.map((c) => c.id);
  const group = sortCategoriesByOrder(categories.filter((c) => c.kind === target.kind)).map((c) => c.id);
  const from = group.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= group.length) return group;
  return group.map((x, i) => (i === from ? group[to]! : i === to ? group[from]! : x));
}
