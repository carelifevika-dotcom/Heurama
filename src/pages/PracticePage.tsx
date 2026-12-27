import { useMemo, useState } from 'react';
import { PoweredByQuickLytic } from '../components/PoweredByQuickLytic';
import { useAuth } from '../context/AuthContext';
import {
  derivePracticeDecks,
  derivePracticeQuestions,
  missedQuestions,
  orderReviewQueue,
  readCardMarks,
  shuffled,
  writeCardMark,
  type CardMark,
  type PracticeQuestion,
} from '../lib/quicklyticPractice';

/* Practice hub — Powered by QuickLytic. Non-AI only.
   Practice-missed + lesson review cards are built from the student's own
   graded attempt breakdowns, so answers are only ever shown for questions
   already graded. Nothing here touches grades, locks, or certificates. */

type Tab = 'missed' | 'cards';

const primaryBtn =
  'inline-flex h-11 items-center justify-center rounded-full bg-[#0B57D0] px-6 text-sm font-medium text-white hover:bg-[#0B57D0]/[.92] dark:bg-[#A8C7FA] dark:text-[#062E6F]';
const ghostBtn =
  'inline-flex h-11 items-center justify-center rounded-full border border-[#74777F] px-6 text-sm font-medium text-[#191C20] dark:border-[#8E9099] dark:text-[#E2E2E6]';

export function PracticePage({
  initialTab = 'missed',
  onNavigate,
}: {
  initialTab?: Tab;
  onNavigate: (path: string) => void;
}) {
  const { user, dashboard, loadingAuth } = useAuth();
  const [tab, setTab] = useState<Tab>(initialTab);

  const questions = useMemo(
    () => derivePracticeQuestions(dashboard.quizAttempts || []),
    [dashboard.quizAttempts],
  );
  const missed = useMemo(() => missedQuestions(questions), [questions]);
  const decks = useMemo(
    () => derivePracticeDecks(questions).filter((d) => d.id !== 'all'),
    [questions],
  );

  return (
    <div className="min-h-[75vh] bg-[#F8FAFD] py-10 sm:py-14 dark:bg-[#111418]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <h1 className="font-[Roboto,system-ui,-apple-system,'Segoe_UI',sans-serif] text-[32px] leading-10 font-normal text-[#191C20] dark:text-[#E2E2E6]">
          Practice
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-6 text-[#43474E] dark:text-[#C4C6D0]">
          Redo the questions you missed, flip lesson review cards, or run them in GeoReview.
          Built from quizzes you have already taken — practice never changes a grade.
        </p>
        <PoweredByQuickLytic className="mt-2" />

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('/georeview')}
            className="rounded-[14px] border border-[#C4C6D0] bg-[#10243E] p-5 text-left text-white dark:border-[#43474E]"
          >
            <span className="text-lg font-semibold">GeoReview</span>
            <span className="mt-1 block text-sm text-[#C9D6EE]">
              Runner game with your review questions as checkpoints.
            </span>
            <span className="mt-3 inline-block rounded-full bg-[#C9A227] px-3 py-1 text-xs font-bold text-[#10243E]">
              Play
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('missed')}
            className="rounded-[14px] border border-[#C4C6D0] bg-white p-5 text-left dark:border-[#43474E] dark:bg-[#1D2024]"
          >
            <span className="text-lg font-semibold text-[#191C20] dark:text-[#E2E2E6]">Practice missed</span>
            <span className="mt-1 block text-sm text-[#43474E] dark:text-[#C4C6D0]">
              {user
                ? missed.length > 0
                  ? `${missed.length} question${missed.length === 1 ? '' : 's'} to redo`
                  : 'Nothing missed right now'
                : 'Sign in to see your missed questions'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/wrapped')}
            className="rounded-[14px] border border-[#C4C6D0] bg-white p-5 text-left dark:border-[#43474E] dark:bg-[#1D2024]"
          >
            <span className="text-lg font-semibold text-[#191C20] dark:text-[#E2E2E6]">LifeVika Wrapped</span>
            <span className="mt-1 block text-sm text-[#43474E] dark:text-[#C4C6D0]">
              Your learning year as a story — lessons, quizzes, certificates.
            </span>
          </button>
        </div>

        {!loadingAuth && !user && (
          <div className="mt-8 rounded-[14px] border border-[#C4C6D0] bg-white p-6 dark:border-[#43474E] dark:bg-[#1D2024]">
            <h2 className="text-lg font-semibold text-[#191C20] dark:text-[#E2E2E6]">Sign in to practice your questions</h2>
            <p className="mt-1 text-sm text-[#43474E] dark:text-[#C4C6D0]">
              Practice-missed and lesson review cards come from your own graded quizzes.
              GeoReview&apos;s flashcard bank works as a guest.
            </p>
            <button type="button" onClick={() => onNavigate('/dashboard')} className={`${primaryBtn} mt-4`}>
              Sign in
            </button>
          </div>
        )}

        {user && questions.length === 0 && (
          <div className="mt-8 rounded-[14px] border border-[#C4C6D0] bg-white p-6 dark:border-[#43474E] dark:bg-[#1D2024]">
            <h2 className="text-lg font-semibold text-[#191C20] dark:text-[#E2E2E6]">No practice questions yet</h2>
            <p className="mt-1 text-sm text-[#43474E] dark:text-[#C4C6D0]">
              Take a lesson quiz first. Once it is graded, its questions appear here for practice —
              answers are never shown before a graded quiz.
            </p>
            <button type="button" onClick={() => onNavigate('/quizzes')} className={`${primaryBtn} mt-4`}>
              Go to quizzes
            </button>
          </div>
        )}

        {user && questions.length > 0 && (
          <>
            <div className="mt-8 inline-flex rounded-full border border-[#74777F] p-1 dark:border-[#8E9099]" role="group" aria-label="Practice mode">
              {(
                [
                  ['missed', `Practice missed (${missed.length})`],
                  ['cards', 'Lesson review cards'],
                ] as Array<[Tab, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  aria-pressed={tab === id}
                  className={`h-10 rounded-full px-5 text-sm font-medium ${
                    tab === id
                      ? 'bg-[#C2E7FF] text-[#001D35] dark:bg-[#004A77] dark:text-[#C2E7FF]'
                      : 'text-[#43474E] dark:text-[#C4C6D0]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'missed' ? (
              <PracticeMissed missed={missed} onNavigate={onNavigate} />
            ) : (
              <LessonReviewCards decks={decks} userId={user.id} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function PracticeMissed({
  missed,
  onNavigate,
}: {
  missed: PracticeQuestion[];
  onNavigate: (path: string) => void;
}) {
  const [queue, setQueue] = useState<PracticeQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [options, setOptions] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  const start = () => {
    const q = shuffled(missed);
    setQueue(q);
    setIndex(0);
    setScore(0);
    setDone(false);
    setPicked(null);
    setOptions(q.length ? shuffled(q[0].options) : []);
  };

  if (missed.length === 0) {
    return (
      <div className="mt-6 rounded-[14px] border border-[#C4C6D0] bg-white p-6 dark:border-[#43474E] dark:bg-[#1D2024]">
        <h2 className="text-lg font-semibold text-[#191C20] dark:text-[#E2E2E6]">Nothing missed — nice work</h2>
        <p className="mt-1 text-sm text-[#43474E] dark:text-[#C4C6D0]">
          Your most recent answer to every graded question was correct. Keep them sharp in GeoReview
          or with lesson review cards.
        </p>
        <button type="button" onClick={() => onNavigate('/georeview')} className={`${primaryBtn} mt-4`}>
          Play GeoReview
        </button>
      </div>
    );
  }

  if (!queue) {
    return (
      <div className="mt-6 rounded-[14px] border border-[#C4C6D0] bg-white p-6 dark:border-[#43474E] dark:bg-[#1D2024]">
        <h2 className="text-lg font-semibold text-[#191C20] dark:text-[#E2E2E6]">
          {missed.length} missed question{missed.length === 1 ? '' : 's'} ready
        </h2>
        <p className="mt-1 text-sm text-[#43474E] dark:text-[#C4C6D0]">
          Same questions, shuffled options, instant feedback with the explanation from your graded
          attempt. Practice only — your recorded grades do not change.
        </p>
        <button type="button" onClick={start} className={`${primaryBtn} mt-4`}>
          Start practice
        </button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mt-6 rounded-[14px] border border-[#C4C6D0] bg-white p-6 dark:border-[#43474E] dark:bg-[#1D2024]">
        <h2 className="text-lg font-semibold text-[#191C20] dark:text-[#E2E2E6]">
          Practice done — {score}/{queue.length} correct this time
        </h2>
        <p className="mt-1 text-sm text-[#43474E] dark:text-[#C4C6D0]">
          {score === queue.length
            ? 'Every missed question fixed in practice. Retake the graded quiz when you are ready.'
            : 'Run it again, or flip the lesson review cards to lock in the ones still shaky.'}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={start} className={primaryBtn}>Practice again</button>
          <button type="button" onClick={() => onNavigate('/georeview')} className={ghostBtn}>GeoReview</button>
        </div>
      </div>
    );
  }

  const current = queue[index];
  const correctText = current.options[current.correctIndex];
  const revealed = picked !== null;

  const next = () => {
    if (index + 1 >= queue.length) {
      setDone(true);
      return;
    }
    const n = index + 1;
    setIndex(n);
    setPicked(null);
    setOptions(shuffled(queue[n].options));
  };

  return (
    <section className="mt-6 rounded-[14px] border border-[#C4C6D0] bg-white p-6 dark:border-[#43474E] dark:bg-[#1D2024]" aria-live="polite">
      <p className="text-sm font-semibold text-[#0B57D0] dark:text-[#A8C7FA]">
        Question {index + 1} of {queue.length} · {current.lessonTitle ? `Lesson: ${current.lessonTitle}` : current.quizTitle}
        {current.timesMissed > 1 ? ` · missed ${current.timesMissed} times` : ''}
      </p>
      <h2 className="mt-2 text-xl font-semibold text-[#191C20] dark:text-[#E2E2E6]">{current.prompt}</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {options.map((opt) => {
          const isRight = opt === correctText;
          return (
            <button
              key={opt}
              type="button"
              disabled={revealed}
              onClick={() => {
                setPicked(opt);
                if (isRight) setScore((s) => s + 1);
              }}
              className={`min-h-[52px] rounded-[10px] border-2 px-4 py-3 text-left font-medium ${
                revealed && isRight
                  ? 'border-green-700 bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100'
                  : revealed && picked === opt
                    ? 'border-red-700 bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-100'
                    : 'border-[#C4C6D0] bg-white text-[#191C20] dark:border-[#43474E] dark:bg-[#1D2024] dark:text-[#E2E2E6]'
              }`}
            >
              {opt}{revealed && isRight ? ' ✓' : revealed && picked === opt ? ' ✗' : ''}
            </button>
          );
        })}
      </div>
      {revealed && (
        <div className="mt-5">
          <p className="font-semibold text-[#191C20] dark:text-[#E2E2E6]">
            {picked === correctText ? 'Correct this time.' : `Correct answer: ${correctText}`}
          </p>
          {current.explanation && (
            <p className="mt-1 text-sm text-[#43474E] dark:text-[#C4C6D0]">{current.explanation}</p>
          )}
          <button type="button" onClick={next} className={`${primaryBtn} mt-4`}>
            {index + 1 >= queue.length ? 'See practice results' : 'Next question'}
          </button>
        </div>
      )}
    </section>
  );
}

function LessonReviewCards({
  decks,
  userId,
}: {
  decks: ReturnType<typeof derivePracticeDecks>;
  userId: string;
}) {
  const usableDecks = decks.filter((d) => d.questions.length > 0);
  const [deckId, setDeckId] = useState<string>('');
  const deck = usableDecks.find((d) => d.id === deckId) ?? usableDecks[0];
  const [marks, setMarks] = useState<Record<string, CardMark>>(() => readCardMarks(userId));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [sessionOrder, setSessionOrder] = useState<PracticeQuestion[] | null>(null);

  const queue = useMemo(() => {
    if (!deck) return [];
    return sessionOrder && sessionOrder[0] && deck.questions.some((q) => q.id === sessionOrder[0].id)
      ? sessionOrder
      : orderReviewQueue(deck.questions, marks);
    // sessionOrder intentionally frozen per deck selection; marks reorder on restart
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck?.id, sessionOrder]);

  if (!deck) {
    return (
      <p className="mt-6 text-sm text-[#43474E] dark:text-[#C4C6D0]">
        No lesson decks yet — graded quiz questions become review cards here.
      </p>
    );
  }

  const card = queue[Math.min(index, queue.length - 1)];
  const knownCount = deck.questions.filter((q) => marks[q.id] === 'know').length;
  const learningCount = deck.questions.filter((q) => marks[q.id] === 'learning').length;

  const mark = (m: CardMark) => {
    setMarks(writeCardMark(userId, card.id, m));
    setFlipped(false);
    setIndex((i) => (i + 1) % queue.length);
  };

  const restart = () => {
    setSessionOrder(orderReviewQueue(deck.questions, readCardMarks(userId)));
    setIndex(0);
    setFlipped(false);
  };

  return (
    <section className="mt-6" aria-live="polite">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-semibold text-[#191C20] dark:text-[#E2E2E6]" htmlFor="review-deck">Deck</label>
        <select
          id="review-deck"
          value={deck.id}
          onChange={(e) => { setDeckId(e.target.value); setSessionOrder(null); setIndex(0); setFlipped(false); }}
          className="h-11 rounded-full border border-[#74777F] bg-white px-4 text-sm text-[#191C20] dark:border-[#8E9099] dark:bg-[#1D2024] dark:text-[#E2E2E6]"
        >
          {usableDecks.map((d) => (
            <option key={d.id} value={d.id}>{d.title} · {d.questions.length} cards</option>
          ))}
        </select>
        <span className="text-sm text-[#43474E] dark:text-[#C4C6D0]">
          {knownCount} known · {learningCount} still learning · still-learning cards come first
        </span>
        <button type="button" onClick={restart} className={ghostBtn}>Restart queue</button>
      </div>

      <div className="mt-4 rounded-[14px] border border-[#C4C6D0] bg-white p-6 dark:border-[#43474E] dark:bg-[#1D2024]">
        <p className="text-sm font-semibold text-[#0B57D0] dark:text-[#A8C7FA]">
          Card {Math.min(index + 1, queue.length)} of {queue.length}
          {marks[card.id] === 'learning' ? ' · still learning' : marks[card.id] === 'know' ? ' · known' : ''}
        </p>
        <h2 className="mt-2 text-xl font-semibold text-[#191C20] dark:text-[#E2E2E6]">{card.prompt}</h2>
        {!flipped ? (
          <button type="button" onClick={() => setFlipped(true)} className={`${primaryBtn} mt-5`}>
            Flip card
          </button>
        ) : (
          <>
            <p className="mt-4 rounded-[10px] bg-[#E8F0FE] p-4 font-medium text-[#191C20] dark:bg-[#004A77] dark:text-[#E2E2E6]">
              {card.options[card.correctIndex]}
            </p>
            {card.explanation && (
              <p className="mt-2 text-sm text-[#43474E] dark:text-[#C4C6D0]">{card.explanation}</p>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={() => mark('know')} className="inline-flex h-11 items-center justify-center rounded-full bg-green-700 px-6 text-sm font-medium text-white">
                I know this
              </button>
              <button type="button" onClick={() => mark('learning')} className={ghostBtn}>
                Still learning
              </button>
            </div>
          </>
        )}
      </div>
      <p className="mt-2 text-sm text-[#43474E] dark:text-[#C4C6D0]">
        Front is the quiz question, back is its correct answer from your graded attempt.
        Your know / still-learning marks are saved on this device.
      </p>
    </section>
  );
}
