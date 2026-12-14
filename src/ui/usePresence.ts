import { useEffect, useState } from 'preact/hooks';

/** 浮层出场 / 退场阶段：closed 时不渲染内容 */
export type Phase = 'closed' | 'entering' | 'open' | 'leaving';

/** 退场动画时长，需与对应 CSS 的 transition 时长保持一致 */
const EXIT_MS = 320;

let lockCount = 0;

/** 为浮层（底部弹层、确认框等）管理挂载与动画阶段，退场动画播放完毕后才真正卸载 */
export function usePresence(open: boolean): Phase {
  const [phase, setPhase] = useState<Phase>('closed');
  useEffect(() => {
    if (open) {
      setPhase('entering');
      let frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setPhase('open'));
      });
      return () => cancelAnimationFrame(frame);
    }
    setPhase((p) => (p === 'closed' ? 'closed' : 'leaving'));
    const timer = setTimeout(() => setPhase('closed'), EXIT_MS);
    return () => clearTimeout(timer);
  }, [open]);
  return phase;
}

/** 浮层打开期间锁定页面滚动；支持多层浮层同时打开（引用计数） */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    lockCount += 1;
    document.documentElement.classList.add('is-scroll-locked');
    return () => {
      lockCount -= 1;
      if (lockCount === 0) document.documentElement.classList.remove('is-scroll-locked');
    };
  }, [active]);
}

/** 打开期间按 Esc 关闭浮层 */
export function useEscape(active: boolean, onEscape: () => void): void {
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onEscape();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active, onEscape]);
}
