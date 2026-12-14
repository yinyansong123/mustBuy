import { useEffect, useState } from 'preact/hooks';
import { COLOR_KEYS, graphemeLength, type Category, type CategoryDraft, type CategoryKind, type ColorKey } from '../../domain';
import { useAppData } from '../../state/AppData';
import { Button } from '../../ui/Button';
import { colorToken } from '../../ui/colorToken';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Sheet } from '../../ui/Sheet';
import './settings.css';

interface CategoryEditSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** 为 null 表示新增；非 null 表示编辑该分类 */
  readonly category: Category | null;
  /** 新增时的默认所属分组（取自当前所在的支出/收入分组） */
  readonly defaultKind: CategoryKind;
}

/** 预置 emoji 候选，供快速选择；也可在下方手动输入任意单个 emoji（SPEC §6.5） */
const PRESET_ICONS = ['🍜', '🛍️', '🚗', '🏠', '💊', '🎮', '📚', '✈️', '🎁', '💰', '📈', '☕', '👕', '📱', '🧾', '🎬'];

const KIND_OPTIONS: readonly { readonly value: CategoryKind; readonly label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
];

/** 新增/编辑分类表单：名称、图标（预置 + 手动输入）、颜色、所属分组（SPEC §6.5） */
export function CategoryEditSheet({ open, onClose, category, defaultKind }: CategoryEditSheetProps) {
  const { actions } = useAppData();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [color, setColor] = useState<ColorKey>('sage');
  const [kind, setKind] = useState<CategoryKind>(defaultKind);
  const [busy, setBusy] = useState(false);

  // 每次打开都用目标分类（或新增默认值）重置表单
  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setIcon(category?.icon ?? '');
    setColor(category?.color ?? 'sage');
    setKind(category?.kind ?? defaultKind);
    setBusy(false);
  }, [open]);

  const canSubmit = name.trim().length > 0 && graphemeLength(icon) === 1 && !busy;

  async function handleSubmit() {
    if (!canSubmit || busy) return;
    setBusy(true);
    const draft: CategoryDraft & { id?: string } = { name: name.trim(), icon, color, kind };
    const ok = await actions.saveCategory(category ? { ...draft, id: category.id } : draft);
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label={category ? '编辑分类' : '新增分类'}
      title={category ? '编辑分类' : '新增分类'}
      footer={
        <Button variant="primary" block disabled={!canSubmit} onClick={() => void handleSubmit()}>
          保存
        </Button>
      }
    >
      <div class="settings-card-body">
        <label class="settings-field">
          <span class="field-label">名称</span>
          <input
            type="text"
            class="settings-input"
            value={name}
            maxLength={10}
            placeholder="例如：餐饮"
            onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
          />
        </label>

        <div class="settings-field">
          <span class="field-label">图标</span>
          <div class="settings-icon-grid">
            {PRESET_ICONS.map((preset) => (
              <button
                key={preset}
                type="button"
                class={`settings-icon-btn${icon === preset ? ' is-selected' : ''}`}
                aria-pressed={icon === preset}
                onClick={() => setIcon(preset)}
              >
                {preset}
              </button>
            ))}
            <input
              type="text"
              class="settings-input settings-icon-manual"
              value={PRESET_ICONS.includes(icon) ? '' : icon}
              placeholder="自定义"
              maxLength={4}
              onInput={(e) => setIcon((e.currentTarget as HTMLInputElement).value)}
            />
          </div>
        </div>

        <div class="settings-field">
          <span class="field-label">颜色</span>
          <div class="settings-color-row" role="radiogroup" aria-label="选择颜色">
            {COLOR_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                class={`settings-color-swatch${color === key ? ' is-selected' : ''}`}
                role="radio"
                aria-checked={color === key}
                aria-label={key}
                style={{ '--swatch-color': colorToken(key) }}
                onClick={() => setColor(key)}
              />
            ))}
          </div>
        </div>

        <div class="settings-field">
          <span class="field-label">所属分组</span>
          <SegmentedControl options={KIND_OPTIONS} value={kind} onChange={setKind} ariaLabel="选择所属分组" />
        </div>
      </div>
    </Sheet>
  );
}
