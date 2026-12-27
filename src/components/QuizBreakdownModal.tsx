import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Lock,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { TRACK_LABELS, type Course, type QuizAttempt } from '../types';

interface QuizBreakdownModalProps {
  attempt: QuizAttempt | null;
  quizTitle: string;
  course?: Course;
  isLocked?: boolean;
  retakePath?: string;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

export function QuizBreakdownModal({
  attempt,
  quizTitle,
  course,
  isLocked = false,
  retakePath,
  onClose,
  onNavigate,
}: QuizBreakdownModalProps) {
  const [filter, setFilter] = useState<'all' | 'incorrect' | 'correct'>('all');

  useEffect(() => {
    setFilter('all');
  }, [attempt?.id]);

  useEffect(() => {
    if (!attempt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [attempt, onClose]);

  if (!attempt) return null;

  const breakdown = attempt.breakdown || [];
  const correctTotal = breakdown.filter((b) => b.isCorrect).length;
  const incorrectTotal = breakdown.length - correctTotal;
  const filteredItems = breakdown.filter((item) => {
    if (filter === 'incorrect') return !item.isCorrect;
    if (filter === 'correct') return item.isCorrect;
    return true;
  });

  const submittedLabel = new Date(attempt.submittedAt).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-breakdown-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#E4E2DC] bg-white dark:border-white/[0.08] dark:bg-[#15171B]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E2DC] px-6 py-5 dark:border-white/[0.08]">
          <div className="min-w-0">
            <p className="font-mono text-xs font-medium text-[#8C6A36] tabular-nums dark:text-[#D4B483]">
              {attempt.scope === 'lesson' ? 'Lesson Quiz Breakdown' : 'Course Mastery Breakdown'}
              {course ? ` · ${TRACK_LABELS[course.track]} · ${course.title}` : ''}
            </p>
            <h2
              id="quiz-breakdown-modal-title"
              className="mt-1 font-display text-xl font-extrabold text-[#111214] dark:text-white"
            >
              {quizTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              Completed {submittedLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close breakdown review"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E2DC] text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#111214] dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Score Summary Strip */}
        <div className="border-b border-[#E4E2DC] bg-[#FAF9F7] px-6 py-4 dark:border-white/[0.08] dark:bg-[#0D0E10]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Final Score
                </p>
                <p className="font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
                  {attempt.scorePercent}%{' '}
                  <span className="font-mono text-sm font-semibold text-slate-600 dark:text-slate-300">
                    ({attempt.correctCount}/{attempt.totalCount})
                  </span>
                </p>
              </div>
              <div className="h-8 w-px bg-slate-200 dark:bg-white/[0.06]" aria-hidden="true" />
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Outcome
                </p>
                <p
                  className={`mt-0.5 inline-flex items-center gap-1.5 text-sm font-semibold ${
                    attempt.invalidated
                      ? 'text-rose-700 dark:text-rose-400'
                      : attempt.passed
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {attempt.invalidated ? (
                    <>
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      Invalidated
                    </>
                  ) : attempt.passed ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Passed
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Needs Review
                    </>
                  )}
                </p>
              </div>
            </div>

            {breakdown.length > 0 && (
              <div className="flex items-center gap-1 rounded-lg border border-[#E4E2DC] bg-white p-1 dark:border-white/[0.08] dark:bg-[#15171B]">
                {(
                  [
                    { id: 'all', label: `All (${breakdown.length})` },
                    { id: 'incorrect', label: `Missed (${incorrectTotal})` },
                    { id: 'correct', label: `Correct (${correctTotal})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      filter === opt.id
                        ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                        : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Breakdown Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {breakdown.length === 0 ? (
            <div className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-6 text-center dark:border-white/[0.08] dark:bg-[#0D0E10]">
              <ClipboardList className="mx-auto h-7 w-7 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              <p className="mt-2 font-display text-sm font-bold text-[#111214] dark:text-white">
                Question Breakdown Unavailable
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {attempt.invalidated
                  ? attempt.invalidationReason ||
                    'This attempt was invalidated by academic integrity proctoring, so no answer breakdown is available.'
                  : 'This quiz attempt was recorded before detailed question breakdowns were saved.'}
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-6 text-center dark:border-white/[0.08] dark:bg-[#0D0E10]">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {filter === 'incorrect'
                  ? 'No missed questions on this attempt — great work!'
                  : 'No correct responses matched this filter.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E2DC] rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#0D0E10]">
              {filteredItems.map((item) => {
                const questionNumber = breakdown.indexOf(item) + 1;
                const chosenText =
                  item.selectedIndex >= 0 && item.options[item.selectedIndex]
                    ? item.options[item.selectedIndex]
                    : 'No answer recorded';
                const correctText = item.options[item.correctIndex] ?? '';
                return (
                  <div key={`${attempt.id}-${item.questionId}-${questionNumber}`} className="p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-display text-sm font-bold text-[#111214] dark:text-white">
                        {questionNumber}. {item.prompt}
                      </p>
                      {item.isCorrect ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Correct
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          Incorrect
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 space-y-1 text-xs">
                      <p className="text-slate-600 dark:text-slate-400">
                        Your answer:{' '}
                        <span
                          className={`font-semibold ${
                            item.isCorrect
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {chosenText}
                        </span>
                      </p>
                      {!item.isCorrect && correctText && (
                        <p className="text-slate-600 dark:text-slate-400">
                          Correct answer:{' '}
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {correctText}
                          </span>
                        </p>
                      )}
                    </div>

                    {item.explanation && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {item.explanation}
                      </p>
                    )}
                    {item.source && (
                      <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Source: {item.source}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E2DC] px-6 py-4 dark:border-white/[0.08]">
          {isLocked ? (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Quiz access locked pending administrator review
            </p>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Review explanations and retake any assessment anytime.
            </span>
          )}
          <div className="flex items-center gap-2.5">
            {retakePath && !isLocked && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate(retakePath);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#0D0E10] dark:text-white dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0"
              >
                {attempt.scope === 'lesson' ? 'Open Lesson Quiz' : 'Retake Quiz'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap shrink-0"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
