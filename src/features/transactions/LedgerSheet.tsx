import { useMemo, useState } from 'preact/hooks';
import type { Transaction } from '../../domain';
import { useAppData } from '../../state/AppData';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useNow } from '../../ui/useNow';
import { groupTransactionsByDate } from '../home/groupByDate';
import { filterTransactions, sortRecentFirst, type LedgerFilter } from './filterTransactions';
import { TransactionDetailSheet } from './TransactionDetailSheet';
import { TransactionGroups } from './TransactionGroups';
import { formatSubtotal, sumIncomeExpense } from './totals';
import './ledger.css';

interface LedgerSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

/** 每次最多渲染的交易条数，避免历史很长时一次性渲染上千行 */
const PAGE_SIZE = 150;
const EMPTY_FILTER: LedgerFilter = { query: '', accountId: null };

/** 全部账单：搜索 + 账户筛选 + 按日分组的完整列表，点击行打开详情（叠在账单之上） */
export function LedgerSheet({ open, onClose }: LedgerSheetProps) {
  const { accounts, categories, transactions } = useAppData();
  const [filter, setFilter] = useState<LedgerFilter>(EMPTY_FILTER);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const now = useNow();
  const [selected, setSelected] = useState<Transaction | null>(null);

  const sorted = useMemo(() => sortRecentFirst(transactions), [transactions]);
  const filtered = useMemo(
    () => filterTransactions(sorted, filter, accounts, categories),
    [sorted, filter, accounts, categories],
  );
  const visible = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const groups = useMemo(() => groupTransactionsByDate(visible, now, filtered), [visible, now, filtered]);
  const totals = useMemo(() => sumIncomeExpense(filtered), [filtered]);
  const subtotal = formatSubtotal(totals.incomeCents, totals.expenseCents);
  const activeAccounts = accounts.filter((a) => !a.archived);
  const isFiltering = filter.query.trim() !== '' || filter.accountId !== null;

  function updateFilter(next: Partial<LedgerFilter>) {
    setFilter((prev) => ({ ...prev, ...next }));
    setVisibleCount(PAGE_SIZE);
  }

  function handleClose() {
    setSelected(null);
    onClose();
  }

  return (
    <>
      <Sheet open={open} onClose={handleClose} fullscreen label="全部账单" title="全部账单">
        <div class="ledger">
          <label class="ledger-search">
            <Icon name="search" size={18} />
            <input
              type="search"
              class="ledger-search-input"
              placeholder="搜索备注、分类或账户"
              aria-label="搜索账单"
              value={filter.query}
              onInput={(e) => updateFilter({ query: e.currentTarget.value })}
            />
          </label>

          <div class="ledger-chips" role="group" aria-label="按账户筛选">
            <button
              type="button"
              class={`ledger-chip${filter.accountId === null ? ' is-active' : ''}`}
              aria-pressed={filter.accountId === null}
              onClick={() => updateFilter({ accountId: null })}
            >
              全部
            </button>
            {activeAccounts.map((account) => (
              <button
                type="button"
                key={account.id}
                class={`ledger-chip${filter.accountId === account.id ? ' is-active' : ''}`}
                aria-pressed={filter.accountId === account.id}
                onClick={() => updateFilter({ accountId: filter.accountId === account.id ? null : account.id })}
              >
                {account.name}
              </button>
            ))}
          </div>

          <p class="ledger-total muted" aria-live="polite">
            共 {filtered.length} 笔{subtotal ? ` · ${subtotal}` : ''}
          </p>

          {filtered.length === 0 ? (
            <p class="ledger-empty muted">{isFiltering ? '没有符合条件的账单' : '还没有账单'}</p>
          ) : (
            <TransactionGroups groups={groups} accounts={accounts} categories={categories} onSelect={setSelected} />
          )}

          {filtered.length > visible.length && (
            <button type="button" class="ledger-more" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
              显示更多（还有 {filtered.length - visible.length} 笔）
            </button>
          )}
        </div>
      </Sheet>
      <TransactionDetailSheet tx={selected} onClose={() => setSelected(null)} />
    </>
  );
}
