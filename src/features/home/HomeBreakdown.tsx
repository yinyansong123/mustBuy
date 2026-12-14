import type { CategoryKind } from '../../domain';
import { DonutChart, type DonutSegment } from '../../ui/DonutChart';
import { MoneyText } from '../../ui/MoneyText';
import { SegmentedControl } from '../../ui/SegmentedControl';

const VIEW_OPTIONS: readonly { readonly value: CategoryKind; readonly label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
];

/** 环形图尺寸：紧凑展示，图例排在右侧 */
const DONUT_SIZE = 132;
const DONUT_THICKNESS = 18;

interface HomeBreakdownProps {
  readonly month: number;
  readonly viewKind: CategoryKind;
  readonly segments: readonly DonutSegment[];
  readonly selectedKey: string | null;
  readonly onViewKindChange: (kind: CategoryKind) => void;
  readonly onSegmentClick: (key: string) => void;
}

/** 本月分类占比：紧凑环形图 + 可点击图例（点击即筛选下方列表） */
export function HomeBreakdown({ month, viewKind, segments, selectedKey, onViewKindChange, onSegmentClick }: HomeBreakdownProps) {
  const kindLabel = viewKind === 'expense' ? '支出' : '收入';
  return (
    <section class="home-card home-breakdown" aria-label={`${month}月分类占比`}>
      <div class="home-breakdown-head">
        <h2 class="home-card-title">{month}月{kindLabel}占比</h2>
        <SegmentedControl options={VIEW_OPTIONS} value={viewKind} onChange={onViewKindChange} ariaLabel="切换支出或收入占比" />
      </div>
      <div class="home-breakdown-body">
        <DonutChart
          segments={segments}
          size={DONUT_SIZE}
          thickness={DONUT_THICKNESS}
          selectedKey={selectedKey}
          onSegmentClick={onSegmentClick}
        />
        <ul class="home-breakdown-legend">
          {segments.map((seg) => (
            <li key={seg.key} class={`home-legend-item${selectedKey === seg.key ? ' is-selected' : ''}`}>
              <button type="button" class="home-legend-row" aria-pressed={selectedKey === seg.key} onClick={() => onSegmentClick(seg.key)}>
                <span class="home-legend-dot" style={{ background: seg.color }} aria-hidden="true" />
                <span class="home-legend-label">{seg.label}</span>
                <MoneyText cents={seg.amountCents} class="home-legend-amount" />
              </button>
            </li>
          ))}
          {segments.length === 0 && <li class="muted home-legend-empty">本月暂无{kindLabel}记录</li>}
        </ul>
      </div>
    </section>
  );
}
