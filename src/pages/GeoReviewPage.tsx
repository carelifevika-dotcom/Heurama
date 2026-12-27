import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PoweredByQuickLytic } from '../components/PoweredByQuickLytic';
import { useAuth } from '../context/AuthContext';
import { FLASHCARDS_BANK } from '../data/flashcards';
import {
  derivePracticeDecks,
  derivePracticeQuestions,
  readGeoStats,
  shuffled,
  writeGeoStats,
  type GeoReviewStats,
  type PracticeQuestion,
} from '../lib/quicklyticPractice';

/* GeoReview — runner game where review questions are the checkpoints.
   Powered by QuickLytic. Original shapes/sounds only. Practice only,
   never graded, no effect on certificates or quiz locks. No AI:
   questions come from the student's own graded attempts (already seen
   and graded, so answer keys never leak before a graded quiz) plus the
   public flashcard bank in recall-flip mode. */

interface GeoCard {
  id: string;
  front: string;
  back: string;
  /** Real quiz options (including the correct one), or null for recall. */
  options: string[] | null;
  correct: string;
  explanation?: string;
}

interface GeoDeck {
  id: string;
  title: string;
  subtitle: string;
  cards: GeoCard[];
}

function toGeoCard(q: PracticeQuestion): GeoCard {
  return {
    id: q.id,
    front: q.prompt,
    back: q.options[q.correctIndex],
    options: q.options,
    correct: q.options[q.correctIndex],
    explanation: q.explanation,
  };
}

const FLASHCARD_DECK: GeoDeck = {
  id: 'flashcard-bank',
  title: 'Flashcard bank (recall flip)',
  subtitle: 'Key terms from every course — flip and rate yourself',
  cards: FLASHCARDS_BANK.map((c) => ({
    id: c.id,
    front: c.front,
    back: c.back,
    options: null,
    correct: c.back,
    explanation: c.example,
  })),
};

type Phase = 'ready' | 'running' | 'question' | 'revealed' | 'dead' | 'paused';

interface Obstacle { x: number; kind: 'spike' | 'block' | 'double'; passed: boolean }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }

const W = 900, H = 360, GROUND = 300, CUBE = 34;

export function GeoReviewPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, dashboard, loadingAuth } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const decks = useMemo<GeoDeck[]>(() => {
    const questions = derivePracticeQuestions(dashboard.quizAttempts || []);
    const practiceDecks = derivePracticeDecks(questions)
      .filter((d) => d.questions.length >= 2)
      .map((d) => ({ id: d.id, title: d.title, subtitle: d.subtitle, cards: d.questions.map(toGeoCard) }));
    return [...practiceDecks, FLASHCARD_DECK];
  }, [dashboard.quizAttempts]);

  const [deckId, setDeckId] = useState<string>('');
  const deck = decks.find((d) => d.id === deckId) ?? decks[0];
  const hasPracticeQuestions = decks.length > 1;

  const [phase, setPhase] = useState<Phase>('ready');
  const [card, setCard] = useState<GeoCard | null>(null);
  const [options, setOptions] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null);
  const [sound, setSound] = useState(false);
  const [stats, setStats] = useState<GeoReviewStats>(() => readGeoStats(user?.id));
  const [hud, setHud] = useState({ dist: 0, lives: 3, shield: false, score: 0 });
  const reduced = useMemo(
    () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  useEffect(() => { setStats(readGeoStats(user?.id)); }, [user?.id]);
  useEffect(() => { document.title = 'GeoReview — LifeVika'; }, []);

  const g = useRef({
    y: GROUND - CUBE, vy: 0, rot: 0, speed: 6, dist: 0, score: 0, lives: 3, shield: false,
    obstacles: [] as Obstacle[], particles: [] as Particle[], nextSpawn: 500, sinceQuestion: 0,
    queue: [] as GeoCard[], learning: new Set<string>(), raf: 0, last: 0, bg: 0,
  });

  const beep = useCallback((freq: number, dur = 0.08) => {
    if (!sound) return;
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const o = ctx.createOscillator(); const gain = ctx.createGain();
      o.frequency.value = freq; o.type = 'square'; gain.gain.value = 0.04;
      o.connect(gain); gain.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur);
    } catch { /* sound is optional */ }
  }, [sound]);

  const nextCard = useCallback((): GeoCard => {
    const s = g.current;
    if (!s.queue.length) {
      const cards = deck?.cards ?? [];
      const learn = cards.filter((c) => s.learning.has(c.id));
      const rest = shuffled(cards.filter((c) => !s.learning.has(c.id)));
      s.queue = [...learn, ...rest];
    }
    return s.queue.shift()!;
  }, [deck]);

  const askQuestion = useCallback(() => {
    const c = nextCard();
    setCard(c); setPicked(null); setFlipped(false); setLastCorrect(null);
    setOptions(c.options ? shuffled(c.options) : []);
    setPhase('question');
  }, [nextCard]);

  const saveStats = useCallback((patch: Partial<GeoReviewStats>) => {
    setStats((prev) => {
      const next = { ...prev, ...patch };
      writeGeoStats(user?.id, next);
      return next;
    });
  }, [user?.id]);

  const answer = (correct: boolean) => {
    if (!card) return;
    const s = g.current;
    setLastCorrect(correct);
    if (correct) {
      s.learning.delete(card.id); s.shield = true; s.score += 100; beep(880);
      saveStats({ answered: stats.answered + 1, correct: stats.correct + 1, streak: stats.streak + 1, bestStreak: Math.max(stats.bestStreak, stats.streak + 1) });
    } else {
      s.learning.add(card.id); s.lives -= 1; beep(220, 0.15);
      saveStats({ answered: stats.answered + 1, streak: 0 });
    }
    setHud({ dist: Math.floor(s.dist / 50), lives: s.lives, shield: s.shield, score: s.score });
    setPhase('revealed');
  };

  const resume = () => {
    const s = g.current;
    if (s.lives <= 0) { setPhase('dead'); return; }
    s.sinceQuestion = 0;
    s.obstacles = s.obstacles.filter((o) => o.x > 420);
    setPhase('running');
  };

  const start = useCallback(() => {
    const s = g.current;
    Object.assign(s, { y: GROUND - CUBE, vy: 0, rot: 0, speed: reduced ? 5 : 6, dist: 0, score: 0, lives: 3, shield: false, obstacles: [], particles: [], nextSpawn: 520, sinceQuestion: 0, queue: [] });
    setHud({ dist: 0, lives: 3, shield: false, score: 0 });
    setPhase('running');
  }, [reduced]);

  const jump = useCallback(() => {
    const s = g.current;
    if (phase === 'ready' || phase === 'dead') { start(); return; }
    if (phase !== 'running') return;
    if (s.y >= GROUND - CUBE - 1) { s.vy = -13.5; beep(520, 0.05); }
  }, [phase, beep, start]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); jump(); }
      if (e.code === 'KeyP' || e.code === 'Escape') setPhase((p) => (p === 'running' ? 'paused' : p === 'paused' ? 'running' : p));
    };
    const onBlur = () => setPhase((p) => (p === 'running' ? 'paused' : p));
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('blur', onBlur); };
  }, [jump]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const s = g.current;
    const dark = document.documentElement.classList.contains('dark');
    // LifeVika gold/navy, solid colors only.
    const C = dark
      ? { sky: '#0d1526', block: '#16233f', line: '#2a3a5c', ink: '#e8ecf5', cube: '#c9a227', spike: '#e0655f', mark: '#c9a227', ground: '#081020' }
      : { sky: '#dbe7f7', block: '#ffffff', line: '#b9c9e2', ink: '#10243e', cube: '#10243e', spike: '#b3261e', mark: '#c9a227', ground: '#10243e' };

    const draw = () => {
      ctx.fillStyle = C.sky; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = C.block;
      for (let i = 0; i < 8; i++) {
        const bx = ((i * 180 - (s.bg * 0.3) % 180) + W) % (W + 180) - 90;
        ctx.fillRect(bx, GROUND - 70 - (i % 3) * 36, 90, 70 + (i % 3) * 36);
      }
      ctx.fillStyle = C.ground; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = C.mark; ctx.fillRect(0, GROUND, W, 4);
      for (const o of s.obstacles) {
        const spikes = o.kind === 'double' ? 2 : 1;
        if (o.kind === 'block') { ctx.fillStyle = C.ink; ctx.fillRect(o.x, GROUND - 40, 40, 40); }
        else {
          ctx.fillStyle = C.spike;
          for (let i = 0; i < spikes; i++) {
            ctx.beginPath();
            ctx.moveTo(o.x + i * 34, GROUND); ctx.lineTo(o.x + i * 34 + 17, GROUND - 42); ctx.lineTo(o.x + i * 34 + 34, GROUND);
            ctx.closePath(); ctx.fill();
          }
        }
      }
      for (const p of s.particles) { ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 6, 6); }
      ctx.save();
      ctx.translate(120 + CUBE / 2, s.y + CUBE / 2); ctx.rotate(s.rot);
      ctx.fillStyle = C.cube; ctx.fillRect(-CUBE / 2, -CUBE / 2, CUBE, CUBE);
      ctx.fillStyle = '#c9a227'; ctx.fillRect(-9, -9, 18, 18);
      ctx.fillStyle = C.ink; ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
      if (s.shield) { ctx.strokeStyle = C.mark; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(120 + CUBE / 2, s.y + CUBE / 2, 30, 0, Math.PI * 2); ctx.stroke(); }
    };

    const step = (t: number) => {
      const dt = Math.min(32, t - (s.last || t)) / 16.7; s.last = t;
      if (phase === 'running') {
        s.speed = Math.min(11, s.speed + 0.0015 * dt);
        s.dist += s.speed * dt; s.bg += s.speed * dt; s.sinceQuestion += s.speed * dt;
        s.vy += 0.75 * dt; s.y += s.vy * dt;
        if (s.y >= GROUND - CUBE) { s.y = GROUND - CUBE; s.vy = 0; s.rot = Math.round(s.rot / (Math.PI / 2)) * (Math.PI / 2); }
        else s.rot += 0.09 * dt;
        s.nextSpawn -= s.speed * dt;
        if (s.nextSpawn <= 0) {
          const kind = (['spike', 'block', 'double'] as const)[Math.floor(Math.random() * 3)];
          s.obstacles.push({ x: W + 40, kind, passed: false });
          s.nextSpawn = 340 + Math.random() * 320;
        }
        for (const o of s.obstacles) {
          o.x -= s.speed * dt;
          const ow = o.kind === 'double' ? 68 : o.kind === 'block' ? 40 : 34;
          const oh = o.kind === 'block' ? 40 : 42;
          if (!o.passed && o.x + ow < 120) { o.passed = true; s.score += 10; }
          const hit = 120 + CUBE - 6 > o.x + 6 && 120 + 6 < o.x + ow - 6 && s.y + CUBE - 4 > GROUND - oh + 8;
          if (hit) {
            if (s.shield) {
              s.shield = false; o.x = -200; beep(660);
              for (let i = 0; i < 14; i++) s.particles.push({ x: 137, y: s.y + 17, vx: (Math.random() - 0.5) * 8, vy: -Math.random() * 6, life: 30, color: C.mark });
            } else {
              s.lives -= 1; beep(180, 0.2);
              for (let i = 0; i < 18; i++) s.particles.push({ x: 137, y: s.y + 17, vx: (Math.random() - 0.5) * 10, vy: -Math.random() * 8, life: 36, color: C.cube });
              s.obstacles = s.obstacles.filter((x) => x.x > 460);
              if (s.lives <= 0) {
                saveStats({ best: Math.max(stats.best, Math.floor(s.dist / 50)) });
                setPhase('dead');
              } else askQuestion();
            }
          }
        }
        s.obstacles = s.obstacles.filter((o) => o.x > -120);
        s.particles = s.particles.filter((p) => (p.life -= dt) > 0).map((p) => ({ ...p, x: p.x + p.vx * dt, y: p.y + p.vy * dt, vy: p.vy + 0.4 * dt }));
        if (s.sinceQuestion > 2600) askQuestion();
        setHud({ dist: Math.floor(s.dist / 50), lives: s.lives, shield: s.shield, score: s.score });
      }
      draw();
      s.raf = requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(s.raf);
  }, [phase, askQuestion, beep, stats.best, saveStats]);

  const btn = 'inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-medium';
  const primaryBtn = `${btn} bg-[#0B57D0] text-white hover:bg-[#0B57D0]/[.92] dark:bg-[#A8C7FA] dark:text-[#062E6F]`;
  const ghostBtn = `${btn} border border-[#74777F] text-[#191C20] dark:border-[#8E9099] dark:text-[#E2E2E6]`;

  return (
    <div className="min-h-[75vh] bg-[#F8FAFD] py-10 sm:py-14 dark:bg-[#111418]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-[Roboto,system-ui,-apple-system,'Segoe_UI',sans-serif] text-[32px] leading-10 font-normal text-[#191C20] dark:text-[#E2E2E6]">
              GeoReview
            </h1>
            <p className="mt-2 max-w-2xl text-base leading-6 text-[#43474E] dark:text-[#C4C6D0]">
              Run, jump, and answer review questions at checkpoints. Questions come from quizzes
              you have already taken, so practice never leaks answers before a graded quiz.
            </p>
            <PoweredByQuickLytic className="mt-2" />
          </div>
          <button type="button" onClick={() => onNavigate('/practice')} className="text-sm font-semibold text-[#0B57D0] hover:underline dark:text-[#A8C7FA]">
            All practice tools
          </button>
        </div>

        {!loadingAuth && !user && (
          <p className="mt-6 rounded-[12px] border border-[#C4C6D0] bg-white p-4 text-sm text-[#43474E] dark:border-[#43474E] dark:bg-[#1D2024] dark:text-[#C4C6D0]">
            You are playing the flashcard bank as a guest.{' '}
            <button type="button" onClick={() => onNavigate('/dashboard')} className="font-semibold text-[#0B57D0] hover:underline dark:text-[#A8C7FA]">Sign in</button>{' '}
            to run with questions from your own quizzes.
          </p>
        )}
        {user && !hasPracticeQuestions && (
          <p className="mt-6 rounded-[12px] border border-[#C4C6D0] bg-white p-4 text-sm text-[#43474E] dark:border-[#43474E] dark:bg-[#1D2024] dark:text-[#C4C6D0]">
            No graded quiz questions yet — take a{' '}
            <button type="button" onClick={() => onNavigate('/quizzes')} className="font-semibold text-[#0B57D0] hover:underline dark:text-[#A8C7FA]">lesson quiz</button>{' '}
            and GeoReview will build decks from the questions you answered. Until then, the flashcard bank is ready below.
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <label className="text-sm font-semibold text-[#191C20] dark:text-[#E2E2E6]" htmlFor="geo-deck">Deck</label>
          <select
            id="geo-deck"
            value={deck?.id ?? ''}
            onChange={(e) => { setDeckId(e.target.value); g.current.queue = []; g.current.learning.clear(); }}
            className="h-11 rounded-full border border-[#74777F] bg-white px-4 text-sm text-[#191C20] dark:border-[#8E9099] dark:bg-[#1D2024] dark:text-[#E2E2E6]"
          >
            {decks.map((d) => (
              <option key={d.id} value={d.id}>{d.title} · {d.cards.length} cards</option>
            ))}
          </select>
          <button type="button" onClick={() => setSound((v) => !v)} aria-pressed={sound} className={ghostBtn}>
            Sound {sound ? 'on' : 'off'}
          </button>
          {deck && <span className="text-sm text-[#43474E] dark:text-[#C4C6D0]">{deck.subtitle}</span>}
        </div>

        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm font-semibold text-[#191C20] dark:text-[#E2E2E6]" aria-live="polite">
          <span>Distance {hud.dist}m</span><span>Score {hud.score}</span>
          <span>Lives {'●'.repeat(Math.max(0, hud.lives))}{'○'.repeat(Math.max(0, 3 - hud.lives))}</span>
          <span>{hud.shield ? 'Shield ready' : 'No shield'}</span>
          <span className="font-normal text-[#43474E] dark:text-[#C4C6D0]">
            Best {Math.max(stats.best, hud.dist)}m · Questions {stats.correct}/{stats.answered} · Streak {stats.streak}
          </span>
        </div>

        <div className="relative mt-3 overflow-hidden rounded-[14px] border border-[#C4C6D0] dark:border-[#43474E]">
          <canvas
            ref={canvasRef} width={W} height={H}
            className="block h-auto w-full touch-none select-none"
            onPointerDown={(e) => { e.preventDefault(); jump(); }}
            aria-label="GeoReview game. Tap, click, or press space to jump."
          />
          {phase === 'ready' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/45 p-6 text-center text-white">
              <p className="text-2xl font-semibold">Tap, click, or press Space to jump</p>
              <p className="max-w-md text-sm">Dodge spikes and blocks. Every checkpoint — and every crash — pauses for a review question. Correct answers earn a shield.</p>
              <button type="button" onClick={start} className={primaryBtn}>Start run</button>
            </div>
          )}
          {phase === 'paused' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/45 text-white">
              <p className="text-2xl font-semibold">Paused</p>
              <button type="button" onClick={() => setPhase('running')} className={primaryBtn}>Resume</button>
            </div>
          )}
          {phase === 'dead' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 p-6 text-center text-white">
              <p className="text-2xl font-semibold">Run over — {hud.dist}m, score {hud.score}</p>
              <p className="text-sm">Best distance {Math.max(stats.best, hud.dist)}m · Questions {stats.correct}/{stats.answered} correct</p>
              <button type="button" onClick={start} className={primaryBtn}>Run again</button>
            </div>
          )}
        </div>
        <p className="mt-2 text-sm text-[#43474E] dark:text-[#C4C6D0]">
          Space / ↑ / tap to jump · P to pause{reduced ? ' · Reduced motion detected: slower start speed' : ''}
        </p>

        {(phase === 'question' || phase === 'revealed') && card && (
          <section className="mt-6 rounded-[14px] border border-[#C4C6D0] bg-white p-6 dark:border-[#43474E] dark:bg-[#1D2024]" aria-live="polite">
            <p className="text-sm font-semibold text-[#0B57D0] dark:text-[#A8C7FA]">Checkpoint question</p>
            <h2 className="mt-2 text-xl font-semibold text-[#191C20] dark:text-[#E2E2E6]">{card.front}</h2>
            {card.options ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {options.map((opt) => {
                  const isRight = opt === card.correct;
                  const show = phase === 'revealed';
                  return (
                    <button
                      key={opt} type="button" disabled={show}
                      onClick={() => { setPicked(opt); answer(isRight); }}
                      className={`min-h-[52px] rounded-[10px] border-2 px-4 py-3 text-left font-medium ${
                        show && isRight
                          ? 'border-green-700 bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100'
                          : show && picked === opt
                            ? 'border-red-700 bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-100'
                            : 'border-[#C4C6D0] bg-white text-[#191C20] dark:border-[#43474E] dark:bg-[#1D2024] dark:text-[#E2E2E6]'
                      }`}
                    >
                      {opt}{show && isRight ? ' ✓' : show && picked === opt ? ' ✗' : ''}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4">
                {!flipped ? (
                  <button type="button" onClick={() => setFlipped(true)} className={primaryBtn}>Flip card</button>
                ) : (
                  <>
                    <p className="rounded-[10px] bg-[#E8F0FE] p-4 font-medium text-[#191C20] dark:bg-[#004A77] dark:text-[#E2E2E6]">{card.back}</p>
                    {phase === 'question' && (
                      <div className="mt-4 flex flex-wrap gap-3">
                        <button type="button" onClick={() => answer(true)} className={`${btn} bg-green-700 text-white`}>I knew it</button>
                        <button type="button" onClick={() => answer(false)} className={ghostBtn}>Still learning</button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            {phase === 'revealed' && (
              <div className="mt-5">
                <p className="font-semibold text-[#191C20] dark:text-[#E2E2E6]">
                  {lastCorrect ? 'Correct — shield earned.' : `Answer: ${card.correct}`}
                </p>
                {card.explanation && (
                  <p className="mt-1 text-sm text-[#43474E] dark:text-[#C4C6D0]">{card.explanation}</p>
                )}
                <button type="button" onClick={resume} className={`${primaryBtn} mt-4`}>
                  {g.current.lives <= 0 ? 'See results' : 'Keep running'}
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
