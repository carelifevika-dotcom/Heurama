import { ArrowRight, Award, BookOpen, CheckCircle2, Code2, HeartPulse, LineChart, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { motion, useScroll, useTransform } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { CourseProgressBanner } from '../components/CourseProgressIndicator';
import { LifeVikaSectionLoader } from '../components/LifeVikaLoader';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { EditorialImage, HERO_CAMPUS_MEDIA, TRACK_MEDIA } from '../lib/courseMedia';
import { TRACK_LABELS, type Announcement, type Course, type ProgramTrack } from '../types';

interface HomePageProps {
  accountDeleted?: boolean;
  onNavigate: (path: string) => void;
}

const CATEGORIES: Array<{
  track: ProgramTrack;
  code: string;
  title: string;
  path: string;
  icon: typeof HeartPulse;
  meta: string;
  standards: string;
  highlights: string[];
  summary: string;
}> = [
  {
    track: 'healthcare',
    code: '01 · HEALTHCARE',
    title: 'Healthcare',
    path: '/programs/healthcare',
    icon: HeartPulse,
    meta: '40 Career-Ready Lessons · 2 Courses',
    standards: 'NCHSE & NGSS HS-LS1 Aligned',
    highlights: ['Patient-Centered Care & SBAR', 'Vital Signs & Physiological Baselines', 'Anatomy & Medical Terminology'],
    summary:
      'Build real clinical fluency across patient-centered workflows, anatomical systems, medical terminology, and vital sign baselines.',
  },
  {
    track: 'business',
    code: '02 · BUSINESS',
    title: 'Business',
    path: '/programs/business',
    icon: LineChart,
    meta: '40 Career-Ready Lessons · 2 Courses',
    standards: 'NBEA & Jump$tart Finance Aligned',
    highlights: ['Customer Discovery & TAM/SAM/SOM', 'GAAP Statements & Cash Flow', 'Unit Economics & Leadership'],
    summary:
      'Master venture discovery, ethical marketing, unit economics, GAAP financial mechanics, and principled leadership.',
  },
  {
    track: 'computer-science',
    code: '03 · COMPUTER SCIENCE',
    title: 'Computer Science',
    path: '/programs/computer-science',
    icon: Code2,
    meta: '40 Career-Ready Lessons · 2 Courses',
    standards: 'CSTA K–12 (3A/3B) & ISTE Aligned',
    highlights: ['Algorithms, Binary & Python Lab', 'Interactive Code Studio & Versions', 'Admin-Graded Coding Exam'],
    summary:
      'Write working Python, JavaScript, HTML, and CSS inside guided labs culminating in an Administrator-graded Coding Exam.',
  },
];

const BOARD_STANDARDS = [
  {
    index: '01',
    code: 'NCHSE · NGSS HS-LS1',
    track: 'Healthcare Alignment',
    detail:
      'Mapped to National Health Science Standards and Next Generation Science Standards for cellular homeostasis, organ systems, bioethics, and clinical safety.',
  },
  {
    index: '02',
    code: 'NBEA · JUMP$TART',
    track: 'Business & Finance Alignment',
    detail:
      'Aligned with National Business Education and State Financial Literacy frameworks covering compounding, GAAP statements, break-even math, and venture ethics.',
  },
  {
    index: '03',
    code: 'CSTA 3A/3B · WCAG 2.2',
    track: 'Computer Science Alignment',
    detail:
      'Structured around CSTA K–12 Computer Science Standards for algorithmic decomposition, data structures, cybersecurity hygiene, and accessible web engineering.',
  },
  {
    index: '04',
    code: 'CCSS · CTE PATHWAYS',
    track: 'Core Academic Rigor',
    detail:
      'Every 20-question assessment integrates Common Core technical reading and quantitative reasoning grounded in primary NIH, AHA, SBA, SEC, NIST, and MDN sources.',
  },
];

const MEMBER_BENEFITS = [
  {
    index: '01',
    title: 'One-Time Free Membership',
    body: 'Register once to explore all 6 independent courses across Healthcare, Business, and Computer Science—with no tuition fees or per-track paywalls.',
  },
  {
    index: '02',
    title: 'One Certificate for Every Lesson',
    body: 'Every single lesson awards its own separate Verified PDF certificate when you pass that lesson’s quiz—you do not need to finish all 20 lessons first.',
  },
  {
    index: '03',
    title: 'Self-Paced 45–60 Min Lessons',
    body: 'Structured readings reference public framework topics (NCHSE, NGSS, NBEA, CSTA, and CCSS) for educational clarity while remaining an independent, non-accredited resource.',
  },
  {
    index: '04',
    title: 'Interactive Practice & Coding Labs',
    body: 'Reinforce each lesson with flashcards, audio pronunciation, practice quizzes, and in-browser HTML, CSS, JavaScript, and Python exercises.',
  },
];

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function HomePage({ accountDeleted = false, onNavigate }: HomePageProps) {
  const { user, dashboard, dismissedLocalAnnouncementIds, dismissAnnouncement } = useAuth();
  const [featuredCourses, setFeaturedCourses] = useState<Course[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showDeletedBanner, setShowDeletedBanner] = useState(accountDeleted);

  const heroFrameRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroFrameRef,
    offset: ['start end', 'end start'],
  });
  const heroImageY = useTransform(scrollYProgress, [0, 1], ['-4%', '6%']);
  const heroImageScale = useTransform(scrollYProgress, [0, 1], [1.06, 1.0]);

  useEffect(() => {
    setShowDeletedBanner(accountDeleted);
  }, [accountDeleted]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setCatalogError(null);
    Promise.all([
      apiFetch<{ courses: Course[] }>('/api/courses'),
      apiFetch<{ announcements: Announcement[] }>('/api/announcements'),
    ])
      .then(([courseRes, annRes]) => {
        if (!active) return;
        setFeaturedCourses(Array.isArray(courseRes.courses) ? courseRes.courses.slice(0, 3) : []);
        setAnnouncements(Array.isArray(annRes.announcements) ? annRes.announcements : []);
      })
      .catch((err) => {
        if (!active) return;
        setCatalogError(err instanceof Error ? err.message : 'Unable to load courses right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const dismissedSet = new Set([
    ...dismissedLocalAnnouncementIds,
    ...(user?.dismissedAnnouncementIds || []),
  ]);
  const visibleAnnouncements = announcements.filter((a) => !dismissedSet.has(a.id)).slice(0, 3);

  return (
    <div className="bg-[#FAF9F7] dark:bg-[#0D0E10]">
      {showDeletedBanner && (
        <div className="border-b border-emerald-200/80 bg-emerald-50/90 dark:border-emerald-900/50 dark:bg-emerald-950/30">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span>
                Your Heurama account has been deactivated and you have been signed out. Your saved quiz history, progress, and certificates remain archived if you reactivate later using the same email.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowDeletedBanner(false);
                onNavigate('/');
              }}
              aria-label="Dismiss account deletion confirmation"
              className="rounded p-1 text-emerald-800 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Architectural Editorial Hero */}
      <section className="relative overflow-hidden border-b border-[#E4E2DC] bg-[#FAF9F7] dark:border-white/[0.08] dark:bg-[#0D0E10]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 right-1/4 h-[34rem] w-[34rem] rounded-full bg-[#D4B483]/[0.07] blur-3xl dark:bg-[#D4B483]/[0.06]"
        />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:py-28 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
            className="flex flex-col justify-center lg:col-span-6"
          >
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.45, delay: 0.06, ease: EASE_OUT }}
              className="flex items-center gap-3"
            >
              <span className="h-px w-10 bg-[#8C6A36] dark:bg-[#D4B483]" aria-hidden="true" />
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.26em] text-[#8C6A36] dark:text-[#D4B483]">
                Knowledge Beyond Boundaries
              </p>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12, ease: EASE_OUT }}
              className="mt-6 max-w-xl font-display text-[clamp(2.6rem,4.7vw,4.15rem)] font-medium leading-[1.02] tracking-[-0.032em] text-[#111214] text-balance dark:text-[#F4F3EF]"
            >
              Independent mastery, crafted one lesson at a time.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.2, ease: EASE_OUT }}
              className="mt-6 max-w-lg text-[15px] leading-[1.72] text-[#52525B] sm:text-base dark:text-[#A1A1AA]"
            >
              Explore Healthcare, Business, and Computer Science through self-paced lessons, practice quizzes, flashcards, and coding labs. Each completed lesson earns its own Verified certificate—no need to finish all 20 first.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.28, ease: EASE_OUT }}
              className="mt-9 flex flex-wrap items-center gap-3.5"
            >
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard')}
                    className="group inline-flex h-12 items-center gap-2.5 rounded-full bg-[#111214] px-7 text-[13px] font-medium tracking-[0.02em] text-[#FAF9F7] transition-all duration-200 hover:bg-[#27272A] active:scale-[0.98] dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483] whitespace-nowrap shrink-0"
                  >
                    Open Dashboard
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/courses')}
                    className="inline-flex h-12 items-center gap-2 rounded-full border border-[#D4D1C9] bg-transparent px-7 text-[13px] font-medium tracking-[0.02em] text-[#111214] transition-all duration-200 hover:border-[#111214] active:scale-[0.98] dark:border-white/15 dark:text-[#F4F3EF] dark:hover:border-[#D4B483] dark:hover:text-[#D4B483] whitespace-nowrap shrink-0"
                  >
                    Explore Courses
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard?mode=login')}
                    className="group inline-flex h-12 items-center gap-2.5 rounded-full bg-[#111214] px-7 text-[13px] font-medium tracking-[0.02em] text-[#FAF9F7] transition-all duration-200 hover:bg-[#27272A] active:scale-[0.98] dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483] whitespace-nowrap shrink-0"
                  >
                    Sign In
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard?mode=register')}
                    className="inline-flex h-12 items-center gap-2 rounded-full border border-[#8C6A36]/50 bg-transparent px-7 text-[13px] font-medium tracking-[0.02em] text-[#111214] transition-all duration-200 hover:border-[#8C6A36] hover:bg-[#8C6A36]/[0.06] active:scale-[0.98] dark:border-[#D4B483]/50 dark:text-[#D4B483] dark:hover:border-[#D4B483] dark:hover:bg-[#D4B483]/[0.08] whitespace-nowrap shrink-0"
                  >
                    Join for Free
                  </button>
                </>
              )}
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.36 }}
              className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#E4E2DC] pt-5 text-xs dark:border-white/[0.08]"
            >
              <button
                type="button"
                onClick={() => onNavigate('/courses')}
                className="group inline-flex items-center gap-1.5 font-medium text-[#111214] transition-colors hover:text-[#8C6A36] dark:text-[#F4F3EF] dark:hover:text-[#D4B483]"
              >
                <span>Browse all 6 courses · 120 cited lessons</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
              <span className="font-mono text-[11px] tracking-[0.08em] text-[#71717A] dark:text-[#71717A]">
                NCHSE · NGSS · NBEA · CSTA · CCSS
              </span>
            </motion.div>
          </motion.div>

          <motion.div
            ref={heroFrameRef}
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, ease: EASE_OUT }}
            className="flex items-stretch lg:col-span-6"
          >
            <div className="relative flex min-h-[26rem] w-full flex-col justify-end overflow-hidden rounded-2xl border border-[#E4E2DC] bg-[#15171B] dark:border-white/[0.1]">
              <motion.div
                style={{ y: heroImageY, scale: heroImageScale }}
                className="absolute inset-0 h-full w-full will-change-transform"
              >
                <EditorialImage
                  src={HERO_CAMPUS_MEDIA.src}
                  alt={HERO_CAMPUS_MEDIA.alt}
                  fallbackTitle="Heurama · Precision Academy"
                  className="h-full w-full"
                />
              </motion.div>
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0D0E10]/95 via-[#0D0E10]/45 to-[#0D0E10]/10"
              />
              <div className="relative z-10 p-6 sm:p-9 text-[#F4F3EF]">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#D4B483]">
                  Three Disciplines · 120 Individual Certificates
                </p>
                <p className="mt-2 font-display text-xl font-medium leading-snug tracking-[-0.02em] sm:text-2xl text-balance">
                  Study any lesson. Pass its quiz. Earn that lesson&rsquo;s own Verified certificate.
                </p>
                <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.track}
                      type="button"
                      onClick={() => onNavigate(cat.path)}
                      className="group inline-flex h-10 items-center justify-between rounded-lg border border-white/15 bg-[#0D0E10]/65 px-3.5 text-xs font-medium text-[#F4F3EF] backdrop-blur-md transition-all duration-200 hover:border-[#D4B483]/70 hover:bg-[#0D0E10]/90 whitespace-nowrap"
                    >
                      <span>{cat.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#D4B483] transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Hairline Institutional Metrics Row */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.4, ease: EASE_OUT }}
          className="border-t border-[#E4E2DC] bg-[#F2F1EE]/70 dark:border-white/[0.08] dark:bg-[#111215]"
        >
          <div className="mx-auto grid max-w-7xl grid-cols-2 divide-y divide-[#E4E2DC] px-4 sm:grid-cols-4 sm:divide-x sm:divide-y-0 sm:px-6 lg:px-8 dark:divide-white/[0.08]">
            <div className="py-6 pr-4 sm:pr-8">
              <p className="font-display text-3xl font-medium tracking-[-0.03em] text-[#111214] tabular-nums dark:text-[#F4F3EF]">120</p>
              <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                Self-Paced Independent Lessons
              </p>
            </div>
            <div className="py-6 pl-4 sm:px-8">
              <p className="font-display text-3xl font-medium tracking-[-0.03em] text-[#111214] tabular-nums dark:text-[#F4F3EF]">120</p>
              <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                Separate Lesson Certificates
              </p>
            </div>
            <div className="py-6 pr-4 sm:px-8">
              <p className="font-display text-3xl font-medium tracking-[-0.03em] text-[#111214] tabular-nums dark:text-[#F4F3EF]">1 : 1</p>
              <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                1 Lesson = 1 Verified Certificate
              </p>
            </div>
            <div className="py-6 pl-4 sm:pl-8">
              <p className="font-display text-3xl font-medium tracking-[-0.03em] text-[#8C6A36] tabular-nums dark:text-[#D4B483]">Free</p>
              <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                One Account Across All 3 Tracks
              </p>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Three Separate Career-Ready Sections */}
      <section className="bg-[#F2F1EE]/50 py-20 sm:py-24 dark:bg-[#0D0E10]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 border-b border-[#E4E2DC] pb-8 sm:flex-row sm:items-end dark:border-white/[0.08]">
            <div>
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C6A36] dark:text-[#D4B483]">
                Curriculum Architecture
              </p>
              <h2 className="mt-2 font-display text-3xl font-medium tracking-[-0.025em] text-[#111214] sm:text-4xl dark:text-[#F4F3EF] text-balance">
                Three distinct pathways to readiness
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#52525B] sm:text-[15px] dark:text-[#A1A1AA]">
                Open any section below to inspect all 40 lessons upfront and move cleanly between Healthcare, Business, and Computer Science.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.track}
                  type="button"
                  onClick={() => onNavigate(cat.path)}
                  className="rounded-full border border-[#D4D1C9] bg-white px-4 py-2 text-xs font-medium text-[#111214] transition-colors hover:border-[#8C6A36] dark:border-white/15 dark:bg-[#15171B] dark:text-[#F4F3EF] dark:hover:border-[#D4B483] dark:hover:text-[#D4B483] whitespace-nowrap shrink-0"
                >
                  {cat.title}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-7 lg:grid-cols-3">
            {CATEGORIES.map((cat, idx) => {
              const Icon = cat.icon;
              const media = TRACK_MEDIA[cat.track];
              return (
                <motion.article
                  key={cat.track}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.45, delay: idx * 0.08, ease: EASE_OUT }}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#E4E2DC] bg-white transition-all duration-300 hover:-translate-y-1 hover:border-[#8C6A36]/60 dark:border-white/[0.08] dark:bg-[#15171B] dark:hover:border-[#D4B483]/50"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#E4E2DC] dark:border-white/[0.08]">
                    <EditorialImage
                      src={media.src}
                      alt={media.alt}
                      fallbackTitle={cat.title}
                      track={cat.track}
                      className="h-full w-full"
                      imgClassName="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#0D0E10]/90 via-[#0D0E10]/20 to-transparent"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-6 text-[#F4F3EF]">
                      <div>
                        <p className="font-mono text-[10px] font-medium tracking-[0.2em] text-[#D4B483]">
                          {cat.code}
                        </p>
                        <h3 className="mt-1 font-display text-2xl font-medium tracking-[-0.02em]">{cat.title}</h3>
                      </div>
                      <Icon className="h-5 w-5 text-[#D4B483]" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#52525B] dark:text-[#A1A1AA]">{cat.meta}</span>
                      <span className="font-mono text-[11px] font-medium text-[#8C6A36] dark:text-[#D4B483]">
                        {cat.standards}
                      </span>
                    </div>
                    <p className="mt-3.5 flex-1 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                      {cat.summary}
                    </p>
                    <ul className="mt-5 space-y-2 border-t border-[#E4E2DC] pt-4 text-xs text-[#27272A] dark:border-white/[0.08] dark:text-[#D4D4D8]">
                      {cat.highlights.map((item) => (
                        <li key={item} className="flex items-center gap-2.5">
                          <span className="h-1 w-1 shrink-0 rounded-full bg-[#8C6A36] dark:bg-[#D4B483]" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-6 pt-1">
                      <button
                        type="button"
                        onClick={() => onNavigate(cat.path)}
                        className="inline-flex items-center gap-2 text-sm font-medium text-[#111214] transition-colors hover:text-[#8C6A36] dark:text-[#F4F3EF] dark:hover:text-[#D4B483]"
                      >
                        Explore {cat.title}
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Board of Education & National Standards Alignment */}
      <section className="border-t border-[#E4E2DC] bg-[#FAF9F7] py-20 dark:border-white/[0.08] dark:bg-[#111215]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 border-b border-[#E4E2DC] pb-10 lg:grid-cols-12 lg:items-end dark:border-white/[0.08]">
            <div className="lg:col-span-7">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C6A36] dark:text-[#D4B483]">
                  Educational Reference Topics
                </p>
              </div>
              <h2 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-[#111214] sm:text-4xl dark:text-[#F4F3EF] text-balance">
                Referenced to public learning frameworks
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-[#52525B] lg:col-span-5 dark:text-[#A1A1AA]">
              Lessons organize foundational topics inspired by publicly available educational frameworks. Heurama is an independent platform—not affiliated with, endorsed by, or accredited by any Board of Education, school, university, or licensing body, and provided &ldquo;as is&rdquo; with no warranties or liability.
            </p>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#E4E2DC] border-b border-[#E4E2DC] md:grid-cols-2 md:divide-x md:divide-y-0 lg:grid-cols-4 dark:divide-white/[0.08] dark:border-white/[0.08]">
            {BOARD_STANDARDS.map((item, idx) => (
              <motion.div
                key={item.index}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.35, delay: idx * 0.06, ease: EASE_OUT }}
                className="py-8 md:px-7 first:md:pl-0 last:md:pr-0"
              >
                <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#8C6A36] dark:text-[#D4B483]">
                  {item.index} · {item.code}
                </span>
                <h3 className="mt-3 font-display text-base font-medium text-[#111214] dark:text-[#F4F3EF]">
                  {item.track}
                </h3>
                <p className="mt-2.5 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">{item.detail}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Courses */}
      <section className="border-t border-[#E4E2DC] bg-[#F2F1EE]/50 py-20 sm:py-24 dark:border-white/[0.08] dark:bg-[#0D0E10]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C6A36] dark:text-[#D4B483]">
                Course Catalog
              </p>
              <h2 className="mt-2 font-display text-3xl font-medium tracking-[-0.025em] text-[#111214] sm:text-4xl dark:text-[#F4F3EF] text-balance">
                Featured curriculum catalog
              </h2>
              <p className="mt-2.5 max-w-2xl text-sm text-[#52525B] sm:text-[15px] dark:text-[#A1A1AA]">
                Every course contains 20 independent lessons—each lesson awards its own separate Verified PDF certificate when completed, with no requirement to finish all 20 first.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/courses')}
              className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#111214] transition-colors hover:text-[#8C6A36] dark:text-[#F4F3EF] dark:hover:text-[#D4B483] whitespace-nowrap shrink-0"
            >
              View all 6 courses
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <div className="mt-10">
              <LifeVikaSectionLoader label="Loading featured Heurama courses..." />
            </div>
          ) : catalogError ? (
            <div className="mt-10 rounded-2xl border border-rose-300/70 bg-rose-50/70 p-8 text-center dark:border-rose-900/50 dark:bg-rose-950/20">
              <p className="font-display text-base font-medium text-rose-900 dark:text-rose-200">
                {catalogError}
              </p>
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-[#111214] px-5 text-xs font-medium text-[#FAF9F7] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Try Again
              </button>
            </div>
          ) : (
            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {featuredCourses.map((course, idx) => {
                const enrollment = dashboard.enrollments.find((e) => e.courseId === course.id);
                const cert = dashboard.certificates.find(
                  (c) => c.courseId === course.id && c.status === 'active',
                );
                const masteryPassed = dashboard.quizAttempts.some(
                  (a) => a.quizId === course.quizId && a.passed && !a.invalidated,
                );
                return (
                  <motion.article
                    key={course.id}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.35, delay: idx * 0.07, ease: EASE_OUT }}
                    className="group flex flex-col justify-between rounded-2xl border border-[#E4E2DC] bg-white p-7 transition-all duration-300 hover:-translate-y-1 hover:border-[#8C6A36]/60 dark:border-white/[0.08] dark:bg-[#15171B] dark:hover:border-[#D4B483]/50"
                  >
                    <div>
                      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#8C6A36] tabular-nums dark:text-[#D4B483]">
                        {TRACK_LABELS[course.track]} · {course.level} · {course.lessons.length} Lessons
                      </p>
                      <h3 className="mt-3 font-display text-xl font-medium tracking-[-0.015em] text-[#111214] dark:text-[#F4F3EF]">
                        {course.title}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                        {course.description}
                      </p>
                      {course.standardsAlignment && (
                        <p className="mt-4 font-mono text-[11px] text-[#71717A] dark:text-[#71717A]">
                          {course.standardsAlignment.frameworks.slice(0, 2).join(' · ')}
                        </p>
                      )}
                      {(user || enrollment) && (
                        <div className="mt-5">
                          <CourseProgressBanner
                            compact
                            completedLessons={enrollment?.completedLessonIds.length || 0}
                            completedQuizzes={enrollment?.completedLessonQuizIds?.length || 0}
                            totalLessons={course.lessons.length}
                            masteryPassed={masteryPassed}
                            certificateId={cert?.id}
                            enrolled={Boolean(enrollment)}
                          />
                        </div>
                      )}
                    </div>
                    <div className="mt-7 flex items-center justify-between border-t border-[#E4E2DC] pt-4 dark:border-white/[0.08]">
                      <span className="font-mono text-xs text-[#71717A] tabular-nums dark:text-[#71717A]">
                        ~{course.estimatedHours} hrs
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/courses/${course.slug}`)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111214] transition-colors hover:text-[#8C6A36] dark:text-[#F4F3EF] dark:hover:text-[#D4B483]"
                      >
                        {enrollment ? 'Continue Course' : 'Open Course'}
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Why Schools and Learners Choose Heurama */}
      <section className="border-t border-[#E4E2DC] bg-[#FAF9F7] py-20 sm:py-24 dark:border-white/[0.08] dark:bg-[#111215]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-14 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C6A36] dark:text-[#D4B483]">
                Platform Integrity
              </p>
              <h2 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-[#111214] sm:text-4xl dark:text-[#F4F3EF] text-balance">
                Why schools and learners choose Heurama
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#52525B] sm:text-[15px] dark:text-[#A1A1AA]">
                Built for independent learners and curious minds, Heurama turns reading into active practice—offering one-lesson-at-a-time Verified certificates, flashcards, and coding labs at no cost. All materials are provided &ldquo;as is&rdquo; for educational purposes only, and Heurama assumes no responsibility for external outcomes or reliance.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                {user ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard')}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#111214] px-6 text-xs font-medium tracking-[0.02em] text-[#FAF9F7] transition-colors hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483] whitespace-nowrap shrink-0"
                  >
                    Go to Dashboard
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('/dashboard?mode=register')}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#111214] px-6 text-xs font-medium tracking-[0.02em] text-[#FAF9F7] transition-colors hover:bg-[#27272A] dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483] whitespace-nowrap shrink-0"
                  >
                    Join for Free
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('/certificates')}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-[#D4D1C9] bg-transparent px-6 text-xs font-medium text-[#111214] transition-colors hover:border-[#111214] dark:border-white/15 dark:text-[#F4F3EF] dark:hover:border-[#D4B483] dark:hover:text-[#D4B483] whitespace-nowrap shrink-0"
                >
                  <Award className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                  Certificates
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#E4E2DC] rounded-2xl border border-[#E4E2DC] bg-white lg:col-span-7 dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#15171B]">
              {MEMBER_BENEFITS.map((benefit, idx) => (
                <motion.div
                  key={benefit.index}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.35, delay: idx * 0.05, ease: EASE_OUT }}
                  className="grid grid-cols-1 gap-3 p-7 sm:grid-cols-12 sm:gap-6"
                >
                  <div className="sm:col-span-5">
                    <span className="font-mono text-[11px] font-medium tracking-[0.16em] text-[#8C6A36] dark:text-[#D4B483]">
                      {benefit.index}
                    </span>
                    <h3 className="mt-1.5 font-display text-base font-medium text-[#111214] dark:text-[#F4F3EF]">
                      {benefit.title}
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-[#52525B] sm:col-span-7 dark:text-[#A1A1AA]">
                    {benefit.body}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Announcements */}
      {visibleAnnouncements.length > 0 && (
        <section className="border-t border-[#E4E2DC] bg-[#F2F1EE]/50 py-16 dark:border-white/[0.08] dark:bg-[#0D0E10]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-[#111214] dark:text-[#F4F3EF]">
                Heurama Updates &amp; Announcements
              </h2>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
              {visibleAnnouncements.map((ann, idx) => (
                <motion.div
                  key={ann.id}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.3, delay: idx * 0.06, ease: EASE_OUT }}
                  className="relative rounded-2xl border border-[#E4E2DC] bg-white p-6 transition-colors hover:border-[#8C6A36]/60 dark:border-white/[0.08] dark:bg-[#15171B] dark:hover:border-[#D4B483]/50"
                >
                  <button
                    type="button"
                    onClick={() => dismissAnnouncement(ann.id)}
                    aria-label={`Dismiss ${ann.title}`}
                    title="Dismiss announcement"
                    className="absolute right-4 top-4 rounded-md p-1 text-[#71717A] hover:bg-[#F2F1EE] hover:text-[#111214] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F3EF]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <p className="pr-7 font-mono text-[11px] text-[#71717A] dark:text-[#71717A]">
                    {ann.category} · {new Date(ann.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                  <h3 className="mt-2 font-display text-base font-medium text-[#111214] dark:text-[#F4F3EF]">
                    {ann.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">{ann.body}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
