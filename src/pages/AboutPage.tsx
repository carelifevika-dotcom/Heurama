import { ArrowRight, Award, BookOpen, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { HeuramaLogo } from '../components/Navbar';
import { EditorialImage, HERO_CAMPUS_MEDIA } from '../lib/courseMedia';

interface AboutPageProps {
  onNavigate: (path: string) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <div className="bg-[#FAF9F7] dark:bg-[#0D0E10]">
      <section className="border-b border-[#E4E2DC] py-16 sm:py-24 dark:border-white/[0.08]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className="lg:col-span-6"
          >
            <div className="flex flex-col items-start gap-4">
              <HeuramaLogo className="h-6 sm:h-7" />
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.26em] text-[#8C6A36] dark:text-[#D4B483]">
                Knowledge Beyond Boundaries
              </p>
            </div>
            <h1 className="mt-4 font-display text-3xl font-medium tracking-[-0.03em] text-[#111214] sm:text-5xl dark:text-[#F4F3EF] text-balance">
              Independent learning, one lesson and certificate at a time.
            </h1>
            <p className="mt-5 text-[15px] leading-[1.7] text-[#52525B] dark:text-[#A1A1AA]">
              Heurama is an independent, free online learning platform covering introductory topics in healthcare, business, and computer science—built to make structured self-paced study accessible without paywalls.
            </p>
            <p className="mt-4 text-[15px] leading-[1.7] text-[#52525B] dark:text-[#A1A1AA]">
              Every single lesson awards its own separate Verified PDF certificate when you pass that lesson&rsquo;s quiz. You do not need to finish all 20 lessons in a course to earn a certificate for a lesson you complete.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/courses')}
                className="group inline-flex h-11 items-center gap-2 rounded-full bg-[#111214] px-6 text-xs font-medium tracking-[0.02em] text-[#FAF9F7] transition-all duration-200 hover:bg-[#27272A] active:scale-[0.98] dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483]"
              >
                Explore All Courses
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="inline-flex h-11 items-center rounded-full border border-[#D4D1C9] px-6 text-xs font-medium text-[#111214] transition-all duration-200 hover:border-[#111214] active:scale-[0.98] dark:border-white/15 dark:text-[#F4F3EF] dark:hover:border-[#D4B483] dark:hover:text-[#D4B483]"
              >
                Contact Our Team
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1, ease: EASE_OUT }}
            className="lg:col-span-6"
          >
            <div className="overflow-hidden rounded-2xl border border-[#E4E2DC] dark:border-white/[0.1]">
              <EditorialImage
                src={HERO_CAMPUS_MEDIA.src}
                alt={HERO_CAMPUS_MEDIA.alt}
                fallbackTitle="Heurama Institutional Curriculum"
                className="aspect-[16/10] w-full"
              />
            </div>

            <div className="mt-7 divide-y divide-[#E4E2DC] border-t border-[#E4E2DC] dark:divide-white/[0.08] dark:border-white/[0.08]">
              <div className="py-4">
                <p className="font-display text-sm font-medium text-[#111214] dark:text-[#D4B483]">
                  01 · Member-Only Lessons &amp; Per-Lesson Assessments
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                  Registered student accounts track verified lesson completion, coding practice, 120 separate lesson checks, and mastery assessments.
                </p>
              </div>
              <div className="py-4">
                <p className="font-display text-sm font-medium text-[#111214] dark:text-[#D4B483]">
                  02 · Strict Academic Integrity Enforcement
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                  Every quiz requires signing an academic integrity pledge. Leaving the quiz, copying, or screenshotting locks the quiz at 0%, retains a permanent record on file, and alerts administrators.
                </p>
              </div>
              <div className="py-4">
                <p className="font-display text-sm font-medium text-[#111214] dark:text-[#D4B483]">
                  03 · Proprietary Educational Materials
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                  Copying, distributing, or sharing Heurama content without written permission is prohibited, and Heurama reserves the right to suspend accounts or certificates.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="bg-[#F2F1EE]/50 py-20 dark:bg-[#111215]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C6A36] dark:text-[#D4B483]">
            Methodology
          </p>
          <h2 className="mt-2 font-display text-3xl font-medium tracking-[-0.025em] text-[#111214] dark:text-[#F4F3EF]">
            How each course works
          </h2>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="mt-10 grid grid-cols-1 gap-10 border-t border-[#E4E2DC] pt-10 md:grid-cols-3 dark:border-white/[0.08]"
          >
            <div>
              <BookOpen className="h-5 w-5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              <h3 className="mt-4 font-display text-xl font-medium text-[#111214] dark:text-[#F4F3EF]">01. Study</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                Standalone lessons break down clinical concepts, financial mechanics, and computer science fundamentals with clear explanations and citations.
              </p>
            </div>
            <div>
              <ShieldCheck className="h-5 w-5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              <h3 className="mt-4 font-display text-xl font-medium text-[#111214] dark:text-[#F4F3EF]">02. Assess</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                A dedicated quiz follows every lesson, alongside mastery exams and interactive coding labs that reinforce understanding immediately.
              </p>
            </div>
            <div>
              <Award className="h-5 w-5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              <h3 className="mt-4 font-display text-xl font-medium text-[#111214] dark:text-[#F4F3EF]">03. Earn</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                Each completed lesson earns its own separate Verified Heurama certificate — no need to finish an entire course before documenting progress.
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="border-t border-[#E4E2DC] bg-[#FAF9F7] py-20 dark:border-white/[0.08] dark:bg-[#0D0E10]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="border-b border-[#E4E2DC] pb-8 dark:border-white/[0.08]">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C6A36] dark:text-[#D4B483]">
              Educational Reference Topics
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-[-0.025em] text-[#111214] dark:text-[#F4F3EF]">
              Organized around common public frameworks
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
              Lessons explore foundational subjects inspired by publicly available educational frameworks. Heurama is an independent platform — not affiliated with, endorsed by, or accredited by any Board of Education, school, or university.
            </p>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#E4E2DC] border-b border-[#E4E2DC] md:grid-cols-2 md:divide-x md:divide-y-0 lg:grid-cols-4 dark:divide-white/[0.08] dark:border-white/[0.08]">
            <div className="py-8 md:px-6 first:md:pl-0">
              <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#8C6A36] dark:text-[#D4B483]">
                01 · NCHSE &amp; NGSS HS-LS1
              </p>
              <h3 className="mt-2.5 font-display text-base font-medium text-[#111214] dark:text-[#F4F3EF]">
                Healthcare Science
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                National Health Science Standards and NGSS High School Life Sciences covering anatomy, homeostasis, infection prevention, SBAR handoffs, and clinical ethics.
              </p>
            </div>
            <div className="py-8 md:px-6">
              <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#8C6A36] dark:text-[#D4B483]">
                02 · NBEA &amp; JUMP$TART
              </p>
              <h3 className="mt-2.5 font-display text-base font-medium text-[#111214] dark:text-[#F4F3EF]">
                Business &amp; Personal Finance
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                National Business Education and Jump$tart K–12 Financial Literacy frameworks spanning venture discovery, GAAP accounting statements, cash flow, and compounding.
              </p>
            </div>
            <div className="py-8 md:px-6">
              <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#8C6A36] dark:text-[#D4B483]">
                03 · CSTA 3A/3B &amp; WCAG 2.2
              </p>
              <h3 className="mt-2.5 font-display text-base font-medium text-[#111214] dark:text-[#F4F3EF]">
                Computer Science &amp; Web
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                CSTA K–12 Level 3A/3B and ISTE standards covering algorithmic problem solving, Python, JavaScript DOM, semantic HTML/CSS, and OWASP security foundations.
              </p>
            </div>
            <div className="py-8 md:px-6 last:md:pr-0">
              <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#8C6A36] dark:text-[#D4B483]">
                04 · CCSS &amp; CTE RUBRICS
              </p>
              <h3 className="mt-2.5 font-display text-base font-medium text-[#111214] dark:text-[#F4F3EF]">
                Technical &amp; Quantitative Rigor
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                Common Core technical literacy and quantitative modeling baked into all 120 separate 20-question lesson checks and 6 cumulative Course Mastery Exams.
              </p>
            </div>
          </div>

          <div className="mt-10 rounded-2xl border border-[#E4E2DC] bg-white p-7 dark:border-white/[0.08] dark:bg-[#15171B]">
            <h3 className="font-display text-base font-medium text-[#111214] dark:text-[#F4F3EF]">
              Independence, Accuracy &amp; No-Liability Notice
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
              Each Heurama certificate confirms completion of an individual Heurama lesson (or full course, if completed) inside this platform and is labeled Verified. Heurama is an independent educational resource and is not accredited by, affiliated with, or endorsed by any Board of Education, school, university, employer, or licensing agency. All materials, quizzes, code tools, and certificates are provided &ldquo;as is&rdquo; without warranties of any kind. To the fullest extent permitted by law, Heurama assumes no responsibility or liability for any errors, omissions, academic outcomes, career decisions, or damages arising from use of this site.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
