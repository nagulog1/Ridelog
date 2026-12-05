import { useEffect, useRef, useState } from 'react';
import { cn } from '../lib/utils';
import { Phone } from './Phone';

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** True once, after first paint, so CSS transitions run from their start state. */
function useArrived(delay = 80) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), reduceMotion() ? 0 : delay); return () => clearTimeout(t) }, [delay]);
  return on;
}

/** A trip odometer: each digit is a strip that rolls once on load and rests on the real figure.
    The right-most digit turns the most, like a real one. The last digit sits on lime, as the tenths do. */
export function Odometer({ value, unit, className }: { value: string; unit: string; className?: string }) {
  const on = useArrived(250);
  const chars = value.split('');
  const digits = chars.filter(c => /\d/.test(c)).length;
  let seen = 0;
  return (
    <div className={cn('flex items-end gap-1.5 md:gap-2', className)} role="img" aria-label={`${value} ${unit}`}>
      {chars.map((c, i) => {
        if (!/\d/.test(c)) return <span key={i} aria-hidden="true" className="odo-sep">{c}</span>;
        const n = +c, k = seen++, last = k === digits - 1;
        const turns = k; // left digits barely move, the right-most spins through the most
        const stop = turns * 10 + n;
        return (
          <span key={i} aria-hidden="true" className={cn('odo-cell', last && 'odo-cell-lit')}>
            <span className="odo-strip" style={{ transform: `translateY(-${on ? stop : 0}em)`, transitionDuration: `${1.1 + k * 0.35}s` }}>
              {Array.from({ length: turns * 10 + 10 }, (_, j) => <span key={j}>{j % 10}</span>)}
            </span>
          </span>
        );
      })}
      <span aria-hidden="true" className="mb-[.35em] ml-1 text-lg text-muted-foreground md:text-2xl">{unit}</span>
    </div>
  );
}

/** The hero's route: a lime line that draws itself once, with numbered hard-brake pins dropping in behind it. */
export function RouteLine({ className }: { className?: string }) {
  const on = useArrived(150);
  const pins: [number, number, number][] = [[392, 318, 0.55], [688, 238, 0.78]];
  return (
    <svg viewBox="0 0 1200 520" preserveAspectRatio="xMidYMin slice" className={cn('route-hero', on && 'on', className)} aria-hidden="true">
      <g stroke="var(--light)" strokeOpacity=".05" strokeWidth="2" fill="none">
        {[60, 150, 250, 360, 470].map(y => <path key={y} d={`M-20 ${y} L1220 ${y + 40}`} />)}
        {[120, 300, 520, 760, 980, 1130].map(x => <path key={x} d={`M${x} -20 L${x - 60} 540`} />)}
      </g>
      <path className="route-casing" d="M-30 470 C 120 455, 210 330, 392 318 S 560 360, 688 238 S 880 40, 1240 30" pathLength={1} />
      <path className="route-path" d="M-30 470 C 120 455, 210 330, 392 318 S 560 360, 688 238 S 880 40, 1240 30" pathLength={1} />
      {pins.map(([x, y, at], i) => (
        <g key={i} className="route-pin" style={{ transitionDelay: `${0.25 + at * 1.6}s`, transformOrigin: `${x}px ${y}px` }}>
          <circle cx={x} cy={y} r="17" fill="var(--amber)" stroke="var(--ink)" strokeWidth="4" />
          <text x={x} y={y + 6} textAnchor="middle" fill="var(--ink)" fontSize="17" fontWeight="700">{i + 1}</text>
        </g>
      ))}
    </svg>
  );
}

/** The app's real foreground-service notification, drawn the way Android shows it. */
export function Notice({ app = 'RideLog', when, title, body, className }: { app?: string; when: string; title: string; body: string; className?: string }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-[22px] border bg-card/90 p-3.5 text-left backdrop-blur-md', className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary">
        <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true"><path d="M19 5 L4 10.5 L11 13 L13.5 20Z" fill="var(--ink)" /></svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{app} · {when}</span>
        <span className="mt-0.5 block font-semibold">{title}</span>
        <span className="block text-sm leading-snug text-muted-foreground">{body}</span>
      </span>
    </div>
  );
}

/** The app tour: the phone holds still while the steps scroll past it, and its screen changes to each step's
    with a short crossfade. On phones the phone sits at the top of the screen and the steps pass under it. */
export function AppTour({ steps }: { steps: { src: string; title: string; body: string }[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    // the active step is the last one whose top has passed the reading line: below the pinned phone on a
    // phone screen, the middle of the screen on wider ones
    let raf = 0;
    const pick = () => {
      raf = 0;
      const line = innerHeight * (innerWidth < 768 ? 0.62 : 0.5);
      let a = 0;
      refs.current.forEach((el, i) => { if (el && el.getBoundingClientRect().top < line) a = i });
      setActive(a);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(pick) };
    pick(); addEventListener('scroll', on, { passive: true }); addEventListener('resize', on);
    return () => { removeEventListener('scroll', on); removeEventListener('resize', on); cancelAnimationFrame(raf) };
  }, []);
  return (
    <div className="relative grid md:grid-cols-[1fr_minmax(0,360px)] md:gap-16">
      <div className="sticky top-16 z-10 -mx-4 bg-background px-4 pt-4 pb-4 after:absolute after:inset-x-0 after:top-full after:h-10 after:bg-[linear-gradient(var(--background),transparent)] md:after:hidden md:top-24 md:order-2 md:mx-0 md:self-start md:bg-none md:p-0">
        <div className="relative mx-auto w-[150px] md:w-[300px]">
          <Phone src={steps[0].src} alt="" className="invisible" />
          {steps.map((s, i) => (
            <Phone key={s.src} src={s.src} alt={i === active ? `RideLog ${s.title} screen` : ''} className={cn('absolute inset-0 transition-opacity duration-500', i === active ? 'opacity-100' : 'opacity-0')} />
          ))}
        </div>
        <div className="mx-auto mt-4 flex max-w-[180px] gap-1.5 md:max-w-[300px]" aria-hidden="true">
          {steps.map((s, i) => <span key={s.src} className={cn('h-[3px] flex-1 rounded-full transition-colors', i === active ? 'bg-primary' : 'bg-muted')} />)}
        </div>
      </div>
      <ol className="md:order-1">
        {steps.map((s, i) => (
          <li key={s.src} ref={el => { refs.current[i] = el }} data-i={i} className={cn('flex min-h-[34vh] flex-col justify-start py-6 md:justify-center transition-opacity duration-300 md:min-h-[72vh]', i === active ? 'opacity-100' : 'opacity-40')}>
            <span className="num text-sm text-muted-foreground">0{i + 1}</span>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight md:text-4xl">{s.title}</h3>
            <p className="mt-3 max-w-[40ch] text-muted-foreground md:text-lg">{s.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
