import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { AccountsPage } from './features/accounts/AccountsPage';
import { HomePage } from './features/home/HomePage';
import { SettingsPage } from './features/settings/SettingsPage';
import { StatsPage } from './features/stats/StatsPage';
import { WishesPage } from './features/wishes/WishesPage';
import { AppDataProvider, useAppData } from './state/AppData';
import { markVisited, scrollFor, withScroll, type ScrollPositions } from './tabRetention';
import { Button } from './ui/Button';
import { TabBar, type TabKey } from './ui/TabBar';
import { ToastProvider } from './ui/Toast';
import { NowProvider } from './ui/useNow';
import './app.css';

const TAB_PAGES: Readonly<Record<TabKey, () => JSX.Element>> = {
  home: () => <HomePage />,
  stats: () => <StatsPage />,
  accounts: () => <AccountsPage />,
  wishes: () => <WishesPage />,
  settings: () => <SettingsPage />,
};

/** 应用主体：加载失败展示重试；否则底部 TabBar + 各 tab 页面（首次访问时挂载，之后一直保留，仅用 hidden 切换显示） */
function Shell() {
  const { status, actions } = useAppData();
  const [tab, setTab] = useState<TabKey>('home');
  const [visited, setVisited] = useState<readonly TabKey[]>(['home']);
  const scrollPositions = useRef<ScrollPositions>({});

  function handleTabChange(next: TabKey) {
    if (next === tab) return;
    scrollPositions.current = withScroll(scrollPositions.current, tab, window.scrollY);
    setVisited((prev) => markVisited(prev, next));
    setTab(next);
  }

  // 目标页取消 hidden 后再恢复其滚动位置（首次访问为 0）
  useLayoutEffect(() => {
    window.scrollTo(0, scrollFor(scrollPositions.current, tab));
  }, [tab]);

  return (
    <NowProvider activeKey={tab}>
      <main class="app-shell">
        {status === 'error' && (
          <div class="load-error">
            <p>数据加载失败，请重试</p>
            <Button variant="primary" onClick={() => void actions.reload()}>
              重试
            </Button>
          </div>
        )}
        {status !== 'error' &&
          visited.map((key) => (
            <div key={key} class="tab-page" hidden={key !== tab}>
              {TAB_PAGES[key]()}
            </div>
          ))}
      </main>
      <TabBar active={tab} onChange={handleTabChange} />
    </NowProvider>
  );
}

/** 应用外壳：全局 Toast + 全局数据，内部用 state 切换 tab，不引入路由库 */
export function App() {
  return (
    <ToastProvider>
      <AppDataProvider>
        <Shell />
      </AppDataProvider>
    </ToastProvider>
  );
}
