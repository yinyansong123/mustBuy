import type { TabKey } from './ui/TabBar';

/** 各 tab 离开时记录的窗口滚动位置 */
export type ScrollPositions = Readonly<Partial<Record<TabKey, number>>>;

/** 标记 tab 已访问：已在列表中时原样返回，否则追加（惰性挂载，访问过的 tab 永不卸载） */
export function markVisited(visited: readonly TabKey[], tab: TabKey): readonly TabKey[] {
  return visited.includes(tab) ? visited : [...visited, tab];
}

/** 记录某个 tab 的滚动位置，返回新对象；负数与非有限值按 0 处理 */
export function withScroll(positions: ScrollPositions, tab: TabKey, scrollY: number): ScrollPositions {
  const safe = Number.isFinite(scrollY) && scrollY > 0 ? scrollY : 0;
  return { ...positions, [tab]: safe };
}

/** 读取某个 tab 上次离开时的滚动位置，未记录时为 0 */
export function scrollFor(positions: ScrollPositions, tab: TabKey): number {
  return positions[tab] ?? 0;
}
