import { Layers, Sparkles, Volume2 } from 'lucide-react';
import { FlashcardDeckView } from '../components/FlashcardDeckView';

interface FlashcardsPageProps {
  initialCourseId?: string;
  onNavigate: (path: string) => void;
}

export function FlashcardsPage({ initialCourseId = 'all', onNavigate }: FlashcardsPageProps) {
  return (
    <div className="min-h-[75vh] bg-[#FAF9F7] py-12 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#8C6A36] dark:text-[#D4B483]">
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>Active Recall &amp; Spaced Repetition</span>
          </div>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-[#111214] sm:text-4xl dark:text-white">
            Digital Flashcards &amp; Audio Pronunciation
          </h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Reinforce core vocabulary, clinical and financial formulas, and programming syntax across Healthcare, Business, and Computer Science using SM-2 scheduled review intervals and spoken audio pronunciation.
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Volume2 className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              Audio pronunciation on front &amp; back
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Sparkles className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              SM-2 scheduled intervals synced to your account
            </span>
          </div>
        </div>

        <div className="mt-8">
          <FlashcardDeckView initialCourseId={initialCourseId} onNavigate={onNavigate} />
        </div>
      </div>
    </div>
  );
}
