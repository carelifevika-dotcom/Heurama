import { Download, Printer, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { downloadCertificatePdf } from '../lib/certificatePdf';
import { TRACK_LABELS, type Certificate } from '../types';
import { HeuramaLogo } from './Navbar';

interface CertificateCardProps {
  cert: Certificate;
  isPrintingThis?: boolean;
  onStartPrint?: (certId: string) => void;
}

export function CertificateCard({ cert, isPrintingThis = false, onStartPrint }: CertificateCardProps) {
  const [downloading, setDownloading] = useState(false);

  const isLessonCert = cert.certificateScope === 'lesson' && Boolean(cert.lessonTitle);

  const issuedDate = new Date(cert.issuedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const primaryTitle = isLessonCert ? cert.lessonTitle! : cert.courseTitle;
  const description = isLessonCert
    ? `Having completed this independent Heurama lesson and its required assessment within ${cert.courseTitle}.`
    : cert.track === 'computer-science'
      ? 'Having completed all 20 independent Heurama lessons, lesson assessments, the course assessment, and submitted coding requirements.'
      : 'Having completed all 20 independent Heurama lessons, lesson assessments, and the course assessment.';

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadCertificatePdf(cert);
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    if (onStartPrint) {
      onStartPrint(cert.id);
      return;
    }
    document.body.classList.add('printing-certificate');
    const cleanup = () => {
      document.body.classList.remove('printing-certificate');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 60);
  };

  return (
    <div
      className={`overflow-hidden rounded-xl border border-[#111214]/20 bg-[#FAF9F7] shadow-sm dark:border-[#D4B483]/35 dark:bg-[#111214] ${
        isPrintingThis ? 'print-certificate-only' : 'no-print'
      }`}
    >
      <div className="m-2.5 overflow-hidden rounded-lg border border-[#D4B483]/60 bg-white dark:bg-[#15171B]">
        {/* Obsidian architectural header band */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#D4B483]/70 bg-[#111214] px-7 py-5 text-[#F4F3EF] sm:flex-row sm:items-center">
          <div className="flex flex-col items-start gap-1.5">
            <HeuramaLogo surface="dark" className="h-6 sm:h-7 w-auto" />
            <span className="font-mono text-[9.5px] uppercase tracking-[0.26em] text-[#D4B483]/90">
              Knowledge Beyond Boundaries
            </span>
          </div>
          <div className="text-left text-xs text-zinc-400 sm:text-right">
            <p className="font-medium text-[#D4B483]">
              {TRACK_LABELS[cert.track]} · {isLessonCert ? 'Lesson Certificate' : 'Course Certificate'}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-300">{cert.id}</p>
          </div>
        </div>

        {/* Certificate Body — museum-grade, Verified only, NO scores, NO verify URL */}
        <div className="relative px-6 py-10 text-center sm:px-12 sm:py-12">
          {/* Subtle architectural corner hairlines */}
          <span aria-hidden="true" className="pointer-events-none absolute left-4 top-4 h-5 w-5 border-l border-t border-[#D4B483]/50" />
          <span aria-hidden="true" className="pointer-events-none absolute right-4 top-4 h-5 w-5 border-r border-t border-[#D4B483]/50" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-4 left-4 h-5 w-5 border-b border-l border-[#D4B483]/50" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-4 right-4 h-5 w-5 border-b border-r border-[#D4B483]/50" />

          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8C6A36] dark:text-[#D4B483]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>{cert.status === 'active' ? 'Verified' : 'Revoked'}</span>
          </div>

          <h3 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-[#111214] sm:text-4xl dark:text-[#F4F3EF]">
            {isLessonCert ? 'Certificate of Lesson Completion' : 'Certificate of Completion'}
          </h3>

          <p className="mt-5 text-sm text-zinc-500 dark:text-zinc-400">
            This confirms that
          </p>

          <p className="mx-auto mt-2 max-w-xl border-b border-[#D4B483]/70 pb-3 font-display text-3xl font-semibold tracking-tight text-[#111214] sm:text-4xl dark:text-[#F4F3EF]">
            {cert.recipientName}
          </p>

          <p className="mt-6 font-display text-xl font-medium text-[#111214] sm:text-2xl dark:text-[#F4F3EF] text-balance">
            {primaryTitle}
          </p>

          <p className="mx-auto mt-2.5 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {description}
          </p>

          <div className="mx-auto mt-10 grid max-w-2xl grid-cols-1 items-center gap-6 border-t border-[#E4E2DC] pt-6 text-xs sm:grid-cols-3 dark:border-white/[0.08]">
            <div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Date Issued</p>
              <p className="mt-1 font-medium text-[#111214] tabular-nums dark:text-[#F4F3EF]">{issuedDate}</p>
            </div>
            <div className="flex flex-col items-center justify-center">
              <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full border border-[#D4B483] bg-[#FAF9F7] dark:bg-[#111214]">
                <ShieldCheck className="h-4 w-4 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
                <span className="mt-0.5 text-[9px] font-semibold tracking-wider uppercase text-[#111214] dark:text-[#F4F3EF]">
                  Verified
                </span>
              </div>
            </div>
            <div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Issued By</p>
              <p className="mt-1 font-medium text-[#111214] dark:text-[#F4F3EF]">Heurama</p>
            </div>
          </div>

          <p className="mx-auto mt-6 max-w-2xl text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-500">
            Independent, non-accredited educational certificate provided &ldquo;as is.&rdquo; Not affiliated with any school, university, government body, or licensing agency. Heurama assumes no responsibility or liability for reliance on this document.
          </p>
        </div>

        {/* Action Footer (Hidden during print) */}
        {cert.status === 'active' && (
          <div className="no-print flex flex-wrap items-center justify-end gap-3 border-t border-[#E4E2DC] bg-[#FAF9F7] px-6 py-4 dark:border-white/[0.08] dark:bg-[#111214]">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#D4D1C9] bg-white px-5 text-xs font-medium text-[#111214] transition-colors hover:border-[#8C6A36] dark:border-white/15 dark:bg-[#1C1E23] dark:text-[#F4F3EF] dark:hover:border-[#D4B483] whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5 text-[#8C6A36] dark:text-[#D4B483]" aria-hidden="true" />
              Print Certificate
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#111214] px-5 text-xs font-medium text-[#F4F3EF] transition-colors hover:bg-[#25282F] disabled:opacity-60 dark:bg-[#F4F3EF] dark:text-[#111214] dark:hover:bg-[#D4B483] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {downloading ? 'Preparing PDF...' : 'Download PDF'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
