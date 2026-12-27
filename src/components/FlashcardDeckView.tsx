import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCw,
  Shuffle,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { FLASHCARDS_BANK } from '../data/flashcards';
import {
  formatCardDueStatus,
  isCardDue,
  previewQualityIntervalLabel,
  sortFlashcardsByPriority,
} from '../lib/spacedRepetition';
import { isSpeechSupported, speakFlashcardText, stopSpeech } from '../lib/speech';
import {
  TRACK_LABELS,
  type FlashcardCategory,
  type FlashcardItem,
  type FlashcardQuality,
  type FlashcardReviewRecord,
  type ProgramTrack,
} from '../types';

interface FlashcardDeckViewProps {
  initialCourseId?: string;
  initialTrack?: 'all' | ProgramTrack;
  compact?: boolean;
  onNavigate?: (path: string) => void;
}

const CATEGORY_OPTIONS: Array<'All' | FlashcardCategory> = ['All', 'Vocabulary', 'Formula', 'Key Fact'];

export function FlashcardDeckView({
  initialCourseId = 'all',
  initialTrack = 'all',
  compact = false,
  onNavigate,
}: FlashcardDeckViewProps) {
  const { user, dashboard, recordFlashcardReview } = useAuth();
  const [trackFilter, setTrackFilter] = useState<'all' | ProgramTrack>(initialTrack);
  const [courseFilter, setCourseFilter] = useState<string>(initialCourseId);
  const [categoryFilter, setCategoryFilter] = useState<'All' | FlashcardCategory>('All');
  const [queueFilter, setQueueFilter] = useState<'all' | 'due' | 'mastered'>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speechRate, setSpeechRate] = useState<0.85 | 1.0>(1.0);
  const [speakingSide, setSpeakingSide] = useState<'front' | 'back' | null>(null);
  const [savingReview, setSavingReview] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [shuffleSeed, setShuffleSeed] = useState(0);

  const speechAvailable = isSpeechSupported();

  useEffect(() => {
    setCourseFilter(initialCourseId);
  }, [initialCourseId]);

  useEffect(() => {
    setTrackFilter(initialTrack);
  }, [initialTrack]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const reviewMap = useMemo(() => {
    const map = new Map<string, FlashcardReviewRecord>();
    for (const r of dashboard.flashcardReviews || []) {
      map.set(r.cardId, r);
    }
    return map;
  }, [dashboard.flashcardReviews]);

  const courseOptions = useMemo(() => {
    const seen = new Map<string, { id: string; title: string; track: ProgramTrack }>();
    for (const c of FLASHCARDS_BANK) {
      if (!seen.has(c.courseId)) {
        seen.set(c.courseId, { id: c.courseId, title: c.courseTitle, track: c.track });
      }
    }
    return Array.from(seen.values()).filter((c) => trackFilter === 'all' || c.track === trackFilter);
  }, [trackFilter]);

  const filteredCards = useMemo(() => {
    const nowMs = Date.now();
    const base = FLASHCARDS_BANK.filter((card) => {
      if (trackFilter !== 'all' && card.track !== trackFilter) return false;
      if (courseFilter !== 'all' && card.courseId !== courseFilter) return false;
      if (categoryFilter !== 'All' && card.category !== categoryFilter) return false;
      if (queueFilter === 'due') {
        const rec = reviewMap.get(card.id);
        return !rec || isCardDue(rec, nowMs);
      }
      if (queueFilter === 'mastered') {
        const rec = reviewMap.get(card.id);
        return Boolean(rec && rec.intervalDays >= 6 && rec.repetitions >= 2);
      }
      return true;
    });

    if (shuffleSeed > 0) {
      const copy = [...base];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = (i * 7 + shuffleSeed * 13) % (i + 1);
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    return sortFlashcardsByPriority(base, reviewMap, nowMs);
  }, [trackFilter, courseFilter, categoryFilter, queueFilter, reviewMap, shuffleSeed]);

  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    stopSpeech();
    setSpeakingSide(null);
  }, [trackFilter, courseFilter, categoryFilter, queueFilter]);

  const safeIndex = filteredCards.length > 0 ? Math.min(currentIndex, filteredCards.length - 1) : 0;
  const activeCard: FlashcardItem | undefined = filteredCards[safeIndex];
  const activeReview = activeCard ? reviewMap.get(activeCard.id) : undefined;
  const dueStatus = formatCardDueStatus(activeReview);

  const deckStats = useMemo(() => {
    const nowMs = Date.now();
    const relevant = FLASHCARDS_BANK.filter(
      (c) =>
        (trackFilter === 'all' || c.track === trackFilter) &&
        (courseFilter === 'all' || c.courseId === courseFilter),
    );
    let dueCount = 0;
    let newCount = 0;
    let masteredCount = 0;
    let totalReviews = 0;
    for (const card of relevant) {
      const rec = reviewMap.get(card.id);
      if (!rec) {
        newCount += 1;
      } else {
        totalReviews += rec.totalReviews;
        if (isCardDue(rec, nowMs)) dueCount += 1;
        if (rec.intervalDays >= 6 && rec.repetitions >= 2) masteredCount += 1;
      }
    }
    return {
      total: relevant.length,
      dueNow: dueCount,
      newCount,
      masteredCount,
      totalReviews,
    };
  }, [trackFilter, courseFilter, reviewMap]);

  const speakSide = useCallback(
    (side: 'front' | 'back') => {
      if (!activeCard) return;
      const text = side === 'front' ? activeCard.spokenFront : activeCard.spokenBack;
      speakFlashcardText(text, {
        rate: speechRate,
        onStart: () => setSpeakingSide(side),
        onEnd: () => setSpeakingSide(null),
        onError: () => setSpeakingSide(null),
      });
    },
    [activeCard, speechRate],
  );

  const handleFlip = useCallback(() => {
    setIsFlipped((prev) => {
      const next = !prev;
      if (autoSpeak && activeCard) {
        const text = next ? activeCard.spokenBack : activeCard.spokenFront;
        speakFlashcardText(text, {
          rate: speechRate,
          onStart: () => setSpeakingSide(next ? 'back' : 'front'),
          onEnd: () => setSpeakingSide(null),
          onError: () => setSpeakingSide(null),
        });
      }
      return next;
    });
  }, [autoSpeak, activeCard, speechRate]);

  const handleStep = useCallback(
    (delta: number) => {
      if (filteredCards.length === 0) return;
      stopSpeech();
      setSpeakingSide(null);
      setIsFlipped(false);
      setCurrentIndex((prev) => (prev + delta + filteredCards.length) % filteredCards.length);
    },
    [filteredCards.length],
  );

  const handleRateCard = useCallback(
    async (quality: FlashcardQuality) => {
      if (!activeCard || savingReview) return;
      if (!user) {
        setFeedbackBanner('Sign in with your free Heurama account to save spaced repetition intervals across sessions.');
        handleStep(1);
        return;
      }
      setSavingReview(true);
      setFeedbackBanner(null);
      try {
        const saved = await recordFlashcardReview(activeCard.id, activeCard.courseId, quality);
        const intervalText = previewQualityIntervalLabel(activeReview, quality);
        setFeedbackBanner(
          `Scheduled "${activeCard.front}" for review in ${intervalText} (Ease ${saved.easeFactor.toFixed(2)}).`,
        );
        stopSpeech();
        setSpeakingSide(null);
        setIsFlipped(false);
        if (filteredCards.length > 1) {
          setCurrentIndex((prev) => (prev + 1) % filteredCards.length);
        }
      } catch (err) {
        setFeedbackBanner(err instanceof Error ? err.message : 'Unable to save review interval.');
      } finally {
        setSavingReview(false);
      }
    },
    [activeCard, activeReview, savingReview, user, recordFlashcardReview, filteredCards.length, handleStep],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleFlip();
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        speakSide(isFlipped ? 'back' : 'front');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStep(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStep(-1);
      } else if (isFlipped && e.key === '1') {
        void handleRateCard('again');
      } else if (isFlipped && e.key === '2') {
        void handleRateCard('hard');
      } else if (isFlipped && e.key === '3') {
        void handleRateCard('good');
      } else if (isFlipped && e.key === '4') {
        void handleRateCard('easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleFlip, speakSide, isFlipped, handleStep, handleRateCard]);

  const upcomingReviews = useMemo(() => {
    return (dashboard.flashcardReviews || [])
      .map((rec) => {
        const card = FLASHCARDS_BANK.find((c) => c.id === rec.cardId);
        return card ? { rec, card } : null;
      })
      .filter((x): x is { rec: FlashcardReviewRecord; card: FlashcardItem } => Boolean(x))
      .sort((a, b) => Date.parse(a.rec.nextReviewAt) - Date.parse(b.rec.nextReviewAt))
      .slice(0, 6);
  }, [dashboard.flashcardReviews]);

  return (
    <div className="space-y-6">
      {/* Spaced Repetition Stats Strip */}
      <div className="grid grid-cols-2 divide-y divide-[#E4E2DC] overflow-hidden rounded-xl border border-[#E4E2DC] bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0 dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#15171B]">
        <div className="p-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Deck Size
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
            {deckStats.total}
          </p>
        </div>
        <div className="p-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Due &amp; New
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#8C6A36] tabular-nums dark:text-[#D4B483]">
            {deckStats.dueNow + deckStats.newCount}
          </p>
        </div>
        <div className="p-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Mastered (6d+)
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
            {deckStats.masteredCount}
          </p>
        </div>
        <div className="p-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total Reviews
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#111214] tabular-nums dark:text-white">
            {deckStats.totalReviews}
          </p>
        </div>
      </div>

      {/* Filters & Audio Controls */}
      <div className="rounded-xl border border-[#E4E2DC] bg-white p-4 dark:border-white/[0.08] dark:bg-[#15171B]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {!compact && initialCourseId === 'all' && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-1 dark:border-white/[0.08] dark:bg-[#0D0E10]">
              {(['all', 'healthcare', 'business', 'computer-science'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTrackFilter(t);
                    setCourseFilter('all');
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    trackFilter === t
                      ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                      : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {t === 'all' ? 'All Tracks' : TRACK_LABELS[t]}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {initialCourseId === 'all' && (
              <select
                aria-label="Filter flashcards by course"
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="h-9 rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs font-medium text-[#111214] focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
              >
                <option value="all">All Courses ({courseOptions.length})</option>
                {courseOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}

            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-1 dark:border-white/[0.08] dark:bg-[#0D0E10]">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                      : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-1 dark:border-white/[0.08] dark:bg-[#0D0E10]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'due', label: 'Due & New' },
                  { id: 'mastered', label: 'Mastered' },
                ] as const
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQueueFilter(q.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    queueFilter === q.id
                      ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                      : 'text-slate-600 hover:text-[#111214] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {speechAvailable && (
              <>
                <button
                  type="button"
                  onClick={() => setSpeechRate((r) => (r === 1.0 ? 0.85 : 1.0))}
                  className="inline-flex h-9 items-center rounded-lg border border-[#D4D1C9] bg-white px-2.5 font-mono text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#0D0E10] dark:text-slate-200"
                  title="Toggle audio pronunciation speed"
                >
                  {speechRate === 0.85 ? '0.85× Slow' : '1.0× Normal'}
                </button>
                <button
                  type="button"
                  onClick={() => setAutoSpeak((prev) => !prev)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    autoSpeak
                      ? 'border-[#8C6A36] bg-[#8C6A36]/15 text-[#8C6A36] dark:text-[#D4B483]'
                      : 'border-[#D4D1C9] bg-white text-slate-700 dark:border-white/15 dark:bg-[#0D0E10] dark:text-slate-300'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> : <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />}
                  Auto-Speak
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShuffleSeed((s) => (s === 0 ? 1 : s + 1))}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#0D0E10] dark:text-white"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              Shuffle
            </button>
          </div>
        </div>
      </div>

      {!user && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8C6A36]/50 bg-[#FAF7EF] px-5 py-3.5 text-xs dark:border-[#D4B483]/40 dark:bg-[#15171B]">
          <p className="text-slate-700 dark:text-slate-200">
            <strong>Free Study Mode:</strong> Flip cards and listen to audio pronunciation anytime. Sign in free to save your personalized SM-2 spaced repetition review intervals.
          </p>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/dashboard?mode=login')}
              className="inline-flex h-8 items-center rounded-lg bg-[#111214] px-3.5 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
            >
              Sign In to Save Progress
            </button>
          )}
        </div>
      )}

      {feedbackBanner && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedbackBanner}</span>
        </div>
      )}

      {!activeCard ? (
        <div className="rounded-2xl border border-[#E4E2DC] bg-white p-10 text-center dark:border-white/[0.08] dark:bg-[#15171B]">
          <Layers className="mx-auto h-8 w-8 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
          <h3 className="mt-3 font-display text-lg font-bold text-[#111214] dark:text-white">
            No flashcards match this filter
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {queueFilter === 'due'
              ? 'All filtered cards are up to date! Switch to "All" to review ahead of schedule.'
              : 'Reset filters to browse the full 48-card curriculum deck.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('All');
              setQueueFilter('all');
              setCourseFilter(initialCourseId);
            }}
            className="mt-4 inline-flex h-10 items-center rounded-lg bg-[#111214] px-5 text-xs font-semibold text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
          >
            Show All Cards
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Card Header Metadata */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-200/80 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#111214] dark:bg-white/[0.06] dark:text-slate-200">
                {TRACK_LABELS[activeCard.track]}
              </span>
              <span className="rounded-md bg-[#8C6A36]/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#8C6A36] dark:text-[#D4B483]">
                {activeCard.category}
              </span>
              <span
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  dueStatus.tone === 'mastered'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : dueStatus.tone === 'due'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                }`}
              >
                {dueStatus.label}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStep(-1)}
                aria-label="Previous flashcard"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4D1C9] bg-white text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="min-w-[4.5rem] text-center font-mono text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                {safeIndex + 1} / {filteredCards.length}
              </span>
              <button
                type="button"
                onClick={() => handleStep(1)}
                aria-label="Next flashcard"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4D1C9] bg-white text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 3D Flip Card Stage */}
          <div className="relative mx-auto max-w-3xl [perspective:1200px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${activeCard.id}-${isFlipped ? 'back' : 'front'}`}
                initial={{ opacity: 0, rotateX: isFlipped ? -12 : 12, scale: 0.985 }}
                animate={{ opacity: 1, rotateX: 0, scale: 1 }}
                exit={{ opacity: 0, rotateX: isFlipped ? 10 : -10, scale: 0.985 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26, mass: 0.85 }}
                onClick={handleFlip}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleFlip();
                  }
                }}
                aria-label={isFlipped ? 'Flashcard answer side. Click to flip to prompt.' : 'Flashcard term side. Click to reveal answer.'}
                className={`group cursor-pointer rounded-2xl border p-6 sm:p-9 shadow-sm transition-colors ${
                  isFlipped
                    ? 'border-[#8C6A36]/70 bg-[#FAF7EF] dark:border-[#D4B483]/50 dark:bg-[#111215]'
                    : 'border-[#E4E2DC] bg-white hover:border-[#8C6A36] dark:border-white/[0.08] dark:bg-[#15171B]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    {activeCard.courseTitle}
                  </span>

                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {speechAvailable && (
                      <button
                        type="button"
                        onClick={() => speakSide(isFlipped ? 'back' : 'front')}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-all ${
                          speakingSide === (isFlipped ? 'back' : 'front')
                            ? 'border-[#8C6A36] bg-[#8C6A36] text-[#0D0E10] shadow-xs'
                            : 'border-[#D4D1C9] bg-white text-[#111214] hover:border-[#8C6A36] dark:border-white/15 dark:bg-[#0D0E10] dark:text-slate-100'
                        }`}
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {speakingSide === (isFlipped ? 'back' : 'front')
                          ? 'Speaking...'
                          : isFlipped
                            ? 'Listen Answer'
                            : 'Pronounce Term'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleFlip}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D4D1C9] bg-white px-3 text-xs font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:bg-[#0D0E10] dark:text-slate-200"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      {isFlipped ? 'Show Front' : 'Flip Card'}
                    </button>
                  </div>
                </div>

                {!isFlipped ? (
                  <div className="flex min-h-[14rem] flex-col items-center justify-center py-6 text-center">
                    <p className="font-mono text-xs uppercase tracking-widest text-slate-400 dark:text-slate-500">
                      Term / Concept
                    </p>
                    <h3 className="mt-3 max-w-2xl font-display text-2xl font-extrabold leading-tight text-[#111214] sm:text-3xl dark:text-white">
                      {activeCard.front}
                    </h3>
                    {activeCard.pronunciationGuide && (
                      <p className="mt-3 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-3.5 py-1.5 font-mono text-xs text-slate-600 dark:border-white/[0.08] dark:bg-[#0D0E10] dark:text-slate-300">
                        Pronunciation: {activeCard.pronunciationGuide}
                      </p>
                    )}
                    <p className="mt-6 text-xs font-medium text-slate-500 dark:text-slate-400">
                      Click anywhere on card or press <kbd className="rounded border border-[#D4D1C9] px-1.5 py-0.5 font-mono text-[10px] dark:border-white/15">Space</kbd> to flip · Press <kbd className="rounded border border-[#D4D1C9] px-1.5 py-0.5 font-mono text-[10px] dark:border-white/15">A</kbd> for audio
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 space-y-4">
                    <div>
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                        {activeCard.front} — Definition &amp; Key Explanation
                      </p>
                      <p className="mt-2 text-base leading-relaxed font-medium text-[#111214] sm:text-lg dark:text-white">
                        {activeCard.back}
                      </p>
                    </div>

                    {activeCard.formula && (
                      <div className="rounded-xl border border-[#8C6A36]/45 bg-white p-3.5 dark:bg-[#0D0E10]">
                        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                          Formula / Rule
                        </p>
                        <p className="mt-1 font-mono text-xs sm:text-sm font-semibold text-[#111214] dark:text-slate-100">
                          {activeCard.formula}
                        </p>
                      </div>
                    )}

                    <div className="rounded-xl border border-[#E4E2DC] bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#0D0E10]">
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Career &amp; Applied Example
                      </p>
                      <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                        {activeCard.example}
                      </p>
                    </div>

                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      Verified Source: {activeCard.source}
                    </p>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* SM-2 Spaced Repetition Rating Bar */}
          <div className="mx-auto max-w-3xl rounded-xl border border-[#E4E2DC] bg-white p-4 dark:border-white/[0.08] dark:bg-[#15171B]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111214] dark:text-white">
                <Sparkles className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                <span>How well did you recall this card?</span>
              </div>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                SM-2 Scheduled Interval Grading {isFlipped ? '(Keys 1–4)' : '(Flip card first)'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {(
                [
                  {
                    quality: 'again' as const,
                    label: 'Again',
                    keyHint: '1',
                    style:
                      'border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200',
                  },
                  {
                    quality: 'hard' as const,
                    label: 'Hard',
                    keyHint: '2',
                    style:
                      'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
                  },
                  {
                    quality: 'good' as const,
                    label: 'Good',
                    keyHint: '3',
                    style:
                      'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200',
                  },
                  {
                    quality: 'easy' as const,
                    label: 'Easy',
                    keyHint: '4',
                    style:
                      'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
                  },
                ]
              ).map((btn) => (
                <button
                  key={btn.quality}
                  type="button"
                  disabled={savingReview}
                  onClick={() => void handleRateCard(btn.quality)}
                  className={`flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-all active:scale-[0.97] disabled:opacity-60 ${btn.style}`}
                >
                  <span className="font-display text-sm font-bold">
                    {btn.label}
                  </span>
                  <span className="mt-0.5 font-mono text-[11px] opacity-85">
                    Next: {previewQualityIntervalLabel(activeReview, btn.quality)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Scheduled Review Timeline */}
          {!compact && upcomingReviews.length > 0 && (
            <div className="mx-auto max-w-3xl rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-[#111214] dark:text-white">
                  Your Spaced Repetition Review Schedule
                </h3>
              </div>
              <div className="mt-3 divide-y divide-[#E4E2DC]/70 dark:divide-white/[0.08]">
                {upcomingReviews.map(({ rec, card }) => {
                  const status = formatCardDueStatus(rec);
                  return (
                    <div key={card.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#111214] dark:text-white">{card.front}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {card.courseTitle} · {rec.totalReviews} review{rec.totalReviews === 1 ? '' : 's'}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          status.tone === 'due'
                            ? 'text-amber-700 dark:text-amber-400'
                            : status.tone === 'mastered'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-sky-700 dark:text-sky-400'
                        }`}
                      >
                        {status.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
