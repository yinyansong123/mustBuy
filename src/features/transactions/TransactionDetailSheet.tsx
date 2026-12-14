import { useRef, useState } from 'preact/hooks';
import type { Account, Transaction } from '../../domain';
import { useAppData } from '../../state/AppData';
import { Button } from '../../ui/Button';
import { colorToken } from '../../ui/colorToken';
import { Icon } from '../../ui/Icon';
import { MoneyText } from '../../ui/MoneyText';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import { EntrySheet } from '../entry/EntrySheet';
import { describeTransaction, formatLongDate } from './describeTransaction';
import './transactiondetail.css';

interface TransactionDetailSheetProps {
  /** 要展示的交易；置为 null 即关闭，关闭动画期间沿用最后一次的内容 */
  readonly tx: Transaction | null;
  readonly onClose: () => void;
}

const TYPE_LABELS = { expense: '支出', income: '收入', transfer: '转账' } as const;
const UNKNOWN_ACCOUNT = '未知账户';

function accountName(accounts: readonly Account[], id: string | undefined): string {
  return accounts.find((a) => a.id === id)?.name ?? UNKNOWN_ACCOUNT;
}

interface DetailRow {
  readonly label: string;
  readonly value: string;
}

function buildRows(tx: Transaction, accounts: readonly Account[]): readonly DetailRow[] {
  const rows: DetailRow[] = [{ label: '日期', value: formatLongDate(tx.date) }];
  if (tx.type === 'transfer') {
    rows.push({ label: '转出账户', value: accountName(accounts, tx.accountId) });
    rows.push({ label: '转入账户', value: accountName(accounts, tx.toAccountId) });
  } else {
    rows.push({ label: '账户', value: accountName(accounts, tx.accountId) });
  }
  if (tx.note) rows.push({ label: '备注', value: tx.note });
  return rows;
}

/** 交易详情：金额、日期、账户、备注，可编辑或删除（删除即时生效，提供撤销） */
export function TransactionDetailSheet({ tx, onClose }: TransactionDetailSheetProps) {
  const { accounts, categories, transactions, actions } = useAppData();
  const toast = useToast();
  const lastTx = useRef<Transaction | null>(null);
  const [editTarget, setEditTarget] = useState<Transaction | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (tx) lastTx.current = tx;
  const base = tx ?? lastTx.current;
  // 编辑保存后以最新数据为准；已删除时退回最后一次的快照
  const shown = base ? (transactions.find((t) => t.id === base.id) ?? base) : null;

  function handleEdit() {
    if (!shown) return;
    setEditTarget(shown);
    setEntryOpen(true);
  }

  async function handleDelete() {
    if (!shown || busy) return;
    const original = shown;
    setBusy(true);
    const ok = await actions.deleteTransaction(original.id);
    setBusy(false);
    if (!ok) return;
    onClose();
    // 撤销原样写回（保留 id 与创建/更新时间）
    toast('已删除', { action: { label: '撤销', onClick: () => void actions.restoreTransaction(original) } });
  }

  const description = shown ? describeTransaction(shown, accounts, categories) : null;
  const tone = shown?.type === 'transfer' ? 'neutral' : shown?.type;
  const signedCents = shown ? (shown.type === 'expense' ? -shown.amountCents : shown.amountCents) : 0;

  return (
    <>
      <Sheet
        open={tx !== null}
        onClose={onClose}
        label="交易详情"
        title={description?.title}
        subtitle={shown ? TYPE_LABELS[shown.type] : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={handleEdit}>
              <Icon name="edit" size={18} />
              编辑
            </Button>
            <Button variant="danger" onClick={() => void handleDelete()} disabled={busy}>
              <Icon name="trash" size={18} />
              删除
            </Button>
          </>
        }
      >
        {shown && description && (
          <div class="tx-detail">
            <div class="tx-detail-hero">
              <span
                class="tx-detail-icon"
                aria-hidden="true"
                style={description.colorKey ? { '--row-color': colorToken(description.colorKey) } : undefined}
              >
                {description.icon}
              </span>
              <MoneyText cents={shown.type === 'transfer' ? shown.amountCents : signedCents} tone={tone} size="display" />
            </div>
            <dl class="tx-detail-list">
              {buildRows(shown, accounts).map((row) => (
                <div class="tx-detail-row" key={row.label}>
                  <dt class="tx-detail-term">{row.label}</dt>
                  <dd class="tx-detail-value">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </Sheet>
      <EntrySheet open={entryOpen} onClose={() => setEntryOpen(false)} editing={editTarget} />
    </>
  );
}
