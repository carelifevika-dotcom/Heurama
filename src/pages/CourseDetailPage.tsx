import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  GraduationCap,
  Layers,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { CodingSandbox } from '../components/CodingSandbox';
import { CourseProgressBanner } from '../components/CourseProgressIndicator';
import { FlashcardDeckView } from '../components/FlashcardDeckView';
import { LessonQuizPanel } from '../components/LessonQuizPanel';
import { LifeVikaInlineSpinner, LifeVikaSectionLoader } from '../components/LifeVikaLoader';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { downloadCertificatePdf } from '../lib/certificatePdf';
import { EditorialImage, TRACK_MEDIA } from '../lib/courseMedia';
import { getLessonEnrichment } from '../lib/lessonMetadata';
import {
  TRACK_LABELS,
  type Certificate,
  type CodingExercise,
  type Course,
  type Enrollment,
  type Lesson,
  type ProgramTrack,
  type PublicQuiz,
  type QuizLockRecord,
} from '../types';

function buildPracticeCodingExercise(
  course: Course,
  lesson: Lesson,
  lessonNumber: number,
): CodingExercise {
  const lower = `${course.slug} ${lesson.title}`.toLowerCase();
  const isHtmlLesson =
    course.id === 'course-cs-web' &&
    (lower.includes('html') ||
      lower.includes('css') ||
      lower.includes('accessibility') ||
      lower.includes('responsive') ||
      lower.includes('layout'));
  const isJsLesson =
    !isHtmlLesson &&
    (course.id === 'course-cs-web' ||
      lower.includes('javascript') ||
      lower.includes('dom') ||
      lower.includes('api') ||
      lower.includes('async'));

  if (isHtmlLesson) {
    return {
      id: `practice-${course.id}-${lesson.id}`,
      title: `Lesson ${lessonNumber} Practice Studio: ${lesson.title}`,
      language: 'html',
      prompt: `Experiment with semantic HTML and CSS concepts from "${lesson.title}". Edit the markup below and switch between Starter, Blank, Worked Reference, and your own Saved Versions.`,
      steps: [
        'Modify the heading, section structure, or CSS styling rules inside the editor.',
        'Click "Save Version" above the editor to snapshot a working draft before experimenting further.',
        'Watch the Live HTML / CSS Preview update on the right as you edit.',
      ],
      starterCode: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body {
      font-family: system-ui, sans-serif;
      background: #f8fafc;
      color: #0b1f3a;
      padding: 1.5rem;
    }
    .lesson-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 1.25rem;
    }
    .tag {
      display: inline-block;
      font-size: 12px;
      font-weight: 700;
      color: #8a6210;
    }
  </style>
</head>
<body>
  <main class="lesson-card">
    <span class="tag">Lesson ${lessonNumber} · ${course.title}</span>
    <h1>${lesson.title}</h1>
    <p>Edit this HTML/CSS snippet to practice semantic markup and layout.</p>
  </main>
</body>
</html>`,
      validationKeywords: ['<html', '<body'],
      sampleSolution: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body {
      font-family: system-ui, sans-serif;
      background: #0b1f3a;
      color: #f8fafc;
      padding: 1.5rem;
    }
    .panel {
      background: #0e1c33;
      border: 1px solid #c9972c;
      border-radius: 12px;
      padding: 1.5rem;
    }
    h1 { color: #e8c56e; margin-top: 0; }
  </style>
</head>
<body>
  <article class="panel">
    <h1>${lesson.title}</h1>
    <p>Accessible semantic structure with high-contrast Heurama palette.</p>
  </article>
</body>
</html>`,
      hint: 'Try updating CSS colors, border-radius, or adding a second <section> element to compare versions.',
    };
  }

  if (isJsLesson) {
    return {
      id: `practice-${course.id}-${lesson.id}`,
      title: `Lesson ${lessonNumber} Practice Studio: ${lesson.title}`,
      language: 'javascript',
      prompt: `Test JavaScript logic related to "${lesson.title}". Use console.log(...) to inspect outputs and save multiple Code Versions as you iterate.`,
      steps: [
        'Edit `formatLessonStatus` or write your own helper functions in the editor.',
        'Click "Run Code" to execute your JavaScript and view console output.',
        'Save snapshots in the Code Versions bar to compare different approaches.',
      ],
      starterCode: `// Lesson ${lessonNumber}: ${lesson.title}
function formatLessonStatus(title, completed) {
  const state = completed ? "Complete" : "In Progress";
  return \`\${title} -> \${state}\`;
}

console.log(formatLessonStatus("${lesson.title.replace(/"/g, '\\"')}", true));`,
      validationKeywords: ['function'],
      sampleSolution: `// Worked Reference — ${lesson.title}
function formatLessonStatus(title, completed, score = 100) {
  if (!completed) return \`\${title} -> Pending\`;
  return score >= 75 ? \`\${title} -> Mastered (\${score}%)\` : \`\${title} -> Needs Review\`;
}

console.log(formatLessonStatus("${lesson.title.replace(/"/g, '\\"')}", true, 92));
console.log(formatLessonStatus("Next Module", false));`,
      hint: 'Use console.log(...) inside the editor and click "Run Code" to print results immediately.',
    };
  }

  return {
    id: `practice-${course.id}-${lesson.id}`,
    title: `Lesson ${lessonNumber} Practice Studio: ${lesson.title}`,
    language: 'python',
    prompt: `Practice Python programming concepts from "${lesson.title}". Edit the code below, switch templates in Code Versions, or save your own drafts.`,
    steps: [
      'Modify variables, functions, or print(...) lines inside the editor.',
      'Click "Save Version" above the editor to keep different versions of your solution.',
      'Click "Run Code" to test your Python logic and inspect output.',
    ],
    starterCode: `# Lesson ${lessonNumber}: ${lesson.title}
lesson_name = "${lesson.title.replace(/"/g, '\\"')}"
score = 88

def check_readiness(points):
    if points >= 75:
        return "Career-Ready Pass"
    return "Keep Practicing"

print(f"Practicing: {lesson_name}")
print(score)`,
    validationKeywords: ['def'],
    sampleSolution: `# Worked Reference — ${lesson.title}
lesson_name = "${lesson.title.replace(/"/g, '\\"')}"
scores = [82, 91, 95]

def summarize_mastery(items):
    avg = sum(items) / len(items)
    return "Pass" if avg >= 75 else "Review"

print(f"Completed reference check for: {lesson_name}")`,
    hint: 'Define clean functions, keep edge cases in mind, and save separate drafts using the Code Versions bar.',
  };
}

interface CourseDetailPageProps {
  slug: string;
  initialLessonNumber?: number;
  scrollToLessonQuiz?: boolean;
  onNavigate: (path: string) => void;
}

export function CourseDetailPage({
  slug,
  initialLessonNumber,
  scrollToLessonQuiz = false,
  onNavigate,
}: CourseDetailPageProps) {
  const { user, token, loadingAuth, dashboard, refreshDashboard } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [quiz, setQuiz] = useState<PublicQuiz | null>(null);
  const [activeLessonIndex, setActiveLessonIndex] = useState(() =>
    initialLessonNumber && initialLessonNumber > 0 ? initialLessonNumber - 1 : 0,
  );
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [protectionNotice, setProtectionNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const lastSlugRef = useRef<string | null>(null);
  const didScrollQuizRef = useRef(false);

  useEffect(() => {
    let active = true;
    const isNewCourse = lastSlugRef.current !== slug;
    lastSlugRef.current = slug;
    if (isNewCourse) {
      setLoading(true);
      didScrollQuizRef.current = false;
    }
    setLoadError(null);
    apiFetch<{ course: Course; quiz: PublicQuiz | null; requiresAuth?: boolean }>(
      `/api/courses/${encodeURIComponent(slug)}`,
      { token },
    )
      .then((res) => {
        if (!active) return;
        setCourse(res.course);
        setQuiz(res.quiz);
        setLoadError(null);
        if (isNewCourse) {
          const targetIdx =
            initialLessonNumber && initialLessonNumber > 0
              ? Math.min(Math.max(0, res.course.lessons.length - 1), initialLessonNumber - 1)
              : 0;
          setActiveLessonIndex(targetIdx);
        }
      })
      .catch((err) => {
        if (!active) return;
        setCourse(null);
        if (err instanceof ApiError && err.status === 404) {
          setLoadError(null);
        } else {
          setLoadError(err instanceof Error ? err.message : 'Unable to load course right now. Please try again.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, token, initialLessonNumber, reloadKey]);

  useEffect(() => {
    if (!course || !initialLessonNumber || initialLessonNumber <= 0) return;
    const clamped = Math.min(Math.max(0, course.lessons.length - 1), initialLessonNumber - 1);
    setActiveLessonIndex(clamped);
    didScrollQuizRef.current = false;
  }, [course, initialLessonNumber]);

  useEffect(() => {
    if (!scrollToLessonQuiz || loading || !course || !user || course.requiresAuth || didScrollQuizRef.current) {
      return;
    }
    didScrollQuizRef.current = true;
    const timer = window.setTimeout(() => {
      document.getElementById('lesson-quiz')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [scrollToLessonQuiz, loading, course, user, activeLessonIndex]);

  useEffect(() => {
    if (!user) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        e.key === 'PrintScreen' ||
        ((e.metaKey || e.ctrlKey) && e.shiftKey && ['3', '4', '5', 's'].includes(key)) ||
        ((e.metaKey || e.ctrlKey) && ['p', 's'].includes(key))
      ) {
        e.preventDefault();
        setProtectionNotice(
          'Protected Material: Distributing, screenshotting, printing, or sharing Heurama lessons without permission is prohibited and may result in suspension.',
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user]);

  if (loading || (loadingAuth && !course)) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <LifeVikaSectionLoader label="Loading Heurama lesson & interactive workspace..." />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#111214] dark:text-white">
          {loadError ? 'Unable to load course' : 'Course not found'}
        </h1>
        {loadError && (
          <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {loadError && (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setReloadKey((prev) => prev + 1);
              }}
              className="inline-flex h-11 items-center rounded-lg border border-[#D4D1C9] bg-white px-5 text-sm font-semibold text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
            >
              Try Again
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('/courses')}
            className="inline-flex h-11 items-center rounded-lg bg-[#111214] px-5 text-sm font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
          >
            Back to Courses
          </button>
        </div>
      </div>
    );
  }

  const enrollment = dashboard.enrollments.find((e) => e.courseId === course.id);
  const activeLesson = course.lessons[activeLessonIndex] || course.lessons[0];
  const completedLessons = enrollment?.completedLessonIds || [];
  const completedLessonQuizzes = enrollment?.completedLessonQuizIds || [];
  const completedCoding = enrollment?.completedCodingIds || [];
  const totalLessons = course.lessons.length;

  const getLessonQuizKey = (lesson: Lesson) => lesson.lessonQuizId || `lquiz-${course.id}--${lesson.id}`;
  const getLessonLock = (lesson: Lesson): QuizLockRecord | null =>
    dashboard.quizLocks.find(
      (l) =>
        l.status === 'locked' &&
        (l.quizId === getLessonQuizKey(lesson) ||
          (l.courseId === course.id && l.lessonId === lesson.id)),
    ) || null;

  const requiredCodingExercises = course.lessons
    .map((l) => l.codingExercise)
    .filter((ex): ex is NonNullable<typeof ex> => Boolean(ex));
  const courseSubmissions = dashboard.codingSubmissions.filter((s) => s.courseId === course.id);
  const allLessonsDone = course.lessons.every((l) => completedLessons.includes(l.id));
  const allLessonQuizzesPassed = course.lessons.every((l) => completedLessonQuizzes.includes(l.id));
  const anyLessonLocked = course.lessons.some((l) => Boolean(getLessonLock(l)));

  const approvedCodingCount = requiredCodingExercises.filter((ex) => {
    const sub = courseSubmissions.find((s) => s.exerciseId === ex.id);
    return sub ? sub.status === 'passed' : completedCoding.includes(ex.id);
  }).length;
  const pendingCodingCount = requiredCodingExercises.filter((ex) => {
    const sub = courseSubmissions.find((s) => s.exerciseId === ex.id);
    return sub?.status === 'pending';
  }).length;
  const allCodingDone = approvedCodingCount === requiredCodingExercises.length;
  const codingExamLessonIndex = course.lessons.findIndex((l) => l.codingExercise?.isExam);
  const quizLocked = dashboard.quizLocks.some((l) => l.quizId === course.quizId && l.status === 'locked');
  const anyCourseOrLessonLocked = quizLocked || anyLessonLocked;
  const quizPassed =
    !quizLocked &&
    dashboard.quizAttempts.some((a) => a.quizId === course.quizId && a.passed && !a.invalidated);
  const existingCertificate = dashboard.certificates.find(
    (c) => c.courseId === course.id && c.certificateScope !== 'lesson' && c.status === 'active',
  );
  const getLessonCertificate = (lesson: Lesson): Certificate | null =>
    dashboard.certificates.find(
      (c) =>
        c.courseId === course.id &&
        c.certificateScope === 'lesson' &&
        c.lessonId === lesson.id &&
        c.status === 'active',
    ) || null;

  const activeLessonLock = activeLesson ? getLessonLock(activeLesson) : null;
  const activeLessonCertificate = activeLesson ? getLessonCertificate(activeLesson) : null;
  const activeLessonQuizPassed = activeLesson
    ? completedLessonQuizzes.includes(activeLesson.id) ||
      dashboard.quizAttempts.some(
        (a) =>
          !a.invalidated &&
          a.passed &&
          a.courseId === course.id &&
          a.quizId === getLessonQuizKey(activeLesson),
      )
    : false;

  const canClaimCertificate =
    !anyCourseOrLessonLocked && allLessonsDone && allLessonQuizzesPassed && allCodingDone && quizPassed;
  const trackMedia = TRACK_MEDIA[course.track];

  const isPracticeExercise = Boolean(
    activeLesson && !activeLesson.codingExercise && course.track === 'computer-science',
  );
  const activeCodingExercise = activeLesson
    ? activeLesson.codingExercise ||
      (course.track === 'computer-science'
        ? buildPracticeCodingExercise(course, activeLesson, activeLessonIndex + 1)
        : undefined)
    : undefined;

  const handleEnroll = async () => {
    if (!user || !token) {
      onNavigate('/dashboard?mode=register');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiFetch<{ enrollment: Enrollment }>('/api/student/enroll', {
        method: 'POST',
        token,
        body: { courseId: course.id },
      });
      await refreshDashboard();
      setStatusMsg('Enrolled in course. Your progress will be saved automatically.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to enroll.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkLessonComplete = async () => {
    if (!user || !token) {
      onNavigate('/dashboard?mode=login');
      return;
    }
    if (!activeLesson) return;
    const alreadyCompleted = completedLessons.includes(activeLesson.id);
    if (alreadyCompleted && activeLessonIndex < course.lessons.length - 1) {
      setErrorMsg(null);
      setStatusMsg(null);
      setActiveLessonIndex((prev) => Math.min(course.lessons.length - 1, prev + 1));
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ enrollment: Enrollment; autoIssuedCertificate?: Certificate | null }>(
        `/api/student/lessons/${activeLesson.id}/complete`,
        {
          method: 'POST',
          token,
          body: { courseId: course.id },
        },
      );
      if (res.autoIssuedCertificate) {
        setStatusMsg(
          `Completed "${activeLesson.title}"! Verified Certificate ${res.autoIssuedCertificate.id} was automatically issued.`,
        );
        void downloadCertificatePdf(res.autoIssuedCertificate).catch(() => {});
      } else {
        setStatusMsg(`Marked "${activeLesson.title}" as completed.`);
      }
      if (activeLessonIndex < course.lessons.length - 1) {
        setActiveLessonIndex((prev) => prev + 1);
      }
      try {
        await refreshDashboard();
      } catch {
        // Ignore secondary dashboard sync warnings
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record lesson completion.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimCertificate = async () => {
    if (!user || !token) {
      onNavigate('/dashboard?mode=login');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ certificate: Certificate }>('/api/certificates/issue', {
        method: 'POST',
        token,
        body: { courseId: course.id },
      });
      await refreshDashboard();
      setStatusMsg(`Certificate ${res.certificate.id} issued and verified.`);
      void downloadCertificatePdf(res.certificate).catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Complete all requirements first.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimLessonCertificate = async () => {
    if (!user || !token) {
      onNavigate('/dashboard?mode=login');
      return;
    }
    if (!activeLesson) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ certificate: Certificate }>('/api/certificates/issue-lesson', {
        method: 'POST',
        token,
        body: { courseId: course.id, lessonId: activeLesson.id },
      });
      await refreshDashboard();
      setStatusMsg(`Lesson Certificate issued and Verified for "${activeLesson.title}".`);
      void downloadCertificatePdf(res.certificate).catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Pass this lesson quiz (75%+) first.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#0D0E10]">
      {/* Slim Cross-Section Navigation Bar */}
      <div className="border-b border-[#E4E2DC] bg-[#FAF9F7] dark:border-white/[0.08] dark:bg-[#111215]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-500 dark:text-slate-400">Sections:</span>
            {(['healthcare', 'business', 'computer-science'] as ProgramTrack[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onNavigate(`/programs/${t}`)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  t === course.track
                    ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                    : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/[0.06]'
                }`}
              >
                {TRACK_LABELS[t]}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(`/programs/${course.track}`)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C6A36] hover:underline dark:text-[#D4B483] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              All {TRACK_LABELS[course.track]} Lessons
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/courses')}
              className="text-xs font-medium text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white whitespace-nowrap"
            >
              All Courses
            </button>
          </div>
        </div>
      </div>

      <div className="bg-[#FAF9F7] py-8 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">

        {/* Course Header */}
        <div className="mt-5 overflow-hidden rounded-2xl border border-[#E4E2DC] bg-white dark:border-white/[0.08] dark:bg-[#15171B]">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="p-6 sm:p-8 lg:col-span-8">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                {TRACK_LABELS[course.track]} · {course.level} · {totalLessons} Lessons · {totalLessons} Lesson Quizzes · ~
                {course.estimatedHours} hrs
              </p>
              <h1 className="mt-2 font-display text-2xl font-extrabold text-[#111214] sm:text-3xl dark:text-white">
                {course.title}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{course.description}</p>

              {course.standardsAlignment && (
                <div className="mt-4 border-t border-[#E4E2DC] pt-3.5 dark:border-white/[0.08]">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                    Educational Reference Topics · {course.standardsAlignment.gradeBand}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#111214] dark:text-slate-200">
                    {course.standardsAlignment.frameworks.join(' · ')}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Independent reference material inspired by common academic frameworks — not accredited or endorsed by any school or board.
                  </p>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {!user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('/dashboard?mode=login')}
                      className="inline-flex h-11 items-center justify-center rounded-lg bg-[#111214] px-5 text-sm font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap"
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/dashboard?mode=register')}
                      className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-[#D4D1C9] px-5 text-sm font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:text-white whitespace-nowrap"
                    >
                      Join for Free
                    </button>
                  </>
                ) : !enrollment ? (
                  <button
                    type="button"
                    onClick={handleEnroll}
                    disabled={busy}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#111214] px-5 text-sm font-semibold text-white transition-all duration-150 hover:bg-[#27272A] active:scale-[0.98] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10] whitespace-nowrap"
                  >
                    {busy && <LifeVikaInlineSpinner />}
                    {busy ? 'Enrolling...' : 'Enroll in Course (Free)'}
                  </button>
                ) : (
                  <div className="w-full space-y-4 border-t border-[#E4E2DC] pt-4 dark:border-white/[0.08]">
                    <CourseProgressBanner
                      completedLessons={completedLessons.length}
                      completedQuizzes={completedLessonQuizzes.length}
                      totalLessons={totalLessons}
                      masteryPassed={quizPassed}
                      certificateId={existingCertificate?.id}
                      enrolled
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setShowFlashcards((prev) => !prev)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#8C6A36]/50 bg-[#8C6A36]/10 px-3.5 text-xs font-semibold text-[#8C6A36] transition-colors hover:bg-[#8C6A36]/20 dark:text-[#D4B483]"
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        {showFlashcards ? 'Hide Course Flashcards' : 'Practice Flashcards & Audio'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="hidden lg:block lg:col-span-4">
              <EditorialImage
                src={trackMedia.src}
                alt={trackMedia.alt}
                fallbackTitle={course.title}
                track={course.track}
                className="h-full min-h-[14rem] w-full"
              />
            </div>
          </div>
        </div>

        {statusMsg && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {errorMsg}
          </div>
        )}

        {showFlashcards && (
          <div className="mt-6 rounded-2xl border border-[#8C6A36]/45 bg-white p-6 dark:border-[#D4B483]/35 dark:bg-[#15171B]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E2DC] pb-3 dark:border-white/[0.08]">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                  Spaced Repetition &amp; Audio Pronunciation
                </p>
                <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                  {course.title} — Flashcard Deck
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(`/flashcards?course=${course.id}`)}
                className="text-xs font-semibold text-[#8C6A36] hover:underline dark:text-[#D4B483]"
              >
                Open Full Flashcards Workspace →
              </button>
            </div>
            <FlashcardDeckView initialCourseId={course.id} compact onNavigate={onNavigate} />
          </div>
        )}

        {/* Two-Column Course Player */}
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Lesson Sidebar */}
          <aside className="space-y-6 lg:col-span-4">
            <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]">
              <h2 className="font-display text-base font-bold text-[#111214] dark:text-white">
                Course Lessons ({course.lessons.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Each lesson is independent — pass its quiz to earn its own separate Verified certificate.
              </p>
              <div className="mt-4 max-h-[34rem] space-y-2 overflow-y-auto pr-1">
                {course.lessons.map((lesson, idx) => {
                  const isDone = completedLessons.includes(lesson.id);
                  const isQuizPassed = completedLessonQuizzes.includes(lesson.id);
                  const isLocked = Boolean(getLessonLock(lesson));
                  const isCurrent = idx === activeLessonIndex;
                  const numLabel = idx + 1 < 10 ? `0${idx + 1}` : String(idx + 1);
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => setActiveLessonIndex(idx)}
                      className={`flex w-full items-start gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors ${
                        isCurrent
                          ? 'border-[#8C6A36] bg-[#111214] text-white dark:bg-[#1C1E23]'
                          : 'border-[#E4E2DC] bg-[#FAF9F7] text-slate-800 hover:border-[#D4D1C9] dark:border-white/[0.08] dark:bg-[#0D0E10] dark:text-slate-200'
                      }`}
                    >
                      <span className="mt-0.5 shrink-0 font-mono text-xs tabular-nums">
                        {isLocked ? (
                          <Lock className="h-4 w-4 text-rose-500" aria-label="Lesson Locked" />
                        ) : isDone ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-label="Completed" />
                        ) : (
                          numLabel
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold leading-snug">{lesson.title}</p>
                        <p
                          className={`mt-0.5 text-xs tabular-nums ${
                            isCurrent ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {lesson.durationMinutes} min ·{' '}
                          {isLocked ? (
                            <span className="text-rose-500">Locked</span>
                          ) : isQuizPassed ? (
                            <span className={isCurrent ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'}>
                              Quiz ✓
                            </span>
                          ) : (
                            `${lesson.lessonQuizCount ?? 20}-Q Quiz`
                          )}
                          {lesson.codingExercise?.isExam
                            ? ' · Coding Exam'
                            : lesson.codingExercise || lesson.hasCodingLab
                              ? ' · Coding Lab'
                              : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Assessment & Certificate Checklist */}
            <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]">
              <h2 className="font-display text-base font-bold text-[#111214] dark:text-white">
                Lesson &amp; Full-Course Certificates
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Earn a separate Verified certificate for each lesson you pass — no need to finish all {totalLessons}. Completing every requirement below also unlocks the optional full-course certificate.
              </p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span>Complete all {totalLessons} lessons</span>
                  <span className="font-mono text-xs tabular-nums">
                    {allLessonsDone ? 'Met' : `${completedLessons.length}/${totalLessons}`}
                  </span>
                </li>
                <li className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span>Pass all {totalLessons} lesson quizzes (75%+)</span>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      anyLessonLocked ? 'text-rose-600 dark:text-rose-400' : ''
                    }`}
                  >
                    {anyLessonLocked
                      ? 'Locked'
                      : allLessonQuizzesPassed
                        ? 'Met'
                        : `${completedLessonQuizzes.length}/${totalLessons}`}
                  </span>
                </li>
                {requiredCodingExercises.length > 0 && (
                  <li className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                    <span>Admin-graded coding &amp; exam</span>
                    <span className="font-mono text-xs tabular-nums">
                      {allCodingDone
                        ? 'Approved'
                        : pendingCodingCount > 0
                          ? `Pending Grade (${approvedCodingCount}/${requiredCodingExercises.length})`
                          : `${approvedCodingCount}/${requiredCodingExercises.length}`}
                    </span>
                  </li>
                )}
                <li className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span>Pass Mastery Quiz ({quiz?.passingScore ?? 70}%+)</span>
                  <span className={`font-mono text-xs ${quizLocked ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                    {quizLocked ? 'Locked' : quizPassed ? 'Passed' : 'Pending'}
                  </span>
                </li>
              </ul>

              <div className="mt-5 space-y-2.5">
                {codingExamLessonIndex >= 0 && user && (
                  <button
                    type="button"
                    onClick={() => setActiveLessonIndex(codingExamLessonIndex)}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#8C6A36]/70 bg-[#8C6A36]/10 text-xs font-semibold text-[#111214] hover:bg-[#8C6A36]/20 dark:text-[#D4B483]"
                  >
                    Open Coding Exam (Lesson {codingExamLessonIndex + 1})
                  </button>
                )}

                {quiz && (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/quizzes/${quiz.id}`)}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#D4D1C9] bg-[#FAF9F7] text-xs font-semibold text-[#111214] hover:bg-slate-100 dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  >
                    <ClipboardCheck className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                    {quizLocked
                      ? 'Mastery Quiz Locked — View Status'
                      : quizPassed
                        ? 'Retake Mastery Quiz'
                        : 'Take Course Mastery Quiz'}
                  </button>
                )}

                {existingCertificate ? (
                  <>
                    <button
                      type="button"
                      onClick={() => downloadCertificatePdf(existingCertificate)}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#8C6A36] text-xs font-semibold text-[#0D0E10] hover:bg-[#A47E44]"
                    >
                      <Award className="h-4 w-4" aria-hidden="true" />
                      Download Verified PDF Certificate
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/certificates')}
                      className="flex h-9 w-full items-center justify-center rounded-lg border border-[#D4D1C9] text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:text-white"
                    >
                      View &amp; Print Certificate
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleClaimCertificate}
                    disabled={busy || !canClaimCertificate}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#111214] text-xs font-semibold text-white hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    {canClaimCertificate ? (
                      <>
                        <Award className="h-4 w-4" aria-hidden="true" />
                        Claim Verified Certificate
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        {anyCourseOrLessonLocked
                          ? 'Locked Quiz Requires Admin Review'
                          : pendingCodingCount > 0 && allLessonsDone && allLessonQuizzesPassed && quizPassed
                            ? 'Awaiting Admin Coding Grade'
                            : 'Complete Requirements to Unlock Certificate'}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </aside>

          {/* Active Lesson Content (Strictly gated behind Sign In) */}
          <main className="lg:col-span-8">
            <AnimatePresence mode="wait">
            {!user || course.requiresAuth ? (
              <motion.div
                key="course-auth-gate"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-xl border border-[#E4E2DC] bg-white p-7 sm:p-10 dark:border-white/[0.08] dark:bg-[#15171B]"
              >
                <div className="flex items-center gap-2.5 text-[#111214] dark:text-[#D4B483]">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold">
                    Sign In or Create an Account to Access Lessons &amp; Quizzes
                  </h2>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  All Heurama lessons, per-lesson quizzes, coding labs, and mastery checks require a free student account. Each lesson earns its own separate Verified certificate when you pass its quiz. Content is provided &ldquo;as is&rdquo; for independent study.
                </p>

                <div className="mt-6 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                  <p className="text-xs font-semibold text-[#111214] dark:text-white">
                    Course Syllabus ({course.lessons.length} Separate Lessons &amp; {course.lessons.length} Quizzes)
                  </p>
                  <ul className="mt-2.5 max-h-72 space-y-1.5 overflow-y-auto text-xs text-slate-600 dark:text-slate-400">
                    {course.lessons.map((l, i) => (
                      <li key={l.id}>
                        {i + 1 < 10 ? `0${i + 1}` : i + 1}. {l.title} ({l.durationMinutes} min · Separate Quiz)
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard?mode=login')}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111214] px-6 text-sm font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    Sign In to Unlock Course
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard?mode=register')}
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#D4D1C9] bg-white px-6 text-sm font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
                  >
                    Create Free Account
                  </button>
                </div>
              </motion.div>
            ) : activeLesson ? (
              <motion.article
                key={activeLesson.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setProtectionNotice(
                    'Protected Content: Copying, screenshotting, or distributing Heurama materials without permission is prohibited.',
                  );
                }}
                className="rounded-xl border border-[#E4E2DC] bg-white p-6 transition-colors duration-200 sm:p-8 dark:border-white/[0.08] dark:bg-[#15171B]"
              >
                {protectionNotice && (
                  <div
                    role="alert"
                    className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>{protectionNotice}</p>
                  </div>
                )}

                <div
                  onCopy={(e) => {
                    e.preventDefault();
                    setProtectionNotice(
                      'Copying Heurama lesson material is disabled. Sharing or distributing materials without permission may result in account suspension.',
                    );
                  }}
                  onCut={(e) => e.preventDefault()}
                  className="select-none"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                      Lesson {activeLessonIndex + 1} of {totalLessons} · {activeLesson.durationMinutes} min read
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {activeCodingExercise && (
                        <button
                          type="button"
                          onClick={() =>
                            document.getElementById('code-editor')?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#111214]/30 bg-[#111214]/5 px-2.5 py-1 text-xs font-semibold text-[#111214] transition-colors hover:bg-[#111214]/10 dark:border-[#D4B483]/50 dark:bg-[#F4F3EF]/10 dark:text-[#D4B483]"
                        >
                          <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Open Code Editor &amp; Versions
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowFlashcards((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#8C6A36]/50 bg-[#8C6A36]/10 px-2.5 py-1 text-xs font-semibold text-[#8C6A36] transition-colors hover:bg-[#8C6A36]/20 dark:text-[#D4B483]"
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        {showFlashcards ? 'Hide Flashcards' : 'Flashcards & Audio'}
                      </button>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                        Protected Heurama Material
                      </span>
                    </div>
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-bold text-[#111214] dark:text-white">
                    {activeLesson.title}
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{activeLesson.summary}</p>

                  {(() => {
                    const enrichment = getLessonEnrichment(course, activeLesson);
                    return (
                      <div className="mt-4 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-4 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                            {enrichment.standardsTag}
                          </span>
                          <span className="rounded-md bg-emerald-600/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            {enrichment.topic} · School-Ready
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          <strong className="text-[#111214] dark:text-white">Career-Ready Focus:</strong>{' '}
                          {enrichment.careerFocus}
                        </p>
                      </div>
                    );
                  })()}

                  <div className="mt-6 space-y-6 border-t border-[#E4E2DC] pt-6 dark:border-white/[0.08]">
                    {activeLesson.contentSections.map((sec) => (
                      <section key={sec.heading}>
                        <h3 className="font-display text-lg font-semibold text-[#111214] dark:text-white">
                          {sec.heading}
                        </h3>
                        <p className="mt-2 text-base leading-relaxed text-slate-700 dark:text-slate-300">
                          {sec.body}
                        </p>
                        {sec.source && (
                          <p className="mt-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                            Reference: {sec.source}
                          </p>
                        )}
                        {sec.keyTakeaway && (
                          <div className="mt-4 rounded-lg border border-[#8C6A36]/35 bg-[#8C6A36]/5 p-3.5">
                            <p className="text-xs font-semibold text-[#8C6A36] dark:text-[#D4B483]">Key Takeaway</p>
                            <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">{sec.keyTakeaway}</p>
                          </div>
                        )}
                      </section>
                    ))}
                  </div>
                </div>

                {activeCodingExercise && (
                  <CodingSandbox
                    key={activeCodingExercise.id}
                    courseId={course.id}
                    exercise={activeCodingExercise}
                    isCompleted={
                      !isPracticeExercise && completedCoding.includes(activeCodingExercise.id)
                    }
                    isPracticePlayground={isPracticeExercise}
                    submission={
                      isPracticeExercise
                        ? undefined
                        : courseSubmissions.find((s) => s.exerciseId === activeCodingExercise.id)
                    }
                    onCompleted={() => refreshDashboard()}
                    onRequireAuth={() => onNavigate('/dashboard?mode=login')}
                  />
                )}

                {/* Separate Per-Lesson Quiz */}
                <LessonQuizPanel
                  course={course}
                  lesson={activeLesson}
                  lessonNumber={activeLessonIndex + 1}
                  lessonLock={activeLessonLock}
                  passedPreviously={activeLessonQuizPassed}
                  lessonCertificate={activeLessonCertificate}
                  onClaimLessonCertificate={handleClaimLessonCertificate}
                  claimingLessonCert={busy}
                  onUpdated={refreshDashboard}
                  onNavigate={onNavigate}
                  hasNextLesson={activeLessonIndex < totalLessons - 1}
                  onNextLesson={() => setActiveLessonIndex((prev) => Math.min(totalLessons - 1, prev + 1))}
                />

                <p className="mt-6 border-t border-[#E4E2DC] pt-4 text-xs text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                  Proprietary Heurama materials. Do not distribute, screenshot, copy, or share without permission from Heurama (lifevikasupport@gmail.com).
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E2DC] pt-6 dark:border-white/[0.08]">
                  <button
                    type="button"
                    disabled={activeLessonIndex === 0}
                    onClick={() => setActiveLessonIndex((prev) => Math.max(0, prev - 1))}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-white/15 dark:text-slate-200"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous Lesson
                  </button>

                  <div className="flex flex-wrap items-center gap-3">
                    {!activeLessonLock && (
                      <button
                        type="button"
                        onClick={handleMarkLessonComplete}
                        disabled={busy}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#27272A] active:scale-[0.98] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                      >
                        {busy ? (
                          <LifeVikaInlineSpinner />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        {busy
                          ? 'Saving...'
                          : completedLessons.includes(activeLesson.id)
                            ? 'Completed (Next)'
                            : 'Mark Lesson Complete'}
                      </button>
                    )}

                    {activeLessonIndex < totalLessons - 1 && (
                      <button
                        type="button"
                        onClick={() => setActiveLessonIndex((prev) => Math.min(totalLessons - 1, prev + 1))}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D4D1C9] px-4 text-xs font-semibold text-[#111214] transition-all duration-150 hover:bg-[#FAF9F7] active:scale-[0.98] dark:border-white/15 dark:text-white dark:hover:bg-white/[0.06]"
                      >
                        Next
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </motion.article>
            ) : null}
            </AnimatePresence>
          </main>
        </div>
      </div>
      </div>
    </div>
  );
}

