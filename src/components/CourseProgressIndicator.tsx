import { Award, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';

interface CourseProgressRingProps {
  percent: number;
  certified?: boolean;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function CourseProgressRing({
  percent,
  certified = false,
  size = 56,
  strokeWidth = 5,
  label = 'Course completion progress',
}: CourseProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const isComplete = certified || clamped >= 100;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-200 dark:text-slate-800"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className={
            isComplete
              ? 'text-emerald-600 dark:text-emerald-400'
              : clamped > 0
                ? 'text-[#D4B483] dark:text-[#D4B483]'
                : 'text-slate-300 dark:text-slate-700'
          }
        />
      </svg>
      <span
        className={`absolute font-mono font-bold tabular-nums ${
          size >= 64 ? 'text-sm' : size >= 52 ? 'text-xs' : 'text-[11px]'
        } ${
          isComplete
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-[#111214] dark:text-white'
        }`}
      >
        {clamped}%
      </span>
    </div>
  );
}

interface CourseProgressBannerProps {
  completedLessons: number;
  completedQuizzes: number;
  totalLessons: number;
  masteryPassed?: boolean;
  certificateId?: string;
  enrolled?: boolean;
  compact?: boolean;
}

export function CourseProgressBanner({
  completedLessons,
  completedQuizzes,
  totalLessons,
  masteryPassed = false,
  certificateId,
  enrolled = true,
  compact = false,
}: CourseProgressBannerProps) {
  const safeTotal = Math.max(1, totalLessons);
  const lessonPct = Math.max(0, Math.min(100, Math.round((completedLessons / safeTotal) * 100)));
  const quizPct = Math.max(0, Math.min(100, Math.round((completedQuizzes / safeTotal) * 100)));
  const isComplete = Boolean(certificateId) || (lessonPct >= 100 && quizPct >= 100);

  return (
    <div
      className={`flex items-center gap-3.5 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7]/90 dark:border-white/[0.08] dark:bg-[#0D0E10]/90 ${
        compact ? 'px-3.5 py-2.5' : 'p-3.5 sm:p-4'
      }`}
    >
      <CourseProgressRing
        percent={lessonPct}
        certified={Boolean(certificateId)}
        size={compact ? 46 : 54}
        strokeWidth={compact ? 4.5 : 5}
        label={`Course completion: ${lessonPct}%`}
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
            {certificateId
              ? 'Course Certified'
              : isComplete && masteryPassed
                ? 'Ready for Certificate'
                : enrolled
                  ? 'Your Progress'
                  : 'Not Enrolled Yet'}
          </span>

          {certificateId ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {certificateId}
            </span>
          ) : masteryPassed ? (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Mastery Passed
            </span>
          ) : null}
        </div>

        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.06]">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: lessonPct / 100 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className={`h-full w-full origin-left rounded-full ${
              isComplete
                ? 'bg-emerald-600 dark:bg-emerald-400'
                : 'bg-gradient-to-r from-[#111214] via-[#D4B483] to-[#D4B483] dark:from-[#D4B483] dark:to-[#D4B483]'
            }`}
          />
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs text-slate-600 tabular-nums dark:text-slate-300">
          <span>
            {completedLessons}/{safeTotal} lessons
          </span>
          <span>
            {completedQuizzes}/{safeTotal} lesson quizzes ({quizPct}%)
          </span>
        </div>
      </div>
    </div>
  );
}
