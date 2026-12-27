import { useEffect, useMemo, useState } from 'react';
import { PoweredByQuickLytic } from './PoweredByQuickLytic';
import { apiFetch } from '../lib/api';

/* Admin item analysis — Powered by QuickLytic. Pure math over graded
   attempt breakdowns: per-question % correct and option distribution.
   This is data for the admin, NOT AI grading — admin grading of coding
   work is unchanged, and no AI runs anywhere in LifeVika. */

interface ItemQuestion {
  questionId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  answered: number;
  correct: number;
  percentCorrect: number;
  optionCounts: number[];
}

interface ItemQuiz {
  quizId: string;
  quizTitle: string;
  scope?: 'course' | 'lesson';
  lessonTitle?: string;
  attempts: number;
  avgScore: number;
  questions: ItemQuestion[];
}

interface ItemAnalysisResponse {
  totalAttempts: number;
  attemptsWithBreakdown: number;
  totalAnswers: number;
  quizzes: ItemQuiz[];
  mostMissed: Array<{
    quizTitle: string;
    prompt: string;
    percentCorrect: number;
    answered: number;
  }>;
}

export function AdminItemAnalysis({ token }: { token: string | null }) {
  const [data, setData] = useState<ItemAnalysisResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [quizFilter, setQuizFilter] = useState('all');
  const [sort, setSort] = useState<'hardest' | 'easiest' | 'most-answered'>('hardest');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<ItemAnalysisResponse>('/api/admin/item-analysis', { token })
      .then((res) => { if (active) setData(res); })
      .catch((err: unknown) => {
        if (!active) return;
        const status = (err as { status?: number })?.status;
        setError(
          status === 404
            ? 'Item analysis is not available on the server yet — it ships with the latest LifeVika server deploy. Nothing is being guessed in the meantime.'
            : 'Could not load item analysis right now. Try Refresh Data above.',
        );
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const visibleQuizzes = useMemo(() => {
    if (!data) return [];
    const quizzes = quizFilter === 'all' ? data.quizzes : data.quizzes.filter((q) => q.quizId === quizFilter);
    return quizzes.map((quiz) => ({
      ...quiz,
      questions: [...quiz.questions].sort((a, b) =>
        sort === 'hardest'
          ? a.percentCorrect - b.percentCorrect || b.answered - a.answered
          : sort === 'easiest'
            ? b.percentCorrect - a.percentCorrect || b.answered - a.answered
            : b.answered - a.answered,
      ),
    }));
  }, [data, quizFilter, sort]);

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-medium text-[#191C20] dark:text-[#E2E2E6]">
            Question item analysis
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#43474E] dark:text-[#C4C6D0]">
            Per-question percent correct and how students split across the options, computed from
            graded attempts. Use it to spot questions that may be confusing or mis-keyed.
            This is reporting only — grading stays with admins.
          </p>
          <PoweredByQuickLytic className="mt-1" />
        </div>
      </div>

      {loading && <p className="mt-6 text-sm text-[#43474E] dark:text-[#C4C6D0]">Loading item analysis…</p>}
      {error && (
        <p className="mt-6 rounded-[12px] border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200">
          {error}
        </p>
      )}

      {data && !loading && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              ['Graded attempts analyzed', String(data.attemptsWithBreakdown)],
              ['Answers counted', String(data.totalAnswers)],
              ['Quizzes with data', String(data.quizzes.length)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-[12px] bg-[#F2F4F8] p-5 dark:bg-[#191C20]">
                <p className="text-xs font-medium text-[#43474E] dark:text-[#C4C6D0]">{label}</p>
                <p className="mt-1 text-3xl font-semibold text-[#191C20] dark:text-[#E2E2E6]">{value}</p>
              </div>
            ))}
          </div>
          {data.attemptsWithBreakdown < data.totalAttempts && (
            <p className="mt-2 text-xs text-[#74777F] dark:text-[#8E9099]">
              {data.totalAttempts - data.attemptsWithBreakdown} older attempt(s) have no stored
              per-question breakdown and are not counted here.
            </p>
          )}

          {data.quizzes.length === 0 ? (
            <p className="mt-6 rounded-[12px] border border-[#C4C6D0] bg-white p-5 text-sm text-[#43474E] dark:border-[#43474E] dark:bg-[#1D2024] dark:text-[#C4C6D0]">
              No graded attempts with per-question data yet. Once students submit quizzes, the
              hardest questions and option splits appear here.
            </p>
          ) : (
            <>
              {data.mostMissed.length > 0 && (
                <div className="mt-6 rounded-[12px] border border-[#C4C6D0] bg-white p-5 dark:border-[#43474E] dark:bg-[#1D2024]">
                  <h3 className="font-display text-base font-medium text-[#191C20] dark:text-[#E2E2E6]">
                    Most-missed questions
                  </h3>
                  <ol className="mt-3 space-y-3">
                    {data.mostMissed.map((item, i) => (
                      <li key={`${item.quizTitle}-${i}`} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E0E2E7] pb-3 last:border-0 dark:border-[#33363B]">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#191C20] dark:text-[#E2E2E6]">{item.prompt}</p>
                          <p className="text-xs text-[#74777F] dark:text-[#8E9099]">{item.quizTitle} · {item.answered} answers</p>
                        </div>
                        <span className={`rounded-full px-3 py-1 text-xs font-bold ${item.percentCorrect < 50 ? 'bg-[#F9DEDC] text-[#B3261E] dark:bg-[#8C1D18] dark:text-[#F9DEDC]' : 'bg-[#FFEFD5] text-[#7A4A00] dark:bg-[#4A3200] dark:text-[#FFD48A]'}`}>
                          {item.percentCorrect}% correct
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <label className="text-sm font-semibold text-[#191C20] dark:text-[#E2E2E6]" htmlFor="item-quiz-filter">Quiz</label>
                <select
                  id="item-quiz-filter"
                  value={quizFilter}
                  onChange={(e) => setQuizFilter(e.target.value)}
                  className="h-10 max-w-full rounded-full border border-[#74777F] bg-white px-4 text-sm text-[#191C20] dark:border-[#8E9099] dark:bg-[#1D2024] dark:text-[#E2E2E6]"
                >
                  <option value="all">All quizzes with data</option>
                  {data.quizzes.map((q) => (
                    <option key={q.quizId} value={q.quizId}>
                      {q.lessonTitle ? `Lesson: ${q.lessonTitle}` : q.quizTitle} ({q.attempts} attempts)
                    </option>
                  ))}
                </select>
                <label className="text-sm font-semibold text-[#191C20] dark:text-[#E2E2E6]" htmlFor="item-sort">Sort questions</label>
                <select
                  id="item-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="h-10 rounded-full border border-[#74777F] bg-white px-4 text-sm text-[#191C20] dark:border-[#8E9099] dark:bg-[#1D2024] dark:text-[#E2E2E6]"
                >
                  <option value="hardest">Hardest first</option>
                  <option value="easiest">Easiest first</option>
                  <option value="most-answered">Most answered</option>
                </select>
              </div>

              <div className="mt-6 space-y-8">
                {visibleQuizzes.map((quiz) => (
                  <div key={quiz.quizId}>
                    <h3 className="font-display text-base font-medium text-[#191C20] dark:text-[#E2E2E6]">
                      {quiz.lessonTitle ? `Lesson: ${quiz.lessonTitle}` : quiz.quizTitle}
                      <span className="ml-2 text-sm font-normal text-[#74777F] dark:text-[#8E9099]">
                        {quiz.attempts} attempts · average {quiz.avgScore}%
                      </span>
                    </h3>
                    <div className="mt-3 space-y-4">
                      {quiz.questions.map((q) => (
                        <article key={q.questionId} className="rounded-[12px] border border-[#C4C6D0] bg-white p-5 dark:border-[#43474E] dark:bg-[#1D2024]">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="max-w-3xl text-sm font-medium text-[#191C20] dark:text-[#E2E2E6]">{q.prompt}</p>
                            <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${q.percentCorrect < 50 ? 'bg-[#F9DEDC] text-[#B3261E] dark:bg-[#8C1D18] dark:text-[#F9DEDC]' : q.percentCorrect < 75 ? 'bg-[#FFEFD5] text-[#7A4A00] dark:bg-[#4A3200] dark:text-[#FFD48A]' : 'bg-[#D3E8D2] text-[#14532D] dark:bg-[#14532D] dark:text-[#D3E8D2]'}`}>
                              {q.percentCorrect}% correct · {q.correct}/{q.answered}
                            </span>
                          </div>
                          <div className="mt-3 space-y-2">
                            {q.options.map((option, optionIndex) => {
                              const count = q.optionCounts[optionIndex] ?? 0;
                              const pct = q.answered > 0 ? Math.round((count / q.answered) * 100) : 0;
                              const isCorrect = optionIndex === q.correctIndex;
                              return (
                                <div key={optionIndex} className="flex items-center gap-3 text-sm">
                                  <span className={`w-40 shrink-0 truncate sm:w-64 ${isCorrect ? 'font-semibold text-[#14532D] dark:text-[#A6D8A8]' : 'text-[#43474E] dark:text-[#C4C6D0]'}`} title={option}>
                                    {option}{isCorrect ? ' ✓' : ''}
                                  </span>
                                  <span className="h-3 flex-1 overflow-hidden rounded-full bg-[#E0E2E7] dark:bg-[#33363B]">
                                    <span
                                      className="block h-full rounded-full"
                                      style={{ width: `${pct}%`, backgroundColor: isCorrect ? '#2E7D32' : '#C9A227' }}
                                    />
                                  </span>
                                  <span className="w-16 shrink-0 text-right tabular-nums text-[#43474E] dark:text-[#C4C6D0]">
                                    {pct}% ({count})
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
