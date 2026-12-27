import type { QuizAttempt } from '../types';

/**
 * Powered by QuickLytic — non-AI practice features for LifeVika.
 *
 * Hard rules (Jashith, Dec 2026):
 * - No AI anywhere in LifeVika. Everything here is plain math / local state.
 * - Practice never affects grades, quiz locks, or certificates.
 * - Answer keys are NEVER fetched ahead of a graded quiz. Practice questions
 *   are derived only from the signed-in student's own graded attempt
 *   breakdowns (questions they have already answered and seen graded),
 *   plus the public flashcard bank. This keeps graded quizzes leak-proof.
 */

export interface PracticeQuestion {
  /** Stable id: quizId + questionId. */
  id: string;
  quizId: string;
  quizTitle: string;
  courseId: string;
  lessonTitle?: string;
  scope?: 'course' | 'lesson';
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  /** Whether the student's most recent graded answer was correct. */
  lastCorrect: boolean;
  /** How many graded times they have seen this question. */
  timesSeen: number;
  timesMissed: number;
}

/**
 * Build the student's practice pool from their own attempt breakdowns.
 * Latest graded result per question wins; invalidated attempts are ignored
 * (they carry no breakdown anyway).
 */
export function derivePracticeQuestions(attempts: QuizAttempt[]): PracticeQuestion[] {
  const byId = new Map<string, PracticeQuestion>();
  const sorted = [...attempts]
    .filter((a) => !a.invalidated && Array.isArray(a.breakdown) && a.breakdown.length > 0)
    .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime());

  for (const attempt of sorted) {
    for (const item of attempt.breakdown ?? []) {
      if (!item.prompt || !Array.isArray(item.options) || item.options.length < 2) continue;
      if (item.correctIndex < 0 || item.correctIndex >= item.options.length) continue;
      const id = `${attempt.quizId}::${item.questionId}`;
      const prev = byId.get(id);
      byId.set(id, {
        id,
        quizId: attempt.quizId,
        quizTitle: attempt.quizTitle || attempt.lessonTitle || 'LifeVika quiz',
        courseId: attempt.courseId,
        lessonTitle: attempt.lessonTitle,
        scope: attempt.scope,
        prompt: item.prompt,
        options: item.options,
        correctIndex: item.correctIndex,
        explanation: item.explanation || '',
        lastCorrect: item.isCorrect,
        timesSeen: (prev?.timesSeen ?? 0) + 1,
        timesMissed: (prev?.timesMissed ?? 0) + (item.isCorrect ? 0 : 1),
      });
    }
  }
  return Array.from(byId.values());
}

/** Questions the student most recently got wrong — practice-missed pool. */
export function missedQuestions(questions: PracticeQuestion[]): PracticeQuestion[] {
  return questions
    .filter((q) => !q.lastCorrect)
    .sort((a, b) => b.timesMissed - a.timesMissed);
}

export interface PracticeDeck {
  id: string;
  title: string;
  subtitle: string;
  questions: PracticeQuestion[];
}

/** Per-lesson / per-quiz decks auto-derived from graded attempts. */
export function derivePracticeDecks(questions: PracticeQuestion[]): PracticeDeck[] {
  const byQuiz = new Map<string, PracticeQuestion[]>();
  for (const q of questions) {
    const list = byQuiz.get(q.quizId) ?? [];
    list.push(q);
    byQuiz.set(q.quizId, list);
  }
  const decks: PracticeDeck[] = [];
  if (questions.length > 0) {
    decks.push({
      id: 'all',
      title: 'All my questions',
      subtitle: 'Every question you have answered in a graded quiz',
      questions,
    });
  }
  const missed = missedQuestions(questions);
  if (missed.length > 0) {
    decks.push({
      id: 'missed',
      title: 'Questions I missed',
      subtitle: 'Your most recent wrong answers, hardest first',
      questions: missed,
    });
  }
  for (const [quizId, list] of byQuiz) {
    if (list.length < 2) continue;
    decks.push({
      id: quizId,
      title: list[0].lessonTitle ? `Lesson: ${list[0].lessonTitle}` : list[0].quizTitle,
      subtitle: `${list.length} questions from your graded attempt`,
      questions: list,
    });
  }
  return decks;
}

/* ------------------------------------------------------------------ */
/* Know / still-learning queue for lesson review cards (local, per user) */
/* ------------------------------------------------------------------ */

export type CardMark = 'know' | 'learning';

const MARKS_PREFIX = 'lifevika-quicklytic-card-marks:';

export function readCardMarks(userId: string | null | undefined): Record<string, CardMark> {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(MARKS_PREFIX + userId);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const out: Record<string, CardMark> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'know' || v === 'learning') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeCardMark(
  userId: string | null | undefined,
  cardId: string,
  mark: CardMark,
): Record<string, CardMark> {
  const marks = readCardMarks(userId);
  marks[cardId] = mark;
  if (userId) {
    try {
      localStorage.setItem(MARKS_PREFIX + userId, JSON.stringify(marks));
    } catch {
      /* storage optional */
    }
  }
  return marks;
}

/**
 * Spaced queue order: still-learning first, then unmarked, then known.
 * Within a group, most-missed first. Pure ordering — no scheduling claims
 * beyond "hard cards come back sooner in the session".
 */
export function orderReviewQueue(
  questions: PracticeQuestion[],
  marks: Record<string, CardMark>,
): PracticeQuestion[] {
  const rank = (q: PracticeQuestion) =>
    marks[q.id] === 'learning' ? 0 : marks[q.id] === 'know' ? 2 : 1;
  return [...questions].sort(
    (a, b) => rank(a) - rank(b) || b.timesMissed - a.timesMissed || a.prompt.localeCompare(b.prompt),
  );
}

/* ------------------------------------------------------------------ */
/* GeoReview local stats (per user, practice only)                      */
/* ------------------------------------------------------------------ */

export interface GeoReviewStats {
  best: number;
  answered: number;
  correct: number;
  streak: number;
  bestStreak: number;
}

const GEO_PREFIX = 'lifevika-quicklytic-georeview:';
const EMPTY_GEO: GeoReviewStats = { best: 0, answered: 0, correct: 0, streak: 0, bestStreak: 0 };

export function readGeoStats(userId: string | null | undefined): GeoReviewStats {
  try {
    const raw = localStorage.getItem(GEO_PREFIX + (userId || 'guest'));
    return raw ? { ...EMPTY_GEO, ...(JSON.parse(raw) as Partial<GeoReviewStats>) } : { ...EMPTY_GEO };
  } catch {
    return { ...EMPTY_GEO };
  }
}

export function writeGeoStats(userId: string | null | undefined, stats: GeoReviewStats): void {
  try {
    localStorage.setItem(GEO_PREFIX + (userId || 'guest'), JSON.stringify(stats));
  } catch {
    /* storage optional */
  }
}

export function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
