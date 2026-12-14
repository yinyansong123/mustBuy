import type { ComponentChildren } from 'preact';
import { formatCents, sumCents } from '../domain';
import './donutchart.css';

/** 环形图的一个扇区；color 为任意合法 CSS 颜色值（建议传 colorToken() 得到的 CSS 变量引用） */
export interface DonutSegment {
  readonly key: string;
  readonly label: string;
  readonly amountCents: number;
  readonly color: string;
}

interface DonutChartProps {
  readonly segments: readonly DonutSegment[];
  readonly selectedKey?: string | null;
  readonly onSegmentClick?: (key: string) => void;
  /** 中心展示内容；不传时默认展示全部扇区金额之和 */
  readonly centerLabel?: ComponentChildren;
  readonly size?: number;
  readonly thickness?: number;
  readonly emptyLabel?: string;
}

const DEFAULT_SIZE = 168;

interface Arc extends DonutSegment {
  readonly dash: number;
  readonly offset: number;
}

function layoutArcs(segments: readonly DonutSegment[], circumference: number, total: number): readonly Arc[] {
  let offset = 0;
  return segments
    .filter((s) => s.amountCents > 0)
    .map((s) => {
      const dash = (s.amountCents / total) * circumference;
      const arc: Arc = { ...s, dash, offset };
      offset += dash;
      return arc;
    });
}

/**
 * 通用自绘 SVG 环形图：只负责按 segments 画扇区、上报点击，不假设业务含义
 * （不写死"只能是支出类别"），供首页收支占比与统计页复用（SPEC §6.1 / §6.3）。
 */
export function DonutChart({
  segments,
  selectedKey = null,
  onSegmentClick,
  centerLabel,
  size = DEFAULT_SIZE,
  thickness,
  emptyLabel = '暂无数据',
}: DonutChartProps) {
  const strokeWidth = thickness ?? Math.round(size / 7);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = sumCents(segments.map((s) => Math.max(0, s.amountCents)));
  const center = size / 2;
  const arcs = total > 0 ? layoutArcs(segments, circumference, total) : [];
  const summary = arcs.map((arc) => `${arc.label} ${formatCents(arc.amountCents)}`).join('；');

  const handleKeyDown = (key: string) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSegmentClick?.(key);
    }
  };

  return (
    <div class="donut" style={{ width: size, height: size }}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        class="donut-svg"
        aria-hidden={onSegmentClick ? undefined : 'true'}
      >
        <circle
          class="donut-track"
          cx={center}
          cy={center}
          r={radius}
          stroke-width={strokeWidth}
          fill="none"
          aria-hidden="true"
        />
        {arcs.map((arc) => (
          <circle
            key={arc.key}
            class={`donut-arc${selectedKey && selectedKey !== arc.key ? ' is-dimmed' : ''}`}
            cx={center}
            cy={center}
            r={radius}
            stroke={arc.color}
            stroke-width={strokeWidth}
            stroke-dasharray={`${arc.dash} ${circumference - arc.dash}`}
            stroke-dashoffset={-arc.offset}
            stroke-linecap="butt"
            fill="none"
            role={onSegmentClick ? 'button' : undefined}
            tabIndex={onSegmentClick ? 0 : undefined}
            aria-label={`${arc.label} ${formatCents(arc.amountCents)}`}
            onClick={onSegmentClick ? () => onSegmentClick(arc.key) : undefined}
            onKeyDown={onSegmentClick ? handleKeyDown(arc.key) : undefined}
          />
        ))}
      </svg>
      <div class="donut-center">
        {centerLabel ?? (total > 0 ? (
          <span class="num donut-total">{formatCents(total)}</span>
        ) : (
          <span class="muted donut-empty">{emptyLabel}</span>
        ))}
      </div>
      {total > 0 && <p class="visually-hidden">{`分类占比：${summary}`}</p>}
    </div>
  );
}
