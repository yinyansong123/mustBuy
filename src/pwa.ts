import { registerSW } from 'virtual:pwa-register';

// 两次主动检查更新之间的最短间隔
const UPDATE_CHECK_INTERVAL_MS = 60 * 1000;

/**
 * 注册 Service Worker，并在每次回到前台时检查新版本。
 * iOS 主屏幕应用常从后台恢复而不重新加载，仅靠导航触发的更新检查不可靠；
 * 发现新版本后由 autoUpdate 自动激活并刷新页面。
 */
export function setupPwaUpdates(): void {
  if (!('serviceWorker' in navigator)) return;
  let lastCheck = 0;
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        const now = Date.now();
        if (now - lastCheck < UPDATE_CHECK_INTERVAL_MS) return;
        lastCheck = now;
        registration.update().catch(() => {
          // 离线时检查失败属正常情况，下次回到前台再试
        });
      };
      check();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
}

/**
 * 请求持久化存储授权（best-effort）。
 * 浏览器可能不支持该 API 或拒绝授权，均不应阻塞应用渲染。
 */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // 授权失败不影响应用正常使用，静默忽略
  }
}
