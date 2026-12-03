/** Wordmark: a route line that ends in a brake pin, then the name. */
export const Logo = ({ className = '' }: { className?: string }) => (
  <span className={'flex items-center gap-2 text-[17px] font-semibold tracking-tight ' + className}>
    <svg viewBox="0 0 28 28" className="size-6" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="var(--primary)" />
      <path d="M7 20c3-.5 3.5-5 7-6s4-5.5 7-6.5" fill="none" stroke="var(--primary-foreground)" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="21" cy="7.5" r="2.6" fill="var(--brake)" stroke="var(--primary)" strokeWidth="1" />
    </svg>
    RideLog
  </span>
);
