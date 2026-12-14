import { useEffect, useRef, useState } from 'preact/hooks';
import { NOTE_MAX, toLocalDate, truncateGraphemes, yuanToCents, type LocalDate, type TransactionType } from '../../domain';
import { useAppData } from '../../state/AppData';
import { AccountPicker } from '../../ui/AccountPicker';
import { CategoryGrid } from '../../ui/CategoryGrid';
import { NumPad, type NumPadKey } from '../../ui/NumPad';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Sheet } from '../../ui/Sheet';
import './entry.css';

interface EntrySheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** 保存成功时触发（在 onClose 之前），供首页驱动悬浮按钮的「对勾」反馈 */
  readonly onSaved?: () => void;
}

const TYPE_OPTIONS: readonly { readonly value: TransactionType; readonly label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'transfer', label: '转账' },
];

/** 按金额输入规则（整数位任意、小数位至多 2 位）追加一次按键，与 domain.yuanToCents 的合法格式保持一致 */
function appendKey(buffer: string, key: NumPadKey): string {
  if (key === 'backspace') return buffer.slice(0, -1);
  if (key === '.') return buffer.includes('.') ? buffer : buffer === '' ? '0.' : `${buffer}.`;
  const dotIndex = buffer.indexOf('.');
  if (dotIndex >= 0 && buffer.length - dotIndex - 1 >= 2) return buffer; // 小数位已达 2 位
  if (buffer === '0') return key === '0' ? buffer : key; // 替换多余的前导 0
  if (buffer.length >= 12) return buffer; // 防止无意义的超长输入
  return buffer + key;
}

/** 记一笔：全屏 Sheet，类型三段式切换 + 数字键盘 + 随类型变化的分类/账户选择（SPEC §6.2） */
export function EntrySheet({ open, onClose, onSaved }: EntrySheetProps) {
  const { accounts, categories, actions } = useAppData();
  const [type, setType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [date, setDate] = useState<LocalDate>(() => toLocalDate(new Date()));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const todayRef = useRef(toLocalDate(new Date()));

  // 每次打开都重置为一个全新的草稿；默认预选第一个未归档账户，缩短常规记账路径
  useEffect(() => {
    if (!open) return;
    todayRef.current = toLocalDate(new Date());
    setType('expense');
    setAmountInput('');
    setCategoryId(null);
    setAccountId(accounts.find((a) => !a.archived)?.id ?? null);
    setToAccountId(null);
    setDate(todayRef.current);
    setNote('');
    setBusy(false);
    // 只在「打开」这一刻重置（依赖仅为 open），账户列表变化不应打断用户正在填写的草稿
  }, [open]);

  const amountCents = yuanToCents(amountInput);
  const amountValid = amountCents !== null && amountCents > 0;
  const fieldsValid =
    type === 'transfer'
      ? accountId !== null && toAccountId !== null && accountId !== toAccountId
      : accountId !== null && categoryId !== null;
  const canSubmit = amountValid && fieldsValid && !busy;

  function handleTypeChange(next: TransactionType) {
    setType(next);
    setCategoryId(null);
    setToAccountId(null);
  }

  function handleKeyPress(key: NumPadKey) {
    setAmountInput((prev) => appendKey(prev, key));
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
    const draft = type === 'transfer' ? { ...base, toAccountId } : { ...base, categoryId };
    const ok = await actions.saveTransaction(draft);
    setBusy(false);
    if (ok) {
      onSaved?.();
      onClose();
    }
  }

  const amountToneClass = type === 'expense' ? ' amount-expense' : type === 'income' ? ' amount-income' : '';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      label="记一笔"
      title="记一笔"
      fullscreen
      footer={<NumPad onKeyPress={handleKeyPress} onDone={handleSubmit} doneDisabled={!canSubmit} />}
    >
      <div class="entry">
        <SegmentedControl options={TYPE_OPTIONS} value={type} onChange={handleTypeChange} ariaLabel="选择交易类型" />

        <p class={`entry-amount amount amount--display${amountToneClass}`}>
          <span class="entry-amount-sign">¥</span>
          {amountInput || '0'}
        </p>

        {type === 'transfer' ? (
          <div class="entry-section">
            <AccountPicker accounts={accounts} selectedId={accountId} onSelect={setAccountId} excludeId={toAccountId} label="转出账户" />
            <AccountPicker accounts={accounts} selectedId={toAccountId} onSelect={setToAccountId} excludeId={accountId} label="转入账户" />
          </div>
        ) : (
          <div class="entry-section">
            <p class="field-label">分类</p>
            <CategoryGrid categories={categories} kind={type} selectedId={categoryId} onSelect={setCategoryId} />
            <AccountPicker accounts={accounts} selectedId={accountId} onSelect={setAccountId} label="账户" />
          </div>
        )}

        <div class="entry-section entry-meta">
          <label class="entry-field">
            <span class="field-label">日期</span>
            <input type="date" class="entry-date-input" value={date} max={todayRef.current} onInput={handleDateInput} />
          </label>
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
