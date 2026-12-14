import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  isInMonth,
  monthCategoryBreakdown,
  monthlyTrend,
  recentMonths,
  type CategoryKind,
} from '../../domain';
import { followCurrentMonth } from '../../clock';
import { useAppData } from '../../state/AppData';
import { colorToken } from '../../ui/colorToken';
import { DonutChart, type DonutSegment } from '../../ui/DonutChart';
import { Icon } from '../../ui/Icon';
import { MoneyText } from '../../ui/MoneyText';
import { PageHeader } from '../../ui/PageHeader';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Sheet } from '../../ui/Sheet';
import { TrendChart, type TrendPoint } from '../../ui/TrendChart';
import { useNow } from '../../ui/useNow';
import type { Transaction } from '../../domain';
import { TransactionDetailSheet } from '../transactions/TransactionDetailSheet';
import './stats.css';

/** 近 N 个月收支趋势图展示的月份数（SPEC §6.3） */
const TREND_MONTHS = 6;

const VIEW_OPTIONS: readonly { readonly value: CategoryKind; readonly label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
];

/** 把 {year, month} 平移 delta 个月，正确处理跨年边界 */
function shiftMonth(year: number, month: number, delta: number): { readonly year: number; readonly month: number } {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

/** 统计页：月份切换 + 支出/收入占比环形图 + 近 6 个月趋势 + 分类明细（点击展开交易列表）（SPEC §6.3） */
export function StatsPage() {
  const { accounts, categories, transactions } = useAppData();
  const now = useNow();

  const [year, setYear] = useState(() => now.getFullYear());
  const [month, setMonth] = useState(() => now.getMonth() + 1);
  const [viewKind, setViewKind] = useState<CategoryKind>('expense');
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailCategoryId, setDetailCategoryId] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  // 跨日/跨月后：原本停在当前月则跟进到新的当前月，查看历史月份时不打扰
  const prevNow = useRef(now);
  useEffect(() => {
    if (prevNow.current === now) return;
    const next = followCurrentMonth({ year, month }, prevNow.current, now);
    prevNow.current = now;
    if (next.year === year && next.month === month) return;
    setYear(next.year);
    setMonth(next.month);
    setDetailOpen(false);
  }, [now]);

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;

  function goToMonth(delta: number) {
    const next = shiftMonth(year, month, delta);
    setYear(next.year);
    setMonth(next.month);
    setDetailOpen(false);
  }

  function handleViewKindChange(next: CategoryKind) {
    setViewKind(next);
    setDetailOpen(false);
  }

  function openDetail(categoryId: string) {
    setDetailCategoryId(categoryId);
    setDetailOpen(true);
  }

  const monthTransactions = useMemo(
    () => transactions.filter((t) => isInMonth(t.date, year, month)),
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

  const trendMonths = useMemo(() => recentMonths(TREND_MONTHS, new Date(year, month - 1, 1)), [year, month]);
  const trendStats = useMemo(() => monthlyTrend(transactions, trendMonths), [transactions, trendMonths]);
  const trendPoints: readonly TrendPoint[] = useMemo(
    () => trendStats.map((t) => ({ label: `${t.month}月`, incomeCents: t.incomeCents, expenseCents: t.expenseCents })),
    [trendStats],
  );

  const detailCategory = categories.find((c) => c.id === detailCategoryId) ?? null;
  const detailTransactions = useMemo(
    () => (detailCategoryId ? monthTransactions.filter((t) => t.type === viewKind && t.categoryId === detailCategoryId) : []),
    [monthTransactions, detailCategoryId, viewKind],
  );

  const breakdownKindLabel = viewKind === 'expense' ? '支出' : '收入';

  return (
    <>
      <PageHeader title="统计" />
      <section class="stats-month-switcher" aria-label="切换月份">
        <button type="button" class="icon-btn stats-month-prev" aria-label="上一月" onClick={() => goToMonth(-1)}>
          <Icon name="chevron-right" size={20} />
        </button>
        <p class="stats-month-label" aria-live="polite">
          {year}年{month}月
        </p>
        <button type="button" class="icon-btn" aria-label="下一月" disabled={isCurrentMonth} onClick={() => goToMonth(1)}>
          <Icon name="chevron-right" size={20} />
        </button>
      </section>

      {monthTransactions.length === 0 ? (
        <section class="stats-empty">
          <p class="stats-empty-emoji" aria-hidden="true">
            🗒️
          </p>
          <p class="stats-empty-title">这个月还没有记录</p>
          <p class="muted stats-empty-hint">去首页记一笔，这里就会显示这个月的收支统计</p>
        </section>
      ) : (
        <>
          <section class="stats-card" aria-label="分类占比">
            <div class="stats-card-head">
              <h2 class="stats-card-title">{breakdownKindLabel}占比</h2>
              <SegmentedControl options={VIEW_OPTIONS} value={viewKind} onChange={handleViewKindChange} ariaLabel="切换支出或收入占比" />
            </div>
            <div class="stats-donut-row">
              <DonutChart segments={segments} onSegmentClick={openDetail} />
            </div>
          </section>

          <section class="stats-card" aria-label="近 6 个月收支趋势">
            <h2 class="stats-card-title">近 {TREND_MONTHS} 个月收支趋势</h2>
            <div class="stats-trend-legend">
              <span class="stats-legend-item">
                <span class="stats-legend-dot stats-legend-dot--income" aria-hidden="true" />
                收入
              </span>
              <span class="stats-legend-item">
                <span class="stats-legend-dot stats-legend-dot--expense" aria-hidden="true" />
                支出
              </span>
            </div>
            <TrendChart data={trendPoints} />
          </section>

          <section class="stats-card" aria-label="分类明细">
            <h2 class="stats-card-title">{breakdownKindLabel}明细</h2>
            {breakdown.length === 0 ? (
              <p class="muted stats-list-empty">本月暂无{breakdownKindLabel}记录</p>
            ) : (
              <ul class="stats-category-list">
                {breakdown.map((item) => {
                  const category = categories.find((c) => c.id === item.categoryId);
                  return (
                    <li key={item.categoryId}>
                      <button type="button" class="stats-category-row" onClick={() => openDetail(item.categoryId)}>
                        <span class="stats-category-icon" aria-hidden="true">
                          {category?.icon ?? '📦'}
                        </span>
                        <span class="stats-category-main">
                          <span class="stats-category-top">
                            <span class="stats-category-name">{category?.name ?? '未知分类'}</span>
                            <MoneyText cents={item.amountCents} class="stats-category-amount" />
                          </span>
                          <span class="stats-ratio-track">
                            <span
                              class="stats-ratio-fill"
                              style={{
                                width: `${Math.round(item.ratio * 100)}%`,
                                background: category ? colorToken(category.color) : 'var(--color-ink-2)',
                              }}
                            />
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <Sheet
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        label={detailCategory ? `${detailCategory.name} 交易明细` : '交易明细'}
        title={detailCategory ? `${detailCategory.icon} ${detailCategory.name}` : '交易明细'}
        subtitle={`${year}年${month}月`}
      >
        {detailTransactions.length === 0 ? (
          <p class="muted stats-detail-empty">没有符合条件的交易</p>
        ) : (
          <ul class="stats-detail-list">
            {detailTransactions.map((tx) => {
              const account = accounts.find((a) => a.id === tx.accountId);
              const signedCents = viewKind === 'expense' ? -tx.amountCents : tx.amountCents;
              return (
                <li key={tx.id} class="stats-detail-row">
                  <button type="button" class="stats-detail-btn" onClick={() => setSelectedTx(tx)}>
                    <span class="stats-detail-main">
                      <span class="stats-detail-date">
                        {tx.date}
                        {account ? ` · ${account.name}` : ''}
                      </span>
                      {tx.note && <span class="muted stats-detail-note">{tx.note}</span>}
                    </span>
                    <MoneyText cents={signedCents} tone={viewKind} class="stats-detail-amount" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>
      <TransactionDetailSheet tx={selectedTx} onClose={() => setSelectedTx(null)} />
    </>
  );
}
