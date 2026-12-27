import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Code2,
  GraduationCap,
  HeartPulse,
  Layers,
  LineChart,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { CourseProgressBanner } from '../components/CourseProgressIndicator';
import { LifeVikaSectionLoader } from '../components/LifeVikaLoader';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { EditorialImage, TRACK_MEDIA } from '../lib/courseMedia';
import { getLessonEnrichment } from '../lib/lessonMetadata';
import { TRACK_LABELS, type Course, type ProgramTrack, type PublicQuiz } from '../types';

interface ProgramPageProps {
  track: ProgramTrack;
  onNavigate: (path: string) => void;
}

const PROGRAM_DETAILS: Record<
  ProgramTrack,
  {
    title: string;
    subtitle: string;
    icon: typeof HeartPulse;
    pillars: { title: string; detail: string }[];
    careers: string[];
  }
> = {
  healthcare: {
    title: 'Healthcare Section',
    subtitle:
      'Self-paced healthcare lessons exploring topics inspired by public Health Science reference frameworks — each lesson pairs focused reading, an in-lesson quiz, and its own separate Verified certificate.',
    icon: HeartPulse,
    pillars: [
      {
        title: 'Healthcare Fundamentals',
        detail: 'Patient-centered care workflows, vital sign interpretation, clinical triage, and bioethical decision making.',
      },
      {
        title: 'Anatomy & Physiology',
        detail: 'Anatomical planes, directional terminology, and integrated cardiovascular and respiratory mechanics.',
      },
      {
        title: 'Medical Terminology',
        detail: 'Decode clinical vocabulary rapidly using Greek and Latin prefixes, word roots, and diagnostic suffixes.',
      },
      {
        title: 'In-Lesson Quizzes & Career Pathways',
        detail: 'Review each career-ready lesson, then complete its 20-question assessment right inside the lesson to build verified mastery.',
      },
    ],
    careers: [
      'Registered Nurse & Nurse Practitioner',
      'Physician & Physician Assistant',
      'Clinical Pharmacist',
      'Public Health & Epidemiology Analyst',
      'Physical & Occupational Therapist',
    ],
  },
  business: {
    title: 'Business Section',
    subtitle:
      'Self-paced business and personal finance lessons covering topics inspired by public NBEA & Jump$tart frameworks — each lesson pairs reading, an in-lesson quiz, and its own separate Verified certificate.',
    icon: LineChart,
    pillars: [
      {
        title: 'Entrepreneurship',
        detail: 'Customer discovery interviews, problem validation, value propositions, and sustainable venture models.',
      },
      {
        title: 'Marketing',
        detail: 'Audience segmentation, brand positioning, organic distribution, and conversion-funnel analysis.',
      },
      {
        title: 'Financial Literacy & Management',
        detail: 'Gross margins, cash flow vs. accounting profit, budgeting, fixed/variable costs, and team operations.',
      },
      {
        title: 'Leadership & Lesson Assessments',
        detail: 'Clear delegation, constructive feedback, ethical decision making, and collaborative project execution verified inside each lesson.',
      },
    ],
    careers: [
      'Startup Founder & Product Builder',
      'Financial & Business Operations Analyst',
      'Brand & Growth Marketing Strategist',
      'Management Consultant',
      'Project & Operations Director',
    ],
  },
  'computer-science': {
    title: 'Computer Science Section',
    subtitle:
      'Self-paced Computer Science lessons exploring topics inspired by public CSTA 3A/3B frameworks (Python, JavaScript, HTML, CSS) — each lesson includes an editable Code Studio, an in-lesson quiz, and its own separate Verified certificate.',
    icon: Code2,
    pillars: [
      {
        title: 'Computer Science Fundamentals',
        detail: 'Problem decomposition, algorithmic thinking, data structures, security fundamentals (OWASP/NIST), and runtime complexity.',
      },
      {
        title: 'Python, JavaScript, HTML & CSS',
        detail: 'Structured 45–60 minute career-ready lessons with live editable code studios, version switching, and instant test output.',
      },
      {
        title: 'Admin-Graded Coding Exams',
        detail: 'Complete hands-on coding exercises and Lesson 20 Capstone Coding Exams, reviewed and graded by Heurama Administrators.',
      },
      {
        title: 'Lesson Mastery & Tech Careers',
        detail: 'Career-ready pathways into software engineering, frontend/backend development, cybersecurity, and data engineering.',
      },
    ],
    careers: [
      'Full-Stack & Web Software Engineer',
      'Backend & Cloud Infrastructure Developer',
      'Data & Analytics Engineer',
      'Cybersecurity Analyst',
      'UX / Frontend Systems Engineer',
    ],
  },
};

const TRACK_STANDARDS: Record<
  ProgramTrack,
  { frameworks: string; gradeBand: string; detail: string }
> = {
  healthcare: {
    frameworks: 'NCHSE National Health Science Standards · NGSS HS-LS1 · CCSS Technical Literacy',
    gradeBand: 'Grades 9–12 & CTE Health Science',
    detail:
      'Independent educational reference material exploring public Health Science topics (safety basics, anatomy overview, and terminology) — not accredited or endorsed by any board.',
  },
  business: {
    frameworks: 'NBEA Business Standards · Jump$tart K–12 Financial Literacy · CCSS Modeling',
    gradeBand: 'Grades 9–12 & Early College',
    detail:
      'Independent educational reference material exploring public business and personal finance topics (budgeting, accounting basics, and unit economics) — not financial advice.',
  },
  'computer-science': {
    frameworks: 'CSTA K–12 Standards (3A / 3B) · ISTE Computational Thinker · W3C WCAG 2.2',
    gradeBand: 'Grades 9–12 & Early College',
    detail:
      'Independent educational reference material exploring public Computer Science topics (algorithms, data structures, Python, JavaScript, and web fundamentals) — provided "as is."',
  },
};

export function ProgramPage({ track, onNavigate }: ProgramPageProps) {
  const { user, dashboard } = useAuth();
  const info = PROGRAM_DETAILS[track];
  const standards = TRACK_STANDARDS[track];
  const Icon = info.icon;
  const media = TRACK_MEDIA[track];
  const [courses, setCourses] = useState<Course[]>([]);
  const [quizzes, setQuizzes] = useState<PublicQuiz[]>([]);
  const [lessonSearch, setLessonSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'not-started'>('all');
  const [topicFilter, setTopicFilter] = useState<string>('All');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setLessonSearch('');
    setStatusFilter('all');
    setTopicFilter('All');
    setSelectedCourseId('all');
    Promise.all([
      apiFetch<{ courses: Course[] }>(`/api/courses?track=${track}`),
      apiFetch<{ quizzes: PublicQuiz[] }>(`/api/quizzes?track=${track}`),
    ])
      .then(([cRes, qRes]) => {
        if (!active) return;
        setCourses(Array.isArray(cRes.courses) ? cRes.courses : []);
        setQuizzes(Array.isArray(qRes.quizzes) ? qRes.quizzes : []);
      })
      .catch((err) => {
        if (!active) return;
        setCourses([]);
        setQuizzes([]);
        setError(err instanceof Error ? err.message : 'Unable to load section lessons right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [track, reloadKey]);

  const totalSectionLessons = useMemo(
    () => courses.reduce((sum, c) => sum + c.lessons.length, 0),
    [courses],
  );

  // Build unified enriched lesson items across all courses in this track
  const enrichedLessons = useMemo(() => {
    const items: Array<{
      course: Course;
      lesson: Course['lessons'][number];
      lessonNumber: number;
      topic: string;
      releaseStatus: 'new' | 'updated' | null;
      standardsTag: string;
      careerFocus: string;
      isCompleted: boolean;
      isQuizPassed: boolean;
      isLocked: boolean;
      bestScore: number | null;
    }> = [];

    for (const course of courses) {
      const enrollment = dashboard.enrollments.find((e) => e.courseId === course.id);
      const completedLessonIds = enrollment?.completedLessonIds || [];
      const completedQuizIds = enrollment?.completedLessonQuizIds || [];

      course.lessons.forEach((lesson, idx) => {
        const meta = getLessonEnrichment(course, lesson);
        const quizKey = lesson.lessonQuizId || `lquiz-${course.id}--${lesson.id}`;
        const matchingAttempts = dashboard.quizAttempts.filter(
          (a) =>
            !a.invalidated &&
            a.courseId === course.id &&
            (a.lessonId === lesson.id || a.quizId === quizKey),
        );
        const bestScore =
          matchingAttempts.length > 0
            ? Math.max(...matchingAttempts.map((a) => a.scorePercent))
            : null;
        const isQuizPassed =
          completedQuizIds.includes(lesson.id) || matchingAttempts.some((a) => a.passed);
        const isCompleted = completedLessonIds.includes(lesson.id) || isQuizPassed;
        const isLocked = dashboard.quizLocks.some(
          (l) =>
            l.status === 'locked' &&
            (l.quizId === quizKey || (l.courseId === course.id && l.lessonId === lesson.id)),
        );

        items.push({
          course,
          lesson,
          lessonNumber: idx + 1,
          topic: meta.topic,
          releaseStatus: meta.releaseStatus,
          standardsTag: meta.standardsTag,
          careerFocus: meta.careerFocus,
          isCompleted,
          isQuizPassed,
          isLocked,
          bestScore,
        });
      });
    }

    return items;
  }, [courses, dashboard]);

  const availableTopics = useMemo(() => {
    const seen = new Set<string>();
    for (const item of enrichedLessons) {
      seen.add(item.topic);
    }
    return ['All', ...Array.from(seen)];
  }, [enrichedLessons]);

  const newThisMonthLessons = useMemo(
    () => enrichedLessons.filter((item) => item.releaseStatus === 'new'),
    [enrichedLessons],
  );

  const recentlyUpdatedLessons = useMemo(
    () => enrichedLessons.filter((item) => item.releaseStatus === 'updated'),
    [enrichedLessons],
  );

  const normalizedQuery = lessonSearch.trim().toLowerCase();

  const filteredLessons = useMemo(() => {
    return enrichedLessons.filter((item) => {
      if (selectedCourseId !== 'all' && item.course.id !== selectedCourseId) return false;
      if (statusFilter === 'completed' && !item.isCompleted) return false;
      if (statusFilter === 'not-started' && item.isCompleted) return false;
      if (topicFilter !== 'All' && item.topic !== topicFilter) return false;
      if (normalizedQuery) {
        const hay = `${item.lesson.title} ${item.lesson.summary} ${item.topic} ${item.course.title}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [enrichedLessons, selectedCourseId, statusFilter, topicFilter, normalizedQuery]);

  const formatDurationLabel = (mins: number) => {
    if (mins >= 50) return '~1 hr';
    return `~${mins} min`;
  };

  return (
    <div className="bg-white dark:bg-[#0D0E10]">
      {/* Smooth Section Switcher Sub-nav */}
      <div className="sticky top-16 z-30 border-b border-[#E4E2DC] bg-[#FAF9F7]/95 backdrop-blur-sm dark:border-white/[0.08] dark:bg-[#111215]/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              Separate Sections:
            </span>
            {(['healthcare', 'business', 'computer-science'] as ProgramTrack[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onNavigate(`/programs/${t}`)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  t === track
                    ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                    : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/[0.06]'
                }`}
              >
                {TRACK_LABELS[t]}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() =>
                document.getElementById('section-lessons')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="font-semibold text-[#8C6A36] hover:underline dark:text-[#D4B483] whitespace-nowrap"
            >
              Jump to All Lessons ({totalSectionLessons || 40})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/flashcards')}
              className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              Flashcards
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/courses')}
              className="font-medium text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white whitespace-nowrap"
            >
              All Courses
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={track}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          {/* Compact Section Header */}
          <section className="border-b border-[#E4E2DC] py-10 dark:border-white/[0.08]">
            <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
              <div className="flex flex-col justify-center lg:col-span-7">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#8C6A36] dark:text-[#D4B483]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>Heurama · Career-Ready &amp; School-Adaptable Curriculum</span>
                </div>
                <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#111214] sm:text-4xl dark:text-white text-balance">
                  {info.title}
                </h1>
                <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                  {info.subtitle}
                </p>
                <div className="mt-4 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-4 dark:border-white/[0.08] dark:bg-[#15171B]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                      <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                      Educational Reference Topics · {standards.gradeBand}
                    </p>
                    <span className="rounded-md bg-emerald-600/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      Independent Self-Study
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-[#111214] dark:text-slate-100">
                    {standards.frameworks}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {standards.detail}
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById('section-lessons')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111214] px-5 text-sm font-semibold text-white hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483] whitespace-nowrap shrink-0"
                  >
                    Browse All {totalSectionLessons || 40} {TRACK_LABELS[track]} Lessons
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {!user && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/dashboard?mode=register')}
                      className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#D4D1C9] px-5 text-sm font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:text-white dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0"
                    >
                      Join for Free
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('/quizzes')}
                    className="inline-flex h-11 items-center rounded-lg border border-[#D4D1C9] px-5 text-sm font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:text-white dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0"
                  >
                    {TRACK_LABELS[track]} Mastery Exams
                  </button>
                </div>
              </div>

              <div className="flex items-stretch lg:col-span-5">
                <div className="relative min-h-[14rem] w-full overflow-hidden rounded-2xl border border-[#E4E2DC] dark:border-white/[0.08]">
                  <EditorialImage
                    src={media.src}
                    alt={media.alt}
                    fallbackTitle={info.title}
                    track={track}
                    className="h-full w-full"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0D0E10]/90 via-[#0D0E10]/30 to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                    <p className="font-mono text-xs font-semibold text-[#8C6A36] dark:text-[#D4B483] tabular-nums">
                      {courses.length} Courses · {totalSectionLessons || courses.length * 20} Career-Ready Lessons · In-Lesson Quizzes
                    </p>
                    <p className="mt-1 font-display text-lg font-bold">{info.title} Overview</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ALL SECTION LESSONS EXPOSED DIRECTLY OUTSIDE (Screenshot-Matched Layout) */}
          <section
            id="section-lessons"
            className="scroll-mt-28 bg-[#FAF9F7] py-12 dark:bg-[#0D0E10]"
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col justify-between gap-4 border-b border-[#E4E2DC] pb-6 md:flex-row md:items-end dark:border-white/[0.08]">
                <div>
                  <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                    Board-Aligned CTE &amp; Career-Ready Curriculum
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-[#111214] sm:text-3xl dark:text-white">
                    {TRACK_LABELS[track]} Lessons ({totalSectionLessons})
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                    Select any lesson below to read the full career-ready lesson{track === 'computer-science' ? ' and Code Studio' : ''}, then complete its 20-question quiz right inside the lesson.
                  </p>
                </div>

                {courses.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E4E2DC] bg-white p-1 dark:border-white/[0.08] dark:bg-[#15171B]">
                    <button
                      type="button"
                      onClick={() => setSelectedCourseId('all')}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        selectedCourseId === 'all'
                          ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                          : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      All ({totalSectionLessons})
                    </button>
                    {courses.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCourseId(c.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          selectedCourseId === c.id
                            ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                            : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        {c.title.split(':')[0].split('&')[0].trim()}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {loading ? (
                <div className="mt-8">
                  <LifeVikaSectionLoader label={`Loading ${TRACK_LABELS[track]} career-ready lessons...`} />
                </div>
              ) : error ? (
                <div className="mt-8 rounded-xl border border-rose-300 bg-rose-50 p-8 text-center dark:border-rose-800 dark:bg-rose-950/40">
                  <p className="font-display text-lg font-semibold text-rose-900 dark:text-rose-200">
                    Unable to load {TRACK_LABELS[track]} lessons
                  </p>
                  <p className="mt-1.5 text-sm text-rose-800 dark:text-rose-300">{error}</p>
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
                <div className="mt-7 space-y-8">
                  {/* Course Progress Overview Strip (if enrolled/logged in) */}
                  {(user || dashboard.enrollments.length > 0) && (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {courses
                        .filter((c) => selectedCourseId === 'all' || c.id === selectedCourseId)
                        .map((course) => {
                          const enrollment = dashboard.enrollments.find((e) => e.courseId === course.id);
                          const completedLessonIds = enrollment?.completedLessonIds || [];
                          const completedQuizIds = enrollment?.completedLessonQuizIds || [];
                          const cert = dashboard.certificates.find(
                            (c) => c.courseId === course.id && c.status === 'active',
                          );
                          const masteryPassed = dashboard.quizAttempts.some(
                            (a) => a.quizId === course.quizId && a.passed && !a.invalidated,
                          );
                          return (
                            <div
                              key={course.id}
                              className="rounded-xl border border-[#E4E2DC] bg-white p-4 dark:border-white/[0.08] dark:bg-[#15171B]"
                            >
                              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="font-display text-sm font-bold text-[#111214] dark:text-white">
                                  {course.title}
                                </h3>
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/quizzes/${course.quizId}`)}
                                  className="text-xs font-semibold text-[#8C6A36] hover:underline dark:text-[#D4B483]"
                                >
                                  Mastery Exam →
                                </button>
                              </div>
                              <CourseProgressBanner
                                completedLessons={completedLessonIds.length}
                                completedQuizzes={completedQuizIds.length}
                                totalLessons={course.lessons.length}
                                masteryPassed={masteryPassed}
                                certificateId={cert?.id}
                                enrolled={Boolean(enrollment)}
                              />
                            </div>
                          );
                        })}
                    </div>
                  )}

                  {/* Spotlight: NEW THIS MONTH & RECENTLY UPDATED */}
                  {(newThisMonthLessons.length > 0 || recentlyUpdatedLessons.length > 0) && (
                    <div className="space-y-5 rounded-2xl border border-[#E4E2DC] bg-white p-5 sm:p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                      {newThisMonthLessons.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>New This Month</span>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {newThisMonthLessons.map((item) => (
                              <button
                                key={item.lesson.id}
                                type="button"
                                onClick={() =>
                                  onNavigate(`/courses/${item.course.slug}?lesson=${item.lessonNumber}`)
                                }
                                className="rounded-full border border-[#E4E2DC] bg-[#FAF9F7] px-3.5 py-1.5 text-left text-xs font-medium text-[#111214] transition-colors hover:border-[#8C6A36] hover:bg-white dark:border-white/15/80 dark:bg-[#13223B] dark:text-slate-100 dark:hover:border-[#D4B483] dark:hover:bg-[#182B49]"
                              >
                                {item.lesson.title}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {recentlyUpdatedLessons.length > 0 && (
                        <div className="border-t border-[#E4E2DC] pt-5 dark:border-white/[0.08]">
                          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Recently Updated</span>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {recentlyUpdatedLessons.map((item) => (
                              <button
                                key={item.lesson.id}
                                type="button"
                                onClick={() =>
                                  onNavigate(`/courses/${item.course.slug}?lesson=${item.lessonNumber}`)
                                }
                                className="rounded-full border border-[#E4E2DC] bg-[#FAF9F7] px-3.5 py-1.5 text-left text-xs font-medium text-[#111214] transition-colors hover:border-[#8C6A36] hover:bg-white dark:border-white/15/80 dark:bg-[#13223B] dark:text-slate-100 dark:hover:border-[#D4B483] dark:hover:bg-[#182B49]"
                              >
                                {item.lesson.title}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Top Filter Bar (Search + Completion Status + Smooth Topic Filter Pills with NO scrollbar) */}
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="relative w-44 sm:w-52">
                        <Search
                          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={lessonSearch}
                          onChange={(e) => setLessonSearch(e.target.value)}
                          placeholder="Search lessons..."
                          aria-label={`Search ${TRACK_LABELS[track]} lessons`}
                          className="h-9 w-full rounded-full border border-[#D4D1C9] bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'completed', label: 'Completed' },
                            { id: 'not-started', label: 'Not started' },
                          ] as const
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setStatusFilter(st.id)}
                            className={`h-9 rounded-full border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              statusFilter === st.id
                                ? 'border-[#111214] bg-[#111214] text-white dark:border-sky-400/70 dark:bg-[#112442] dark:text-sky-200'
                                : 'border-[#D4D1C9] bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-[#15171B] dark:text-slate-300 dark:hover:bg-[#142746]'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Horizontal Topic Pills (hidden scrollbar, clean swipe/scroll) */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {availableTopics.map((topic) => (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => setTopicFilter(topic)}
                          className={`h-9 rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            topicFilter === topic
                              ? 'bg-[#111214] text-white dark:bg-sky-300 dark:text-[#0D0E10]'
                              : 'border border-[#E4E2DC] bg-white text-slate-700 hover:border-[#8C6A36] dark:border-white/[0.08] dark:bg-[#13223B] dark:text-slate-200 dark:hover:border-slate-600'
                          }`}
                        >
                          {topic}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3-Column Lesson Cards Grid */}
                  {filteredLessons.length === 0 ? (
                    <div className="rounded-2xl border border-[#E4E2DC] bg-white p-10 text-center dark:border-white/[0.08] dark:bg-[#15171B]">
                      <BookOpen className="mx-auto h-8 w-8 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                      <h3 className="mt-3 font-display text-lg font-bold text-[#111214] dark:text-white">
                        No lessons match these filters
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        Try clearing your search or switching back to All topics.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setLessonSearch('');
                          setStatusFilter('all');
                          setTopicFilter('All');
                          setSelectedCourseId('all');
                        }}
                        className="mt-4 inline-flex h-10 items-center rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                      >
                        Reset Lesson Filters
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {filteredLessons.map((item, listIdx) => {
                        const targetPath = `/courses/${item.course.slug}?lesson=${item.lessonNumber}`;
                        return (
                          <motion.article
                            key={item.lesson.id}
                            initial={{ opacity: 0, y: 10 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.06 }}
                            transition={{
                              duration: 0.24,
                              delay: Math.min(listIdx * 0.015, 0.18),
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            onClick={() => onNavigate(targetPath)}
                            className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-[#E4E2DC] bg-white p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-[#8C6A36] dark:border-white/[0.08] dark:bg-[#15171B] dark:hover:border-[#D4B483]"
                          >
                            <div>
                              {/* Top Pill Row */}
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-700 dark:bg-[#192A45] dark:text-slate-200">
                                  {item.topic}
                                </span>
                                <span className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white">
                                  {item.course.level}
                                </span>
                                {item.releaseStatus === 'new' && (
                                  <span className="rounded-full bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                                    New
                                  </span>
                                )}
                                {item.isLocked && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600/15 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                    <Lock className="h-3 w-3" aria-hidden="true" />
                                    Locked
                                  </span>
                                )}
                              </div>

                              {/* Completed Badge Row */}
                              {item.isCompleted && (
                                <div className="mt-2">
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                    Completed
                                  </span>
                                </div>
                              )}

                              {/* Lesson Title & Summary */}
                              <h3 className="mt-3.5 font-display text-lg font-bold leading-snug text-[#111214] group-hover:text-[#8C6A36] dark:text-white dark:group-hover:text-[#D4B483]">
                                {item.lesson.title}
                              </h3>
                              <p className="mt-2 line-clamp-3 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                                {item.lesson.summary}
                              </p>
                            </div>

                            {/* Bottom Footer Row */}
                            <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#E4E2DC] pt-3.5 dark:border-white/[0.08]">
                              <div className="flex items-center gap-3.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                  {formatDurationLabel(item.lesson.durationMinutes)}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                                  {item.bestScore !== null ? `Best ${item.bestScore}%` : item.course.level}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onNavigate(targetPath);
                                }}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#8C6A36] transition-transform duration-150 group-hover:translate-x-0.5 dark:text-[#D4B483] whitespace-nowrap shrink-0"
                              >
                                {item.isCompleted ? 'Review Lesson' : 'Start Lesson'}
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </motion.article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Pillars & Careers + Track Mastery Exams */}
          <section className="border-t border-[#E4E2DC] py-14 dark:border-white/[0.08]">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <h2 className="font-display text-2xl font-bold text-[#111214] dark:text-white">
                    What You Will Master in {TRACK_LABELS[track]}
                  </h2>
                  <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
                    {info.pillars.map((pillar, idx) => (
                      <motion.div
                        key={pillar.title}
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.15 }}
                        transition={{ duration: 0.28, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                        className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-5 dark:border-white/[0.08] dark:bg-[#15171B]"
                      >
                        <h3 className="font-display text-base font-bold text-[#111214] dark:text-white">
                          0{idx + 1}. {pillar.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                          {pillar.detail}
                        </p>
                      </motion.div>
                    ))}
                  </div>
                </div>

                <aside className="space-y-6 lg:col-span-4">
                  <div className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                    <h3 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                      Career Pathways
                    </h3>
                    <ul className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                      {info.careers.map((career) => (
                        <li key={career} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                          <span>{career}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
                    <h3 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                      {TRACK_LABELS[track]} Mastery Assessments
                    </h3>
                    <div className="mt-4 divide-y divide-[#E4E2DC] dark:divide-white/[0.08]">
                      {quizzes.map((q) => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => onNavigate(`/quizzes/${q.id}`)}
                          className="flex w-full items-center justify-between py-3.5 text-left text-sm transition-colors hover:text-[#8C6A36] dark:hover:text-[#D4B483]"
                        >
                          <div>
                            <p className="font-semibold text-[#111214] dark:text-white">{q.title}</p>
                            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                              20 Randomized Questions · Pass {q.passingScore}%
                            </p>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          </section>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
