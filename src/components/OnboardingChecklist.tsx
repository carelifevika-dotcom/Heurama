import { motion, useReducedMotion } from 'motion/react';
import { CheckCircle2, Circle, X } from 'lucide-react';
import { useState } from 'react';
import { localRead, localWrite, userKey } from '../lib/localStore';
import type { Enrollment, PublicUser, QuizAttempt } from '../types';
import { Button } from './ui';

/**
 * First-time onboarding checklist (Feature 9). Dashboard Overview only.
 * Items check off automatically from data that already exists — no new
 * backend fields. Dismissal is stored per user via localStore
 * (`lifevika:onboarding-dismissed:<userId>`) and the card disappears
 * permanently once complete or dismissed. Returns null in both cases,
 * and while the user is not yet loaded.
 */
interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export function OnboardingChecklist({
  user,
  enrollments,
  quizAttempts,
  onNavigate,
}: {
  user: PublicUser | null;
  enrollments: Enrollment[];
  quizAttempts: QuizAttempt[];
  onNavigate: (path: string) => void;
}) {
  const [dismissed, setDismissed] = useState<boolean>(() =>
    Boolean(localRead<boolean>(userKey(user?.id, 'onboarding-dismissed'))),
  );
  // M3 motion: checking an item off animates 200ms emphasized; reduced
  // motion swaps the icon instantly. No entrance animation on page load.
  const reduceMotion = useReducedMotion();

  if (!user || dismissed) return null;

  const items: ChecklistItem[] = [
    { id: 'account', label: 'Create your account', done: true },
    {
      id: 'enroll',
      label: 'Enroll in a course',
      done: Array.isArray(enrollments) && enrollments.length > 0,
    },
    {
      id: 'lesson',
      label: 'Finish your first lesson',
      done:
        Array.isArray(enrollments) &&
        enrollments.some((e) => (e.completedLessonIds ?? []).length > 0),
    },
    {
      id: 'quiz',
      label: 'Pass your first quiz',
      done:
        Array.isArray(quizAttempts) &&
        quizAttempts.some((a) => a.passed && !a.invalidated),
    },
  ];

  if (items.every((item) => item.done)) return null;

  const handleDismiss = () => {
    localWrite(userKey(user.id, 'onboarding-dismissed'), true);
    setDismissed(true);
  };

  const enrolled = items[1].done;

  return (
    <section aria-labelledby="get-started-heading" className="card p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id="get-started-heading"
            className="type-title-large text-on-surface"
          >
            Get started
          </h2>
          <p className="type-body-medium mt-1 text-on-surface-variant">
            Four steps and you are learning. Each one checks off as you go.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss getting started checklist"
          className="icon-button shrink-0 text-on-surface-variant"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3">
            {item.done ? (
              reduceMotion ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-tertiary" aria-hidden="true" />
              ) : (
                <motion.span
                  key={`done-${item.id}`}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.2, ease: [0.05, 0.7, 0.1, 1] }}
                  className="flex shrink-0 items-center justify-center"
                >
                  <CheckCircle2 className="h-5 w-5 text-tertiary" aria-hidden="true" />
                </motion.span>
              )
            ) : (
              <Circle className="h-5 w-5 shrink-0 text-outline" aria-hidden="true" />
            )}
            <span
              className={`text-sm transition-colors duration-short-4 ease-emphasized ${
                item.done
                  ? 'text-on-surface-variant line-through'
                  : 'text-on-surface'
              }`}
            >
              {item.label}
            </span>
            <span className="sr-only">{item.done ? 'done' : 'not done yet'}</span>
          </li>
        ))}
      </ul>
      {!enrolled && (
        <Button variant="secondary" className="mt-5" onClick={() => onNavigate('/courses')}>
          Browse courses
        </Button>
      )}
    </section>
  );
}
