import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PoweredByQuickLytic } from '../components/PoweredByQuickLytic';
import { useAuth } from '../context/AuthContext';
import { copyText } from '../lib/copyText';
import { computeStreak, getActivityDays } from '../lib/streak';
import { TRACK_LABELS } from '../types';

/* LifeVika Wrapped — Powered by QuickLytic. Non-AI: every number is plain
   math over the student's real LifeVika data. Background song is the same
   clean, upbeat song-of-the-year QuickLytic uses, fetched fresh from the
   Click music API preview at runtime (never hardcoded — preview URLs
   expire). Mute persists; if the API is down the story runs silently. */

const SONG = { title: 'Best Day of My Life', artist: 'American Authors' };
const MUTE_KEY = 'lifevika-wrapped-muted';

interface SongPreview { previewUrl: string | null; artwork: string | null }

async function fetchSongPreview(): Promise<SongPreview> {
  try {
    const res = await fetch(
      `https://click-api.nurallm.com/api/music/search?q=${encodeURIComponent(`${SONG.title} ${SONG.artist}`)}`,
    );
    if (!res.ok) return { previewUrl: null, artwork: null };
    const data = (await res.json()) as {
      tracks?: Array<{ title?: unknown; artist?: unknown; previewUrl?: unknown; artwork?: unknown }>;
    };
    // Only the exact curated title + artist may play — never a substitute.
    const track = (data.tracks ?? []).find(
      (t) =>
        typeof t.title === 'string' &&
        typeof t.artist === 'string' &&
        t.title.trim().toLowerCase() === SONG.title.toLowerCase() &&
        t.artist.trim().toLowerCase() === SONG.artist.toLowerCase(),
    );
    return {
      previewUrl: typeof track?.previewUrl === 'string' ? track.previewUrl : null,
      artwork: typeof track?.artwork === 'string' ? track.artwork : null,
    };
  } catch {
    return { previewUrl: null, artwork: null };
  }
}

interface WrappedCard {
  kicker: string;
  headline: string;
  body: string;
  bg: string;
  fg: string;
  accent: string;
}

const NAVY = '#10243E';
const GOLD = '#C9A227';
const WHITE = '#FFFFFF';

export function WrappedPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, dashboard, loadingAuth, loadingDashboard } = useAuth();
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => {
    try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
  });
  const [preview, setPreview] = useState<SongPreview>({ previewUrl: null, artwork: null });
  const [shared, setShared] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => { document.title = 'LifeVika Wrapped'; }, []);
  useEffect(() => { fetchSongPreview().then(setPreview); }, []);

  const stats = useMemo(() => {
    const attempts = (dashboard.quizAttempts || []).filter((a) => !a.invalidated);
    const lessonsDone = (dashboard.enrollments || []).reduce(
      (sum, e) => sum + (e.completedLessonIds?.length ?? 0), 0,
    );
    const codingDone = (dashboard.enrollments || []).reduce(
      (sum, e) => sum + (e.completedCodingIds?.length ?? 0), 0,
    );
    const certificates = (dashboard.certificates || []).filter((c) => c.status === 'active');
    const questions = attempts.reduce((sum, a) => sum + (a.totalCount || 0), 0);
    const correct = attempts.reduce((sum, a) => sum + (a.correctCount || 0), 0);
    const accuracy = questions > 0 ? Math.round((correct / questions) * 100) : null;
    const bestScore = attempts.length ? Math.max(...attempts.map((a) => a.scorePercent)) : null;
    const passed = attempts.filter((a) => a.passed).length;
    const codingPassed = (dashboard.codingSubmissions || []).filter((s) => s.status === 'passed').length;
    const streak = computeStreak(getActivityDays(user?.id, dashboard.quizAttempts));
    const activeDays = getActivityDays(user?.id, dashboard.quizAttempts).size;

    // Biggest climb: first vs best score on the same quiz.
    let climb: { title: string; from: number; to: number } | null = null;
    const byQuiz = new Map<string, typeof attempts>();
    for (const a of attempts) {
      const list = byQuiz.get(a.quizId) ?? [];
      list.push(a);
      byQuiz.set(a.quizId, list);
    }
    for (const list of byQuiz.values()) {
      if (list.length < 2) continue;
      const sorted = [...list].sort(
        (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime(),
      );
      const from = sorted[0].scorePercent;
      const to = Math.max(...sorted.map((a) => a.scorePercent));
      if (to > from && (!climb || to - from > climb.to - climb.from)) {
        climb = { title: sorted[0].quizTitle || sorted[0].lessonTitle || 'a quiz', from, to };
      }
    }

    const hasData = lessonsDone > 0 || attempts.length > 0 || certificates.length > 0;
    return {
      attempts: attempts.length, lessonsDone, codingDone, certificates, questions, accuracy,
      bestScore, passed, codingPassed, streak, activeDays, climb, hasData,
    };
  }, [dashboard, user?.id]);

  const cards = useMemo<WrappedCard[]>(() => {
    const firstName = user?.name?.split(' ')[0] || 'Learner';
    const list: WrappedCard[] = [
      {
        kicker: 'LifeVika Wrapped',
        headline: `${firstName}, your learning year`,
        body: 'Real numbers from your lessons, quizzes, and certificates. Tap to go through your story.',
        bg: NAVY, fg: WHITE, accent: GOLD,
      },
    ];
    if (stats.lessonsDone > 0) {
      list.push({
        kicker: 'Lessons completed',
        headline: `${stats.lessonsDone}`,
        body: stats.lessonsDone === 1 ? 'lesson finished. Every expert started with one.' : 'lessons finished across your courses.',
        bg: WHITE, fg: NAVY, accent: GOLD,
      });
    }
    if (stats.attempts > 0) {
      list.push({
        kicker: 'Quiz questions answered',
        headline: `${stats.questions}`,
        body: `across ${stats.attempts} graded attempt${stats.attempts === 1 ? '' : 's'} — ${stats.passed} passed.`,
        bg: GOLD, fg: NAVY, accent: NAVY,
      });
    }
    if (stats.accuracy !== null) {
      list.push({
        kicker: 'Accuracy',
        headline: `${stats.accuracy}%`,
        body: stats.bestScore !== null ? `of graded answers correct. Best single quiz: ${stats.bestScore}%.` : 'of graded answers correct.',
        bg: NAVY, fg: WHITE, accent: GOLD,
      });
    }
    if (stats.climb) {
      list.push({
        kicker: 'Biggest climb',
        headline: `${stats.climb.from}% → ${stats.climb.to}%`,
        body: `on ${stats.climb.title}. That is what practice is for.`,
        bg: WHITE, fg: NAVY, accent: GOLD,
      });
    }
    if (stats.codingPassed > 0 || stats.codingDone > 0) {
      list.push({
        kicker: 'Coding labs',
        headline: `${Math.max(stats.codingPassed, stats.codingDone)}`,
        body: stats.codingPassed > 0
          ? `approved by an admin grader. Real code, real review.`
          : 'coding labs completed.',
        bg: GOLD, fg: NAVY, accent: NAVY,
      });
    }
    if (stats.certificates.length > 0) {
      list.push({
        kicker: 'Certificates earned',
        headline: `${stats.certificates.length}`,
        body: stats.certificates.map((c) => c.lessonTitle || c.courseTitle).slice(0, 3).join(' · '),
        bg: NAVY, fg: WHITE, accent: GOLD,
      });
    }
    if (stats.activeDays > 0) {
      list.push({
        kicker: 'Days you showed up',
        headline: `${stats.activeDays}`,
        body: stats.streak > 1 ? `active days, with a current streak of ${stats.streak} days.` : 'active learning days.',
        bg: WHITE, fg: NAVY, accent: GOLD,
      });
    }
    list.push({
      kicker: 'Your track',
      headline: user ? TRACK_LABELS[user.trackInterest] : 'LifeVika',
      body: 'Keep going — next year\'s Wrapped is already counting.',
      bg: NAVY, fg: WHITE, accent: GOLD,
    });
    return list;
  }, [stats, user]);

  const summaryText = useMemo(() => {
    const bits: string[] = [];
    if (stats.lessonsDone) bits.push(`${stats.lessonsDone} lessons`);
    if (stats.questions) bits.push(`${stats.questions} quiz questions`);
    if (stats.accuracy !== null) bits.push(`${stats.accuracy}% accuracy`);
    if (stats.certificates.length) bits.push(`${stats.certificates.length} certificate${stats.certificates.length === 1 ? '' : 's'}`);
    return `My LifeVika Wrapped: ${bits.join(' · ') || 'just getting started'}. Powered by QuickLytic.`;
  }, [stats]);

  const playSong = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !preview.previewUrl) return;
    if (audio.src !== preview.previewUrl) audio.src = preview.previewUrl;
    audio.loop = true;
    audio.volume = 0.5;
    audio.muted = muted;
    audio.play().catch(() => { /* autoplay policy — mute toggle can restart */ });
  }, [preview.previewUrl, muted]);

  useEffect(() => {
    if (started) playSong();
  }, [started, playSong]);

  useEffect(() => () => {
    audioRef.current?.pause();
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    try { localStorage.setItem(MUTE_KEY, next ? '1' : '0'); } catch { /* optional */ }
    const audio = audioRef.current;
    if (audio) {
      audio.muted = next;
      if (!next && started) playSong();
    }
  };

  const share = async () => {
    // Shareable PNG summary card drawn on canvas (solid navy/gold).
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080; canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no canvas');
      ctx.fillStyle = NAVY; ctx.fillRect(0, 0, 1080, 1350);
      ctx.fillStyle = GOLD; ctx.fillRect(0, 0, 1080, 18);
      ctx.fillStyle = GOLD;
      ctx.font = '600 44px system-ui, sans-serif';
      ctx.fillText('LIFEVIKA WRAPPED', 80, 150);
      ctx.fillStyle = WHITE;
      ctx.font = '700 92px system-ui, sans-serif';
      const firstName = user?.name?.split(' ')[0] || 'Learner';
      ctx.fillText(`${firstName}'s year`, 80, 270);
      ctx.font = '400 52px system-ui, sans-serif';
      const lines: string[] = [];
      if (stats.lessonsDone) lines.push(`${stats.lessonsDone} lessons completed`);
      if (stats.questions) lines.push(`${stats.questions} quiz questions answered`);
      if (stats.accuracy !== null) lines.push(`${stats.accuracy}% accuracy`);
      if (stats.certificates.length) lines.push(`${stats.certificates.length} certificates earned`);
      if (stats.activeDays) lines.push(`${stats.activeDays} active days`);
      lines.slice(0, 6).forEach((line, i) => ctx.fillText(line, 80, 430 + i * 110));
      ctx.fillStyle = GOLD;
      ctx.font = '600 40px system-ui, sans-serif';
      ctx.fillText('Powered by QuickLytic', 80, 1240);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('no blob');
      const file = new File([blob], 'lifevika-wrapped.png', { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: summaryText });
        setShared('Shared.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'lifevika-wrapped.png'; a.click();
      URL.revokeObjectURL(url);
      setShared('Summary card downloaded.');
    } catch {
      const ok = await copyText(summaryText);
      setShared(ok ? 'Summary copied — paste it anywhere.' : summaryText);
    }
  };

  if (!loadingAuth && !user) {
    return (
      <div className="min-h-[75vh] bg-[#F8FAFD] py-10 sm:py-14 dark:bg-[#111418]">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h1 className="text-[32px] leading-10 font-normal text-[#191C20] dark:text-[#E2E2E6]">LifeVika Wrapped</h1>
          <p className="mt-2 text-base text-[#43474E] dark:text-[#C4C6D0]">
            Your learning year as a story, built from your real lessons, quizzes, and certificates.
            Sign in to see yours.
          </p>
          <PoweredByQuickLytic className="mt-2" />
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-[#0B57D0] px-6 text-sm font-medium text-white dark:bg-[#A8C7FA] dark:text-[#062E6F]"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  if (user && !loadingDashboard && !stats.hasData) {
    return (
      <div className="min-h-[75vh] bg-[#F8FAFD] py-10 sm:py-14 dark:bg-[#111418]">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h1 className="text-[32px] leading-10 font-normal text-[#191C20] dark:text-[#E2E2E6]">LifeVika Wrapped</h1>
          <p className="mt-2 text-base text-[#43474E] dark:text-[#C4C6D0]">
            Nothing to wrap yet — finish a lesson or take a quiz and your story starts here.
            No fake numbers, ever.
          </p>
          <PoweredByQuickLytic className="mt-2" />
          <button
            type="button"
            onClick={() => onNavigate('/courses')}
            className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-[#0B57D0] px-6 text-sm font-medium text-white dark:bg-[#A8C7FA] dark:text-[#062E6F]"
          >
            Browse courses
          </button>
        </div>
      </div>
    );
  }

  const card = cards[Math.min(index, cards.length - 1)];
  const isLast = index >= cards.length - 1;

  return (
    <div className="min-h-[75vh] bg-[#F8FAFD] py-10 sm:py-14 dark:bg-[#111418]">
      <audio ref={audioRef} preload="none" aria-hidden="true" />
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[32px] leading-10 font-normal text-[#191C20] dark:text-[#E2E2E6]">LifeVika Wrapped</h1>
          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={muted}
            className="inline-flex h-10 items-center rounded-full border border-[#74777F] px-4 text-sm font-medium text-[#191C20] dark:border-[#8E9099] dark:text-[#E2E2E6]"
          >
            {muted ? 'Unmute music' : 'Mute music'}
          </button>
        </div>
        <PoweredByQuickLytic className="mt-1" />

        <div
          className="relative mt-6 overflow-hidden rounded-[18px] border border-[#C4C6D0] dark:border-[#43474E]"
          style={{ backgroundColor: card.bg, color: card.fg }}
        >
          <div className="flex gap-1.5 p-4 pb-0" aria-hidden="true">
            {cards.map((_, i) => (
              <span
                key={i}
                className="h-1 flex-1 rounded-full"
                style={{ backgroundColor: i <= index ? card.accent : 'rgba(128,128,128,0.35)' }}
              />
            ))}
          </div>
          <button
            type="button"
            aria-label={isLast ? 'Wrapped summary card' : 'Next Wrapped card'}
            onClick={() => {
              if (!started) setStarted(true);
              if (!isLast) setIndex((i) => i + 1);
            }}
            className="block w-full px-8 py-16 text-left sm:py-20"
          >
            <p className="text-sm font-bold tracking-wide uppercase" style={{ color: card.accent }}>
              {card.kicker}
            </p>
            <p className="mt-4 text-5xl font-bold break-words sm:text-6xl">{card.headline}</p>
            <p className="mt-4 max-w-md text-lg">{card.body}</p>
            {!started && (
              <span className="mt-8 inline-block rounded-full bg-[#C9A227] px-6 py-3 text-sm font-bold text-[#10243E]">
                Start my Wrapped
              </span>
            )}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-3 px-8 pb-8">
            <div className="flex items-center gap-3 text-sm">
              {preview.artwork && (
                <img src={preview.artwork} alt="" width={44} height={44} className="rounded-md" />
              )}
              <span>
                {preview.previewUrl
                  ? <>Now playing: <strong>{SONG.title}</strong> — {SONG.artist}</>
                  : <>Song of the year: <strong>{SONG.title}</strong> — {SONG.artist} (preview unavailable right now)</>}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                className="inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium disabled:opacity-40"
                style={{ borderColor: card.accent, color: card.fg }}
              >
                Back
              </button>
              {!isLast ? (
                <button
                  type="button"
                  onClick={() => { if (!started) setStarted(true); setIndex((i) => i + 1); }}
                  className="inline-flex h-10 items-center rounded-full px-5 text-sm font-bold"
                  style={{ backgroundColor: card.accent, color: card.bg === GOLD ? NAVY : card.bg }}
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setIndex(0); }}
                  className="inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium"
                  style={{ borderColor: card.accent, color: card.fg }}
                >
                  Replay
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={share}
            className="inline-flex h-11 items-center justify-center rounded-full bg-[#0B57D0] px-6 text-sm font-medium text-white dark:bg-[#A8C7FA] dark:text-[#062E6F]"
          >
            Share my Wrapped
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/practice')}
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#74777F] px-6 text-sm font-medium text-[#191C20] dark:border-[#8E9099] dark:text-[#E2E2E6]"
          >
            Practice tools
          </button>
          {shared && <span className="text-sm text-[#43474E] dark:text-[#C4C6D0]" aria-live="polite">{shared}</span>}
        </div>
        <p className="mt-3 text-sm text-[#43474E] dark:text-[#C4C6D0]">{summaryText}</p>
      </div>
    </div>
  );
}
