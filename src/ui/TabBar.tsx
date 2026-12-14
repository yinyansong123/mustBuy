import { Icon, type IconName } from './Icon';
import './tabbar.css';

export type TabKey = 'home' | 'stats' | 'accounts' | 'wishes' | 'settings';

interface TabDef {
  readonly key: TabKey;
  readonly label: string;
  readonly icon: IconName;
}

const TABS: readonly TabDef[] = [
  { key: 'home', label: '首页', icon: 'home' },
  { key: 'stats', label: '统计', icon: 'chart' },
  { key: 'accounts', label: '账户', icon: 'wallet' },
  { key: 'wishes', label: '心愿', icon: 'heart' },
  { key: 'settings', label: '设置', icon: 'settings' },
];

interface TabBarProps {
  readonly active: TabKey;
  readonly onChange: (tab: TabKey) => void;
}

/** 底部标签栏：首页 / 统计 / 账户 / 心愿 / 设置，内部 state 切换，不依赖路由库 */
export function TabBar({ active, onChange }: TabBarProps) {
  return (
    <nav class="tabbar" aria-label="主导航">
      <div class="tabbar-inner">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            class={`tab${active === tab.key ? ' is-active' : ''}`}
            aria-current={active === tab.key ? 'page' : undefined}
            onClick={() => onChange(tab.key)}
          >
            <span class="tab-indicator" aria-hidden="true" />
            <span class="tab-icon">
              <Icon name={tab.icon} filled={active === tab.key} />
            </span>
            <span class="tab-label">{tab.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
