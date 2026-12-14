import './tabbar.css';

export type TabKey = 'home' | 'stats' | 'accounts' | 'settings';

interface TabDef {
  readonly key: TabKey;
  readonly label: string;
  readonly icon: string;
}

const TABS: readonly TabDef[] = [
  { key: 'home', label: '首页', icon: '🏠' },
  { key: 'stats', label: '统计', icon: '📊' },
  { key: 'accounts', label: '账户', icon: '💳' },
  { key: 'settings', label: '设置', icon: '⚙️' },
];

interface TabBarProps {
  readonly active: TabKey;
  readonly onChange: (tab: TabKey) => void;
}

/** 底部标签栏：首页 / 统计 / 账户 / 设置，内部 state 切换，不依赖路由库 */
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
            <span class="tab-icon" aria-hidden="true">
              {tab.icon}
            </span>
            <span class="tab-label">{tab.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
