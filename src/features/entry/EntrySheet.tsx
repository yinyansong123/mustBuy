import { useEffect, useRef, useState } from 'preact/hooks';
import {
  NOTE_MAX,
  toLocalDate,
  truncateGraphemes,
  yuanToCents,
  type LocalDate,
  type Transaction,
  type TransactionType,
} from '../../domain';
import { useAppData } from '../../state/AppData';
import { AccountPicker } from '../../ui/AccountPicker';
import { Button } from '../../ui/Button';
import { CategoryGrid } from '../../ui/CategoryGrid';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Sheet } from '../../ui/Sheet';
import { centsToYuanInput, getSubmitHint, shiftLocalDate } from './entryLogic';
import { getBrowserStore, loadLastUsed, resolveDefaults, saveLastUsed, type LastUsed } from './lastUsed';
import './entry.css';

/** 等待面板滑入动画结束后再聚焦金额框，避免动画期间聚焦引发的滚动跳动 */
const AUTOFOCUS_DELAY_MS = 420;

interface EntrySheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** 保存成功时触发（在 onClose 之前），供首页驱动悬浮按钮的「对勾」反馈 */
  readonly onSaved?: () => void;
  /** 传入已有交易即进入编辑模式：打开时预填各字段，提交时携带原 id 更新原记录 */
  readonly editing?: Transaction | null;
  /** 新建模式下的预填内容（如心愿「买了」带入名称与预估价格）；编辑模式下忽略 */
  readonly prefill?: EntryPrefill;
}

export interface EntryPrefill {
  readonly note?: string;
  /** 预填金额（分）；有预填金额时不自动聚焦金额框 */
  readonly amountCents?: number | null;
}

const TYPE_OPTIONS: readonly { readonly value: TransactionType; readonly label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'transfer', label: '转账' },
];

/** 记一笔：全屏 Sheet，类型三段式切换 + 金额输入（与账户页起始余额输入一致）+ 随类型变化的分类/账户选择（SPEC §6.2） */
export function EntrySheet({ open, onClose, onSaved, editing = null, prefill }: EntrySheetProps) {
  const { accounts, categories, actions } = useAppData();
  const [type, setType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [date, setDate] = useState<LocalDate>(() => toLocalDate(new Date()));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const todayRef = useRef(toLocalDate(new Date()));
  const amountRef = useRef<HTMLInputElement>(null);
  const memoryRef = useRef<LastUsed>(loadLastUsed(getBrowserStore()));
  const isEditing = editing !== null;
  const hasPrefillAmount = !isEditing && typeof prefill?.amountCents === 'number' && prefill.amountCents > 0;

  // 每次打开都重置为一个全新的草稿：编辑时预填原记录，新建时采用上次使用的账户/分类
  useEffect(() => {
    if (!open) return;
    todayRef.current = toLocalDate(new Date());
    setBusy(false);
    setInteracted(false);
    if (editing) {
      setType(editing.type);
      setAmountInput(centsToYuanInput(editing.amountCents));
      setCategoryId(editing.categoryId ?? null);
      setAccountId(editing.accountId);
      setToAccountId(editing.toAccountId ?? null);
      setDate(editing.date);
      setNote(editing.note ?? '');
      return;
    }
    memoryRef.current = loadLastUsed(getBrowserStore());
    const defaults = resolveDefaults(accounts, categories, memoryRef.current, 'expense');
    setType('expense');
    setAmountInput(hasPrefillAmount ? centsToYuanInput(prefill?.amountCents ?? 0) : '');
    setCategoryId(defaults.categoryId);
    setAccountId(defaults.accountId);
    setToAccountId(null);
    setDate(todayRef.current);
    setNote(prefill?.note ? truncateGraphemes(prefill.note, NOTE_MAX) : '');
    // 只在「打开」这一刻重置（依赖仅为 open），账户列表变化不应打断用户正在填写的草稿
  }, [open]);

  // 新建时在面板入场动画结束后聚焦金额框；编辑或金额已预填时不抢焦点
  useEffect(() => {
    if (!open || isEditing || hasPrefillAmount) return undefined;
    const timer = setTimeout(() => amountRef.current?.focus({ preventScroll: true }), AUTOFOCUS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [open]);

  const amountCents = yuanToCents(amountInput);
  const amountValid = amountCents !== null && amountCents > 0;
  const fieldsValid =
    type === 'transfer'
      ? accountId !== null && toAccountId !== null && accountId !== toAccountId
      : accountId !== null && categoryId !== null;
  const canSubmit = amountValid && fieldsValid && !busy;
  const hint = getSubmitHint({ type, amountValid, accountId, toAccountId, categoryId });
  const yesterday = shiftLocalDate(todayRef.current, -1);

  /** 包装选择回调：用户首次操作后才让提示条参与朗读 */
  function choose<T>(setter: (value: T) => void): (value: T) => void {
    return (value) => {
      setInteracted(true);
      setter(value);
    };
  }

  function handleTypeChange(next: TransactionType) {
    setInteracted(true);
    setType(next);
    setCategoryId(next === 'transfer' ? null : resolveDefaults(accounts, categories, memoryRef.current, next).categoryId);
    setToAccountId(null);
  }

  function handleAmountInput(e: Event) {
    setInteracted(true);
    setAmountInput((e.currentTarget as HTMLInputElement).value);
  }

  function handleDateInput(e: Event) {
    const value = (e.currentTarget as HTMLInputElement).value;
    if (value) setDate(value as LocalDate);
  }

  function handleNoteInput(e: Event) {
    setNote(truncateGraphemes((e.currentTarget as HTMLInputElement).value, NOTE_MAX));
  }

  async function handleSubmit() {
    if (amountCents === null || !fieldsValid || busy) return;
    setBusy(true);
    const trimmedNote = note.trim();
    const base = { type, amountCents, date, accountId, note: trimmedNote === '' ? undefined : trimmedNote };
    const typed = type === 'transfer' ? { ...base, toAccountId } : { ...base, categoryId };
    const draft = editing ? { ...typed, id: editing.id } : typed;
    const ok = await actions.saveTransaction(draft);
    setBusy(false);
    if (ok) {
      if (!editing && accountId) {
        saveLastUsed(getBrowserStore(), {
          accountId,
          ...(type !== 'transfer' && categoryId ? { categoryKind: type, categoryId } : {}),
        });
      }
      onSaved?.();
      onClose();
    }
  }

  const amountToneClass = type === 'expense' ? ' amount-expense' : type === 'income' ? ' amount-income' : '';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label={isEditing ? '编辑交易' : '记一笔'}
      title={isEditing ? '编辑交易' : '记一笔'}
      fullscreen
      footer={
        <div class="entry-footer">
          <p class="entry-hint" aria-live={interacted ? 'polite' : 'off'}>
            {hint ?? ''}
          </p>
          <Button variant="primary" block disabled={!canSubmit} onClick={() => void handleSubmit()}>
            完成
          </Button>
        </div>
      }
    >
      <div class="entry">
        <SegmentedControl
          options={TYPE_OPTIONS}
          value={type}
          onChange={handleTypeChange}
          ariaLabel="选择交易类型"
          disabled={isEditing}
        />

        <label class={`entry-amount-field amount amount--display${amountToneClass}`}>
          <span class="entry-amount-sign">¥</span>
          <input
            type="text"
            inputMode="decimal"
            ref={amountRef}
            class="entry-amount-input"
            placeholder="0"
            value={amountInput}
            onInput={handleAmountInput}
            aria-label="金额"
          />
        </label>

        {type === 'transfer' ? (
          <div class="entry-section">
            <AccountPicker accounts={accounts} selectedId={accountId} onSelect={choose(setAccountId)} excludeId={toAccountId} label="转出账户" />
            <AccountPicker accounts={accounts} selectedId={toAccountId} onSelect={choose(setToAccountId)} excludeId={accountId} label="转入账户" />
          </div>
        ) : (
          <div class="entry-section">
            <p class="field-label">分类</p>
            <CategoryGrid categories={categories} kind={type} selectedId={categoryId} onSelect={choose(setCategoryId)} />
            <AccountPicker accounts={accounts} selectedId={accountId} onSelect={choose(setAccountId)} label="账户" />
          </div>
        )}

        <div class="entry-section entry-meta">
          <div class="entry-date-row">
            <label class="entry-field">
              <span class="field-label">日期</span>
              <input type="date" class="entry-date-input" value={date} max={todayRef.current} onInput={handleDateInput} />
            </label>
            <div class="entry-date-chips" role="group" aria-label="快捷日期">
              <button type="button" class="entry-chip" aria-pressed={date === todayRef.current} onClick={() => setDate(todayRef.current)}>
                今天
              </button>
              <button type="button" class="entry-chip" aria-pressed={date === yesterday} onClick={() => setDate(yesterday)}>
                昨天
              </button>
            </div>
          </div>
          <label class="entry-field">
            <span class="field-label">备注</span>
            <input
              type="text"
              class="entry-note-input"
              placeholder="添加备注（选填）"
              value={note}
              maxLength={NOTE_MAX}
              onInput={handleNoteInput}
            />
          </label>
        </div>
      </div>
    </Sheet>
  );
}
