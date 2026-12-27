import { ArrowLeft, CheckCircle2, Mail, Send } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { LifeVikaInlineSpinner } from '../components/LifeVikaLoader';
import { apiFetch } from '../lib/api';
import { FaqSection } from './FaqPage';

interface ContactPageProps {
  onNavigate?: (path: string) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function ContactPage({ onNavigate }: ContactPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Program Question');
  const [otherTopic, setOtherTopic] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{ id: string; emailForwarded: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const resolvedTopic = topic === 'Other' ? otherTopic.trim() : topic;
    if (topic === 'Other' && resolvedTopic.length < 2) {
      setError('Please enter your custom topic.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSubmittedInfo(null);
    try {
      const res = await apiFetch<{ success: boolean; id: string; emailForwarded?: boolean }>('/api/contact', {
        method: 'POST',
        body: { name, email, topic: resolvedTopic, message },
      });
      setSubmittedInfo({ id: res.id, emailForwarded: Boolean(res.emailForwarded) });
      setName('');
      setEmail('');
      setTopic('Program Question');
      setOtherTopic('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[70vh] bg-[#FAF9F7] py-14 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10">
          <FaqSection
            compact
            collapsible
            defaultOpen={false}
            heading="Check Frequently Asked Questions Before Contacting Us"
            subheading="Click to browse answers about enrollment, 20-lesson courses, Coding Exams, certificates, quiz unlocks, and account reactivation."
          />
        </div>
      </div>

      <div id="contact-form" className="mx-auto grid max-w-5xl grid-cols-1 gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-5">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C6A36] dark:text-[#D4B483]">
            Contact Heurama
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium tracking-[-0.03em] text-[#111214] sm:text-4xl dark:text-[#F4F3EF]">
            Get in touch with our team
          </h1>
          <p className="mt-3.5 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
            Have questions about courses, student accounts, quiz unlocks, certificates, or school partnerships? Send us a message directly.
          </p>

          <div className="mt-8 rounded-2xl border border-[#E4E2DC] bg-white p-6 dark:border-white/[0.08] dark:bg-[#15171B]">
            <div className="flex items-center gap-2.5 text-sm font-medium text-[#111214] dark:text-[#F4F3EF]">
              <Mail className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              <span>Official Support Email</span>
            </div>
            <a
              href="mailto:lifevikasupport@gmail.com"
              className="mt-2 block text-sm font-medium text-[#8C6A36] hover:underline dark:text-[#D4B483]"
            >
              lifevikasupport@gmail.com
            </a>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E4E2DC] bg-white p-6 sm:p-8 lg:col-span-7 dark:border-white/[0.08] dark:bg-[#15171B]">
          <AnimatePresence mode="wait">
            {submittedInfo ? (
              <motion.div
                key="contact-submitted"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                className="space-y-4 py-8 text-center"
              >
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                <h2 className="font-display text-2xl font-medium text-[#111214] dark:text-[#F4F3EF]">
                  Message received
                </h2>
                <p className="text-sm text-[#52525B] dark:text-[#A1A1AA]">
                  Thank you for contacting Heurama. Reference ID:{' '}
                  <span className="font-mono font-medium text-[#111214] dark:text-[#F4F3EF]">{submittedInfo.id}</span>
                </p>
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
                  {submittedInfo.emailForwarded
                    ? 'Your inquiry was sent to lifevikasupport@gmail.com and logged in the Admin / Staff Inbox.'
                    : 'Your inquiry has been logged securely in the Admin / Staff Inbox for review.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSubmittedInfo(null)}
                    className="inline-flex h-10 items-center rounded-full bg-[#111214] px-6 text-xs font-medium text-[#FAF9F7] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                  >
                    Send Another Message
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigate) {
                        onNavigate('/');
                      } else {
                        window.history.pushState({}, '', '/');
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D4D1C9] px-5 text-xs font-medium text-[#111214] hover:border-[#111214] dark:border-white/15 dark:text-[#F4F3EF] dark:hover:border-[#D4B483]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Back to Home
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.form
                key="contact-form-fields"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleSubmit}
                className="space-y-4"
              >
                <div>
                  <label htmlFor="c-name" className="block text-xs font-medium text-[#27272A] dark:text-[#D4D4D8]">
                    Full Name
                  </label>
                  <input
                    id="c-name"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#D4D1C9] bg-[#FAF9F7] px-3.5 text-sm text-[#111214] focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-[#F4F3EF] dark:focus:border-[#D4B483]"
                  />
                </div>

                <div>
                  <label htmlFor="c-email" className="block text-xs font-medium text-[#27272A] dark:text-[#D4D4D8]">
                    Email Address
                  </label>
                  <input
                    id="c-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#D4D1C9] bg-[#FAF9F7] px-3.5 text-sm text-[#111214] focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-[#F4F3EF] dark:focus:border-[#D4B483]"
                  />
                </div>

                <div>
                  <label htmlFor="c-topic" className="block text-xs font-medium text-[#27272A] dark:text-[#D4D4D8]">
                    Topic
                  </label>
                  <select
                    id="c-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#D4D1C9] bg-[#FAF9F7] px-3.5 text-sm text-[#111214] focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-[#F4F3EF] dark:focus:border-[#D4B483]"
                  >
                    <option value="Program Question">Program &amp; Course Question</option>
                    <option value="Certificate Verification">Certificate Status</option>
                    <option value="Student Account Support">Student Account Support</option>
                    <option value="Quiz Lock Appeal">Quiz Lock Review Request</option>
                    <option value="Curriculum Feedback">Curriculum &amp; Quiz Feedback</option>
                    <option value="Partnership">School / Club Partnership</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                {topic === 'Other' && (
                  <div>
                    <label htmlFor="c-other-topic" className="block text-xs font-medium text-[#27272A] dark:text-[#D4D4D8]">
                      Please Specify Topic
                    </label>
                    <input
                      id="c-other-topic"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={otherTopic}
                      onChange={(e) => setOtherTopic(e.target.value)}
                      placeholder="Type your topic..."
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#D4D1C9] bg-[#FAF9F7] px-3.5 text-sm text-[#111214] focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-[#F4F3EF] dark:focus:border-[#D4B483]"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="c-msg" className="block text-xs font-medium text-[#27272A] dark:text-[#D4D4D8]">
                    Message
                  </label>
                  <textarea
                    id="c-msg"
                    required
                    minLength={10}
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#D4D1C9] bg-[#FAF9F7] p-3.5 text-sm text-[#111214] focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-[#F4F3EF] dark:focus:border-[#D4B483]"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[#111214] px-7 text-xs font-medium tracking-[0.02em] text-[#FAF9F7] transition-all duration-200 hover:bg-[#27272A] active:scale-[0.98] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483]"
                >
                  {submitting ? <LifeVikaInlineSpinner /> : <Send className="h-3.5 w-3.5" aria-hidden="true" />}
                  {submitting ? 'Sending...' : 'Submit Message'}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
