import { useEffect, useState } from 'preact/hooks';
import { NOTE_MAX, WISH_NAME_MAX, truncateGraphemes, type Wish } from '../../domain';
import { useAppData } from '../../state/AppData';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { centsToYuanInput } from '../entry/entryLogic';
import { parsePriceInput } from './wishLogic';

interface WishSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** 传入已有心愿即编辑模式；为空则新增 */
  readonly wish: Wish | null;
  /** 编辑模式下点击删除（由页面负责二次确认） */
  readonly onRequestDelete: (wish: Wish) => void;
}

/** 新增 / 编辑心愿表单：名称必填，预估价格与备注选填 */
export function WishSheet({ open, onClose, wish, onRequestDelete }: WishSheetProps) {
  const { actions } = useAppData();
  const [name, setName] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  // 每次打开都用当前心愿（或空白）重置草稿
  useEffect(() => {
    if (!open) return;
    setName(wish?.name ?? '');
    setPriceInput(wish?.estimatedCents != null ? centsToYuanInput(wish.estimatedCents) : '');
    setNote(wish?.note ?? '');
    setSaving(false);
  }, [open]);

  const price = parsePriceInput(priceInput);
  const canSubmit = name.trim().length > 0 && price.valid && !saving;
  const title = wish ? '编辑心愿' : '新增心愿';

  async function handleSave() {
    if (!canSubmit) return;
    setSaving(true);
    const ok = await actions.saveWish({
      id: wish?.id,
      name: name.trim(),
      estimatedCents: price.cents,
      note: note.trim() === '' ? undefined : note.trim(),
    });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label={title}
      title={title}
      footer={
        <Button variant="primary" block disabled={!canSubmit} onClick={() => void handleSave()}>
          保存
        </Button>
      }
    >
      <div class="wishes-form">
        <label class="wishes-field">
          <span class="field-label">想买什么</span>
          <input
            type="text"
            class="wishes-input"
            value={name}
            maxLength={WISH_NAME_MAX}
            placeholder="如：降噪耳机"
            onInput={(e) => setName(truncateGraphemes((e.currentTarget as HTMLInputElement).value, WISH_NAME_MAX))}
          />
        </label>

        <label class="wishes-field">
          <span class="field-label">预估价格（元，选填）</span>
          <input
            type="text"
            inputMode="decimal"
            class="wishes-input"
            value={priceInput}
            placeholder="还没想好可以留空"
            onInput={(e) => setPriceInput((e.currentTarget as HTMLInputElement).value)}
          />
          {!price.valid && <span class="muted wishes-hint">请输入大于 0 的金额，最多两位小数</span>}
        </label>

        <label class="wishes-field">
          <span class="field-label">备注（选填）</span>
          <textarea
            class="wishes-input wishes-textarea"
            rows={3}
            value={note}
            placeholder="为什么想买、看中哪一款…"
            onInput={(e) => setNote(truncateGraphemes((e.currentTarget as HTMLTextAreaElement).value, NOTE_MAX))}
          />
        </label>

        {wish && (
          <div class="wishes-secondary">
            <Button variant="danger" block onClick={() => onRequestDelete(wish)}>
              <Icon name="trash" size={18} />
              删除心愿
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
