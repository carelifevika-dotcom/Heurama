import { ChevronDown, HelpCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

export const FAQ_ITEMS = [
  {
    q: 'Is Heurama free to use?',
    a: 'Yes. Student accounts, all 120 independent lessons across Healthcare, Business, and Computer Science, flashcards, quizzes, coding sandboxes, and downloadable PDF certificates are free for self-paced learning.',
  },
  {
    q: 'Do I have to finish all 20 lessons to get a certificate?',
    a: 'No. Each individual lesson earns its own separate Verified certificate as soon as you pass that lesson’s quiz (75%+). You can earn 1 lesson certificate or all 20. Completing every lesson, quiz, and optional coding task also unlocks an optional full-course certificate.',
  },
  {
    q: 'Are Heurama certificates accredited or issued by a school board?',
    a: 'No. Heurama is an independent, non-accredited self-study platform. Topics are inspired by publicly available educational frameworks, but Heurama is not affiliated with, endorsed by, or certified by any Board of Education, school, university, government body, or licensing agency. Certificates are provided "as is" and do not grant academic credit or licensure.',
  },
  {
    q: 'Do certificates show my quiz score or verification instructions?',
    a: 'No. Certificates keep things clean and private: they display the Heurama wordmark, Knowledge Beyond Boundaries, your name, the completed lesson or course, issue date, and Verified status only.',
  },
  {
    q: 'Can educators or students use Heurama as supplemental study?',
    a: 'Yes, at their own discretion as an independent study reference. Because Heurama provides all content "as is," teachers and learners should verify facts against their own official course syllabi and institutional requirements.',
  },
  {
    q: 'Do I have to fill out the Join for Free form for every section?',
    a: 'No. One free account unlocks Healthcare, Business, and Computer Science from the same dashboard.',
  },
  {
    q: 'Can I sign in with my Student ID as well as my email?',
    a: 'Yes. Every member receives a unique numeric Student ID. You can sign in using either your email address or Student ID, or use Google Sign-In.',
  },
  {
    q: 'How are Computer Science coding exercises checked?',
    a: 'You can write, run, and test code directly inside the browser sandbox for practice. Required graded exercises in a course can be submitted for optional administrator review when pursuing a full-course certificate.',
  },
  {
    q: 'How do quiz locks and instant admin alerts work?',
    a: 'Each quiz includes an honor pledge. Switching tabs, copying, printing, or triggering screen-capture shortcuts during an active quiz may lock that specific quiz and send an immediate alert to Heurama Administrators for review. Other unlocked lessons remain available.',
  },
  {
    q: 'Does Heurama take responsibility for outcomes or give professional advice?',
    a: 'No. Heurama is strictly for general informational and self-study purposes — not medical, legal, financial, or career advice. All materials and certificates are provided "as is" with no warranty or liability.',
  },
  {
    q: 'How can I export or deactivate my account?',
    a: 'You can export your learning records or deactivate your account anytime inside Dashboard → Account Settings, or email lifevikasupport@gmail.com for assistance.',
  },
  {
    q: 'Does Heurama sell personal data?',
    a: 'No. We do not sell personal information or run third-party advertising trackers. Account details are used solely to operate your profile, saved progress, and certificates.',
  },
];

export function FaqSection({
  heading = 'Frequently Asked Questions',
  subheading = 'Straightforward answers about Knowledge Beyond Boundaries, per-lesson Verified certificates, and independent study.',
  compact = false,
  collapsible = false,
  defaultOpen = true,
}: {
  heading?: string;
  subheading?: string;
  compact?: boolean;
  collapsible?: boolean;
  defaultOpen?: boolean;
}) {
  const [sectionOpen, setSectionOpen] = useState(collapsible ? defaultOpen : true);
  const [openIndex, setOpenIndex] = useState<number | null>(collapsible ? null : 0);

  const handleSelectQuestion = (value: string) => {
    if (value === '') {
      setOpenIndex(null);
      return;
    }
    const idx = Number.parseInt(value, 10);
    if (Number.isFinite(idx) && idx >= 0 && idx < FAQ_ITEMS.length) {
      setSectionOpen(true);
      setOpenIndex(idx);
    }
  };

  if (collapsible) {
    return (
      <div className={compact ? '' : 'mx-auto max-w-3xl px-4 sm:px-6'}>
        <div className="overflow-hidden rounded-xl border border-[#E4E2DC] bg-white dark:border-white/[0.08] dark:bg-[#15171B]">
          <button
            type="button"
            aria-expanded={sectionOpen}
            onClick={() => setSectionOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#FAF9F7]/70 dark:hover:bg-[#132544]/60"
          >
            <div className="flex items-start gap-3">
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
                  Quick Help Dropdown · {FAQ_ITEMS.length} Answers
                </p>
                <h2 className="mt-0.5 font-display text-base font-bold text-[#111214] sm:text-lg dark:text-white">
                  {heading}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{subheading}</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden text-xs font-semibold text-[#111214] sm:inline dark:text-[#D4B483]">
                {sectionOpen ? 'Hide FAQ' : 'View FAQ'}
              </span>
              <ChevronDown
                className={`h-5 w-5 text-[#8C6A36] dark:text-[#D4B483] transition-transform duration-200 ${sectionOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </div>
          </button>

          <AnimatePresence initial={false}>
            {sectionOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="overflow-hidden border-t border-[#E4E2DC] bg-[#FAF9F7]/60 dark:border-white/[0.08] dark:bg-[#0D0E10]/70"
              >
                <div className="space-y-4 p-5">
                  <div>
                    <label
                      htmlFor="contact-faq-dropdown"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Choose a Question from the Dropdown
                    </label>
                    <select
                      id="contact-faq-dropdown"
                      value={openIndex === null ? '' : String(openIndex)}
                      onChange={(e) => handleSelectQuestion(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm font-medium text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
                    >
                      <option value="">Select a question to read the answer...</option>
                      {FAQ_ITEMS.map((item, idx) => (
                        <option key={item.q} value={String(idx)}>
                          {idx + 1}. {item.q}
                        </option>
                      ))}
                    </select>
                  </div>

                  {openIndex !== null && FAQ_ITEMS[openIndex] ? (
                    <div className="rounded-lg border border-[#8C6A36]/50 bg-white p-4 dark:border-[#D4B483]/40 dark:bg-[#15171B]">
                      <p className="font-display text-sm font-bold text-[#111214] dark:text-white">
                        {FAQ_ITEMS[openIndex].q}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {FAQ_ITEMS[openIndex].a}
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {FAQ_ITEMS.map((item, idx) => (
                        <button
                          key={item.q}
                          type="button"
                          onClick={() => setOpenIndex(idx)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#E4E2DC] bg-white px-4 py-2.5 text-left text-xs font-semibold text-[#111214] transition-colors hover:border-[#8C6A36] dark:border-white/[0.08] dark:bg-[#15171B] dark:text-white"
                        >
                          <span>
                            {idx + 1}. {item.q}
                          </span>
                          <ChevronDown className="h-4 w-4 shrink-0 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  return (
    <div className={compact ? '' : 'mx-auto max-w-3xl px-4 sm:px-6'}>
      <p className="text-sm font-semibold text-[#8C6A36] dark:text-[#D4B483]">Help Center</p>
      <h2 className="mt-1 font-display text-2xl font-extrabold text-[#111214] sm:text-3xl dark:text-white">
        {heading}
      </h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{subheading}</p>

      <div className="mt-5">
        <label htmlFor="faq-page-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Jump to a Question
        </label>
        <select
          id="faq-page-select"
          value={openIndex === null ? '' : String(openIndex)}
          onChange={(e) => handleSelectQuestion(e.target.value)}
          className="mt-1.5 h-10 w-full rounded-lg border border-[#D4D1C9] bg-white px-3 text-sm font-medium text-[#111214] dark:border-white/15 dark:bg-[#15171B] dark:text-white"
        >
          <option value="">All Questions (Click any item below)</option>
          {FAQ_ITEMS.map((item, idx) => (
            <option key={item.q} value={String(idx)}>
              {idx + 1}. {item.q}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-5 space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const open = openIndex === idx;
          return (
            <div
              key={item.q}
              className="rounded-xl border border-[#E4E2DC] bg-white dark:border-white/[0.08] dark:bg-[#15171B]"
            >
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenIndex(open ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <span className="font-display text-sm sm:text-base font-bold text-[#111214] dark:text-white">
                  {item.q}
                </span>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-[#8C6A36] dark:text-[#D4B483] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <AnimatePresence initial={false}>
                {open && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    <div className="border-t border-[#E4E2DC]/70 px-5 py-4 text-sm leading-relaxed text-slate-600 dark:border-white/[0.08] dark:text-slate-300">
                      {item.a}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FaqPage() {
  return (
    <div className="min-h-[70vh] bg-[#FAF9F7] py-14 dark:bg-[#0D0E10]">
      <FaqSection />
    </div>
  );
}
