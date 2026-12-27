import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { downloadCertificatePdf } from '../lib/certificatePdf';
import { QuizOptionButton } from './QuizOptionButton';
import type {
  Certificate,
  Course,
  Enrollment,
  Lesson,
  PublicQuiz,
  QuizAttempt,
  QuizLockRecord,
  QuizQuestionBreakdown,
} from '../types';

interface LessonQuizPanelProps {
  course: Course;
  lesson: Lesson;
  lessonNumber: number;
  lessonLock: QuizLockRecord | null;
  passedPreviously: boolean;
  lessonCertificate?: Certificate | null;
  onClaimLessonCertificate?: () => Promise<void> | void;
  claimingLessonCert?: boolean;
  onUpdated: () => Promise<void> | void;
  onNavigate: (path: string) => void;
  onNextLesson?: () => void;
  hasNextLesson: boolean;
}

export function LessonQuizPanel({
  course,
  lesson,
  lessonNumber,
  lessonLock,
  passedPreviously,
  lessonCertificate,
  onClaimLessonCertificate,
  claimingLessonCert = false,
  onUpdated,
  onNavigate,
  onNextLesson,
  hasNextLesson,
}: LessonQuizPanelProps) {
  const { user, token } = useAuth();
  const [stage, setStage] = useState<'idle' | 'pledge' | 'active' | 'result'>('idle');
  const [pledgeChecked, setPledgeChecked] = useState(false);
  const [quizData, setQuizData] = useState<PublicQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<{
    attempt: QuizAttempt;
    breakdown: QuizQuestionBreakdown[];
    enrollment?: Enrollment;
    autoIssuedCertificate?: Certificate | null;
  } | null>(null);
  const [serverLock, setServerLock] = useState<QuizLockRecord | null>(null);
  const [localCheatReason, setLocalCheatReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMissingHighlights, setShowMissingHighlights] = useState(false);
  const lockHandledRef = useRef(false);

  useEffect(() => {
    setStage('idle');
    setPledgeChecked(false);
    setQuizData(null);
    setAnswers({});
    setResult(null);
    setServerLock(null);
    setLocalCheatReason(null);
    setError(null);
    setShowMissingHighlights(false);
    lockHandledRef.current = false;
  }, [course.id, lesson.id]);

  const effectiveLock = serverLock?.status === 'locked' ? serverLock : lessonLock;

  const triggerLessonQuizLock = useCallback(
    async (reason: string) => {
      if (!quizData || stage !== 'active' || result || lockHandledRef.current) return;
      lockHandledRef.current = true;
      setLocalCheatReason(reason);

      if (user && token) {
        try {
          const res = await apiFetch<{
            attempt: QuizAttempt;
            quizLock?: QuizLockRecord;
            breakdown: QuizQuestionBreakdown[];
          }>(`/api/courses/${course.id}/lessons/${lesson.id}/quiz/submit`, {
            method: 'POST',
            token,
            keepalive: true,
            body: {
              quizSessionId: quizData.quizSessionId,
              invalidated: true,
              invalidationReason: reason,
              answers: [],
            },
          });
          if (res.quizLock) {
            setServerLock(res.quizLock);
          }
          await onUpdated();
        } catch {
          // Local lock alert stays shown
        }
      }
    },
    [quizData, stage, result, user, token, course.id, lesson.id, onUpdated],
  );

  // Proctoring active strictly during active lesson quiz questions (tab hide, copy, print, screenshot)
  // Uses visibilitychange rather than raw window.blur so embedded previews / browser chrome clicks never false-lock.
  useEffect(() => {
    if (stage !== 'active' || !quizData || result || effectiveLock || localCheatReason) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' || document.hidden) {
        triggerLessonQuizLock('Lesson Quiz locked: You switched tabs or minimized the browser during an active quiz.');
      }
    };
    const handleCopyOrCut = (e: ClipboardEvent) => {
      e.preventDefault();
      triggerLessonQuizLock('Lesson Quiz locked: Attempted to copy or cut quiz material during an active quiz.');
    };
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    const handleBeforePrint = (e: Event) => {
      e.preventDefault?.();
      triggerLessonQuizLock('Lesson Quiz locked: Attempted to print or save the quiz page during an active quiz.');
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        triggerLessonQuizLock('Lesson Quiz locked: Screenshot shortcut detected during an active quiz.');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && ['3', '4', '5', 's'].includes(key)) {
        e.preventDefault();
        triggerLessonQuizLock('Lesson Quiz locked: Screen-capture shortcut detected during an active quiz.');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && ['p', 's', 'c'].includes(key)) {
        e.preventDefault();
        triggerLessonQuizLock(
          key === 'c'
            ? 'Lesson Quiz locked: Keyboard copy shortcut detected during an active quiz.'
            : 'Lesson Quiz locked: Print or save shortcut detected during an active quiz.',
        );
      }
    };

    const handlePageHide = () => {
      triggerLessonQuizLock('Lesson Quiz locked: You navigated away or closed the quiz window during an active assessment.');
    };

    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('copy', handleCopyOrCut);
    document.addEventListener('cut', handleCopyOrCut);
    document.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('copy', handleCopyOrCut);
      document.removeEventListener('cut', handleCopyOrCut);
      document.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [stage, quizData, result, effectiveLock, localCheatReason, triggerLessonQuizLock]);

  const handleOpenPledge = () => {
    if (!user || !token) {
      onNavigate('/dashboard?mode=login');
      return;
    }
    setError(null);
    setShowMissingHighlights(false);
    setPledgeChecked(false);
    setStage('pledge');
  };

  const handleAcceptPledgeAndStart = async () => {
    if (!user || !token) {
      onNavigate('/dashboard?mode=login');
      return;
    }
    if (!pledgeChecked) return;
    setLoading(true);
    setError(null);
    setShowMissingHighlights(false);
    setAnswers({});
    setResult(null);
    setLocalCheatReason(null);
    lockHandledRef.current = false;

    try {
      const res = await apiFetch<{ quiz: PublicQuiz; quizLock?: QuizLockRecord }>(
        `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
        { token },
      );
      if (res.quizLock && res.quizLock.status === 'locked') {
        setServerLock(res.quizLock);
        return;
      }
      setQuizData(res.quiz);
      setStage('active');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load lesson quiz.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitLessonQuiz = async () => {
    if (!quizData || effectiveLock || localCheatReason || submitting) return;
    if (!user || !token) {
      onNavigate('/dashboard?mode=login');
      return;
    }
    const answerList = quizData.questions.map((_, idx) => (typeof answers[idx] === 'number' ? answers[idx] : -1));
    const missingNumbers = answerList
      .map((val, idx) => (val < 0 ? idx + 1 : -1))
      .filter((num) => num > 0);
    if (missingNumbers.length > 0) {
      setShowMissingHighlights(true);
      const previewList =
        missingNumbers.length <= 5
          ? missingNumbers.map((n) => `Q${n}`).join(', ')
          : `${missingNumbers.slice(0, 4).map((n) => `Q${n}`).join(', ')} (+${missingNumbers.length - 4} more)`;
      setError(`Please select an answer for all ${quizData.questions.length} questions before submitting (missing ${previewList}).`);
      const firstEl = document.getElementById(`lquiz-${lesson.id}-question-${missingNumbers[0] - 1}`);
      firstEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setSubmitting(true);
    setError(null);
    setShowMissingHighlights(false);
    try {
      const res = await apiFetch<{
        attempt: QuizAttempt;
        breakdown: QuizQuestionBreakdown[];
        enrollment?: Enrollment;
        autoIssuedCertificate?: Certificate | null;
      }>(`/api/courses/${course.id}/lessons/${lesson.id}/quiz/submit`, {
        method: 'POST',
        token,
        body: {
          quizSessionId: quizData.quizSessionId,
          answers: answerList,
        },
      });
      setResult(res);
      setStage('result');
      try {
        await onUpdated();
      } catch {
        // Non-fatal background sync error after successful grading
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit lesson quiz.');
      try {
        await onUpdated();
      } catch {
        // Ignore secondary sync errors
      }
    } finally {
      setSubmitting(false);
    }
  };

  const questionCount = lesson.lessonQuizCount ?? 20;
  const answeredCount = quizData
    ? quizData.questions.reduce((count, _, idx) => (typeof answers[idx] === 'number' ? count + 1 : count), 0)
    : 0;

  return (
    <section
      id="lesson-quiz"
      aria-labelledby={`lesson-quiz-heading-${lesson.id}`}
      className="mt-10 scroll-mt-24 border-t border-[#E4E2DC] pt-8 dark:border-white/[0.08]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#8C6A36] tabular-nums dark:text-[#D4B483]">
            Step 2 · After Reviewing Lesson {lessonNumber} · {questionCount} Source-Cited Questions · 75% to Pass
          </p>
          <h3
            id={`lesson-quiz-heading-${lesson.id}`}
            className="mt-1 font-display text-lg font-bold text-[#111214] dark:text-white"
          >
            Lesson {lessonNumber} Quiz: {lesson.title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Pass this lesson quiz (75%+) to earn a separate Verified certificate for Lesson {lessonNumber} — no need to finish all 20 lessons first.
          </p>
        </div>

        {passedPreviously && !effectiveLock && !localCheatReason && (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Lesson Quiz Passed
            </span>
            {lessonCertificate ? (
              <button
                type="button"
                onClick={() => void downloadCertificatePdf(lessonCertificate)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#8C6A36] px-3 text-xs font-semibold text-[#0D0E10] transition-colors hover:bg-[#A47E44]"
              >
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                Download Lesson Certificate
              </button>
            ) : (
              onClaimLessonCertificate && (
                <button
                  type="button"
                  disabled={claimingLessonCert}
                  onClick={() => void onClaimLessonCertificate()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#111214] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                >
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  {claimingLessonCert ? 'Issuing...' : 'Claim Lesson Certificate'}
                </button>
              )
            )}
          </div>
        )}
      </div>

      {effectiveLock || localCheatReason ? (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-rose-300 bg-rose-50 p-5 dark:border-rose-800 dark:bg-rose-950/40"
        >
          <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300">
            <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h4 className="font-display text-base font-bold">
              Lesson {lessonNumber} Quiz Locked — Academic Integrity Violation (0%)
            </h4>
          </div>
          <p className="mt-2 text-sm text-rose-900 dark:text-rose-200">
            {effectiveLock?.reason || localCheatReason}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            This record stays on file with Heurama Admin / Staff, and your School Administration Team will be notified. Other unlocked lessons in this course remain accessible, and certificate issuance is paused until this lesson quiz lock is reviewed by an administrator (lifevikasupport@gmail.com).
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="inline-flex h-9 items-center rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap shrink-0"
            >
              Request Admin Review
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="inline-flex h-9 items-center rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-white whitespace-nowrap shrink-0"
            >
              Dashboard
            </button>
          </div>
        </div>
      ) : stage === 'idle' ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] px-5 py-4 dark:border-white/[0.08] dark:bg-[#0D0E10]">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {passedPreviously
              ? 'You have already passed this separate lesson quiz. You may retake a freshly shuffled question order anytime to reinforce retention.'
              : `Ready to test Lesson ${lessonNumber}? Accept the Academic Integrity Pledge to begin these ${questionCount} source-cited questions.`}
          </div>
          <button
            type="button"
            onClick={handleOpenPledge}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483] whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            {passedPreviously ? `Retake Lesson ${lessonNumber} Quiz` : `Start Lesson ${lessonNumber} Quiz`}
          </button>
        </div>
      ) : stage === 'pledge' ? (
        <div className="mt-5 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-5 dark:border-white/[0.08] dark:bg-[#0D0E10]">
          <div className="flex items-center gap-2 text-[#111214] dark:text-white">
            <ShieldCheck className="h-5 w-5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
            <h4 className="font-display text-sm font-bold">
              Academic Honor Pledge — Lesson {lessonNumber} Quiz
            </h4>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            Please complete this {questionCount}-question lesson check independently in one sitting without external AI tools, search engines, copying, or switching away from this browser tab.
          </p>
          <label className="mt-4 flex cursor-pointer items-start gap-3 text-xs font-medium text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={pledgeChecked}
              onChange={(e) => setPledgeChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-400 accent-[#111214] dark:accent-[#D4B483]"
            />
            <span>
              I pledge to complete this Lesson {lessonNumber} Quiz honestly on my own without external assistance or switching tabs.
            </span>
          </label>
          {error && (
            <p role="alert" className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-400">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!pledgeChecked || loading}
              onClick={handleAcceptPledgeAndStart}
              className="inline-flex h-10 items-center rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white transition-opacity hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap shrink-0"
            >
              {loading ? 'Preparing Questions...' : `Accept Pledge & Start (${questionCount} Questions)`}
            </button>
            <button
              type="button"
              onClick={() => setStage('idle')}
              className="inline-flex h-10 items-center rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-slate-700 hover:bg-white dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : stage === 'result' && result ? (
        <div className="mt-5 space-y-4">
          <div
            className={`rounded-xl border p-5 ${
              result.attempt.passed
                ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30'
                : 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30'
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              {result.attempt.passed ? `Lesson ${lessonNumber} Quiz Passed` : 'Score Below 75% — Review & Retry'}
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
              {result.attempt.scorePercent}% ({result.attempt.correctCount}/{result.attempt.totalCount} correct)
            </p>
            <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">
              {result.attempt.passed
                ? `Recorded on your transcript. Lesson ${lessonNumber} and its quiz check are marked complete.`
                : `Score at least 75% (${Math.ceil(result.attempt.totalCount * 0.75)} of ${result.attempt.totalCount} correct) to complete this lesson quiz.`}
            </p>
          </div>

          {result.autoIssuedCertificate && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8C6A36] bg-[#FAF7EF] p-4 dark:bg-[#111215]">
              <div className="flex items-center gap-2.5 text-xs text-[#111214] dark:text-[#D4B483]">
                <Award className="h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">
                    {result.autoIssuedCertificate.certificateScope === 'lesson'
                      ? `Lesson ${lessonNumber} Certificate Issued · Verified`
                      : 'Full-Course Certificate Issued · Verified'}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {result.autoIssuedCertificate.certificateScope === 'lesson'
                      ? `Your separate Verified certificate for "${lesson.title}" is ready to download.`
                      : 'All course requirements are complete. Your Verified course certificate is ready.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void downloadCertificatePdf(result.autoIssuedCertificate!)}
                  className="inline-flex h-9 items-center rounded-lg bg-[#8C6A36] px-3.5 text-xs font-semibold text-[#0D0E10] hover:bg-[#A47E44]"
                >
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/certificates')}
                  className="inline-flex h-9 items-center rounded-lg border border-[#D4D1C9] bg-white px-3.5 text-xs font-semibold text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                >
                  View Certificates
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-[#E4E2DC] rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#0D0E10]">
            {result.breakdown.map((item, idx) => (
              <div key={item.questionId} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-display text-sm font-bold text-[#111214] dark:text-white">
                    {idx + 1}. {item.prompt}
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
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                  Your answer:{' '}
                  <span className="font-medium text-slate-900 dark:text-slate-200">
                    {item.options[item.selectedIndex] ?? 'No option recorded'}
                  </span>
                </p>
                {!item.isCorrect && (
                  <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                    Correct answer: <span className="font-semibold">{item.options[item.correctIndex]}</span>
                  </p>
                )}
                <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {item.explanation}
                </p>
                {item.source && (
                  <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Source: {item.source}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleOpenPledge}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-[#111214] dark:border-white/15 dark:text-white whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retake Lesson Quiz
            </button>
            {hasNextLesson && onNextLesson && (
              <button
                type="button"
                onClick={onNextLesson}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap shrink-0"
              >
                Continue to Lesson {lessonNumber + 1}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      ) : quizData ? (
        <div className="mt-5 space-y-4 select-none">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                <strong>Proctoring Active:</strong> Stay on this browser tab until you submit all {quizData.questions.length} Lesson {lessonNumber} questions.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums">
              {answeredCount}/{quizData.questions.length} answered
            </span>
          </div>

          {quizData.questions.map((q, qIdx) => {
            const isMissing = showMissingHighlights && typeof answers[qIdx] !== 'number';
            return (
              <fieldset
                key={q.id}
                id={`lquiz-${lesson.id}-question-${qIdx}`}
                className={`rounded-xl border p-4 transition-colors ${
                  isMissing
                    ? 'border-rose-400 bg-rose-50/60 dark:border-rose-700 dark:bg-rose-950/25'
                    : 'border-[#E4E2DC] bg-[#FAF9F7] dark:border-white/[0.08] dark:bg-[#0D0E10]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <legend className="font-display text-sm font-bold text-[#111214] dark:text-white">
                    {qIdx + 1}. {q.prompt}
                  </legend>
                  {isMissing && (
                    <span className="shrink-0 font-mono text-[11px] font-semibold uppercase text-rose-700 dark:text-rose-400">
                      Unanswered
                    </span>
                  )}
                </div>
                <div className="mt-3 space-y-2">
                  {q.options.map((opt, oIdx) => (
                    <QuizOptionButton
                      key={`${q.id}-${oIdx}`}
                      name={`lquiz-${lesson.id}-q-${q.id}`}
                      label={opt}
                      checked={answers[qIdx] === oIdx}
                      onChange={() => {
                        setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }));
                        if (error) setError(null);
                      }}
                    />
                  ))}
                </div>
              </fieldset>
            );
          })}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs font-medium text-slate-600 tabular-nums dark:text-slate-400">
              Answered {answeredCount} of {quizData.questions.length} questions
            </span>
            <button
              type="button"
              onClick={handleSubmitLessonQuiz}
              disabled={submitting}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap shrink-0"
            >
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Grading Lesson Quiz...' : `Submit Lesson ${lessonNumber} Quiz`}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
