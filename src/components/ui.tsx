import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { ProgramTrack } from '../types';

/** Shared UI primitives — Material Design 3.
 *  Button variants: "primary" = filled, "secondary" = tonal,
 *  "outlined" = outlined, "text" = text. Presentation only;
 *  no data fetching, auth, or routing lives here. */

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outlined' | 'text';
}) {
  const cls =
    variant === 'primary'
      ? 'btn-primary'
      : variant === 'secondary'
        ? 'btn-secondary'
        : variant === 'outlined'
          ? 'btn-outlined'
          : 'btn-text';
  return <button type="button" className={`${cls} ${className}`} {...props} />;
}

export function Tag({
  track,
  children,
  tone = 'slate',
}: {
  track?: ProgramTrack;
  children: ReactNode;
  tone?: 'slate' | 'green' | 'red' | 'teal' | 'amber' | 'indigo';
}) {
  const byTrack: Record<ProgramTrack, string> = {
    healthcare: 'tag-teal',
    business: 'tag-amber',
    'computer-science': 'tag-indigo',
  };
  const cls = track ? byTrack[track] : `tag-${tone}`;
  return <span className={cls}>{children}</span>;
}

export function TrackTag({ track, label }: { track: ProgramTrack; label: string }) {
  return <Tag track={track}>{label}</Tag>;
}

export function ProgressBar({
  value,
  max = 100,
  label,
}: {
  value: number;
  max?: number;
  label?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return (
    <div
      className="h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? `Progress ${pct} percent`}
    >
      <div className="h-full rounded-full bg-primary transition-[width] duration-short-4 ease-standard" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-start gap-2 p-6 sm:p-8">
      <h3 className="type-title-large text-on-surface">{title}</h3>
      <p className="type-body-medium text-on-surface-variant">{body}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-surface-container-highest ${className}`}
    />
  );
}

export function SectionHeading({
  title,
  intro,
  action,
}: {
  title: string;
  intro?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="type-headline-medium text-on-surface">{title}</h2>
        {intro ? <p className="type-body-large mt-2 max-w-2xl text-on-surface-variant">{intro}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
