import { localRead, localWrite, userKey } from './localStore';
import type { QuizAttempt } from '../types';

/**
 * Learning streak and daily goal (Feature 4).
 *
 * A day counts when the learner completes a lesson or a quiz. Quiz days
 * come from the server (dashboard.quizAttempts[].submittedAt, excluding
 * invalidated attempts). Lesson-completion days have no server date, so
 * they are recorded locally — see recordActivityDay(). Until a backend
 * field exists, streaks are therefore per-browser and lesson days are
 * only counted if recordActivityDay() was called when the lesson was
 * completed (no hook is wired into CourseDetailPage yet).
 *
 * All local data goes through localStore (`lifevika:` prefix, per user).
 * Every function fails safely: bad or missing data yields an empty set
 * or 0, never a throw.
 */

const ACTIVITY_KEY = 'activity-days';
const GOAL_KEY = 'daily-goal';
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Local YYYY-MM-DD key for a date (local time, not UTC — a late-night
 *  lesson should count for the day the learner experienced). */
export function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isDayKey(value: unknown): value is string {
  return typeof value === 'string' && DAY_RE.test(value);
}

function dayKeyToDate(key: string): Date | null {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Lesson days recorded locally for this user (empty set if none). */
export function getLocalActivityDays(userId: string | null | undefined): Set<string> {
  const stored = localRead<unknown>(userKey(userId, ACTIVITY_KEY));
  if (!Array.isArray(stored)) return new Set();
  return new Set(stored.filter(isDayKey));
}

/**
 * Record today as an active day. `kind` is kept so callers can say
 * whether the activity was a lesson or a quiz; both count the same way.
 * Returns false only when storage is unavailable.
 */
export function recordActivityDay(
  userId: string | null | undefined,
  kind: 'lesson' | 'quiz',
): boolean {
  void kind;
  const days = getLocalActivityDays(userId);
  days.add(toDayKey(new Date()));
  return localWrite(userKey(userId, ACTIVITY_KEY), [...days].sort());
}

/** Active days derived from quiz attempts (submittedAt, not invalidated). */
export function getQuizActivityDays(
  attempts: QuizAttempt[] | null | undefined,
): Set<string> {
  const days = new Set<string>();
  if (!Array.isArray(attempts)) return days;
  for (const attempt of attempts) {
    if (!attempt || attempt.invalidated || !attempt.submittedAt) continue;
    const date = new Date(attempt.submittedAt);
    if (Number.isNaN(date.getTime())) continue;
    days.add(toDayKey(date));
  }
  return days;
}

/** All active days: local lesson days plus server quiz days. */
export function getActivityDays(
  userId: string | null | undefined,
  attempts: QuizAttempt[] | null | undefined,
): Set<string> {
  return new Set([...getLocalActivityDays(userId), ...getQuizActivityDays(attempts)]);
}

/**
 * Consecutive active days ending today, or ending yesterday if today
 * is not active yet (so a learner who studied yesterday is not reset
 * to 0 first thing in the morning). 0 when neither day is active.
 */
export function computeStreak(activityDays: Set<string>, now = new Date()): number {
  if (!(activityDays instanceof Set) || activityDays.size === 0) return 0;
  const today = toDayKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const startKey = activityDays.has(today) ? today : toDayKey(yesterday);
  if (!activityDays.has(startKey)) return 0;
  let streak = 0;
  const cursor = dayKeyToDate(startKey);
  if (!cursor) return 0;
  while (activityDays.has(toDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export interface WeekDay {
  dateKey: string;
  label: string;
  active: boolean;
  isToday: boolean;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The current Monday–Sunday week, with an active flag per day. */
export function getWeeklyActivity(
  activityDays: Set<string>,
  now = new Date(),
): WeekDay[] {
  const monday = new Date(now);
  const offset = (now.getDay() + 6) % 7; // Monday = 0
  monday.setDate(now.getDate() - offset);
  const todayKey = toDayKey(now);
  return DAY_LABELS.map((label, i) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + i);
    const dateKey = toDayKey(date);
    return { dateKey, label, active: activityDays.has(dateKey), isToday: dateKey === todayKey };
  });
}

export type DailyGoalId = '1-lesson' | '2-lessons' | '15-minutes';

export const DAILY_GOALS: Array<{ id: DailyGoalId; label: string }> = [
  { id: '1-lesson', label: '1 lesson per day' },
  { id: '2-lessons', label: '2 lessons per day' },
  { id: '15-minutes', label: '15 minutes per day' },
];

export function getDailyGoal(userId: string | null | undefined): DailyGoalId {
  const stored = localRead<unknown>(userKey(userId, GOAL_KEY));
  if (stored === '1-lesson' || stored === '2-lessons' || stored === '15-minutes') return stored;
  return '1-lesson';
}

export function setDailyGoal(userId: string | null | undefined, goal: DailyGoalId): boolean {
  return localWrite(userKey(userId, GOAL_KEY), goal);
}
