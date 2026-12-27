import { Award, CheckCircle2, Search, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CertificateCard } from '../components/CertificateCard';
import { LifeVikaInlineSpinner } from '../components/LifeVikaLoader';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { verifyCertificateInRegistry } from '../lib/firestoreSync';

interface CertificatesPageProps {
  onNavigate: (path: string) => void;
}

interface VerifiedCertResponse {
  valid: boolean;
  found?: boolean;
  message: string;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function CertificatesPage({ onNavigate }: CertificatesPageProps) {
  const { user, dashboard } = useAuth();
  const [certQuery, setCertQuery] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [lookupResult, setLookupResult] = useState<VerifiedCertResponse | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [printingCertId, setPrintingCertId] = useState<string | null>(null);

  const handlePrintCert = (certId: string) => {
    setPrintingCertId(certId);
    document.body.classList.add('printing-certificate');
    const cleanup = () => {
      document.body.classList.remove('printing-certificate');
      setPrintingCertId(null);
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 80);
  };

  const runVerification = useCallback(async (idToVerify: string) => {
    const cleaned = idToVerify.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
    if (!cleaned) return;
    setVerifying(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await apiFetch<VerifiedCertResponse>(
        `/api/certificates/verify/${encodeURIComponent(cleaned)}`,
      );
      if (!res.valid && !res.found) {
        const reg = await verifyCertificateInRegistry(cleaned);
        if (reg.found) {
          setLookupResult({
            valid: reg.active,
            found: true,
            message: reg.active ? 'Verified Active Heurama Certificate' : 'Heurama Certificate is Not Valid.',
          });
          return;
        }
      }
      setLookupResult(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setLookupError(err.message);
        return;
      }
      const reg = await verifyCertificateInRegistry(cleaned);
      if (reg.found) {
        setLookupResult({
          valid: reg.active,
          found: true,
          message: reg.active ? 'Verified Active Heurama Certificate' : 'Heurama Certificate is Not Valid.',
        });
      } else {
        setLookupError(err instanceof Error ? err.message : 'Unable to verify certificate ID.');
      }
    } finally {
      setVerifying(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const paramId = new URLSearchParams(window.location.search).get('id');
    if (paramId && paramId.trim()) {
      const cleaned = paramId.trim().replace(/^#+/, '').replace(/\s+/g, '').toUpperCase();
      setCertQuery(cleaned);
      void runVerification(cleaned);
    }
  }, [runVerification]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runVerification(certQuery);
  };

  return (
    <div className="min-h-[70vh] bg-[#FAF9F7] py-14 sm:py-16 dark:bg-[#0D0E10]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="no-print">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-[#8C6A36] dark:text-[#D4B483]">
            Credentials
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium tracking-[-0.03em] text-[#111214] sm:text-4xl dark:text-[#F4F3EF]">
            Heurama Certificates
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
            Each lesson earns its own separate Verified certificate as soon as you pass that lesson&apos;s quiz (75%+) — you do not have to finish all 20 lessons. Completing every lesson and requirement in a course also unlocks an optional full-course certificate. All certificates show Verified status only, with no quiz scores printed.
          </p>
        </div>

        {/* Privacy-Preserving Public Verification Lookup */}
        <section className="no-print mt-10 rounded-2xl border border-[#E4E2DC] bg-white p-6 sm:p-8 dark:border-white/[0.08] dark:bg-[#15171B]">
          <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-[#111214] dark:text-[#F4F3EF]">
            Check Certificate Status
          </h2>
          <p className="mt-1.5 text-xs text-[#71717A] dark:text-[#A1A1AA]">
            Enter a Heurama Certificate ID to confirm whether it is currently Verified. Personal details and scores are kept private.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" aria-hidden="true" />
              <input
                type="text"
                value={certQuery}
                onChange={(e) => setCertQuery(e.target.value)}
                placeholder="Enter Certificate ID"
                aria-label="Certificate ID"
                className="h-11 w-full rounded-full border border-[#D4D1C9] bg-[#FAF9F7] pl-10 pr-4 font-mono text-sm text-[#111214] uppercase placeholder:normal-case focus:border-[#8C6A36] focus:outline-none dark:border-white/15 dark:bg-[#0D0E10] dark:text-[#F4F3EF] dark:focus:border-[#D4B483]"
              />
            </div>
            <button
              type="submit"
              disabled={verifying}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#111214] px-7 text-xs font-medium tracking-[0.02em] text-[#FAF9F7] transition-all duration-200 hover:bg-[#27272A] active:scale-[0.98] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#0D0E10] dark:hover:bg-[#D4B483] whitespace-nowrap shrink-0"
            >
              {verifying && <LifeVikaInlineSpinner />}
              {verifying ? 'Checking...' : 'Check Status'}
            </button>
          </form>

          <AnimatePresence mode="wait">
            {lookupError && (
              <motion.div
                key="cert-lookup-error"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                role="alert"
                className="mt-5 flex items-center gap-2.5 rounded-xl border border-rose-300/70 bg-rose-50/80 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200"
              >
                <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{lookupError}</span>
              </motion.div>
            )}

            {lookupResult && (
              <motion.div
                key={`cert-lookup-res-${lookupResult.valid}`}
                initial={{ opacity: 0, y: 6, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                role="status"
                className={`mt-6 flex items-center gap-3 rounded-xl border p-5 ${
                  lookupResult.valid
                    ? 'border-[#8C6A36]/40 bg-[#8C6A36]/[0.06] dark:border-[#D4B483]/40 dark:bg-[#D4B483]/[0.08]'
                    : 'border-rose-300/70 bg-rose-50/80 dark:border-rose-900/50 dark:bg-rose-950/30'
                }`}
              >
                {lookupResult.valid ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                ) : (
                  <XCircle className="h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" aria-hidden="true" />
                )}
                <span className="font-display text-base font-medium text-[#111214] dark:text-[#F4F3EF]">
                  {lookupResult.valid ? 'Verified' : 'Certificate Not Valid'}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Signed-in Student's Own Earned Certificates ONLY */}
        <section className="mt-8 rounded-2xl border border-[#E4E2DC] bg-white p-6 sm:p-8 dark:border-white/[0.08] dark:bg-[#15171B]">
          <div className="no-print flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-[#111214] dark:text-[#F4F3EF]">
                Your Earned Certificates
              </h2>
              <p className="mt-1 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                Sign in to print or download official PDF copies of certificates saved in your account. Other members&apos; certificates are never displayed publicly.
              </p>
            </div>
            {!user && (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard?mode=login')}
                  className="inline-flex h-10 items-center rounded-full bg-[#111214] px-5 text-xs font-medium text-[#FAF9F7] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard?mode=register')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D4D1C9] px-5 text-xs font-medium text-[#111214] dark:border-white/15 dark:text-[#F4F3EF]"
                >
                  Join for Free
                </button>
              </div>
            )}
          </div>

          {user && dashboard.certificates.length === 0 && (
            <div className="no-print mt-6 rounded-xl border border-[#E4E2DC] bg-[#FAF9F7] p-8 text-center dark:border-white/[0.08] dark:bg-[#0D0E10]">
              <Award className="mx-auto h-7 w-7 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              <p className="mt-3 text-sm text-[#52525B] dark:text-[#A1A1AA]">
                You have not earned a certificate yet. Open any lesson and pass its quiz (75%+) to earn its own separate Verified certificate immediately.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/courses')}
                className="mt-5 inline-flex h-10 items-center rounded-full bg-[#111214] px-6 text-xs font-medium text-[#FAF9F7] dark:bg-[#F4F3EF] dark:text-[#0D0E10]"
              >
                Explore Courses
              </button>
            </div>
          )}

          {user && dashboard.certificates.length > 0 && (
            <div className="mt-6 space-y-6">
              {dashboard.certificates.map((cert, idx) => (
                <motion.div
                  key={cert.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: idx * 0.06, ease: EASE_OUT }}
                >
                  <CertificateCard
                    cert={cert}
                    isPrintingThis={printingCertId === cert.id}
                    onStartPrint={handlePrintCert}
                  />
                </motion.div>
              ))}
            </div>
          )}
        </section>

        <p className="no-print mt-6 text-xs leading-relaxed text-[#71717A] dark:text-[#71717A]">
          Disclaimer: Heurama is an independent, non-accredited educational platform. Certificates are provided &ldquo;as is&rdquo; to document completion of Heurama&apos;s independent study quizzes and do not constitute school credit, degrees, licenses, or professional certification. Heurama assumes no responsibility or liability for reliance on any certificate or content.
        </p>
      </div>
    </div>
  );
}
