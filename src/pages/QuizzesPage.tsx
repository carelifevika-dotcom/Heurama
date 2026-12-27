import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LifeVikaSectionLoader } from '../components/LifeVikaLoader';
import { QuizOptionButton } from '../components/QuizOptionButton';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { downloadCertificatePdf } from '../lib/certificatePdf';
import {
  TRACK_LABELS,
  type Certificate,
  type ProgramTrack,
  type PublicQuiz,
  type QuizAttempt,
  type QuizLockRecord,
  type QuizQuestionBreakdown,
} from '../types';

interface LessonQuizDirectoryItem {
  id: string;
  lessonNumber: number;
  title: string;
  durationMinutes: number;
  lessonQuizId: string;
  lessonQuizTitle: string;
  lessonQuizCount: number;
}

interface CourseLessonDirectory {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  track: ProgramTrack;
  lessons: LessonQuizDirectoryItem[];
}

interface QuizzesPageProps {
  selectedQuizId?: string;
  onNavigate: (path: string) => void;
}

export function QuizzesPage({ selectedQuizId, onNavigate }: QuizzesPageProps) {
  const { user, token, dashboard, refreshDashboard } = useAuth();
  const [quizzes, setQuizzes] = useState<PublicQuiz[]>([]);
  const [lessonDirectories, setLessonDirectories] = useState<CourseLessonDirectory[]>([]);
  const [trackFilter, setTrackFilter] = useState<'all' | ProgramTrack>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'lesson' | 'mastery'>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [activeQuiz, setActiveQuiz] = useState<PublicQuiz | null>(null);
  const [retakeSeed, setRetakeSeed] = useState(0);
  const [pledgeChecked, setPledgeChecked] = useState(false);
  const [pledgeAccepted, setPledgeAccepted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<{
    attempt: QuizAttempt;
    breakdown: QuizQuestionBreakdown[];
    autoIssuedCertificate?: Certificate | null;
  } | null>(null);
  const [lockedRecord, setLockedRecord] = useState<QuizLockRecord | null>(null);
  const [localCheatReason, setLocalCheatReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showMissingHighlights, setShowMissingHighlights] = useState(false);
  const lockHandledRef = useRef(false);

  const userId = user?.id || null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setCatalogError(null);
    apiFetch<{ quizzes: PublicQuiz[]; lessonDirectories?: CourseLessonDirectory[] }>('/api/quizzes')
      .then(async (res) => {
        if (!active) return;
        setQuizzes(Array.isArray(res.quizzes) ? res.quizzes : []);
        setLessonDirectories(Array.isArray(res.lessonDirectories) ? res.lessonDirectories : []);
        if (!selectedQuizId) {
          setActiveQuiz(null);
          return;
        }
        setPledgeChecked(false);
        setPledgeAccepted(false);
        setAnswers({});
        setResult(null);
        setLockedRecord(null);
        setLocalCheatReason(null);
        lockHandledRef.current = false;

        if (userId && token) {
          try {
            const detail = await apiFetch<{ quiz: PublicQuiz; quizLock?: QuizLockRecord }>(
              `/api/quizzes/${encodeURIComponent(selectedQuizId)}?attempt=${retakeSeed}`,
              { token },
            );
            if (!active) return;
            setActiveQuiz(detail.quiz);
            if (detail.quizLock) setLockedRecord(detail.quizLock);
          } catch (detailErr) {
            if (!active) return;
            const found = (res.quizzes || []).find((q) => q.id === selectedQuizId) || null;
            setActiveQuiz(found);
            if (!found) {
              setCatalogError(
                detailErr instanceof Error ? detailErr.message : 'Unable to load the requested quiz.',
              );
            }
          }
        } else {
          const found = (res.quizzes || []).find((q) => q.id === selectedQuizId) || null;
          setActiveQuiz(found);
        }
      })
      .catch((err) => {
        if (!active) return;
        setCatalogError(err instanceof Error ? err.message : 'Unable to load quizzes right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedQuizId, userId, token, retakeSeed, reloadKey]);

  const activeServerLock = activeQuiz
    ? dashboard.quizLocks.find((l) => l.quizId === activeQuiz.id && l.status === 'locked') || null
    : null;
  const effectiveLock = lockedRecord?.status === 'locked' ? lockedRecord : activeServerLock;

  const triggerQuizLock = useCallback(
    async (reason: string) => {
      if (!activeQuiz || !pledgeAccepted || result || lockHandledRef.current) return;
      lockHandledRef.current = true;
      setLocalCheatReason(reason);

      if (user && token) {
        try {
          const res = await apiFetch<{
            attempt: QuizAttempt;
            quizLock?: QuizLockRecord;
            breakdown: QuizQuestionBreakdown[];
          }>(`/api/quizzes/${activeQuiz.id}/submit`, {
            method: 'POST',
            token,
            keepalive: true,
            body: {
              quizSessionId: activeQuiz.quizSessionId,
              invalidated: true,
              invalidationReason: reason,
              answers: [],
            },
          });
          if (res.quizLock) {
            setLockedRecord(res.quizLock);
          }
          await refreshDashboard();
        } catch {
          // Local lock screen remains active
        }
      }
    },
    [activeQuiz, pledgeAccepted, result, user, token, refreshDashboard],
  );

  // Strict proctoring active ONLY after accepting the Academic Integrity pledge and before submission/lock
  // Uses visibilitychange rather than raw window.blur so embedded previews / browser chrome clicks never false-lock.
  useEffect(() => {
    if (!activeQuiz || !pledgeAccepted || result || effectiveLock || localCheatReason) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' || document.hidden) {
        triggerQuizLock('Quiz locked: You switched tabs or minimized the browser during an active assessment.');
      }
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      e.preventDefault();
      triggerQuizLock('Quiz locked: Attempted to copy or cut quiz content during an active assessment.');
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleBeforePrint = (e: Event) => {
      e.preventDefault?.();
      triggerQuizLock('Quiz locked: Attempted to print or save the quiz page during an active assessment.');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        triggerQuizLock('Quiz locked: Screenshot shortcut detected during an active assessment.');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && ['3', '4', '5', 's'].includes(key)) {
        e.preventDefault();
        triggerQuizLock('Quiz locked: Screen-capture shortcut detected during an active assessment.');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && ['p', 's', 'c'].includes(key)) {
        e.preventDefault();
        triggerQuizLock(
          key === 'c'
            ? 'Quiz locked: Keyboard copy shortcut detected during an active assessment.'
            : 'Quiz locked: Print or save shortcut detected during an active assessment.',
        );
      }
    };

    const handlePageHide = () => {
      triggerQuizLock('Quiz locked: You navigated away or closed the quiz window during an active assessment.');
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
  }, [activeQuiz, pledgeAccepted, result, effectiveLock, localCheatReason, triggerQuizLock]);

  const handleRetake = () => {
    if (effectiveLock) return;
    lockHandledRef.current = false;
    setLocalCheatReason(null);
    setResult(null);
    setAnswers({});
    setError(null);
    setShowMissingHighlights(false);
    setPledgeChecked(false);
    setPledgeAccepted(false);
    setRetakeSeed((s) => s + 1);
  };

  const handleStartAfterPledge = () => {
    if (!user || !token) {
      onNavigate('/dashboard?mode=login');
      return;
    }
    if (!pledgeChecked || effectiveLock) return;
    lockHandledRef.current = false;
    setLocalCheatReason(null);
    setShowMissingHighlights(false);
    setPledgeAccepted(true);
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz || effectiveLock || localCheatReason || submitting) return;
    if (!user || !token) {
      onNavigate('/dashboard?mode=login');
      return;
    }

    const answerList = activeQuiz.questions.map((_, idx) =>
      typeof answers[idx] === 'number' ? answers[idx] : -1,
    );
    const missingNumbers = answerList
      .map((val, idx) => (val < 0 ? idx + 1 : -1))
      .filter((num) => num > 0);
    if (missingNumbers.length > 0) {
      setShowMissingHighlights(true);
      const previewList =
        missingNumbers.length <= 5
          ? missingNumbers.map((n) => `Q${n}`).join(', ')
          : `${missingNumbers.slice(0, 4).map((n) => `Q${n}`).join(', ')} (+${missingNumbers.length - 4} more)`;
      setError(`Please select an answer for every question before submitting (missing ${previewList}).`);
      const firstEl = document.getElementById(`mquiz-question-${missingNumbers[0] - 1}`);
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
        autoIssuedCertificate?: Certificate | null;
      }>(`/api/quizzes/${activeQuiz.id}/submit`, {
        method: 'POST',
        token,
        body: {
          quizSessionId: activeQuiz.quizSessionId,
          answers: answerList,
        },
      });
      setResult(res);
      try {
        await refreshDashboard();
      } catch {
        // Non-fatal background sync error after successful grading
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit quiz.');
      try {
        await refreshDashboard();
      } catch {
        // Ignore secondary sync errors
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (activeQuiz) {
    const isLockedOut = Boolean(effectiveLock || localCheatReason);
    const answeredCount = activeQuiz.questions.reduce(
      (count, _, idx) => (typeof answers[idx] === 'number' ? count + 1 : count),
      0,
    );

    return (
      <div className="min-h-[75vh] bg-[#FAF9F7] py-10 dark:bg-[#0D0E10]">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('/quizzes')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All Quizzes
          </button>

          <div className="mt-5 rounded-xl border border-[#E4E2DC] bg-white p-6 sm:p-8 dark:border-white/[0.08] dark:bg-[#15171B]">
            <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {user
                ? `${activeQuiz.questions.length} randomized questions (from ${activeQuiz.totalBankCount ?? activeQuiz.questions.length}-question cited bank)`
                : '20 randomized questions per attempt'}{' '}
              · Immediate feedback · Passing score {activeQuiz.passingScore}%
            </p>
            <h1 className="mt-2 font-display text-2xl font-extrabold text-[#111214] dark:text-white">
              {activeQuiz.title}
            </h1>

            {!user ? (
              <div className="mt-6 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-6 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                <div className="flex items-center gap-2.5 text-[#111214] dark:text-[#D4B483]">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold">
                    Sign In or Join for Free to Take This Quiz
                  </h2>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Assessments are restricted to registered Heurama students. Every attempt generates a fresh randomized set of 20 cited questions.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard?mode=login')}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111214] px-5 text-sm font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    Sign In to Start Quiz
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard?mode=register')}
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#D4D1C9] bg-white px-5 text-sm font-semibold text-[#111214] hover:bg-slate-100 dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                  >
                    Join for Free
                  </button>
                </div>
              </div>
            ) : (
            <>

            {/* Locked Out State */}
            {isLockedOut ? (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-rose-300 bg-rose-50 p-6 dark:border-rose-800 dark:bg-rose-950/50"
              >
                <div className="flex items-center gap-2.5 text-rose-800 dark:text-rose-300">
                  <Lock className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold">
                    Quiz Locked — Academic Integrity Violation (Score: 0%)
                  </h2>
                </div>

                <p className="mt-3 text-sm font-medium text-rose-900 dark:text-rose-200">
                  {effectiveLock?.reason || localCheatReason}
                </p>

                <div className="mt-4 space-y-2 rounded-lg border border-rose-200 bg-white/80 p-4 text-xs leading-relaxed text-slate-700 dark:border-rose-900/60 dark:bg-[#111215] dark:text-slate-300">
                  <p className="font-semibold text-rose-800 dark:text-rose-300">Consequences of Cheating:</p>
                  <ul className="list-disc space-y-1 pl-4">
                    <li>This attempt is permanently invalidated at 0% and cannot count toward any Heurama certificate.</li>
                    <li>This quiz is now locked on your account and cannot be restarted until reviewed by an administrator.</li>
                    <li>
                      <strong>Notice:</strong> Your School Administration Team will be notified of the student&apos;s cheating alongside Heurama administrators (
                      <span className="font-medium">lifevikasupport@gmail.com</span>).
                    </li>
                    <li>
                      Repeat violations or unresolved incidents may result in suspension of your student account and any earned certificates. Contact{' '}
                      <a href="mailto:lifevikasupport@gmail.com" className="font-semibold underline">
                        lifevikasupport@gmail.com
                      </a>{' '}
                      for review.
                    </li>
                  </ul>
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/contact')}
                    className="inline-flex h-10 items-center rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    Contact Support to Request Unlock
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard')}
                    className="inline-flex h-10 items-center rounded-lg border border-[#D4D1C9] bg-white px-5 text-xs font-semibold text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                  >
                    Return to Dashboard
                  </button>
                </div>
              </div>
            ) : result ? (
              <div className="mt-6 space-y-6">
                <div
                  className={`rounded-xl border p-5 ${
                    result.attempt.passed
                      ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
                      : 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40'
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    {result.attempt.passed ? 'Assessment Passed' : 'Review Recommended'}
                  </p>
                  <p className="mt-1 font-display text-3xl font-extrabold text-[#111214] tabular-nums dark:text-white">
                    {result.attempt.scorePercent}% ({result.attempt.correctCount}/{result.attempt.totalCount} correct)
                  </p>
                  <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                    {result.attempt.passed
                      ? 'Your passing score has been recorded on your student transcript.'
                      : `A score of ${activeQuiz.passingScore}% or higher is required to pass. Review the explanations below and try again.`}
                  </p>
                </div>

                {result.autoIssuedCertificate && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8C6A36] bg-[#FAF7EF] p-5 dark:bg-[#111215]">
                    <div className="flex items-center gap-3 text-sm text-[#111214] dark:text-[#D4B483]">
                      <Award className="h-6 w-6 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-bold">
                          Certificate Automatically Issued: {result.autoIssuedCertificate.id}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          All course requirements are complete. Download your PDF or view it on your Certificates page.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => downloadCertificatePdf(result.autoIssuedCertificate!)}
                        className="inline-flex h-10 items-center rounded-lg bg-[#8C6A36] px-4 text-xs font-semibold text-[#0D0E10] hover:bg-[#A47E44]"
                      >
                        Download PDF Certificate
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('/certificates')}
                        className="inline-flex h-10 items-center rounded-lg border border-[#D4D1C9] bg-white px-4 text-xs font-semibold text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                      >
                        View Certificates
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  {result.breakdown.map((item, idx) => (
                    <div
                      key={item.questionId}
                      className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-5 dark:border-white/[0.08] dark:bg-[#0D0E10]"
                    >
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

                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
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
                      <p className="mt-3 border-t border-[#E4E2DC] pt-2.5 text-sm leading-relaxed text-slate-700 dark:border-white/[0.08] dark:text-slate-300">
                        Explanation: {item.explanation}
                      </p>
                      {item.source && (
                        <p className="mt-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                          Source: {item.source}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#D4D1C9] px-5 text-sm font-semibold text-[#111214] dark:border-white/15 dark:text-white"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Retake Quiz (New Questions)
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard')}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111214] px-5 text-sm font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    Go to Dashboard
                  </button>
                </div>
              </div>
            ) : !pledgeAccepted ? (
              /* Mandatory Academic Honor Pledge Screen (before starting quiz) */
              <div className="mt-6">
                <div className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-6 dark:border-white/15/80 dark:bg-[#111D33]">
                  <div className="flex items-center gap-2 text-[#111214] dark:text-white">
                    <ShieldCheck className="h-5 w-5 text-[#4B83F2]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold">Academic Honor Pledge</h2>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    Each quiz draws a fresh randomized set of 20 cited questions from the course bank. Please complete your assessment independently without external AI tools, search engines, notes, copying, or switching away from this tab during an active attempt.
                  </p>

                  <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#E4E2DC] bg-white px-4 py-3 text-xs leading-relaxed text-slate-700 dark:border-white/15 dark:bg-[#111215] dark:text-slate-300">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                    <p>
                      Stay in this active quiz tab until you submit your answers. If an interruption occurs and locks your session, reach out to{' '}
                      <a
                        href="mailto:lifevikasupport@gmail.com"
                        className="font-semibold text-[#8C6A36] underline dark:text-[#D4B483]"
                      >
                        lifevikasupport@gmail.com
                      </a>{' '}
                      for administrator assistance.
                    </p>
                  </div>

                  <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm font-medium text-slate-900 dark:text-white">
                    <input
                      type="checkbox"
                      checked={pledgeChecked}
                      onChange={(e) => setPledgeChecked(e.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-400 accent-[#111214] dark:accent-[#D4B483]"
                    />
                    <span>
                      I pledge to complete this assessment honestly and independently without external assistance or switching tabs.
                    </span>
                  </label>
                </div>

                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    disabled={!pledgeChecked}
                    onClick={handleStartAfterPledge}
                    className="inline-flex h-11 items-center justify-center rounded-lg bg-[#111214] px-7 text-sm font-semibold text-white transition-opacity hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#4F6384] dark:text-white dark:enabled:bg-[#8C6A36] dark:enabled:text-[#0D0E10]"
                  >
                    Accept the pledge to start ({activeQuiz.questions.length} questions)
                  </button>
                </div>
              </div>
            ) : (
              /* Active Quiz Questions (Proctored) */
              <div className="mt-6 space-y-6 select-none">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>
                      <strong>Proctoring Active:</strong> Stay on this browser tab until you submit. Do not copy text, take screenshots, or print.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums">
                    {answeredCount}/{activeQuiz.questions.length} answered
                  </span>
                </div>

                {activeQuiz.questions.map((q, qIdx) => {
                  const isMissing = showMissingHighlights && typeof answers[qIdx] !== 'number';
                  return (
                    <fieldset
                      key={q.id}
                      id={`mquiz-question-${qIdx}`}
                      className={`rounded-xl border p-5 transition-colors ${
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
                            name={`question-${q.id}`}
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
                    className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    {error}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-600 tabular-nums dark:text-slate-400">
                    Answered {answeredCount} of {activeQuiz.questions.length} questions
                  </span>
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    disabled={submitting}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111214] px-6 text-sm font-semibold text-white hover:bg-[#27272A] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                    {submitting ? 'Grading...' : 'Submit Quiz for Grading'}
                  </button>
                </div>
              </div>
            )}
            </>
            )}
          </div>
        </div>
      </div>
    );
  }

  const filteredMastery =
    trackFilter === 'all' ? quizzes : quizzes.filter((q) => q.track === trackFilter);
  const filteredCourseDirectories = lessonDirectories.filter((dir) => {
    if (trackFilter !== 'all' && dir.track !== trackFilter) return false;
    if (courseFilter !== 'all' && dir.courseId !== courseFilter) return false;
    return true;
  });

  return (
    <div className="min-h-[70vh] bg-[#FAF9F7] py-12 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-sm font-semibold text-[#8C6A36] dark:text-[#D4B483]">Interactive Assessments</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold text-[#111214] dark:text-white">
          Lesson Quizzes &amp; Course Mastery Assessments
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
          Every individual lesson has its own separate 20-question quiz (120 per-lesson quizzes across all 6 courses), paired with a comprehensive 20-question Course Mastery Exam.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E4E2DC] bg-white p-1 w-fit dark:border-white/[0.08] dark:bg-[#15171B]">
            {(['all', 'healthcare', 'business', 'computer-science'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTrackFilter(t);
                  setCourseFilter('all');
                }}
                className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  trackFilter === t
                    ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                    : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t === 'all' ? 'All Tracks' : TRACK_LABELS[t]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E4E2DC] bg-white p-1 w-fit dark:border-white/[0.08] dark:bg-[#15171B]">
            {(
              [
                { id: 'all', label: 'All Quizzes' },
                { id: 'lesson', label: 'Separate Lesson Quizzes (120)' },
                { id: 'mastery', label: 'Course Mastery Exams (6)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScopeFilter(tab.id)}
                className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  scopeFilter === tab.id
                    ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                    : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="mt-8">
            <LifeVikaSectionLoader label="Loading Heurama quizzes & assessments..." />
          </div>
        ) : catalogError ? (
          <div className="mt-8 rounded-xl border border-rose-300 bg-rose-50 p-8 text-center dark:border-rose-800 dark:bg-rose-950/40">
            <p className="font-display text-lg font-semibold text-rose-900 dark:text-rose-200">
              Unable to load quizzes
            </p>
            <p className="mt-1.5 text-sm text-rose-800 dark:text-rose-300">{catalogError}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111214] px-4 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try Again
            </button>
          </div>
        ) : (
          <motion.div
            key={`${trackFilter}-${scopeFilter}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="mt-8 space-y-12"
          >
            {(scopeFilter === 'all' || scopeFilter === 'mastery') && (
              <section aria-labelledby="course-mastery-heading">
                <h2
                  id="course-mastery-heading"
                  className="font-display text-xl font-bold text-[#111214] dark:text-white"
                >
                  Course Mastery Assessments ({filteredMastery.length})
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Final comprehensive exams covering all 20 lessons in each course (70%+ passing score).
                </p>

                <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {filteredMastery.map((q, idx) => {
                    const isLocked = dashboard.quizLocks.some((l) => l.quizId === q.id && l.status === 'locked');
                    const passed = dashboard.quizAttempts.some(
                      (a) => a.quizId === q.id && a.passed && !a.invalidated,
                    );
                    return (
                      <motion.article
                        key={q.id}
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.1 }}
                        transition={{ duration: 0.26, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                        className="group flex flex-col justify-between rounded-xl border border-[#E4E2DC] bg-white p-6 transition-all duration-150 hover:-translate-y-0.5 hover:border-[#8C6A36] dark:border-white/[0.08] dark:bg-[#15171B] dark:hover:border-[#D4B483]"
                      >
                        <div>
                          <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                            {TRACK_LABELS[q.track]} · 20 Randomized Questions · Pass {q.passingScore}%
                          </p>
                          <h3 className="mt-2 font-display text-lg font-bold text-[#111214] dark:text-white">
                            {q.title}
                          </h3>
                          {isLocked ? (
                            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              Locked — Admin Review Required
                            </p>
                          ) : passed ? (
                            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Passed
                            </p>
                          ) : null}
                        </div>
                        <div className="mt-6 border-t border-[#E4E2DC]/70 pt-4 dark:border-white/[0.08]">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/quizzes/${q.id}`)}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111214] hover:text-[#8C6A36] dark:text-[#D4B483]"
                          >
                            {isLocked ? 'View Lock Details' : passed ? 'Retake Mastery Quiz' : 'Start Mastery Quiz'}
                            <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
                          </button>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              </section>
            )}

            {(scopeFilter === 'all' || scopeFilter === 'lesson') && (
              <section aria-labelledby="per-lesson-quizzes-heading">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2
                      id="per-lesson-quizzes-heading"
                      className="font-display text-xl font-bold text-[#111214] dark:text-white"
                    >
                      Separate Per-Lesson Quizzes (20 Lessons per Course)
                    </h2>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Every lesson is an independent unit with its own 20-question quiz (75%+ to pass). Select any lesson quiz to open it directly.
                    </p>
                  </div>

                  {lessonDirectories.length > 1 && (
                    <select
                      aria-label="Filter by course"
                      value={courseFilter}
                      onChange={(e) => setCourseFilter(e.target.value)}
                      className="h-9 rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs font-medium text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                    >
                      <option value="all">All Courses ({lessonDirectories.length})</option>
                      {lessonDirectories
                        .filter((d) => trackFilter === 'all' || d.track === trackFilter)
                        .map((d) => (
                          <option key={d.courseId} value={d.courseId}>
                            {d.courseTitle}
                          </option>
                        ))}
                    </select>
                  )}
                </div>

                <div className="mt-6 space-y-8">
                  {filteredCourseDirectories.map((dir) => {
                    const enrollment = dashboard.enrollments.find((e) => e.courseId === dir.courseId);
                    const passedLessonIds = enrollment?.completedLessonQuizIds || [];
                    return (
                      <div
                        key={dir.courseId}
                        className="rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E2DC]/70 pb-4 dark:border-white/[0.08]">
                          <div>
                            <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                              {TRACK_LABELS[dir.track]} · {dir.lessons.length} Separate Lessons · {dir.lessons.length} Separate Quizzes
                            </p>
                            <h3 className="mt-1 font-display text-lg font-bold text-[#111214] dark:text-white">
                              {dir.courseTitle}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/courses/${dir.courseSlug}`)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4D1C9] px-3.5 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:text-white dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0"
                          >
                            Open Course
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          {dir.lessons.map((lesson) => {
                            const isPassed = passedLessonIds.includes(lesson.id);
                            const isLocked = dashboard.quizLocks.some(
                              (l) =>
                                l.status === 'locked' &&
                                (l.quizId === lesson.lessonQuizId ||
                                  (l.courseId === dir.courseId && l.lessonId === lesson.id)),
                            );
                            const numLabel =
                              lesson.lessonNumber < 10 ? `0${lesson.lessonNumber}` : String(lesson.lessonNumber);
                            return (
                              <button
                                key={lesson.id}
                                type="button"
                                onClick={() =>
                                  onNavigate(`/courses/${dir.courseSlug}?lesson=${lesson.lessonNumber}#lesson-quiz`)
                                }
                                className="group flex flex-col justify-between rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-3.5 text-left transition-colors hover:border-[#8C6A36] hover:bg-white dark:border-white/[0.08] dark:bg-[#0D0E10] dark:hover:border-[#8C6A36] dark:hover:bg-[#111215]"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-xs font-semibold text-[#8C6A36] tabular-nums dark:text-[#D4B483]">
                                      Lesson {numLabel}
                                    </span>
                                    {isLocked ? (
                                      <Lock className="h-3.5 w-3.5 text-rose-500" aria-label="Locked" />
                                    ) : isPassed ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-label="Passed" />
                                    ) : null}
                                  </div>
                                  <p className="mt-1 line-clamp-2 text-xs font-semibold text-[#111214] dark:text-white">
                                    {lesson.title}
                                  </p>
                                </div>
                                <p className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                  <span>{lesson.lessonQuizCount} Questions · 75%+</span>
                                  <span className="font-semibold text-[#111214] group-hover:text-[#8C6A36] dark:text-[#D4B483]">
                                    {isLocked ? 'Locked' : isPassed ? 'Retake in Lesson →' : 'Review & Quiz →'}
                                  </span>
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
