import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';

/**
 * Material Design 3 snackbar: inverse-surface container, radius 4px,
 * elevation 3, label-large text, action as a text button in inverse-primary.
 * One shared toast system (success, error, info), aria-live, auto-dismiss
 * in 4 seconds. Use `showToast('Saved', 'success')` anywhere instead of
 * alert(). No new dependencies.
 */
export type ToastKind = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

let nextId = 1;
const listeners = new Set<(toast: ToastItem) => void>();

export function showToast(message: string, kind: ToastKind = 'success'): void {
  const toast: ToastItem = { id: nextId++, message, kind };
  listeners.forEach((fn) => fn(toast));
}

export function ToastViewport() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const add = (toast: ToastItem) => {
      setToasts((prev) => [...prev.slice(-2), toast]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, 4000);
    };
    listeners.add(add);
    return () => {
      listeners.delete(add);
    };
  }, []);

  // The container stays mounted so AnimatePresence can play the exit
  // animation when the last toast is dismissed; with no toasts it is an
  // empty fixed box and takes no space.
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-6 left-4 z-[70] flex w-[calc(100%-2rem)] max-w-md flex-col items-stretch gap-2 sm:left-6 sm:w-auto sm:min-w-80"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? AlertCircle : Info;
          return (
            <motion.div
              key={toast.id}
              layout
              role="status"
              initial={{ opacity: 0, y: 24 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { duration: 0.3, ease: [0.05, 0.7, 0.1, 1.0] },
              }}
              exit={{
                opacity: 0,
                y: 24,
                transition: { duration: 0.15, ease: [0.3, 0, 0.8, 0.15] },
              }}
              className="elevation-3 pointer-events-auto flex min-h-12 items-center gap-2 rounded bg-inverse-surface py-1.5 pl-4 pr-2"
            >
              <Icon className="h-5 w-5 shrink-0 text-inverse-on-surface" aria-hidden="true" />
              <p className="type-body-medium flex-1 text-inverse-on-surface">{toast.message}</p>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                aria-label="Dismiss notification"
                className="type-label-large inline-flex h-10 shrink-0 items-center justify-center rounded-full px-3 text-inverse-primary transition-colors duration-short-3 ease-standard hover:bg-inverse-primary/8 active:bg-inverse-primary/12"
              >
                Dismiss
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
