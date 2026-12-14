import { formatCents } from '../domain';
import './trendchart.css';

/** 趋势图的一个数据点：通常对应一个月，但组件本身不假设时间粒度 */
export interface TrendPoint {
  readonly label: string;
  readonly incomeCents: number;
  readonly expenseCents: number;
}

interface TrendChartProps {
  readonly data: readonly TrendPoint[];
  readonly height?: number;
  readonly incomeColor?: string;
  readonly expenseColor?: string;
  readonly emptyLabel?: string;
}

const DEFAULT_HEIGHT = 120;
const VIEW_WIDTH = 100;
/** 金额很小但非零时，柱子至少露出这个高度，避免看起来像没有数据 */
const MIN_VISIBLE_BAR = 1.5;

interface Bar {
  readonly key: string;
  readonly x: number;
  readonly width: number;
  readonly barHeight: number;
  readonly color: string;
}

/**
 * 通用自绘 SVG 双色柱状图：每个数据点画一组双色柱子（默认收入／支出配色），标签展示在下方。
 * 不内置任何统计业务逻辑，调用方传入已聚合好的点位（如 domain.monthlyTrend 的结果）即可，
 * 供统计页「近 N 个月收支趋势」复用，也可用于其他双序列对比场景（SPEC §6.3）。
 */
export function TrendChart({
  data,
  height = DEFAULT_HEIGHT,
  incomeColor = 'var(--color-income)',
  expenseColor = 'var(--color-expense)',
  emptyLabel = '暂无数据',
}: TrendChartProps) {
  const hasData = data.some((d) => d.incomeCents > 0 || d.expenseCents > 0);
  const maxCents = Math.max(1, ...data.flatMap((d) => [d.incomeCents, d.expenseCents]));
  const groupWidth = VIEW_WIDTH / Math.max(1, data.length);
  const barWidth = groupWidth * 0.32;
  const gap = groupWidth * 0.06;

  const toBarHeight = (cents: number): number => {
    if (cents <= 0) return 0;
    return Math.max(MIN_VISIBLE_BAR, (cents / maxCents) * height);
  };

  const bars: readonly Bar[] = data.flatMap((point, i) => {
    const groupCenter = i * groupWidth + groupWidth / 2;
    return [
      {
        key: `${i}-income`,
        x: groupCenter - gap / 2 - barWidth,
        width: barWidth,
        barHeight: toBarHeight(point.incomeCents),
        color: incomeColor,
      },
      {
        key: `${i}-expense`,
        x: groupCenter + gap / 2,
        width: barWidth,
        barHeight: toBarHeight(point.expenseCents),
        color: expenseColor,
      },
    ];
  });

  // 柱状图本身标记为装饰性（aria-hidden），改用这段纯文本摘要给屏幕阅读器
  const summary = data
    .map((p) => `${p.label} 收入 ${formatCents(p.incomeCents)} 支出 ${formatCents(p.expenseCents)}`)
    .join('；');

  return (
    <div class="trend-chart">
      {hasData ? (
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${height}`}
          width="100%"
          height={height}
          class="trend-chart-svg"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {bars.map((bar) => (
            <rect key={bar.key} x={bar.x} y={height - bar.barHeight} width={bar.width} height={bar.barHeight} fill={bar.color} />
          ))}
        </svg>
      ) : (
        <p class="muted trend-chart-empty">{emptyLabel}</p>
      )}
      <div class="trend-chart-labels" aria-hidden="true">
        {data.map((point, i) => (
          <span key={`${point.label}-${i}`} class="trend-chart-label">
            {point.label}
          </span>
        ))}
      </div>
      {hasData && <p class="visually-hidden">{summary}</p>}
    </div>
  );
}
