import { Award, Download, Link2, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { TRACK_LABELS, type Certificate } from '../types';
import { copyText } from '../lib/copyText';
import { downloadCertificatePdf } from '../lib/certificatePdf';
import { showToast } from './Toast';
import { Button } from './ui';

interface CourseCompleteDialogProps {
  cert: Certificate | null;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

/**
 * M3 dialog shown the moment a certificate is issued on course completion —
 * instead of a silent auto-download. 28px radius, surface-container-high,
 * e3 elevation, plain 40% scrim (no blur), text-button actions. Motion
 * matches QuizBreakdownModal: scrim fades 150ms standard; the dialog scales
 * 0.8 to 1 with emphasized-decelerate 300ms in, accelerated 150ms out.
 * Reduced motion renders it instantly. (Parent wraps this in
 * AnimatePresence.)
 */
export function CourseCompleteDialog({ cert, onClose, onNavigate }: CourseCompleteDialogProps) {
  const reduceMotion = useReducedMotion();
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!cert) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cert, onClose]);

  if (!cert) return null;

  const issuedDate = new Date(cert.issuedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const portfolioLink = cert.memberNumber
    ? `${window.location.origin}/portfolio/${encodeURIComponent(cert.memberNumber)}`
    : null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadCertificatePdf(cert);
      showToast('Certificate PDF downloaded');
    } catch {
      showToast('Could not download the PDF — try again from your certificates', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyPortfolioLink = async () => {
    if (!portfolioLink) return;
    const ok = await copyText(portfolioLink);
    showToast(
      ok ? 'Portfolio link copied' : 'Could not copy — copy the link from the address bar',
      ok ? 'success' : 'error',
    );
  };

  const handleViewCertificate = () => {
    onNavigate(`/certificates?verify=${encodeURIComponent(cert.id)}`);
    onClose();
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="course-complete-dialog-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : 0.15, ease: [0.2, 0, 0, 1] } }}
      transition={{ duration: reduceMotion ? 0 : 0.15, ease: [0.2, 0, 0, 1] }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={
          reduceMotion
            ? { opacity: 0, transition: { duration: 0 } }
            : { opacity: 0, scale: 0.8, transition: { duration: 0.15, ease: [0.3, 0, 0.8, 0.15] } }
        }
        transition={{ duration: 0.3, ease: [0.05, 0.7, 0.1, 1] }}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-y-auto rounded-[28px] bg-[#E6E8EC] shadow-[0_1px_3px_rgb(0_0_0/0.30),0_4px_8px_3px_rgb(0_0_0/0.15)] dark:bg-[#282B30]"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#D3E3FD] dark:bg-[#00458F]">
            <Award className="h-6 w-6 text-[#0B57D0] dark:text-[#A8C7FA]" aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close course complete dialog"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#43474E] transition-colors duration-short-3 ease-standard hover:bg-[#191C20]/[0.08] dark:text-[#C4C6D0] dark:hover:bg-[#E2E2E6]/[0.08]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 pb-2">
          <h2
            id="course-complete-dialog-title"
            className="font-display text-[24px] leading-8 font-normal text-[#191C20] dark:text-[#E2E2E6]"
          >
            {(cert.scope ?? 'course') === 'lesson' ? 'Lesson complete' : 'Course complete'}
          </h2>
          <p className="mt-1 text-base leading-6 text-[#43474E] dark:text-[#C4C6D0]">
            You finished{' '}
            <span className="font-medium text-[#191C20] dark:text-[#E2E2E6]">
              {(cert.scope ?? 'course') === 'lesson' && cert.lessonTitle ? cert.lessonTitle : cert.courseTitle}
            </span>{' '}
            and earned a verified certificate.
          </p>
        </div>

        <div className="mx-6 mt-4 rounded-xl bg-[#F2F4F8] px-5 py-4 dark:bg-[#191C20]">
          <dl className="space-y-2 text-sm leading-5">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#43474E] dark:text-[#C4C6D0]">Certificate ID</dt>
              <dd className="font-medium text-[#191C20] tabular-nums dark:text-[#E2E2E6]">{cert.id}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#43474E] dark:text-[#C4C6D0]">Track</dt>
              <dd className="font-medium text-[#191C20] dark:text-[#E2E2E6]">{TRACK_LABELS[cert.track]}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#43474E] dark:text-[#C4C6D0]">Mastery score</dt>
              <dd className="font-medium text-[#191C20] tabular-nums dark:text-[#E2E2E6]">
                {cert.quizScorePercent}%
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#43474E] dark:text-[#C4C6D0]">Issued</dt>
              <dd className="font-medium text-[#191C20] dark:text-[#E2E2E6]">{issuedDate}</dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-col gap-2 px-6 py-6">
          <Button
            // Focus the primary action when the dialog opens.
            autoFocus
            variant="primary"
            onClick={() => void handleDownload()}
            disabled={downloading}
            className="w-full justify-center disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {downloading ? 'Preparing PDF...' : 'Download certificate (PDF)'}
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={handleViewCertificate} className="flex-1 justify-center">
              View certificate
            </Button>
            {portfolioLink && (
              <Button variant="text" onClick={() => void handleCopyPortfolioLink()} className="flex-1 justify-center">
                <Link2 className="h-4 w-4" aria-hidden="true" />
                Copy portfolio link
              </Button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
