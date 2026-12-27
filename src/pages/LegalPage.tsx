interface LegalPageProps {
  mode: 'privacy' | 'terms' | 'disclaimer';
  onNavigate: (path: string) => void;
}

export function LegalPage({ mode, onNavigate }: LegalPageProps) {
  const title =
    mode === 'privacy'
      ? 'Privacy Policy'
      : mode === 'terms'
        ? 'Terms of Use'
        : 'Educational & No-Liability Disclaimer';

  return (
    <div className="min-h-[70vh] bg-[#FAF9F7] py-14 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-4xl rounded-xl border border-[#E4E2DC] bg-white p-7 sm:p-10 dark:border-white/[0.08] dark:bg-[#15171B]">
        <div className="border-b border-[#E4E2DC] pb-6 dark:border-white/[0.08]">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#8C6A36] dark:text-[#D4B483]">
            Heurama · Knowledge Beyond Boundaries
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold text-[#111214] dark:text-white">{title}</h1>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Updated: December 2026 · Independent Platform: Heurama · Contact:{' '}
            <a href="mailto:lifevikasupport@gmail.com" className="font-semibold underline">
              lifevikasupport@gmail.com
            </a>
          </p>
        </div>

        {mode === 'privacy' && (
          <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                1. Overview &amp; Independent Privacy Practices
              </h2>
              <p className="mt-1.5">
                Heurama is an independent, free online self-study platform. This Privacy Policy explains plainly what information we collect, how we use it to operate your account, and the choices you have. We aim to follow good privacy practices inspired by common U.S. standards (including keeping data minimal and avoiding behavioral advertising), though Heurama is an independent educational project and is not a government-certified compliance program or legal advisor.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                2. Information We Collect
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  <strong>Account Details:</strong> Full name (shown on your earned certificates), verified email address, optional school name, assigned numeric Student ID, selected tracks, and salted cryptographic password hashes if you use password login. Plaintext passwords are never stored.
                </li>
                <li>
                  <strong>Learning &amp; Certificate Records:</strong> Enrolled courses, completed lessons, per-lesson quiz results, optional coding submissions, and earned Verified Lesson or Course Certificates synced to your account.
                </li>
                <li>
                  <strong>Assessment Integrity Events:</strong> When you accept a quiz pledge and begin a quiz, basic browser events (such as tab hiding, copy/cut, print, or screen-capture shortcuts) may be logged so administrators can review locked quizzes.
                </li>
                <li>
                  <strong>Contact Inquiries:</strong> Name, email, topic, and message submitted through the Contact page so support can reply via <span className="font-medium">lifevikasupport@gmail.com</span>.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                3. How Information Is Used &amp; No-Sale Statement
              </h2>
              <p className="mt-1.5">
                We use account data only to sign you in, save your progress, issue individual lesson and course certificates, run integrity reviews, sync real-time alerts to platform administrators, and answer support messages. <strong>Heurama does not sell personal information and does not display third-party advertising trackers.</strong>
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                4. Younger Learners &amp; Parental / Educator Guidance
              </h2>
              <p className="mt-1.5">
                Learners under 13 should only use Heurama with direct parent, guardian, or teacher permission and supervision. If a parent or guardian believes a child submitted personal details without permission, please email <span className="font-medium">lifevikasupport@gmail.com</span> so we can review and remove the account.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                5. Security Notice &amp; No Absolute Guarantee
              </h2>
              <p className="mt-1.5">
                We use reasonable technical safeguards including Firebase Authentication, database security rules, salted password hashing, and role-restricted admin tools. However, no online service is 100% immune from outages, bugs, or unauthorized access. You use Heurama at your own discretion and risk, and Heurama assumes no responsibility or liability for service interruptions or third-party cloud outages.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                6. Export, Deactivation &amp; Integrity Records
              </h2>
              <p className="mt-1.5">
                You may export a copy of your account data or deactivate your account anytime via{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard')}
                  className="font-semibold underline text-[#111214] dark:text-[#D4B483]"
                >
                  Dashboard → Account Settings
                </button>
                . Basic quiz-lock and integrity review records may remain retained on file for administrators to protect platform fairness.
              </p>
            </section>
          </div>
        )}

        {mode === 'terms' && (
          <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                1. Acceptance &amp; Independent Self-Study Platform
              </h2>
              <p className="mt-1.5">
                By accessing or using Heurama, you agree to these Terms of Use. Heurama is an independent, non-accredited educational platform provided strictly &ldquo;as is&rdquo; and &ldquo;as available&rdquo; for personal, self-paced learning and exploration.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                2. Accounts &amp; Conduct
              </h2>
              <p className="mt-1.5">
                Maintain one active account per email address and keep your login credentials secure. Do not impersonate others, attempt to bypass platform security or quiz rules, falsify certificates, or interfere with other users or services. Administrators may suspend accounts or mark certificates invalid if rules are violated.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                3. Independent Per-Lesson &amp; Full-Course Certificates
              </h2>
              <p className="mt-1.5">
                Each individual lesson on Heurama includes its own quiz. Passing a single lesson quiz (75%+) earns a separate Verified certificate for that specific lesson — you do not have to finish all 20 lessons to earn a lesson certificate. Completing every lesson, quiz, and optional coding exercise in a course also unlocks an optional full-course certificate. Certificates show your name, the completed lesson or course, date, and <strong>Verified</strong> status only (no scores are printed). They represent completion of Heurama&apos;s independent study checks only and are <strong>not accredited credentials, diplomas, degrees, licenses, or guarantees of academic credit or employment</strong>.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                4. Quiz Integrity &amp; Instant Admin Alerts
              </h2>
              <p className="mt-1.5">
                During active quizzes, switching tabs, copying, printing, or attempting screen capture may lock that specific quiz and immediately notify Heurama Administrators for review. Unrelated unlocked lessons remain accessible while a single lesson lock is reviewed.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                5. Intellectual Property &amp; Acceptable Use
              </h2>
              <p className="mt-1.5">
                You may download and share your own legitimately earned PDF certificates. Platform text, layouts, quiz banks, and branding may not be scraped, resold, or redistributed commercially without permission from Heurama (<span className="font-medium">lifevikasupport@gmail.com</span>).
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                6. NO WARRANTIES, NO RESPONSIBILITY &amp; LIMITATION OF LIABILITY
              </h2>
              <p className="mt-1.5">
                <strong>
                  TO THE MAXIMUM EXTENT PERMITTED BY LAW, HEURAMA AND ITS OPERATORS, CONTRIBUTORS, AND ADMINISTRATORS PROVIDE ALL CONTENT, QUIZZES, CODE SANDBOXES, FLASHCARDS, LINKS, AND CERTIFICATES &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE,&rdquo; WITHOUT ANY WARRANTY OF ANY KIND (EXPRESS OR IMPLIED), INCLUDING ACCURACY, COMPLETENESS, RELIABILITY, MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, OR NON-INFRINGEMENT.
                </strong>{' '}
                Heurama takes no responsibility and assumes zero liability for any errors, omissions, downtime, data loss, code execution results, academic decisions, hiring or admission outcomes, or any direct, indirect, incidental, special, punitive, or consequential damages arising from or related to your use of or reliance on Heurama or any certificate issued here.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                7. Changes &amp; Contact
              </h2>
              <p className="mt-1.5">
                We may update, pause, modify, or discontinue any lesson, feature, or policy at any time without notice. Questions may be sent to{' '}
                <a href="mailto:lifevikasupport@gmail.com" className="font-semibold underline">
                  lifevikasupport@gmail.com
                </a>
                .
              </p>
            </section>
          </div>
        )}

        {mode === 'disclaimer' && (
          <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                1. Independent Informational Resource Only
              </h2>
              <p className="mt-1.5">
                All lessons, flashcards, quizzes, code examples, and references on Heurama are provided solely for general informational and self-directed study purposes. While topics are inspired by publicly available educational frameworks, <strong>Heurama is not affiliated with, endorsed by, sponsored by, or accredited by any Board of Education, school district, university, government agency, or licensing body.</strong>
              </p>
            </section>
            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                2. No Medical, Legal, Financial, or Professional Advice
              </h2>
              <p className="mt-1.5">
                Nothing on Heurama constitutes medical, clinical, diagnostic, legal, financial, tax, investment, cybersecurity, or career advice. Do not rely on any lesson or quiz as a substitute for qualified licensed professionals or official manuals and guidelines.
              </p>
            </section>
            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                3. Non-Accredited Certificate Scope
              </h2>
              <p className="mt-1.5">
                Separate per-lesson and full-course certificates issued by Heurama simply document that a learner passed Heurama&apos;s own online quiz check. They are <strong>not</strong> state licenses, industry certifications, academic transcripts, school credits, or guarantees of competence or employment.
              </p>
            </section>
            <section>
              <h2 className="font-display text-lg font-bold text-[#111214] dark:text-white">
                4. Complete Assumption of Risk &amp; No Responsibility
              </h2>
              <p className="mt-1.5">
                All material is provided strictly &ldquo;as is&rdquo; with no guarantee that information is current, error-free, or complete. You are solely responsible for how you verify, interpret, and use anything on this site. <strong>Heurama takes no responsibility and disclaims all liability for any loss, injury, claim, or outcome arising from use of the platform, its code sandboxes, or its certificates.</strong>
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
