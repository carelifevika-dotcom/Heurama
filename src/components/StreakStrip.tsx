import { useState } from 'react';
import { showToast } from './Toast';
import {
  DAILY_GOALS,
  computeStreak,
  getActivityDays,
  getDailyGoal,
  getWeeklyActivity,
  setDailyGoal,
  type DailyGoalId,
} from '../lib/streak';
import type { QuizAttempt } from '../types';

/**
 * Learning streak and daily goal (Feature 4). Dashboard only.
 * A small "N-day streak" counter and a Monday–Sunday strip, plus an
 * understated daily-goal selector stored per user via localStore
 * (`lifevika:daily-goal:<userId>`). No flames, no confetti, no
 * guilt-trip copy. When there is no activity at all, plain text says
 * to start a first lesson — never a zero-streak shaming state.
 */
export function StreakStrip({
  userId,
  quizAttempts,
}: {
  userId: string | null | undefined;
  quizAttempts: QuizAttempt[];
}) {
  const [goal, setGoal] = useState<DailyGoalId>(() => getDailyGoal(userId));

  const activityDays = getActivityDays(userId, quizAttempts);
  const streak = computeStreak(activityDays);
  const week = getWeeklyActivity(activityDays);

  const handleGoalChange = (next: DailyGoalId) => {
    setGoal(next);
    if (setDailyGoal(userId, next)) {
      showToast('Daily goal updated', 'success');
    }
  };

  return (
    <section
      aria-labelledby="streak-heading"
      className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <h2
          id="streak-heading"
          className="type-title-large text-on-surface"
        >
          Your streak
        </h2>
        {activityDays.size === 0 ? (
          <p className="type-body-medium mt-1.5 text-on-surface-variant">
            Start your first lesson to begin a streak.
          </p>
        ) : (
          <p className="type-body-medium mt-1.5 text-on-surface-variant">
            <span className="font-medium text-on-surface">
              {streak === 1 ? '1-day streak' : `${streak}-day streak`}
            </span>{' '}
            — keep it going with a lesson or a quiz today.
          </p>
        )}
        <ul className="mt-4 flex items-end gap-2" aria-label="Activity this week, Monday to Sunday">
          {week.map((day) => (
            <li key={day.dateKey} className="flex flex-col items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`h-2.5 w-8 rounded-full transition-colors duration-short-4 ease-emphasized ${
                  day.active
                    ? 'bg-primary'
                    : 'bg-surface-container-highest'
                } ${day.isToday ? 'ring-2 ring-primary/40 ring-offset-1 ring-offset-surface-container-low' : ''}`}
              />
              <span
                className={`text-xs transition-colors duration-short-4 ease-emphasized ${day.isToday ? 'font-medium text-on-surface' : 'text-on-surface-variant'}`}
              >
                {day.label}
              </span>
              <span className="sr-only">
                {day.label}: {day.active ? 'active' : 'no activity'}
                {day.isToday ? ' (today)' : ''}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="shrink-0">
        <label htmlFor="daily-goal" className="label">
          Daily goal
        </label>
        <select
          id="daily-goal"
          value={goal}
          onChange={(e) => handleGoalChange(e.target.value as DailyGoalId)}
          className="select min-w-44"
        >
          {DAILY_GOALS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
