import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon';
import { releaseVelocity, shouldDismiss } from './sheetDrag';
import { useEscape, usePresence, useScrollLock } from './usePresence';
import './button.css';
import './sheet.css';

interface SheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title?: ComponentChildren;
  readonly subtitle?: ComponentChildren;
  /** 无障碍名称，title 不是纯文本时也需要提供 */
  readonly label: string;
  /** 全屏模式：铺满屏幕，适合记一笔这类有大量内容的流程 */
  readonly fullscreen?: boolean;
  readonly footer?: ComponentChildren;
  readonly children: ComponentChildren;
}

/** 打开时把焦点移入面板，关闭后归还给原先聚焦的元素 */
function useFocusReturn(open: boolean, panel: { readonly current: HTMLElement | null }): void {
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    return () => previous?.focus?.({ preventScroll: true });
  }, [open]);
}

/** 与 usePresence 退场时长对齐：下拉关闭后若父组件未真正关闭，延迟复位 */
const DISMISS_RESET_MS = 420;

interface DragState {
  readonly pointerId: number;
  readonly startY: number;
  readonly lastY: number;
  readonly lastT: number;
  readonly velocity: number;
}

/** 手柄/标题区下拉关闭：拖动时用 transform 跟手，松手越过阈值调用 onClose，否则回弹 */
function useSheetDrag(
  open: boolean,
  onClose: () => void,
  panel: { readonly current: HTMLElement | null },
  layer: { readonly current: HTMLElement | null },
) {
  const drag = useRef<DragState | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => () => clearTimeout(resetTimer.current), []);

  function render(distance: number) {
    const el = panel.current;
    if (!el) return;
    el.style.transform = distance > 0 ? `translateY(${distance}px)` : '';
    const height = el.offsetHeight || 1;
    layer.current?.style.setProperty('--sheet-drag', String(Math.min(distance / height, 1)));
  }

  function finish(dismiss: boolean) {
    const el = panel.current;
    drag.current = null;
    if (!el) return;
    el.classList.remove('is-dragging');
    if (!dismiss) {
      render(0);
      return;
    }
    // 继续滑出屏幕，关闭动画结束后组件卸载；若父组件拒绝关闭则复位
    el.style.transform = 'translateY(104%)';
    layer.current?.style.setProperty('--sheet-drag', '1');
    onClose();
    resetTimer.current = setTimeout(() => {
      if (openRef.current && panel.current?.isConnected) render(0);
    }, DISMISS_RESET_MS);
  }

  function onPointerDown(e: PointerEvent) {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if ((e.target as HTMLElement).closest('button')) return;
    clearTimeout(resetTimer.current);
    drag.current = { pointerId: e.pointerId, startY: e.clientY, lastY: e.clientY, lastT: e.timeStamp, velocity: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const distance = Math.max(0, e.clientY - d.startY);
    const dt = e.timeStamp - d.lastT;
    const velocity = dt > 0 ? (e.clientY - d.lastY) / dt : d.velocity;
    drag.current = { ...d, lastY: e.clientY, lastT: e.timeStamp, velocity };
    panel.current?.classList.add('is-dragging');
    render(distance);
  }

  function onPointerEnd(e: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const distance = Math.max(0, e.clientY - d.startY);
    const cancelled = e.type === 'pointercancel';
    const velocity = releaseVelocity(d.velocity, e.timeStamp - d.lastT);
    finish(!cancelled && shouldDismiss(distance, velocity));
  }

  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd };
}

/** 通用底部弹层：从下方滑入，支持全屏模式；不含任何记账业务逻辑（SPEC §5.3） */
export function Sheet({ open, onClose, title, subtitle, label, fullscreen = false, footer, children }: SheetProps) {
  const phase = usePresence(open);
  const panel = useRef<HTMLElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const dragHandlers = useSheetDrag(open, onClose, panel, layer);
  useScrollLock(phase !== 'closed');
  useEscape(open, onClose);
  useFocusReturn(open, panel);
  if (phase === 'closed') return null;

  return createPortal(
    <div ref={layer} class={`sheet-layer is-${phase}`}>
      <div class="sheet-scrim" onClick={onClose} />
      <section
        ref={panel}
        class={`sheet${fullscreen ? ' sheet--full' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        <div class="sheet-drag" {...dragHandlers}>
          <div class="sheet-grip" aria-hidden="true" />
          <header class="sheet-head">
            <div class="sheet-titles">
              {title && <h2 class="sheet-title">{title}</h2>}
              {subtitle && <p class="sheet-subtitle">{subtitle}</p>}
            </div>
            <button type="button" class="icon-btn sheet-close" aria-label="关闭" onClick={onClose}>
              <Icon name="close" size={20} />
            </button>
          </header>
        </div>
        <div class="sheet-body">{children}</div>
        {footer && <footer class="sheet-foot">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}
