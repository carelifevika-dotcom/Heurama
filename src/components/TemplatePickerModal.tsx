import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TEMPLATES, TEMPLATE_IDS, type TemplateId } from '../lib/portfolioTemplates';

interface TemplatePickerModalProps {
  open: boolean;
  /** Template currently in use, pre-selected when the modal opens. */
  current: TemplateId;
  /** Confirm: apply this template and share the portfolio with it. */
  onSelect: (id: TemplateId) => void;
  onClose: () => void;
}

function displayClass(display: 'sans' | 'serif' | 'mono'): string {
  if (display === 'serif') return 'font-cert';
  if (display === 'mono') return 'font-mono';
  return '';
}

/**
 * "Choose your portfolio template" — opens the first time the owner taps
 * Share portfolio, and again from the gear next to Share. Each template
 * shows a live mini preview (its real colours and display face) so the
 * choice is made by looking, not by name alone.
 */
export function TemplatePickerModal({ open, current, onSelect, onClose }: TemplatePickerModalProps) {
  const [selected, setSelected] = useState<TemplateId>(current);

  useEffect(() => {
    if (open) setSelected(current);
  }, [open, current]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const selectedTheme = TEMPLATES[selected];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Choose your portfolio template"
    >
      <button
        type="button"
        aria-label="Close template picker"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/70"
      />
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 text-[#111111] shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl leading-8 font-black tracking-tight">
              Choose your portfolio template
            </h2>
            <p className="mt-1.5 max-w-md text-sm leading-6 text-black/60">
              This is how your portfolio looks to anyone who opens your link. You can
              change it anytime from the gear next to Share portfolio.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-black/15 text-black/70 transition hover:bg-black/5"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {TEMPLATE_IDS.map((id) => {
            const t = TEMPLATES[id];
            const active = id === selected;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelected(id)}
                aria-pressed={active}
                className={`rounded-2xl border-2 p-3 text-left transition ${
                  active ? 'border-[#111111]' : 'border-black/10 hover:border-black/30'
                }`}
              >
                <span
                  className="relative block h-20 overflow-hidden rounded-xl"
                  style={{ backgroundColor: t.page, border: `1px solid ${t.line}` }}
                >
                  <span
                    className={`absolute top-2.5 left-3 text-2xl leading-none font-black ${displayClass(t.display)}`}
                    style={{ color: t.ink }}
                  >
                    Hi
                  </span>
                  <span
                    className="absolute bottom-2.5 left-3 h-1.5 w-9"
                    style={{ backgroundColor: t.accent }}
                  />
                  <span
                    className="absolute right-2.5 bottom-2.5 h-4 w-8"
                    style={{ backgroundColor: t.band }}
                  />
                  {active && (
                    <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#111111] text-white">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span className="mt-2.5 block text-sm font-bold">{t.name}</span>
                <span className="mt-0.5 block text-xs leading-4 text-black/55">{t.blurb}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-full border-2 border-black/15 px-5 text-sm font-bold text-[#111111] transition hover:bg-black/5"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSelect(selected)}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#111111] px-6 text-sm font-bold text-white transition hover:bg-black/80"
          >
            Share with {selectedTheme.name}
          </button>
        </div>
      </div>
    </div>
  );
}
