import { Award, BadgeCheck, Download, Link2, SearchX, Settings, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { TRACK_LABELS, type Certificate, type ProgramTrack } from '../types';
import { ApiError, apiFetch } from '../lib/api';
import { TemplatePickerModal } from '../components/TemplatePickerModal';
import {
  TEMPLATES,
  readInitialTemplate,
  readSavedTemplate,
  saveTemplate,
  type PortfolioTheme,
  type TemplateId,
} from '../lib/portfolioTemplates';
import { downloadCertificatePdf } from '../lib/certificatePdf';
import { copyText } from '../lib/copyText';
import { showToast } from '../components/Toast';
import { LifeVikaInlineSpinner } from '../components/LifeVikaLoader';

interface PortfolioPageProps {
  memberNumber: string;
  onNavigate: (path: string) => void;
}

interface PortfolioCertificate {
  id: string;
  courseTitle: string;
  track: ProgramTrack;
  quizScorePercent: number;
  issuedAt: string;
  scope?: 'course' | 'lesson';
  lessonId?: string | null;
  lessonTitle?: string | null;
}

interface PortfolioResponse {
  found: boolean;
  memberNumber: string;
  name: string;
  schoolName: string | null;
  trackInterest: ProgramTrack;
  stats: {
    certificatesEarned: number;
    coursesCompleted: number;
  };
  certificates: PortfolioCertificate[];
}

type LoadState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; data: PortfolioResponse };

/** Solid track colours — no gradients. */
const TRACK_SOLID: Record<ProgramTrack, string> = {
  healthcare: '#0D9488',
  business: '#D97706',
  'computer-science': '#7C3AED',
};

function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function lastNameOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join(' ') : '';
}

function displayClass(theme: PortfolioTheme): string {
  if (theme.display === 'serif') return 'font-cert';
  if (theme.display === 'mono') return 'font-mono';
  return '';
}

function monoClass(theme: PortfolioTheme): string {
  return theme.display === 'mono' ? 'font-mono' : 'font-mono';
}

/** Ten-dot mastery meter — filled dots = score / 10. */
function ScoreDots({
  score,
  filled,
  empty,
}: {
  score: number;
  filled: string;
  empty: string;
}) {
  const filledCount = Math.max(0, Math.min(10, Math.round(score / 10)));
  return (
    <span
      className="inline-flex items-center gap-1"
      role="img"
      aria-label={`Mastery score ${score} percent`}
    >
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: i < filledCount ? filled : empty }}
        />
      ))}
    </span>
  );
}

function SolidButton({
  theme,
  onClick,
  children,
  outline = false,
  disabled = false,
}: {
  theme: PortfolioTheme;
  onClick?: () => void;
  children: React.ReactNode;
  outline?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm font-bold transition disabled:opacity-60 ${
        theme.square ? 'rounded-none' : 'rounded-full'
      } ${outline ? 'border-2' : ''}`}
      style={
        outline
          ? { borderColor: theme.ink, color: theme.ink, backgroundColor: 'transparent' }
          : { backgroundColor: theme.accent, color: theme.onAccent }
      }
    >
      {children}
    </button>
  );
}

function BandButton({
  theme,
  onClick,
  children,
}: {
  theme: PortfolioTheme;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm font-bold transition ${
        theme.square ? 'rounded-none' : 'rounded-full'
      }`}
      style={{ backgroundColor: theme.accent, color: theme.onAccent }}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Hero — one layout per template, all leading with the student's name */
/* ------------------------------------------------------------------ */

function Hero({
  theme,
  data,
  onShare,
  onBrowseCourses,
  onOpenTemplatePicker,
}: {
  theme: PortfolioTheme;
  data: PortfolioResponse;
  onShare: () => void;
  onBrowseCourses: () => void;
  onOpenTemplatePicker: () => void;
}) {
  const first = firstNameOf(data.name);
  const last = lastNameOf(data.name);
  const display = displayClass(theme);
  const sub = [data.schoolName, `Student ID ${data.memberNumber}`].filter(Boolean).join(' · ');

  const verified = (
    <span
      className="inline-flex items-center gap-1.5 text-sm font-bold"
      style={{ color: theme.ink }}
    >
      <BadgeCheck className="h-4 w-4" style={{ color: theme.accent }} aria-hidden="true" />
      Verified LifeVika student
    </span>
  );

  const actions = (
    <div className="flex flex-wrap items-center gap-3">
      <SolidButton theme={theme} onClick={onShare}>
        <Link2 className="h-4 w-4" aria-hidden="true" />
        Share portfolio
      </SolidButton>
      <SolidButton theme={theme} onClick={onBrowseCourses} outline>
        Browse courses
      </SolidButton>
      <button
        type="button"
        onClick={onOpenTemplatePicker}
        aria-label="Change portfolio template"
        title="Change portfolio template"
        className={`inline-flex h-11 w-11 items-center justify-center border-2 transition hover:opacity-70 ${
          theme.square ? 'rounded-none' : 'rounded-full'
        }`}
        style={{ borderColor: theme.ink, color: theme.ink, backgroundColor: 'transparent' }}
      >
        <Settings className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );

  if (theme.id === 'editorial') {
    return (
      <header>
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b-2 pb-3 font-mono text-[11px] font-semibold tracking-[0.25em] uppercase"
          style={{ borderColor: theme.ink, color: theme.muted }}
        >
          <span>LifeVika Portfolio</span>
          <span>Student ID {data.memberNumber}</span>
          <span>Est. 2026</span>
        </div>
        <h1
          className={`${display} mt-8 leading-[0.85] font-black tracking-tight uppercase`}
          style={{ color: theme.ink, fontSize: 'clamp(64px, 13vw, 148px)' }}
        >
          Hi, I&rsquo;m
          <br />
          {first}{' '}
          {last && (
            <span
              style={{ color: 'transparent', WebkitTextStroke: `3px ${theme.ink}` }}
            >
              {last}
            </span>
          )}
          <span style={{ color: theme.accent }}>.</span>
        </h1>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <span
            className="inline-flex items-center px-3 py-1.5 text-xs font-black tracking-[0.15em] uppercase"
            style={{ backgroundColor: theme.accent, color: theme.onAccent }}
          >
            {TRACK_LABELS[data.trackInterest]}
          </span>
          {verified}
        </div>
        {sub && (
          <p className="mt-3 text-base font-medium" style={{ color: theme.muted }}>
            {sub}
          </p>
        )}
        <div className="mt-7">{actions}</div>
      </header>
    );
  }

  if (theme.id === 'ink') {
    return (
      <header>
        <div
          className="flex flex-wrap items-center justify-between gap-2 border px-4 py-2.5 font-mono text-[11px] font-semibold tracking-[0.25em] uppercase"
          style={{ borderColor: theme.cardBorder, color: theme.muted }}
        >
          <span>LifeVika / Portfolio</span>
          <span>ID {data.memberNumber}</span>
          <span style={{ color: theme.accent }}>● Verified</span>
        </div>
        <h1
          className={`${display} mt-10 leading-[0.85] font-black tracking-tight uppercase`}
          style={{ color: theme.ink, fontSize: 'clamp(56px, 12vw, 132px)' }}
        >
          {first}
          <br />
          {last || 'Student'}
          <span style={{ color: theme.accent }}>.</span>
        </h1>
        <p
          className="mt-6 font-mono text-sm font-bold tracking-[0.2em] uppercase"
          style={{ color: theme.accent }}
        >
          {TRACK_LABELS[data.trackInterest]} — Student
        </p>
        {sub && (
          <p className="mt-2 text-base font-medium" style={{ color: theme.muted }}>
            {sub}
          </p>
        )}
        <div className="mt-7">{actions}</div>
      </header>
    );
  }

  if (theme.id === 'paper') {
    return (
      <header className="text-center">
        <p
          className="font-mono text-[11px] font-semibold tracking-[0.4em] uppercase"
          style={{ color: theme.muted }}
        >
          LifeVika — Portfolio
        </p>
        <h1
          className={`${display} mt-5 leading-[0.95] font-semibold`}
          style={{ color: theme.ink, fontSize: 'clamp(52px, 10vw, 110px)' }}
        >
          Hi, I&rsquo;m {first}
          <br />
          <em style={{ color: theme.accent }}>{last || 'a LifeVika student'}</em>
        </h1>
        <div
          className="mx-auto mt-7 h-px w-24"
          style={{ backgroundColor: theme.ink }}
          aria-hidden="true"
        />
        <p className="mt-5 text-base font-medium" style={{ color: theme.muted }}>
          {TRACK_LABELS[data.trackInterest]}
          {sub ? ` · ${sub}` : ''}
        </p>
        <div className="mt-4 flex justify-center">{verified}</div>
        <div className="mt-7 flex justify-center">{actions}</div>
      </header>
    );
  }

  if (theme.id === 'mono') {
    return (
      <header>
        <div className="border-2" style={{ borderColor: theme.ink }}>
          {(
            [
              ['STUDENT', data.name],
              ['STUDENT ID', data.memberNumber],
              ['SCHOOL', data.schoolName || '—'],
              ['TRACK', TRACK_LABELS[data.trackInterest]],
              ['STATUS', 'VERIFIED'],
            ] as const
          ).map(([label, value], i) => (
            <div
              key={label}
              className={`grid grid-cols-[110px_1fr] gap-3 px-4 py-2.5 font-mono text-sm sm:grid-cols-[160px_1fr] ${
                i > 0 ? 'border-t' : ''
              }`}
              style={{ borderColor: theme.line }}
            >
              <span style={{ color: theme.muted }}>{label}</span>
              <span className="font-bold" style={{ color: theme.ink }}>
                {value}
              </span>
            </div>
          ))}
        </div>
        <h1
          className={`${display} mt-8 leading-[0.9] font-bold tracking-tight uppercase`}
          style={{ color: theme.ink, fontSize: 'clamp(44px, 9vw, 96px)' }}
        >
          Hi, I&rsquo;m {first}
          {last ? ` ${last}` : ''}.
        </h1>
        <div className="mt-7">{actions}</div>
      </header>
    );
  }

  if (theme.id === 'pop') {
    return (
      <header>
        <div
          className="rounded-2xl border-2 p-6 sm:p-10"
          style={{
            backgroundColor: theme.band,
            borderColor: theme.ink,
            boxShadow: '8px 8px 0 #111111',
          }}
        >
          <p
            className="font-mono text-[11px] font-bold tracking-[0.3em] uppercase"
            style={{ color: theme.accent }}
          >
            LifeVika Portfolio — {data.memberNumber}
          </p>
          <h1
            className={`${display} mt-4 leading-[0.85] font-black tracking-tight uppercase`}
            style={{ color: '#FFC800', fontSize: 'clamp(56px, 12vw, 128px)' }}
          >
            Hi, I&rsquo;m<br />
            {first}
            {last ? ` ${last}` : ''}!
          </h1>
          <p className="mt-5 text-lg font-bold text-white">
            {TRACK_LABELS[data.trackInterest]} student
            {data.schoolName ? ` · ${data.schoolName}` : ''}
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-white/80">
            <BadgeCheck className="h-4 w-4" style={{ color: '#FFC800' }} aria-hidden="true" />
            Verified LifeVika student
          </p>
        </div>
        <div className="mt-7">{actions}</div>
      </header>
    );
  }

  // swiss
  return (
    <header>
      <p
        className="text-[11px] font-bold tracking-[0.35em] uppercase"
        style={{ color: theme.muted }}
      >
        Portfolio — LifeVika
      </p>
      <h1
        className={`${display} mt-6 leading-[0.95] font-bold tracking-tight`}
        style={{ color: theme.ink, fontSize: 'clamp(52px, 10vw, 112px)' }}
      >
        {data.name}
      </h1>
      <div className="mt-6 h-px w-full" style={{ backgroundColor: theme.ink }} aria-hidden="true" />
      <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-2 text-sm font-medium">
        <span style={{ color: theme.accent }} className="font-bold">
          {TRACK_LABELS[data.trackInterest]}
        </span>
        {data.schoolName && <span style={{ color: theme.muted }}>{data.schoolName}</span>}
        <span style={{ color: theme.muted }}>ID {data.memberNumber}</span>
        {verified}
      </div>
      <div className="mt-8">{actions}</div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Stats                                                              */
/* ------------------------------------------------------------------ */

function Stats({ theme, data }: { theme: PortfolioTheme; data: PortfolioResponse }) {
  const avg =
    data.certificates.length > 0
      ? Math.round(
          data.certificates.reduce((sum, c) => sum + c.quizScorePercent, 0) /
            data.certificates.length,
        )
      : null;
  const items: { value: string; label: string }[] = [
    {
      value: String(data.stats.certificatesEarned),
      label: data.stats.certificatesEarned === 1 ? 'Certificate earned' : 'Certificates earned',
    },
    {
      value: String(data.stats.coursesCompleted),
      label: data.stats.coursesCompleted === 1 ? 'Course completed' : 'Courses completed',
    },
  ];
  if (avg !== null) items.push({ value: `${avg}%`, label: 'Average mastery score' });

  if (theme.id === 'mono') {
    return (
      <section className="mt-12 border-2" style={{ borderColor: theme.ink }} aria-label="Stats">
        {items.map((item, i) => (
          <div
            key={item.label}
            className={`flex items-baseline justify-between gap-4 px-4 py-3 font-mono ${
              i > 0 ? 'border-t' : ''
            }`}
            style={{ borderColor: theme.line }}
          >
            <span className="text-xs tracking-[0.2em] uppercase" style={{ color: theme.muted }}>
              {item.label}
            </span>
            <span className="text-2xl font-bold" style={{ color: theme.ink }}>
              {item.value}
            </span>
          </div>
        ))}
      </section>
    );
  }

  if (theme.id === 'pop') {
    return (
      <section className="mt-12 grid gap-4 sm:grid-cols-3" aria-label="Stats">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border-2 bg-white p-5"
            style={{ borderColor: theme.ink, boxShadow: '6px 6px 0 #111111' }}
          >
            <p className="text-5xl leading-none font-black" style={{ color: theme.ink }}>
              {item.value}
            </p>
            <p className="mt-2 text-xs font-bold tracking-[0.15em] uppercase" style={{ color: theme.muted }}>
              {item.label}
            </p>
          </div>
        ))}
      </section>
    );
  }

  if (theme.id === 'paper') {
    return (
      <section className="mt-14" aria-label="Stats">
        <div className="h-px w-full" style={{ backgroundColor: theme.ink }} aria-hidden="true" />
        <div className="grid grid-cols-1 gap-6 py-8 text-center sm:grid-cols-3">
          {items.map((item) => (
            <div key={item.label}>
              <p className="font-cert text-6xl leading-none font-semibold" style={{ color: theme.ink }}>
                {item.value}
              </p>
              <p
                className="mt-2 font-mono text-[10px] tracking-[0.3em] uppercase"
                style={{ color: theme.muted }}
              >
                {item.label}
              </p>
            </div>
          ))}
        </div>
        <div className="h-px w-full" style={{ backgroundColor: theme.ink }} aria-hidden="true" />
      </section>
    );
  }

  if (theme.id === 'swiss') {
    return (
      <section className="mt-14 grid grid-cols-1 gap-8 sm:grid-cols-3" aria-label="Stats">
        {items.map((item, i) => (
          <div key={item.label} className={i > 0 ? 'sm:border-l sm:pl-8' : ''} style={{ borderColor: theme.line }}>
            <p className="text-6xl leading-none font-bold tracking-tight" style={{ color: theme.ink }}>
              {item.value}
            </p>
            <p className="mt-2 text-xs font-medium" style={{ color: theme.muted }}>
              {item.label}
            </p>
          </div>
        ))}
      </section>
    );
  }

  if (theme.id === 'ink') {
    return (
      <section className="mt-12 grid grid-cols-1 gap-px sm:grid-cols-3" style={{ backgroundColor: theme.cardBorder }} aria-label="Stats">
        {items.map((item) => (
          <div key={item.label} className="p-6" style={{ backgroundColor: theme.page }}>
            <p className="text-5xl leading-none font-black" style={{ color: theme.accent }}>
              {item.value}
            </p>
            <p
              className="mt-2 font-mono text-[11px] tracking-[0.2em] uppercase"
              style={{ color: theme.muted }}
            >
              {item.label}
            </p>
          </div>
        ))}
      </section>
    );
  }

  // editorial — black band, white numbers, orange values
  return (
    <section
      className="mt-12 grid grid-cols-1 gap-y-8 px-6 py-10 sm:grid-cols-3 sm:px-10"
      style={{ backgroundColor: theme.band }}
      aria-label="Stats"
    >
      {items.map((item, i) => (
        <div
          key={item.label}
          className={`text-center ${i > 0 ? 'sm:border-l sm:border-white/15' : ''}`}
        >
          <p className="text-6xl leading-none font-black" style={{ color: theme.onBand }}>
            {item.value}
          </p>
          <p
            className="mt-2 text-xs font-bold tracking-[0.2em] uppercase"
            style={{ color: theme.bandMuted }}
          >
            {item.label}
          </p>
        </div>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Certificates                                                       */
/* ------------------------------------------------------------------ */

function Certificates({
  theme,
  data,
  downloadingId,
  onDownload,
  onVerify,
}: {
  theme: PortfolioTheme;
  data: PortfolioResponse;
  downloadingId: string | null;
  onDownload: (cert: PortfolioCertificate) => void;
  onVerify: (cert: PortfolioCertificate) => void;
}) {
  const heading =
    theme.id === 'paper'
      ? 'Certificates'
      : theme.id === 'mono'
        ? '02 — CERTIFICATES'
        : theme.id === 'swiss'
          ? 'Certificates'
          : 'Featured Certificates';

  return (
    <section className="mt-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2
          className={`${displayClass(theme)} leading-none font-black tracking-tight ${
            theme.display === 'serif' ? 'font-semibold' : ''
          }`}
          style={{ color: theme.ink, fontSize: 'clamp(32px, 5vw, 52px)' }}
        >
          {heading}
        </h2>
        <p className="font-mono text-[11px] font-semibold tracking-[0.25em] uppercase" style={{ color: theme.muted }}>
          {data.certificates.length} verified
        </p>
      </div>
      <div className="mt-3 h-px w-full" style={{ backgroundColor: theme.line }} aria-hidden="true" />

      {data.certificates.length === 0 ? (
        <div
          className="mt-8 flex flex-col items-center p-10 text-center"
          style={{
            backgroundColor: theme.card,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: theme.square ? 0 : 16,
          }}
        >
          <Award className="h-8 w-8" style={{ color: theme.muted }} aria-hidden="true" />
          <h3 className="mt-4 text-xl font-bold" style={{ color: theme.ink }}>
            No certificates yet
          </h3>
          <p className="mt-2 max-w-md text-sm leading-relaxed" style={{ color: theme.muted }}>
            {data.name} hasn&apos;t earned a LifeVika certificate yet. Certificates appear
            here after completing a course — all 20 lessons, all lesson quizzes, the mastery
            assessment, and administrator-graded coding where required.
          </p>
        </div>
      ) : theme.certStyle === 'cards' ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {data.certificates.map((cert, i) => (
            <CertCard
              key={cert.id}
              theme={theme}
              cert={cert}
              index={i}
              downloading={downloadingId === cert.id}
              onDownload={() => onDownload(cert)}
              onVerify={() => onVerify(cert)}
            />
          ))}
        </div>
      ) : (
        <div className="mt-2">
          {data.certificates.map((cert, i) => (
            <CertRow
              key={cert.id}
              theme={theme}
              cert={cert}
              index={i}
              downloading={downloadingId === cert.id}
              onDownload={() => onDownload(cert)}
              onVerify={() => onVerify(cert)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function CertRow({
  theme,
  cert,
  index,
  downloading,
  onDownload,
  onVerify,
}: {
  theme: PortfolioTheme;
  cert: PortfolioCertificate;
  index: number;
  downloading: boolean;
  onDownload: () => void;
  onVerify: () => void;
}) {
  const issuedDate = new Date(cert.issuedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const display = displayClass(theme);
  return (
    <article
      className="grid gap-4 py-7 sm:grid-cols-[64px_1fr_auto] sm:items-center"
      style={{ borderBottom: `1px solid ${theme.line}` }}
    >
      <span
        className={`${display} text-3xl font-black`}
        style={{ color: theme.accent }}
        aria-hidden="true"
      >
        {String(index + 1).padStart(2, '0')}
      </span>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3
            className={`${display} text-2xl leading-tight font-bold ${
              theme.display === 'serif' ? 'font-semibold' : ''
            }`}
            style={{ color: theme.ink }}
          >
            {(cert.scope ?? 'course') === 'lesson' && cert.lessonTitle ? cert.lessonTitle : cert.courseTitle}
          </h3>
          <span
            className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase"
            style={{ backgroundColor: TRACK_SOLID[cert.track], color: '#FFFFFF' }}
          >
            {TRACK_LABELS[cert.track]}
          </span>
          {(cert.scope ?? 'course') === 'lesson' && (
            <span className="text-xs font-bold tracking-wide uppercase" style={{ color: theme.muted }}>
              Lesson certificate
            </span>
          )}
        </div>
        {(cert.scope ?? 'course') === 'lesson' && (
          <p className="mt-1 text-sm" style={{ color: theme.muted }}>
            {cert.courseTitle}
          </p>
        )}
        <p className="mt-1.5 text-sm" style={{ color: theme.muted }}>
          Issued {issuedDate} · Certificate ID{' '}
          <span className="font-mono">{cert.id}</span>
        </p>
        <div className="mt-3 flex items-center gap-2">
          <ScoreDots score={cert.quizScorePercent} filled={theme.accent} empty={theme.line} />
          <span className="text-sm font-bold tabular-nums" style={{ color: theme.ink }}>
            {cert.quizScorePercent}% mastery
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <SolidButton theme={theme} onClick={onDownload} disabled={downloading}>
          {downloading && <LifeVikaInlineSpinner />}
          <Download className="h-4 w-4" aria-hidden="true" />
          {downloading ? 'Preparing PDF...' : 'Download PDF'}
        </SolidButton>
        <SolidButton theme={theme} onClick={onVerify} outline>
          Verify
        </SolidButton>
      </div>
    </article>
  );
}

function CertCard({
  theme,
  cert,
  index,
  downloading,
  onDownload,
  onVerify,
}: {
  theme: PortfolioTheme;
  cert: PortfolioCertificate;
  index: number;
  downloading: boolean;
  onDownload: () => void;
  onVerify: () => void;
}) {
  const issuedDate = new Date(cert.issuedAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  return (
    <article
      className="overflow-hidden rounded-2xl border-2 bg-white"
      style={{ borderColor: theme.ink, boxShadow: '6px 6px 0 #111111' }}
    >
      <div
        className="flex items-center justify-between px-5 py-3"
        style={{ backgroundColor: TRACK_SOLID[cert.track] }}
      >
        <span className="font-mono text-[11px] font-bold tracking-[0.2em] text-white uppercase">
          {TRACK_LABELS[cert.track]}
        </span>
        <span className="font-mono text-[11px] font-bold text-white/80">
          Nº {String(index + 1).padStart(2, '0')}
        </span>
      </div>
      <div className="p-5">
        <h3 className="text-2xl leading-tight font-black tracking-tight" style={{ color: theme.ink }}>
          {(cert.scope ?? 'course') === 'lesson' && cert.lessonTitle ? cert.lessonTitle : cert.courseTitle}
        </h3>
        {(cert.scope ?? 'course') === 'lesson' && (
          <p className="mt-1 text-sm font-bold" style={{ color: theme.muted }}>
            Lesson certificate · {cert.courseTitle}
          </p>
        )}
        <p className="mt-1.5 text-sm" style={{ color: theme.muted }}>
          Issued {issuedDate} · ID <span className="font-mono">{cert.id}</span>
        </p>
        <div className="mt-4 flex items-center gap-2">
          <ScoreDots score={cert.quizScorePercent} filled={theme.accent} empty={theme.line} />
          <span className="text-sm font-bold tabular-nums" style={{ color: theme.ink }}>
            {cert.quizScorePercent}% mastery
          </span>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <SolidButton theme={theme} onClick={onDownload} disabled={downloading}>
            {downloading && <LifeVikaInlineSpinner />}
            <Download className="h-4 w-4" aria-hidden="true" />
            {downloading ? 'Preparing PDF...' : 'Download PDF'}
          </SolidButton>
          <SolidButton theme={theme} onClick={onVerify} outline>
            Verify
          </SolidButton>
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* CTA band + template switcher                                       */
/* ------------------------------------------------------------------ */

function CtaBand({ theme, onNavigate }: { theme: PortfolioTheme; onNavigate: (path: string) => void }) {
  return (
    <div
      className={`mt-16 p-8 text-center sm:p-12 ${theme.square ? '' : 'rounded-2xl'}`}
      style={{ backgroundColor: theme.band, color: theme.onBand }}
    >
      <h2
        className={`${displayClass(theme)} leading-tight font-black tracking-tight ${
          theme.display === 'serif' ? 'font-semibold' : ''
        }`}
        style={{ fontSize: 'clamp(28px, 4.5vw, 44px)' }}
      >
        Get your own page on LifeVika
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed" style={{ color: theme.bandMuted }}>
        Join LifeVika, complete courses, earn verified certificates, and share a portfolio
        page just like this one.
      </p>
      <div className="mt-6 flex justify-center">
        <BandButton theme={theme} onClick={() => onNavigate('/')}>
          Get your own page
        </BandButton>
      </div>
    </div>
  );
}

/**
 * Public shareable student portfolio — no sign-in required. Shows only what
 * GET /api/portfolio/:memberNumber returns: the student's name, school,
 * track, and active certificates. No email or private data is ever shown.
 *
 * Six templates (Editorial default + Ink, Paper, Mono, Pop, Swiss). The first
 * Share tap opens a picker modal; the gear next to Share reopens it anytime.
 * The choice is remembered in localStorage and carried in the ?template=
 * link. Solid colours and big type throughout — no gradients.
 */
export function PortfolioPage({ memberNumber, onNavigate }: PortfolioPageProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [templateId, setTemplateId] = useState<TemplateId>(() => readInitialTemplate());
  const [pickerOpen, setPickerOpen] = useState(false);
  const theme = TEMPLATES[templateId];

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const res = await apiFetch<PortfolioResponse>(
        `/api/portfolio/${encodeURIComponent(memberNumber)}`,
      );
      if (!res.found) {
        setState({ status: 'not-found' });
        return;
      }
      setState({ status: 'loaded', data: res });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setState({ status: 'not-found' });
        return;
      }
      setState({
        status: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to load this portfolio right now.',
      });
    }
  }, [memberNumber]);

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  const selectTemplate = (id: TemplateId) => {
    setTemplateId(id);
    saveTemplate(id);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('template', id);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Non-browser environment — ignore.
    }
  };

  const handleShare = async () => {
    // First Share tap: pick a template first — the link then opens with it.
    if (readSavedTemplate() === null) {
      setPickerOpen(true);
      return;
    }
    const ok = await copyText(window.location.href);
    showToast(
      ok ? 'Portfolio link copied' : 'Could not copy — copy the link from the address bar',
      ok ? 'success' : 'error',
    );
  };

  const handlePickTemplate = async (id: TemplateId) => {
    selectTemplate(id);
    setPickerOpen(false);
    const ok = await copyText(window.location.href);
    showToast(
      ok
        ? `Portfolio link copied — opens with the ${TEMPLATES[id].name} template`
        : 'Could not copy — copy the link from the address bar',
      ok ? 'success' : 'error',
    );
  };

  const handleDownload = async (data: PortfolioResponse, cert: PortfolioCertificate) => {
    // The PDF generator needs a full Certificate object; the portfolio
    // endpoint only publishes public fields, so the private fields are
    // empty here (the PDF does not print them).
    const fullCert: Certificate = {
      id: cert.id,
      userId: '',
      memberNumber: data.memberNumber,
      recipientName: data.name,
      recipientEmail: '',
      courseId: '',
      courseTitle: cert.courseTitle,
      track: cert.track,
      quizScorePercent: cert.quizScorePercent,
      issuedAt: cert.issuedAt,
      status: 'active',
    };
    setDownloadingId(cert.id);
    try {
      await downloadCertificatePdf(fullCert);
    } finally {
      setDownloadingId(null);
    }
  };

  const mono = monoClass(theme);

  return (
    <div
      className="relative min-h-[70vh] py-12 sm:py-16"
      style={{ backgroundColor: theme.page, color: theme.ink }}
    >
      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {state.status === 'loading' && (
          <div aria-label="Loading portfolio" className="flex flex-col items-center">
            <div
              className="h-9 w-64 max-w-full animate-pulse rounded-full"
              style={{ backgroundColor: theme.line }}
            />
            <div
              className="mt-3 h-5 w-80 max-w-full animate-pulse rounded-full"
              style={{ backgroundColor: theme.line }}
            />
            <div className="mt-8 grid w-full max-w-md grid-cols-2 gap-4">
              <div className="h-24 animate-pulse" style={{ backgroundColor: theme.line }} />
              <div className="h-24 animate-pulse" style={{ backgroundColor: theme.line }} />
            </div>
            <div className="mt-10 h-64 w-full animate-pulse" style={{ backgroundColor: theme.line }} />
          </div>
        )}

        {state.status === 'not-found' && (
          <>
            <div
              className="mx-auto flex max-w-lg flex-col items-center p-8 text-center sm:p-10"
              style={{
                backgroundColor: theme.card,
                border: `1px solid ${theme.cardBorder}`,
                borderRadius: theme.square ? 0 : 16,
              }}
            >
              <span
                className="flex h-16 w-16 items-center justify-center"
                style={{ backgroundColor: theme.line, borderRadius: theme.square ? 0 : '50%' }}
              >
                <SearchX className="h-8 w-8" style={{ color: theme.muted }} aria-hidden="true" />
              </span>
              <h1 className="mt-5 text-2xl leading-8 font-bold" style={{ color: theme.ink }}>
                This portfolio doesn&apos;t exist or isn&apos;t shared
              </h1>
              <p className="mt-2 text-sm leading-6" style={{ color: theme.muted }}>
                Check the Student ID in the link, or ask the student to share their portfolio link
                again. Portfolios are public only for active LifeVika students.
              </p>
              <div className="mt-6">
                <SolidButton theme={theme} onClick={() => onNavigate('/courses')}>
                  Browse courses
                </SolidButton>
              </div>
            </div>
            <CtaBand theme={theme} onNavigate={onNavigate} />
          </>
        )}

        {state.status === 'error' && (
          <>
            <div
              className="mx-auto flex max-w-lg flex-col items-center p-8 text-center sm:p-10"
              style={{
                backgroundColor: theme.card,
                border: `1px solid ${theme.cardBorder}`,
                borderRadius: theme.square ? 0 : 16,
              }}
            >
              <span
                className="flex h-16 w-16 items-center justify-center"
                style={{ backgroundColor: theme.line, borderRadius: theme.square ? 0 : '50%' }}
              >
                <SearchX className="h-8 w-8" style={{ color: theme.muted }} aria-hidden="true" />
              </span>
              <h1 className="mt-5 text-2xl leading-8 font-bold" style={{ color: theme.ink }}>
                Couldn&apos;t load this portfolio
              </h1>
              <p className="mt-2 text-sm leading-6" style={{ color: theme.muted }}>
                {state.message}
              </p>
              <div className="mt-6">
                <SolidButton theme={theme} onClick={() => setReloadKey((k) => k + 1)}>
                  Try again
                </SolidButton>
              </div>
            </div>
            <CtaBand theme={theme} onNavigate={onNavigate} />
          </>
        )}

        {state.status === 'loaded' && (
          <>
            <Hero
              theme={theme}
              data={state.data}
              onShare={() => void handleShare()}
              onBrowseCourses={() => onNavigate('/courses')}
              onOpenTemplatePicker={() => setPickerOpen(true)}
            />
            <Stats theme={theme} data={state.data} />
            <Certificates
              theme={theme}
              data={state.data}
              downloadingId={downloadingId}
              onDownload={(cert) => void handleDownload(state.data, cert)}
              onVerify={(cert) =>
                onNavigate(`/certificates?verify=${encodeURIComponent(cert.id)}`)
              }
            />
            <p
              className={`mt-10 flex items-start justify-center gap-2 text-center text-sm ${mono}`}
              style={{ color: theme.muted }}
            >
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Certificates are public verification records. Only completed courses with active
              certificates are shown.
            </p>
            <CtaBand theme={theme} onNavigate={onNavigate} />
          </>
        )}
      </div>
      <TemplatePickerModal
        open={pickerOpen}
        current={templateId}
        onSelect={(id) => void handlePickTemplate(id)}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
