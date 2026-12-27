import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { HeuramaLogo } from './Navbar';

const INTRO_DURATION_MS = 1900;
const ROUTE_TRANSITION_MS = 1050;

export function triggerLifeVikaIntroReplay() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('heurama:replay-intro'));
  }
}

export function LifeVikaLoader() {
  const [visible, setVisible] = useState<boolean>(() => typeof window !== 'undefined');
  const [runId, setRunId] = useState(1);

  useEffect(() => {
    const handleReplay = () => {
      setRunId((n) => n + 1);
      setVisible(true);
    };
    window.addEventListener('heurama:replay-intro', handleReplay);
    return () => window.removeEventListener('heurama:replay-intro', handleReplay);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), INTRO_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [visible, runId]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={`hr-intro-${runId}`}
          role="status"
          aria-live="polite"
          aria-label="Loading Heurama"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center bg-[#FAF9F7] px-6 dark:bg-[#0D0E10]"
        >
          <div className="flex w-full max-w-sm flex-col items-center">
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            >
              <HeuramaLogo className="h-7 sm:h-9 w-auto" />
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25, duration: 0.4 }}
              className="mt-7 h-px w-48 overflow-hidden bg-[#E4E2DC] dark:bg-white/[0.1]"
            >
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: INTRO_DURATION_MS / 1000 - 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full origin-left bg-[#111214] dark:bg-[#D4B483]"
              />
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 0.85, y: 0 }}
              transition={{ delay: 0.35, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 font-mono text-[11px] uppercase tracking-[0.28em] text-[#8C6A36] dark:text-[#D4B483]"
            >
              Knowledge Beyond Boundaries
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function LifeVikaSectionLoader({
  label = 'Loading Heurama curriculum...',
  showSkeletonCards = true,
}: {
  label?: string;
  showSkeletonCards?: boolean;
}) {
  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="space-y-5"
    >
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#E4E2DC] bg-white px-6 py-12 text-center dark:border-white/[0.08] dark:bg-[#15171B]">
        <HeuramaLogo className="h-5 w-auto opacity-85 hr-breathe" />
        <p className="mt-4 text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
        <div className="mt-4 h-px w-40 overflow-hidden bg-[#E4E2DC] dark:bg-white/[0.08]">
          <div className="hr-shimmer h-full w-full bg-gradient-to-r from-transparent via-[#8C6A36] to-transparent dark:via-[#D4B483]" />
        </div>
      </div>

      {showSkeletonCards && (
        <div aria-hidden="true" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]"
            >
              <div className="relative h-2.5 w-20 overflow-hidden rounded bg-[#F2F1EE] dark:bg-white/[0.06]">
                <div className="hr-shimmer h-full w-full bg-gradient-to-r from-transparent via-white/70 to-transparent dark:via-white/10" />
              </div>
              <div className="relative mt-3.5 h-4 w-3/4 overflow-hidden rounded bg-[#F2F1EE] dark:bg-white/[0.06]">
                <div className="hr-shimmer h-full w-full bg-gradient-to-r from-transparent via-white/70 to-transparent dark:via-white/10" />
              </div>
              <div className="relative mt-2.5 h-3 w-full overflow-hidden rounded bg-[#F2F1EE]/70 dark:bg-white/[0.04]">
                <div className="hr-shimmer h-full w-full bg-gradient-to-r from-transparent via-white/70 to-transparent dark:via-white/10" />
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

export function LifeVikaInlineSpinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />;
}

function getPageLabel(pathname: string): string {
  if (pathname === '/programs/healthcare') return 'Healthcare';
  if (pathname === '/programs/business') return 'Business';
  if (pathname === '/programs/computer-science') return 'Computer Science';
  if (pathname.startsWith('/courses/')) return 'Course Studio';
  if (pathname === '/courses') return 'Courses';
  if (pathname === '/flashcards') return 'Flashcards';
  if (pathname.startsWith('/quizzes')) return 'Assessments';
  if (pathname === '/certificates') return 'Certificates';
  if (pathname === '/dashboard') return 'Dashboard';
  if (pathname === '/admin') return 'Admin Portal';
  if (pathname === '/about') return 'About';
  if (pathname === '/contact') return 'Contact';
  if (pathname === '/faq') return 'FAQ';
  if (pathname === '/join') return 'Membership';
  if (pathname === '/sections') return 'Sections';
  if (pathname === '/privacy' || pathname === '/terms' || pathname === '/disclaimer') return 'Policies';
  return 'Heurama';
}

export function LifeVikaPageTransitionLoader({
  visible,
  transitionKey,
  targetPath,
  onComplete,
}: {
  visible: boolean;
  transitionKey: number;
  targetPath: string;
  onComplete: () => void;
}) {
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(onComplete, ROUTE_TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [visible, transitionKey, onComplete]);

  const label = getPageLabel(targetPath);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={`hr-route-${transitionKey}`}
          role="status"
          aria-live="polite"
          aria-label={`Opening ${label}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          onClick={onComplete}
          className="fixed inset-0 z-40 flex cursor-pointer flex-col items-center justify-center bg-[#FAF9F7]/96 px-6 backdrop-blur-md dark:bg-[#0D0E10]/96"
        >
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center"
          >
            <HeuramaLogo className="h-5 sm:h-6 w-auto" />
            <p className="mt-4 font-display text-sm font-medium text-[#4A4D55] dark:text-zinc-400">
              {label}
            </p>
            <div className="mt-5 h-px w-36 overflow-hidden bg-[#E4E2DC] dark:bg-white/[0.1]">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: ROUTE_TRANSITION_MS / 1000, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full origin-left bg-[#111214] dark:bg-[#D4B483]"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
