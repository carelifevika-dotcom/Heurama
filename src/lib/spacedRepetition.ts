import type { FlashcardItem, FlashcardQuality, FlashcardReviewRecord } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;
const TEN_MIN_MS = 10 * 60 * 1000;

export function computeNextFlashcardSchedule(
  existing: FlashcardReviewRecord | undefined,
  cardId: string,
  courseId: string,
  userId: string,
  quality: FlashcardQuality,
  nowMs = Date.now(),
): FlashcardReviewRecord {
  const prevReps = existing?.repetitions ?? 0;
  const prevInterval = existing?.intervalDays ?? 0;
  const prevEase = existing?.easeFactor ?? 2.5;
  const prevTotal = existing?.totalReviews ?? 0;

  let repetitions = prevReps;
  let intervalDays = prevInterval;
  let easeFactor = prevEase;

  if (quality === 'again') {
    repetitions = 0;
    intervalDays = 0;
    easeFactor = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
  } else if (quality === 'hard') {
    repetitions = Math.max(1, prevReps);
    intervalDays = prevReps === 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
    easeFactor = Math.max(1.3, Number((prevEase - 0.15).toFixed(2)));
  } else if (quality === 'good') {
    repetitions = prevReps + 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(2, Math.round(prevInterval * prevEase));
    }
    easeFactor = Math.min(3.0, Math.max(1.3, Number(prevEase.toFixed(2))));
  } else {
    // easy
    repetitions = prevReps + 1;
    if (repetitions === 1) {
      intervalDays = 4;
    } else if (repetitions === 2) {
      intervalDays = 8;
    } else {
      intervalDays = Math.max(4, Math.round(prevInterval * prevEase * 1.3));
    }
    easeFactor = Math.min(3.0, Number((prevEase + 0.15).toFixed(2)));
  }

  intervalDays = Math.min(365, Math.max(0, intervalDays));

  const nextReviewMs =
    intervalDays === 0 ? nowMs + TEN_MIN_MS : nowMs + intervalDays * DAY_MS;

  return {
    id: cardId,
    userId,
    cardId,
    courseId,
    repetitions,
    intervalDays,
    easeFactor,
    lastQuality: quality,
    lastReviewedAt: new Date(nowMs).toISOString(),
    nextReviewAt: new Date(nextReviewMs).toISOString(),
    totalReviews: prevTotal + 1,
  };
}

export function previewQualityIntervalLabel(
  existing: FlashcardReviewRecord | undefined,
  quality: FlashcardQuality,
): string {
  const simulated = computeNextFlashcardSchedule(existing, 'preview', 'preview', 'preview', quality);
  return formatIntervalDays(simulated.intervalDays);
}

export function formatIntervalDays(intervalDays: number): string {
  if (intervalDays <= 0) return '10 min';
  if (intervalDays === 1) return '1 day';
  if (intervalDays < 7) return `${intervalDays} days`;
  if (intervalDays < 30) {
    const weeks = Math.round(intervalDays / 7);
    return weeks === 1 ? '1 wk' : `${weeks} wks`;
  }
  const months = Math.round(intervalDays / 30);
  return months === 1 ? '1 mo' : `${months} mos`;
}

export function isCardDue(review: FlashcardReviewRecord | undefined, nowMs = Date.now()): boolean {
  if (!review) return false;
  const dueMs = Date.parse(review.nextReviewAt);
  return Number.isFinite(dueMs) && dueMs <= nowMs;
}

export function formatCardDueStatus(review: FlashcardReviewRecord | undefined, nowMs = Date.now()): {
  label: string;
  tone: 'new' | 'due' | 'learning' | 'mastered';
} {
  if (!review) {
    return { label: 'New Card', tone: 'new' };
  }
  const dueMs = Date.parse(review.nextReviewAt);
  if (!Number.isFinite(dueMs) || dueMs <= nowMs) {
    return { label: 'Due Now', tone: 'due' };
  }
  const diffMs = dueMs - nowMs;
  const diffHours = Math.round(diffMs / (60 * 60 * 1000));
  const diffDays = Math.ceil(diffMs / DAY_MS);

  const dueStr =
    diffHours < 24
      ? diffHours <= 1
        ? 'Due in <1 hr'
        : `Due in ${diffHours} hrs`
      : diffDays === 1
        ? 'Due tomorrow'
        : `Due in ${diffDays} days`;

  if (review.intervalDays >= 6 && review.repetitions >= 2) {
    return { label: `Mastered · ${dueStr}`, tone: 'mastered' };
  }
  return { label: `Scheduled · ${dueStr}`, tone: 'learning' };
}

export function sortFlashcardsByPriority(
  cards: FlashcardItem[],
  reviewMap: Map<string, FlashcardReviewRecord>,
  nowMs = Date.now(),
): FlashcardItem[] {
  return [...cards].sort((a, b) => {
    const ra = reviewMap.get(a.id);
    const rb = reviewMap.get(b.id);
    const aDue = isCardDue(ra, nowMs);
    const bDue = isCardDue(rb, nowMs);

    // 1. Due cards first (oldest due first)
    if (aDue && !bDue) return -1;
    if (!aDue && bDue) return 1;
    if (aDue && bDue) {
      return Date.parse(ra!.nextReviewAt) - Date.parse(rb!.nextReviewAt);
    }

    // 2. Unstudied new cards next
    if (!ra && rb) return -1;
    if (ra && !rb) return 1;
    if (!ra && !rb) return 0;

    // 3. Future scheduled cards sorted by soonest next review
    return Date.parse(ra!.nextReviewAt) - Date.parse(rb!.nextReviewAt);
  });
}
