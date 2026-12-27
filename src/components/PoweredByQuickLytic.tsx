/**
 * Small attribution label for the non-AI practice features QuickLytic
 * provides inside LifeVika (GeoReview, practice-missed, lesson review
 * cards, Wrapped, admin item analysis). Approved by Jashith, Dec 2026.
 */
export function PoweredByQuickLytic({ className = '' }: { className?: string }) {
  return (
    <p className={`text-xs leading-4 text-[#74777F] dark:text-[#8E9099] ${className}`}>
      Powered by{' '}
      <a
        href="https://quicklytic.online"
        target="_blank"
        rel="noreferrer"
        className="font-semibold text-[#0B57D0] hover:underline dark:text-[#A8C7FA]"
      >
        QuickLytic
      </a>{' '}
      · Practice only — never graded, no effect on certificates or quiz locks.
    </p>
  );
}
