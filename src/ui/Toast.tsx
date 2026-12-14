import type { ComponentChildren } from 'preact';
import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useState } from 'preact/hooks';
import './toast.css';

/** 普通轻提示显示时长 */
const TOAST_MS = 2800;
/** 带操作按钮的轻提示显示时长（留出点击时间） */
const ACTION_TOAST_MS = 5000;

export interface ToastAction {
  readonly label: string;
  readonly onClick: () => void;
}

export interface ToastOptions {
  readonly action?: ToastAction;
  readonly durationMs?: number;
}

type ShowToast = (text: string, options?: ToastOptions) => void;

const ToastContext = createContext<ShowToast>(() => undefined);

interface ToastState {
  readonly id: number;
  readonly text: string;
  readonly action?: ToastAction;
  readonly durationMs: number;
}

/** 轻提示容器：同一时刻只显示一条，新消息替换旧消息；供全局状态层（AppData）与各表单提示校验失败原因 */
export function ToastProvider({ children }: { readonly children: ComponentChildren }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const show = useCallback<ShowToast>(
    (text, options) =>
      setToast((prev) => ({
        id: (prev?.id ?? 0) + 1,
        text,
        action: options?.action,
        durationMs: options?.durationMs ?? (options?.action ? ACTION_TOAST_MS : TOAST_MS),
      })),
    [],
  );

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), toast.durationMs);
    return () => clearTimeout(timer);
  }, [toast]);

  function runAction(action: ToastAction) {
    // 先清除当前提示，再执行动作，避免动作中新弹出的提示被清掉
    setToast(null);
    action.onClick();
  }

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div class="toast-region" role="status" aria-live="polite">
        {toast && (
          <div class={`toast${toast.action ? ' toast--action' : ''}`} key={toast.id}>
            <p class="toast-text">{toast.text}</p>
            {toast.action && (
              <button type="button" class="toast-action" onClick={() => runAction(toast.action as ToastAction)}>
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

/** 获取显示轻提示的函数 */
export function useToast(): ShowToast {
  return useContext(ToastContext);
}
