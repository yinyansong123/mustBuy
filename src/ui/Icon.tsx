import type { JSX } from 'preact';
import './icon.css';

export type IconName =
  | 'home'
  | 'chart'
  | 'wallet'
  | 'heart'
  | 'settings'
  | 'close'
  | 'edit'
  | 'trash'
  | 'archive'
  | 'unarchive'
  | 'arrow-up'
  | 'arrow-down'
  | 'plus'
  | 'check'
  | 'chevron-right'
  | 'search'
  | 'grip'
  | 'list';

interface IconProps {
  readonly name: IconName;
  /** 边长（px），默认 22 */
  readonly size?: number;
  /** 强调态：线条加粗并给封闭形状铺一层淡色填充 */
  readonly filled?: boolean;
}

type TintProps = { readonly fill?: string; readonly fillOpacity?: number };

/** 每个图标按 24x24 画布绘制；tint 只作用于封闭形状 */
const ICONS: Readonly<Record<IconName, (tint: TintProps) => JSX.Element>> = {
  home: (t) => <path d="M3.5 10.5 12 3.5l8.5 7V19.5a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-6v6H5a1.5 1.5 0 0 1-1.5-1.5z" {...t} />,
  chart: (t) => (
    <>
      <rect x="4" y="11" width="4" height="9" rx="1" {...t} />
      <rect x="10" y="4" width="4" height="16" rx="1" {...t} />
      <rect x="16" y="14" width="4" height="6" rx="1" {...t} />
    </>
  ),
  wallet: (t) => (
    <>
      <path d="M4 7v10a2 2 0 0 0 2 2h12a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 18 8H6a2 2 0 0 1-2-2 2 2 0 0 1 2-2h10.5" {...t} />
      <circle cx="15.5" cy="13.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  heart: (t) => <path d="M12 20s-7-4.35-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.65-7 10-7 10z" {...t} />,
  settings: (t) => (
    <>
      <path d="M4 7h8M18 7h2M4 17h2M12 17h8" />
      <circle cx="15" cy="7" r="2.5" {...t} />
      <circle cx="9" cy="17" r="2.5" {...t} />
    </>
  ),
  close: () => <path d="M6 6l12 12M18 6 6 18" />,
  edit: (t) => (
    <>
      <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" {...t} />
      <path d="M14.5 6.5l3 3" />
    </>
  ),
  trash: () => <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 17 19l1-12M9 7V4.5h6V7" />,
  archive: (t) => (
    <>
      <rect x="3.5" y="4.5" width="17" height="4.5" rx="1" {...t} />
      <path d="M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4" />
    </>
  ),
  unarchive: (t) => (
    <>
      <rect x="3.5" y="4.5" width="17" height="4.5" rx="1" {...t} />
      <path d="M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9M12 17v-5M9.5 14.2l2.5-2.5 2.5 2.5" />
    </>
  ),
  'arrow-up': () => <path d="M12 19V5M6 11l6-6 6 6" />,
  'arrow-down': () => <path d="M12 5v14M6 13l6 6 6-6" />,
  plus: () => <path d="M12 5v14M5 12h14" />,
  check: () => <path d="M5 12.5l4.5 4.5L19 7.5" />,
  'chevron-right': () => <path d="M9 5l7 7-7 7" />,
  search: () => (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  grip: () => (
    <g fill="currentColor" stroke="none">
      <circle cx="9" cy="6" r="1.4" />
      <circle cx="15" cy="6" r="1.4" />
      <circle cx="9" cy="12" r="1.4" />
      <circle cx="15" cy="12" r="1.4" />
      <circle cx="9" cy="18" r="1.4" />
      <circle cx="15" cy="18" r="1.4" />
    </g>
  ),
  list: () => (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4.5" cy="6" r="0.6" />
      <circle cx="4.5" cy="12" r="0.6" />
      <circle cx="4.5" cy="18" r="0.6" />
    </>
  ),
};

const TINT: TintProps = { fill: 'currentColor', fillOpacity: 0.18 };
const NO_TINT: TintProps = {};

/** 线性图标：继承 currentColor，纯装饰（aria-hidden），语义由外层按钮的 aria-label 提供 */
export function Icon({ name, size = 22, filled = false }: IconProps) {
  return (
    <svg
      class="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={filled ? 2.1 : 1.75}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name](filled ? TINT : NO_TINT)}
    </svg>
  );
}
