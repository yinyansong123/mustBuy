import type { ColorKey } from '../domain';

/** 将分类色键映射为对应的 CSS 自定义属性引用（见 src/styles/tokens.css §5.2） */
export function colorToken(key: ColorKey): string {
  return `var(--color-${key})`;
}
