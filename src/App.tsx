import { useState } from 'preact/hooks';
import { AccountsPage } from './features/accounts/AccountsPage';
import { HomePage } from './features/home/HomePage';
import { SettingsPage } from './features/settings/SettingsPage';
import { StatsPage } from './features/stats/StatsPage';
import { AppDataProvider, useAppData } from './state/AppData';
import { Button } from './ui/Button';
import { TabBar, type TabKey } from './ui/TabBar';
import { ToastProvider } from './ui/Toast';

/** 应用主体：根据加载状态展示重试提示，否则渲染底部 TabBar + 当前 tab 对应页面 */
function Shell() {
  const { status, actions } = useAppData();
  const [tab, setTab] = useState<TabKey>('home');

  return (
    <>
      <main class="app-shell">
        {status === 'error' && (
          <div class="load-error">
            <p>数据加载失败，请重试</p>
            <Button variant="primary" onClick={() => void actions.reload()}>
              重试
            </Button>
          </div>
        )}
        {status !== 'error' && (
          <div class="page-enter" key={tab}>
            {tab === 'home' && <HomePage />}
            {tab === 'stats' && <StatsPage />}
            {tab === 'accounts' && <AccountsPage />}
            {tab === 'settings' && <SettingsPage />}
          </div>
        )}
      </main>
      <TabBar active={tab} onChange={setTab} />
    </>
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
