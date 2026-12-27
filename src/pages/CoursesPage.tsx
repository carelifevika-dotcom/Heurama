import { ArrowRight, CheckCircle2, ClipboardCheck, Code2, HeartPulse, LineChart, RefreshCw, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { CourseProgressBanner } from '../components/CourseProgressIndicator';
import { LifeVikaSectionLoader } from '../components/LifeVikaLoader';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { EditorialImage, TRACK_MEDIA } from '../lib/courseMedia';
import { TRACK_LABELS, type Course, type ProgramTrack } from '../types';

interface CoursesPageProps {
  onNavigate: (path: string) => void;
}

const SECTION_ORDER: Array<{
  track: ProgramTrack;
  icon: typeof HeartPulse;
  standards: string;
  tagline: string;
}> = [
  {
    track: 'healthcare',
    icon: HeartPulse,
    standards: 'NCHSE · NGSS HS-LS1 · CCSS Technical Literacy',
    tagline: 'Clinical fundamentals, human anatomy, medical terminology, and allied health readiness.',
  },
  {
    track: 'business',
    icon: LineChart,
    standards: 'NBEA · Jump$tart Financial Literacy · CCSS Modeling',
    tagline: 'Entrepreneurship, marketing strategy, unit economics, financial literacy, and leadership.',
  },
  {
    track: 'computer-science',
    icon: Code2,
    standards: 'CSTA K–12 (3A/3B) · ISTE · W3C WCAG 2.2',
    tagline: 'Python, JavaScript, HTML & CSS with interactive Code Studio & saved code versions.',
  },
];

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function CoursesPage({ onNavigate }: CoursesPageProps) {
  const { user, dashboard } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [trackFilter, setTrackFilter] = useState<'all' | ProgramTrack>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (trackFilter !== 'all') params.set('track', trackFilter);
    if (query.trim()) params.set('q', query.trim());

    apiFetch<{ courses: Course[] }>(`/api/courses?${params.toString()}`)
      .then((res) => {
        if (active) setCourses(Array.isArray(res.courses) ? res.courses : []);
      })
      .catch((err) => {
        if (active) {
          setCourses([]);
          setError(err instanceof Error ? err.message : 'Unable to load courses right now.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [trackFilter, query, reloadKey]);

  const sectionsToRender = SECTION_ORDER.filter(
    (sec) => trackFilter === 'all' || sec.track === trackFilter,
  );

  return (
    <div className="min-h-[70vh] bg-[#FAF9F7] py-14 sm:py-16 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 border-b border-[#E4E2DC] pb-8 md:flex-row md:items-end dark:border-white/[0.08]">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C6A36] dark:text-[#D4B483]">
              Heurama · Curriculum
            </p>
            <h1 className="mt-2 font-display text-3xl font-medium tracking-[-0.03em] text-[#111214] sm:text-4xl dark:text-[#F4F3EF] text-balance">
              All sections, courses &amp; career-ready lessons
            </h1>
            <p className="mt-2.5 max-w-2xl text-sm text-[#52525B] dark:text-[#A1A1AA]">
              Healthcare, Business, and Computer Science remain cleanly separated below. Every course displays its full list of 20 career-ready lessons so you can jump straight into any lesson or quiz.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search courses or lessons..."
              aria-label="Search courses"
              className="h-11 w-full rounded-full border border-[#D4D1C9] bg-white pl-10 pr-4 text-sm text-[#111214] placeholder:text-[#71717A] focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#15171B] dark:text-[#F4F3EF] dark:focus:border-[#D4B483]"
            />
          </div>
        </div>

        {/* Segmented Track Filter */}
        <div className="mt-7 flex w-fit flex-wrap items-center gap-1.5 rounded-full border border-[#E4E2DC] bg-white p-1 dark:border-white/[0.08] dark:bg-[#15171B]">
          {(['all', 'healthcare', 'business', 'computer-science'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTrackFilter(t)}
              className={`rounded-full px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                trackFilter === t
                  ? 'bg-[#111214] text-[#FAF9F7] dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                  : 'text-[#52525B] hover:text-[#111214] dark:text-[#A1A1AA] dark:hover:text-[#F4F3EF]'
              }`}
            >
              {t === 'all' ? 'All Sections' : TRACK_LABELS[t]}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="mt-10">
            <LifeVikaSectionLoader label="Loading Heurama courses & 120 career-ready lessons..." />
          </div>
        ) : error ? (
          <div className="mt-10 rounded-2xl border border-rose-300/70 bg-rose-50/80 p-8 text-center dark:border-rose-900/50 dark:bg-rose-950/30">
            <p className="font-display text-lg font-medium text-rose-900 dark:text-rose-200">
              Unable to load courses
            </p>
            <p className="mt-1.5 text-sm text-rose-800 dark:text-rose-300">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[#111214] px-5 text-xs font-medium text-[#FAF9F7] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try Again
            </button>
          </div>
        ) : courses.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-[#E4E2DC] bg-white p-10 text-center dark:border-white/[0.08] dark:bg-[#15171B]">
            <p className="font-display text-lg font-medium text-[#111214] dark:text-[#F4F3EF]">
              No courses matched your filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setTrackFilter('all');
                setQuery('');
              }}
              className="mt-4 inline-flex h-10 items-center rounded-full bg-[#111214] px-5 text-xs font-medium text-[#FAF9F7] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <motion.div
            key={trackFilter}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="mt-10 space-y-14"
          >
            {sectionsToRender.map((sec) => {
              const secCourses = courses.filter((c) => c.track === sec.track);
              if (secCourses.length === 0) return null;
              const SectionIcon = sec.icon;
              return (
                <section
                  key={sec.track}
                  aria-labelledby={`section-heading-${sec.track}`}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E2DC] pb-4 dark:border-white/[0.08]">
                    <div>
                      <div className="flex items-center gap-2.5 text-[#111214] dark:text-[#F4F3EF]">
                        <SectionIcon className="h-5 w-5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                        <h2 id={`section-heading-${sec.track}`} className="font-display text-2xl font-medium tracking-[-0.02em]">
                          {TRACK_LABELS[sec.track]} Section
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                        {sec.tagline}{' '}
                        <span className="font-mono text-[#8C6A36] dark:text-[#D4B483]">
                          · {sec.standards}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/programs/${sec.track}`)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#D4D1C9] bg-white px-4 text-xs font-medium text-[#111214] transition-colors hover:border-[#8C6A36] dark:border-white/15 dark:bg-[#15171B] dark:text-[#F4F3EF] dark:hover:border-[#D4B483] dark:hover:text-[#D4B483] whitespace-nowrap shrink-0"
                    >
                      Open {TRACK_LABELS[sec.track]}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-7 lg:grid-cols-2">
                    {secCourses.map((course, courseIdx) => {
                      const enrollment = dashboard.enrollments.find((e) => e.courseId === course.id);
                      const completedCount = enrollment?.completedLessonIds.length || 0;
                      const completedLessonIds = enrollment?.completedLessonIds || [];
                      const quizDoneCount = enrollment?.completedLessonQuizIds?.length || 0;
                      const cert = dashboard.certificates.find(
                        (c) => c.courseId === course.id && c.status === 'active',
                      );
                      const masteryPassed = dashboard.quizAttempts.some(
                        (a) => a.quizId === course.quizId && a.passed && !a.invalidated,
                      );
                      const media = TRACK_MEDIA[course.track];

                      return (
                        <motion.article
                          key={course.id}
                          initial={{ opacity: 0, y: 12 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, amount: 0.1 }}
                          transition={{ duration: 0.35, delay: courseIdx * 0.06, ease: EASE_OUT }}
                          className="group flex flex-col overflow-hidden rounded-2xl border border-[#E4E2DC] bg-white transition-all duration-300 hover:-translate-y-0.5 hover:border-[#8C6A36]/60 dark:border-white/[0.08] dark:bg-[#15171B] dark:hover:border-[#D4B483]/50"
                        >
                          <div className="relative h-48 w-full overflow-hidden border-b border-[#E4E2DC] dark:border-white/[0.08]">
                            <EditorialImage
                              src={media.src}
                              alt={media.alt}
                              fallbackTitle={course.title}
                              track={course.track}
                              className="h-full w-full"
                              imgClassName="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                            />
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 bg-gradient-to-t from-[#0D0E10]/92 via-[#0D0E10]/30 to-transparent"
                            />
                            <div className="absolute inset-x-0 bottom-0 p-6 text-[#F4F3EF]">
                              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#D4B483] tabular-nums">
                                {TRACK_LABELS[course.track]} · {course.level} · {course.lessons.length} Lessons · ~
                                {course.estimatedHours} hrs
                              </p>
                              <h3 className="mt-1.5 font-display text-xl font-medium tracking-[-0.015em]">{course.title}</h3>
                            </div>
                          </div>

                          <div className="flex flex-1 flex-col p-6">
                            <p className="text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                              {course.description}
                            </p>
                            {course.standardsAlignment && (
                              <p className="mt-2.5 font-mono text-[11px] text-[#8C6A36] dark:text-[#D4B483]">
                                {course.standardsAlignment.gradeBand} · {course.standardsAlignment.frameworks.slice(0, 2).join(' · ')}
                              </p>
                            )}

                            {(user || enrollment) && (
                              <div className="mt-4">
                                <CourseProgressBanner
                                  completedLessons={completedCount}
                                  completedQuizzes={quizDoneCount}
                                  totalLessons={course.lessons.length}
                                  masteryPassed={masteryPassed}
                                  certificateId={cert?.id}
                                  enrolled={Boolean(enrollment)}
                                />
                              </div>
                            )}

                            {/* All 20 Lessons Directly Exposed Inside Course Card */}
                            <div className="mt-5 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-3.5 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                              <div className="mb-2 flex items-center justify-between px-1">
                                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#8C6A36] dark:text-[#D4B483]">
                                  All {course.lessons.length} Lessons
                                </p>
                                <span className="font-mono text-[10px] text-[#71717A]">
                                  Scroll list ↓
                                </span>
                              </div>
                              <div className="max-h-64 divide-y divide-[#E4E2DC] overflow-y-auto pr-1 dark:divide-white/[0.06]">
                                {course.lessons.map((lesson, idx) => {
                                  const num = idx + 1;
                                  const numStr = num < 10 ? `0${num}` : String(num);
                                  const done = completedLessonIds.includes(lesson.id);
                                  return (
                                    <div
                                      key={lesson.id}
                                      className="flex items-center justify-between gap-2 py-2 px-1"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => onNavigate(`/courses/${course.slug}?lesson=${num}`)}
                                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-xs font-medium text-[#111214] transition-colors hover:text-[#8C6A36] dark:text-[#D4D4D8] dark:hover:text-[#D4B483]"
                                      >
                                        <span className="shrink-0 font-mono text-[11px] text-[#71717A] tabular-nums">
                                          {done ? (
                                            <CheckCircle2
                                              className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                                              aria-label="Completed"
                                            />
                                          ) : (
                                            numStr
                                          )}
                                        </span>
                                        <span className="truncate">{lesson.title}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onNavigate(`/courses/${course.slug}?lesson=${num}#lesson-quiz`)}
                                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D4D1C9] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#111214] transition-colors hover:border-[#8C6A36] dark:border-white/15 dark:bg-[#15171B] dark:text-[#D4D4D8] dark:hover:border-[#D4B483] dark:hover:text-[#D4B483]"
                                      >
                                        <ClipboardCheck className="h-3 w-3 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                                        Quiz
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="mt-5 flex items-center justify-between border-t border-[#E4E2DC] pt-4 dark:border-white/[0.08]">
                              <span className="font-mono text-xs text-[#71717A] tabular-nums">
                                ~{course.estimatedHours} hrs · {course.lessons.length} × 20-Q Quizzes
                              </span>
                              <button
                                type="button"
                                onClick={() => onNavigate(`/courses/${course.slug}?lesson=1`)}
                                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111214] transition-colors hover:text-[#8C6A36] dark:text-[#F4F3EF] dark:hover:text-[#D4B483]"
                              >
                                {enrollment ? 'Continue Course' : 'Open Course'}
                                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </motion.div>
        )}
      </div>
    </div>
  );
}
