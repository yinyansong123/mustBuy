import type { ComponentChildren } from 'preact';
import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useState } from 'preact/hooks';
import { advanceIfDayChanged } from '../clock';

const NowContext = createContext<Date>(new Date());

interface NowProviderProps {
  /** 当前激活的 tab 标识；变化（切回某个 tab）时检查是否已跨日 */
  readonly activeKey: string;
  readonly children: ComponentChildren;
}

/** 提供「当前时间」：仅在本地日期变化时更新引用，切回 tab 与页面重新可见时检查 */
export function NowProvider({ activeKey, children }: NowProviderProps) {
  const [now, setNow] = useState(() => new Date());
  const refresh = useCallback(() => setNow((prev) => advanceIfDayChanged(prev, new Date())), []);

  useEffect(refresh, [activeKey, refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  return <NowContext.Provider value={now}>{children}</NowContext.Provider>;
}

/** 读取当前时间；同一天内引用保持稳定，跨日后更新 */
export function useNow(): Date {
  return useContext(NowContext);
}
