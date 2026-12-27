import { Keyboard, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { OPEN_SHORTCUTS_EVENT, SHORTCUTS, setOverlayOpen } from '../lib/shortcuts';

/** Keyboard shortcuts help dialog (feature 10). Opens on "?" and from the
 *  command palette footer. Same modal styling / focus handling as the palette.
 *  Self-contained: listens for `lifevika:open-shortcuts`, no props needed. */
export function ShortcutsDialog() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onOpen = () => {
      returnFocusRef.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    window.addEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
  }, []);

  useEffect(() => {
    setOverlayOpen(open);
    if (!open) {
      returnFocusRef.current?.focus?.();
      returnFocusRef.current = null;
      return;
    }
    closeButtonRef.current?.focus();
  }, [open ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  // Keep Tab inside the dialog while it is open.
  const onDialogKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        'button, [href], [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => !el.hasAttribute('disabled'));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  // AnimatePresence stays mounted so the dialog and scrim play their exit
  // animations when the dialog closes.
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="shortcuts-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.15, ease: [0.2, 0, 0, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.15, ease: [0.2, 0, 0, 1] } }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <motion.div
            key="shortcuts-panel"
            ref={dialogRef}
            onKeyDown={onDialogKeyDown}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{
              opacity: 1,
              scale: 1,
              transition: { duration: 0.3, ease: [0.05, 0.7, 0.1, 1.0] },
            }}
            exit={{
              opacity: 0,
              scale: 0.8,
              transition: { duration: 0.15, ease: [0.3, 0, 0.8, 0.15] },
            }}
            className="elevation-3 w-full max-w-md overflow-hidden rounded-[28px] bg-surface-container-high"
          >
        <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
          <div className="flex items-start gap-3">
            <Keyboard className="mt-0.5 h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 id="shortcuts-dialog-title" className="type-headline-small text-on-surface">
                Keyboard shortcuts
              </h2>
              <p className="type-body-medium mt-1 text-on-surface-variant">
                Shortcuts are off while you are typing, editing code, or writing notes.
              </p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={close}
            aria-label="Close keyboard shortcuts"
            className="icon-button"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <ul className="px-6 py-2">
          {SHORTCUTS.map((shortcut) => (
            <li key={shortcut.action} className="flex min-h-14 items-center justify-between gap-4 border-b border-outline-variant py-2 last:border-b-0">
              <span className="type-body-large text-on-surface">{shortcut.action}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                {shortcut.keys.map((key) => (
                  <kbd key={key} className="chip font-mono">
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>

        <div className="flex justify-end px-6 pb-4 pt-2">
          <button type="button" onClick={close} className="btn-text">
            Done
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
