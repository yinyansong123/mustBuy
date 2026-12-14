import type { ComponentChildren } from 'preact';
import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useState } from 'preact/hooks';
import './toast.css';

/** 轻提示显示时长 */
const TOAST_MS = 2800;

type ShowToast = (text: string) => void;

const ToastContext = createContext<ShowToast>(() => undefined);

interface ToastState {
  readonly id: number;
  readonly text: string;
}

/** 轻提示容器：同一时刻只显示一条，新消息替换旧消息；供全局状态层（AppData）与各表单提示校验失败原因 */
export function ToastProvider({ children }: { readonly children: ComponentChildren }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const show = useCallback<ShowToast>((text) => setToast((prev) => ({ id: (prev?.id ?? 0) + 1, text })), []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div class="toast-region" role="status" aria-live="polite">
        {toast && (
          <p class="toast" key={toast.id}>
            {toast.text}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}

/** 获取显示轻提示的函数 */
export function useToast(): ShowToast {
  return useContext(ToastContext);
}
