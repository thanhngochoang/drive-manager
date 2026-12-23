import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Toast } from './Toast';
import { ToastContext, type ToastOptions } from './toastContext';

const MAX_VISIBLE = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<(ToastOptions & { id: number })[]>([]);
  const nextId = useRef(0);

  const show = useCallback((options: ToastOptions) => {
    nextId.current += 1;
    const id = nextId.current;
    setToasts((current) => [...current, { ...options, id }].slice(-MAX_VISIBLE));
  }, []);
  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      {/* Nằm trên thanh hành động hàng loạt để không che nút */}
      <div aria-live="polite" className="pointer-events-none fixed right-6 bottom-24 z-50 flex w-96 flex-col gap-2">
        {toasts.map(({ id, ...toast }) => <Toast key={id} id={id} {...toast} onDismiss={dismiss} />)}
      </div>
    </ToastContext>
  );
}
