import { ArrowRight, CheckCircle2, Code2, HeartPulse, LineChart } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { EditorialImage, TRACK_MEDIA } from '../lib/courseMedia';
import { TRACK_LABELS, type ProgramTrack } from '../types';

interface SectionsPageProps {
  welcome?: boolean;
  reactivated?: boolean;
  onNavigate: (path: string) => void;
}

const SECTION_CARDS: {
  id: ProgramTrack;
  title: string;
  subtitle: string;
  topics: string[];
  icon: typeof HeartPulse;
}[] = [
  {
    id: 'healthcare',
    title: 'Healthcare',
    subtitle: 'Clinical literacy, anatomy, physiology, and medical career exploration.',
    topics: [
      'Healthcare fundamentals & vital signs',
      'Anatomy and physiology systems',
      'Medical terminology word roots',
      '40 separate lesson quizzes & mastery exams',
    ],
    icon: HeartPulse,
  },
  {
    id: 'business',
    title: 'Business',
    subtitle: 'Venture creation, marketing strategy, financial literacy, and leadership.',
    topics: [
      'Entrepreneurship & customer discovery',
      'Marketing & brand positioning',
      'Financial literacy & business management',
      '40 separate lesson quizzes & mastery exams',
    ],
    icon: LineChart,
  },
  {
    id: 'computer-science',
    title: 'Computer Science',
    subtitle: 'Foundational computing with interactive Python, HTML, CSS, and JavaScript.',
    topics: [
      'Computer science fundamentals & algorithms',
      'Hands-on Python & JavaScript exercises',
      'Admin-graded Lesson 20 Coding Exams',
      '40 separate lesson quizzes & mastery exams',
    ],
    icon: Code2,
  },
];

export function SectionsPage({ welcome = false, reactivated = false, onNavigate }: SectionsPageProps) {
  const { user, updateSections } = useAuth();
  const [selected, setSelected] = useState<ProgramTrack[]>(
    user?.selectedSections && user.selectedSections.length > 0
      ? user.selectedSections
      : [user?.trackInterest || 'healthcare'],
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.selectedSections && user.selectedSections.length > 0) {
      setSelected(user.selectedSections);
    }
  }, [user?.selectedSections]);

  const toggleSection = (track: ProgramTrack) => {
    setSavedMsg(null);
    setError(null);
    setSelected((prev) =>
      prev.includes(track) ? prev.filter((item) => item !== track) : [...prev, track],
    );
  };

  const handleOpenTrack = (trackPath: string) => {
    setError(null);
    if (user && user.role === 'student' && selected.length > 0) {
      updateSections(selected).catch(() => {});
    }
    onNavigate(trackPath);
  };

  const handleSaveAndContinue = async (destination?: string) => {
    if (selected.length === 0) {
      setError('Select at least one section to continue.');
      return;
    }
    setError(null);
    if (user && user.role === 'student') {
      setSaving(true);
      try {
        await updateSections(selected);
        setSavedMsg('Your selected sections have been saved to your student profile.');
        if (destination) {
          onNavigate(destination);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to save section preferences.');
      } finally {
        setSaving(false);
      }
    } else if (destination) {
      onNavigate(destination);
    } else {
      onNavigate(`/programs/${selected[0]}`);
    }
  };

  return (
    <div className="min-h-[75vh] bg-[#FAF9F7] py-12 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
            {reactivated
              ? 'Account Reactivated · Quiz History & Certificates Restored'
              : welcome
                ? 'Account Created · Step 3 of 3'
                : 'Heurama · Separate Career-Ready Sections · One Account Covers All'}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-[#111214] sm:text-4xl dark:text-white">
            Select Your Learning Sections
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            {user
              ? `Welcome, ${user.name} (Student ID: ${user.memberNumber}). Your single Heurama membership unlocks Healthcare, Business, and Computer Science—click any section to view all 40 career-ready lessons immediately.`
              : 'Choose one or more sections below to explore career-ready 45–60 min lessons, separate lesson quizzes, interactive coding studios, mastery exams, and verified certificates.'}
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {SECTION_CARDS.map((card, idx) => {
            const Icon = card.icon;
            const media = TRACK_MEDIA[card.id];
            const isSelected = selected.includes(card.id);
            return (
              <motion.div
                key={card.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.07, ease: [0.16, 1, 0.3, 1] }}
                className={`group flex flex-col justify-between overflow-hidden rounded-xl border transition-all duration-200 hover:-translate-y-0.5 ${
                  isSelected
                    ? 'border-[#8C6A36] bg-white ring-2 ring-[#8C6A36]/30 dark:bg-[#15171B]'
                    : 'border-[#E4E2DC] bg-white hover:border-[#8C6A36]/60 dark:border-white/[0.08] dark:bg-[#15171B]'
                }`}
              >
                <div>
                  <EditorialImage
                    src={media.src}
                    alt={media.alt}
                    fallbackTitle={card.title}
                    track={card.id}
                    className="aspect-[16/9] w-full"
                  />

                  <div className="p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Icon className="h-5 w-5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                        <h2 className="font-display text-xl font-bold text-[#111214] dark:text-white">
                          {card.title}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSection(card.id)}
                        aria-pressed={isSelected}
                        className={`inline-flex h-8 items-center gap-1 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-[#111214] text-white dark:bg-[#F4F3EF] dark:text-[#0D0E10]'
                            : 'border border-[#D4D1C9] text-slate-700 hover:border-[#8C6A36] dark:border-white/15 dark:text-slate-200'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Selected
                          </>
                        ) : (
                          'Select'
                        )}
                      </button>
                    </div>

                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{card.subtitle}</p>

                    <ul className="mt-4 space-y-2 border-t border-[#E4E2DC]/70 pt-4 text-xs text-slate-700 dark:border-white/[0.08] dark:text-slate-300">
                      {card.topics.map((topic) => (
                        <li key={topic} className="flex items-start gap-2">
                          <span aria-hidden="true" className="font-mono text-[#8C6A36] dark:text-[#D4B483]">—</span>
                          <span>{topic}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="border-t border-[#E4E2DC]/70 px-6 py-4 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => handleOpenTrack(`/programs/${card.id}`)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111214] hover:text-[#8C6A36] dark:text-[#D4B483]"
                  >
                    Open {card.title}
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>

        {error && (
          <p role="alert" className="mt-5 text-sm font-medium text-rose-700 dark:text-rose-400">
            {error}
          </p>
        )}
        {savedMsg && (
          <p role="status" className="mt-5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            {savedMsg}
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E4E2DC] bg-white p-5 dark:border-white/[0.08] dark:bg-[#15171B]">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Selected Sections</p>
            <p className="mt-0.5 font-display text-sm font-bold text-[#111214] dark:text-white">
              {selected.length > 0 ? selected.map((s) => TRACK_LABELS[s]).join(' · ') : 'None selected'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={saving || selected.length === 0}
              onClick={() => handleSaveAndContinue(selected[0] ? `/programs/${selected[0]}` : '/courses')}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111214] px-5 text-sm font-semibold text-white hover:bg-[#27272A] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
            >
              {saving ? 'Saving...' : 'Save & Enter First Selected Section'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={saving || selected.length === 0}
              onClick={() => handleSaveAndContinue('/dashboard')}
              className="inline-flex h-11 items-center rounded-lg border border-[#D4D1C9] px-5 text-sm font-semibold text-[#111214] hover:bg-[#FAF9F7] dark:border-white/15 dark:text-white dark:hover:bg-white/[0.06]"
            >
              Go to Student Dashboard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
