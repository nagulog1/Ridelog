/** Wordmark: a compass ring with a hi-vis heading arrow, then the name. */
export const Logo = ({ className = '' }: { className?: string }) => (
  <span className={'flex items-center gap-2 text-[17px] font-semibold tracking-tight ' + className}>
    <svg viewBox="56 56 400 400" className="size-6" aria-hidden="true">
      <circle cx="256" cy="256" r="150" fill="none" stroke="currentColor" strokeWidth="32" />
      <line x1="256" y1="70" x2="256" y2="104" stroke="currentColor" strokeWidth="26" strokeLinecap="round" />
      <path d="M333.9 178.1 L160.8 242.6 L242.2 269.8 L269.4 351.2Z" fill="var(--primary)" strokeLinejoin="round" />
    </svg>
    RideLog
  </span>
);
