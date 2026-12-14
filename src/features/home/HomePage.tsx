import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isInMonth, monthCategoryBreakdown, type CategoryKind, type Transaction } from '../../domain';
import { useAppData } from '../../state/AppData';
import { Button } from '../../ui/Button';
import { colorToken } from '../../ui/colorToken';
import type { DonutSegment } from '../../ui/DonutChart';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/PageHeader';
import { useNow } from '../../ui/useNow';
import { EntrySheet } from '../entry/EntrySheet';
import { LedgerSheet } from '../transactions/LedgerSheet';
import { TransactionDetailSheet } from '../transactions/TransactionDetailSheet';
import { TransactionGroups } from '../transactions/TransactionGroups';
import { sumIncomeExpense } from '../transactions/totals';
import { groupTransactionsByDate } from './groupByDate';
import { HomeBreakdown } from './HomeBreakdown';
import { HomeSummary } from './HomeSummary';
import { selectRecentPool } from './recentList';
import './home.css';

/** 首页最近交易最多展示条数，更多记录通过「查看全部账单」查看 */
const RECENT_LIMIT = 20;
/** 记一笔保存成功后，悬浮按钮变换为对勾展示的时长（SPEC §5.3） */
const SAVED_FLASH_MS = 900;

/** 首页：本月结余 + 分类占比 + 最近交易 + 悬浮记一笔入口（SPEC §6.1） */
export function HomePage() {
  const { accounts, categories, transactions } = useAppData();
  const [viewKind, setViewKind] = useState<CategoryKind>('expense');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const now = useNow();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const { incomeCents, expenseCents } = useMemo(
    () => sumIncomeExpense(transactions.filter((t) => isInMonth(t.date, year, month))),
    [transactions, year, month],
  );

  const breakdown = useMemo(
    () => monthCategoryBreakdown(transactions, categories, year, month, viewKind),
    [transactions, categories, year, month, viewKind],
  );
  const segments: readonly DonutSegment[] = useMemo(
    () =>
      breakdown.map((item) => {
        const category = categories.find((c) => c.id === item.categoryId);
        return {
          key: item.categoryId,
          label: category?.name ?? '未知分类',
          amountCents: item.amountCents,
          color: category ? colorToken(category.color) : 'var(--color-ink-2)',
        };
      }),
    [breakdown, categories],
  );

  const pool = useMemo(
    () => selectRecentPool(transactions, { kind: viewKind, categoryId: selectedCategoryId, year, month, limit: RECENT_LIMIT }),
    [transactions, viewKind, selectedCategoryId, year, month],
  );
  const groups = useMemo(
    () => groupTransactionsByDate(pool.slice(0, RECENT_LIMIT), now, pool),
    [pool, now],
  );
  const selectedCategory = categories.find((c) => c.id === selectedCategoryId) ?? null;
  const hasStaleSelection = selectedCategoryId !== null && selectedCategory === null;
  const kindLabel = viewKind === 'expense' ? '支出' : '收入';

  // 选中的分类已被删除时清除筛选，避免列表一直为空
  useEffect(() => {
    if (hasStaleSelection) setSelectedCategoryId(null);
  }, [hasStaleSelection]);

  function handleViewKindChange(next: CategoryKind) {
    setViewKind(next);
    setSelectedCategoryId(null);
  }

  function handleSegmentClick(key: string) {
    setSelectedCategoryId((prev) => (prev === key ? null : key));
  }

  function handleSaved() {
    setSavedFlash(true);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setSavedFlash(false), SAVED_FLASH_MS);
  }

  if (transactions.length === 0) {
    return (
      <>
        <PageHeader title="墨账" />
        <section class="home-empty">
          <p class="home-empty-emoji" aria-hidden="true">
            📘
          </p>
          <p class="home-empty-title">还没有记录，从第一笔开始</p>
          <p class="muted home-empty-hint">记下每一笔收支，墨账帮你把账算清楚</p>
          <Button variant="primary" onClick={() => setEntryOpen(true)}>
            记第一笔
          </Button>
        </section>
        <EntrySheet open={entryOpen} onClose={() => setEntryOpen(false)} onSaved={handleSaved} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="墨账" />
      <HomeSummary month={month} incomeCents={incomeCents} expenseCents={expenseCents} />
      <HomeBreakdown
        month={month}
        viewKind={viewKind}
        segments={segments}
        selectedKey={selectedCategoryId}
        onViewKindChange={handleViewKindChange}
        onSegmentClick={handleSegmentClick}
      />

      <section class="home-card" aria-label="最近交易">
        <div class="home-recent-head">
          <h2 class="home-card-title">
            {selectedCategory ? `${selectedCategory.name} · ${month}月${kindLabel}` : '最近交易'}
          </h2>
          {selectedCategory && (
            <button
              type="button"
              class="home-filter-chip"
              aria-label={`清除筛选：${selectedCategory.name}`}
              onClick={() => setSelectedCategoryId(null)}
            >
              {selectedCategory.name}
              <Icon name="close" size={16} />
            </button>
          )}
        </div>
        {groups.length === 0 ? (
          <p class="muted home-recent-empty">没有符合筛选条件的记录</p>
        ) : (
          <div class="home-tx-list">
            <TransactionGroups groups={groups} accounts={accounts} categories={categories} onSelect={setSelectedTx} />
          </div>
        )}
        <button type="button" class="home-ledger-btn" onClick={() => setLedgerOpen(true)}>
          查看全部账单
          <Icon name="chevron-right" size={18} />
        </button>
      </section>

      {/* 为悬浮记一笔按钮预留空间，避免遮挡最后一行与账单入口 */}
      <div class="home-fab-spacer" aria-hidden="true" />

      <button
        type="button"
        class={`home-fab${savedFlash ? ' is-saved' : ''}`}
        aria-label="记一笔"
        onClick={() => setEntryOpen(true)}
      >
        <Icon name={savedFlash ? 'check' : 'plus'} size={26} />
      </button>
      <EntrySheet open={entryOpen} onClose={() => setEntryOpen(false)} onSaved={handleSaved} />
      <TransactionDetailSheet tx={selectedTx} onClose={() => setSelectedTx(null)} />
      <LedgerSheet open={ledgerOpen} onClose={() => setLedgerOpen(false)} />
    </>
  );
}
