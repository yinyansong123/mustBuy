import { useMemo, useRef, useState } from 'preact/hooks';
import { isInMonth, monthCategoryBreakdown, sumCents, type CategoryKind } from '../../domain';
import { useAppData } from '../../state/AppData';
import { Button } from '../../ui/Button';
import { colorToken } from '../../ui/colorToken';
import { DonutChart, type DonutSegment } from '../../ui/DonutChart';
import { MoneyText } from '../../ui/MoneyText';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { EntrySheet } from '../entry/EntrySheet';
import { groupTransactionsByDate } from './groupByDate';
import { TransactionRow } from './TransactionRow';
import './home.css';

/** 首页最近交易最多展示条数，避免历史较长后列表无限增长 */
const RECENT_LIMIT = 30;
/** 记一笔保存成功后，悬浮按钮变换为对勾展示的时长（SPEC §5.3） */
const SAVED_FLASH_MS = 900;

const VIEW_OPTIONS: readonly { readonly value: CategoryKind; readonly label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
];

/** 首页：本月收支汇总卡片 + 分类占比环形图 + 最近交易列表 + 悬浮记一笔入口（SPEC §6.1） */
export function HomePage() {
  const { accounts, categories, transactions } = useAppData();
  const [viewKind, setViewKind] = useState<CategoryKind>('expense');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [entryOpen, setEntryOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const monthTransactions = useMemo(
    () => transactions.filter((t) => isInMonth(t.date, year, month)),
    [transactions, year, month],
  );
  const incomeCents = useMemo(
    () => sumCents(monthTransactions.filter((t) => t.type === 'income').map((t) => t.amountCents)),
    [monthTransactions],
  );
  const expenseCents = useMemo(
    () => sumCents(monthTransactions.filter((t) => t.type === 'expense').map((t) => t.amountCents)),
    [monthTransactions],
  );
  const balanceCents = incomeCents - expenseCents;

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

  const recentList = useMemo(() => {
    if (!selectedCategoryId) return transactions.slice(0, RECENT_LIMIT);
    return transactions
      .filter((t) => t.type === viewKind && t.categoryId === selectedCategoryId && isInMonth(t.date, year, month))
      .slice(0, RECENT_LIMIT);
  }, [transactions, selectedCategoryId, viewKind, year, month]);

  const groups = groupTransactionsByDate(recentList, now);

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

  const breakdownKindLabel = viewKind === 'expense' ? '支出' : '收入';

  return (
    <>
      <section class="home-summary" aria-label="本月收支汇总">
        <div class="home-summary-item">
          <p class="field-label">收入</p>
          <MoneyText cents={incomeCents} tone="income" size="lg" />
        </div>
        <div class="home-summary-item">
          <p class="field-label">支出</p>
          <MoneyText cents={expenseCents} tone="expense" size="lg" />
        </div>
        <div class="home-summary-item">
          <p class="field-label">结余</p>
          <MoneyText cents={balanceCents} tone="auto" size="lg" />
        </div>
      </section>

      <section class="home-card home-breakdown" aria-label="本月分类占比">
        <div class="home-breakdown-head">
          <h2 class="home-card-title">本月{breakdownKindLabel}占比</h2>
          <SegmentedControl options={VIEW_OPTIONS} value={viewKind} onChange={handleViewKindChange} ariaLabel="切换支出或收入占比" />
        </div>
        <div class="home-breakdown-body">
          <DonutChart segments={segments} selectedKey={selectedCategoryId} onSegmentClick={handleSegmentClick} />
          <ul class="home-breakdown-legend">
            {segments.map((seg) => (
              <li key={seg.key} class={`home-legend-item${selectedCategoryId === seg.key ? ' is-selected' : ''}`}>
                <button type="button" class="home-legend-row" onClick={() => handleSegmentClick(seg.key)}>
                  <span class="home-legend-dot" style={{ background: seg.color }} aria-hidden="true" />
                  <span class="home-legend-label">{seg.label}</span>
                  <MoneyText cents={seg.amountCents} class="home-legend-amount" />
                </button>
              </li>
            ))}
            {segments.length === 0 && <li class="muted home-legend-empty">本月暂无{breakdownKindLabel}记录</li>}
          </ul>
        </div>
      </section>

      <section class="home-card" aria-label="最近交易">
        <h2 class="home-card-title">最近交易</h2>
        {groups.length === 0 ? (
          <p class="muted home-recent-empty">没有符合筛选条件的记录</p>
        ) : (
          groups.map((group) => (
            <div class="home-date-group" key={group.label}>
              <p class="home-date-label">{group.label}</p>
              <ul class="home-tx-list">
                {group.items.map((tx) => (
                  <TransactionRow key={tx.id} transaction={tx} accounts={accounts} categories={categories} />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      {/* 为悬浮记一笔按钮预留空间，避免遮挡最后一条交易 */}
      <div class="home-fab-spacer" aria-hidden="true" />

      <button
        type="button"
        class={`home-fab${savedFlash ? ' is-saved' : ''}`}
        aria-label="记一笔"
        onClick={() => setEntryOpen(true)}
      >
        {savedFlash ? '✓' : '＋'}
      </button>
      <EntrySheet open={entryOpen} onClose={() => setEntryOpen(false)} onSaved={handleSaved} />
    </>
  );
}
