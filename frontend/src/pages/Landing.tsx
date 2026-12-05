import { Link } from 'react-router-dom';
import { ArrowUp, ChevronDown } from 'lucide-react';
import { useSession } from '../lib/auth';
import { buttonVariants } from '../components/ui/button';
import { Logo } from '../components/Logo';
import { HeroReplay } from '../components/HeroReplay';
import { Photo, photos, type PhotoKey } from '../components/Photo';
import { cn } from '../lib/utils';
import { useForceDark } from '../lib/theme';

const faq = [
  ['Do I need to install an app?', 'No. RideLog runs in your phone’s browser. You can add it to your home screen so it opens full screen like an app.'],
  ['Does it work with the screen off?', 'In the Android app, yes: it keeps recording with the screen off or another app open, and shows a notification while it does. In a browser, phones pause GPS when the screen locks, so RideLog keeps your screen awake while you ride.'],
  ['What counts as a hard brake?', 'Losing about 12 km/h in one second (0.35 g) from above 15 km/h, or a softer slowdown when the phone feels a sharp jolt at the same moment.'],
  ['Who can see my rides?', 'Only you. Without an account, rides stay on your phone. With one, they back up to your account and nobody else can open them.'],
  ['Does it work for cycling and motorbikes?', 'Yes. It works for anything you ride: bike, e-scooter, motorbike or car. The speed and brake maths are the same.'],
];

function Arc({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('pointer-events-none absolute left-1/2 -translate-x-1/2', className)}><div className="arc absolute inset-0" /></div>;
}

export default function Landing() {
  useForceDark();
  const { data } = useSession();
  const primary = data ? { to: '/app', label: 'Open RideLog' } : { to: '/app?demo=1', label: 'Start a demo ride' };
  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-transparent bg-background">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3.5 md:px-6">
          <Link to="/" aria-label="RideLog home"><Logo /></Link>
          <nav className="hidden gap-6 text-sm text-muted-foreground md:flex"><a className="hover:text-foreground" href="#how">How it works</a><a className="hover:text-foreground" href="#after">After the ride</a><a className="hover:text-foreground" href="#faq">Questions</a></nav>
          <div className="ml-auto flex items-center gap-2">
            {data ? <Link className={buttonVariants({ size: 'sm' })} to="/app">Open RideLog</Link>
              : <><Link className={buttonVariants({ variant: 'ghost', size: 'sm' })} to="/login">Sign in</Link><Link className={cn(buttonVariants({ size: 'sm' }), 'rounded-full')} to="/signup">Get started</Link></>}
          </div>
        </div>
      </header>

      <main>
        <section className="relative isolate px-4 pt-14 md:px-6 md:pt-24">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-20 h-[620px] md:h-[760px]">
            <Photo k="wetStreet" eager grade="deep" />
            <div className="absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--ink)_55%,transparent),color-mix(in_srgb,var(--ink)_35%,transparent)_40%,var(--ink))]" />
          </div>
          <div className="grain -z-10" />
          <Arc className="top-[44%] -z-10 h-[900px] w-[1500px] md:top-[38%]" />
          <div className="mx-auto max-w-3xl text-center">
            <a href="#after" className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground hover:text-foreground"><span className="rounded-full bg-primary px-1.5 py-px text-[10px] font-semibold text-primary-foreground">New</span>Compare any two rides side by side</a>
            <h1 className="mt-6 text-[44px] leading-[1.02] font-semibold tracking-[-0.035em] md:text-[76px]">Every ride, mapped and written up for you</h1>
            <p className="mx-auto mt-5 max-w-[50ch] text-lg text-muted-foreground">Tap Start before you ride, hold Stop when you arrive. RideLog draws your route on a real map and pins every spot where you braked hard.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link className={cn(buttonVariants({ size: 'lg' }), 'rounded-full px-6')} to={primary.to}>{primary.label}</Link>
              {!data && <Link className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'rounded-full bg-transparent px-6')} to="/signup">Create a free account</Link>}
            </div>
          </div>
          <div className="relative mx-auto mt-14 max-w-5xl md:mt-20"><HeroReplay /></div>
        </section>

        <section id="after" className="mx-auto grid max-w-6xl gap-20 px-4 py-24 md:px-6 md:py-32">
          <div className="max-w-2xl"><h2 className="text-4xl font-semibold tracking-tight md:text-5xl">What you get after every ride</h2><p className="mt-4 text-lg text-muted-foreground">No logging, no typing. The moment you stop, the summary is ready.</p></div>

          <Feature title="A one-line write-up" body="Distance, riding time, top speed and how many hard brakes, in one sentence you can read at a red light. Open it for average speed, stops and brakes per 10 km.">
            <div className="p-6 md:p-8">
              <p className="text-xs text-muted-foreground">Saturday, 6 Jun, 07:30</p>
              <p className="num mt-2 text-2xl leading-snug font-semibold tracking-tight md:text-3xl">18.1 km in 35 min, top speed 62 km/h, <span className="text-primary">3 hard-braking spots.</span></p>
              <div className="mt-6 grid grid-cols-3 gap-4 border-t pt-5 text-sm">
                {[['Average', '31 km/h'], ['With stops', '41:12'], ['Per 10 km', '1.7 brakes']].map(([k, v]) => <div key={k}><div className="text-xs text-muted-foreground">{k}</div><div className="num mt-0.5 font-semibold">{v}</div></div>)}
              </div>
            </div>
          </Feature>

          <Feature flip title="Find the spots that make you brake" body="Each hard brake is pinned where it happened, with how fast you were going and how hard you stopped. Tap one and the map flies there.">
            <ul className="divide-y">
              {[['62 to 21 km/h', '0.52 g', '4:18 into the ride'], ['48 to 17 km/h', '0.41 g', '12:05 into the ride, phone felt a jolt'], ['55 to 24 km/h', '0.38 g', '27:40 into the ride']].map(([a, g, t], n) => (
                <li key={n} className="flex items-center gap-4 px-6 py-4"><span className="grid size-8 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n + 1}</span><span className="flex-1"><span className="num block font-medium">{a}</span><span className="block text-xs text-muted-foreground">{t}</span></span><span className="num text-lg font-semibold">{g}</span></li>))}
            </ul>
          </Feature>

          <Feature title="Ride against ride" body="Put any two rides side by side. Same commute, smoother this week? The arrows tell you which ride came out better.">
            <div className="grid gap-5 p-6 md:p-8">
              {[['Average speed', 31, 27, 'km/h', true], ['Hard brakes per 10 km', 1.1, 2.4, '', false]].map(([l, a, b, u, up]) => (
                <div key={l as string} className="grid gap-2"><div className="text-sm font-medium">{l}</div>
                  {[a, b].map((v, j) => <div key={j} className="flex items-center gap-3"><div className="h-2 flex-1 rounded-full bg-muted"><div className={cn('h-full rounded-full', j ? 'bg-r1' : 'bg-foreground')} style={{ width: `${(v as number) / Math.max(a as number, b as number) * 100}%` }} /></div><span className={cn('num w-24 text-right text-sm', !j && 'font-semibold')}>{String(v)} {u}{!j && <ArrowUp className={cn('ml-1 inline size-3.5 text-primary', !up && 'rotate-180')} />}</span></div>)}
                </div>))}
            </div>
          </Feature>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-24 md:px-6 md:pb-32">
          <h2 className="max-w-xl text-4xl font-semibold tracking-tight md:text-5xl">Any ride, any road</h2>
          <p className="mt-4 max-w-[52ch] text-lg text-muted-foreground">Motorbike, bicycle or scooter. If it moves and your phone comes along, RideLog keeps the log.</p>
          <div className="mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-3 md:overflow-visible">
            {([['vegas', 'City commutes', 'See which junctions make you brake every morning.'], ['bikeMilan', 'Bike rides', 'Pocket the phone and pedal. The route draws itself.'], ['openRoad', 'Open roads', 'Long rides, top speeds and every stop, kept for later.']] as [PhotoKey, string, string][]).map(([k, t, d]) => (
              <figure key={k} className="relative aspect-[3/4] w-[78%] shrink-0 snap-center overflow-hidden rounded-3xl border md:w-auto">
                <Photo k={k} sizes="(min-width: 768px) 33vw, 80vw" />
                <figcaption className="absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,var(--ink),transparent)] p-5 pt-16">
                  <div className="text-xl font-semibold">{t}</div>
                  <p className="mt-1 text-sm text-muted-foreground">{d}</p>
                </figcaption>
              </figure>))}
          </div>
        </section>

        <section id="how" className="border-y bg-card/50">
          <div className="mx-auto max-w-6xl px-4 py-24 md:px-6">
            <h2 className="max-w-xl text-4xl font-semibold tracking-tight md:text-5xl">Ready before you’ve buckled up</h2>
            <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
              {[['Tap Start', 'Allow location once. RideLog keeps your screen awake so GPS keeps tracking all the way.'],
                ['Ride', 'GPS records the route and your speed every second. The motion sensor feels sharp stops speed alone would miss.'],
                ['Hold Stop', 'Hold for a second, so a bump in a pocket can’t end the ride. Your write-up opens right away.']].map(([t, d], n) => (
                <li key={t} className="border-t pt-6"><span className="num text-sm text-muted-foreground">Step {n + 1}</span><h3 className="mt-2 text-xl font-semibold">{t}</h3><p className="mt-2 text-muted-foreground">{d}</p></li>))}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-px overflow-hidden px-4 py-24 md:grid-cols-4 md:px-6">
          {[['0.35 g', 'is a hard brake: about 12 km/h lost in one second'], ['1 second', 'hold to stop, so a pocket bump can’t end a ride'], ['0 apps', 'to install. It runs in the browser you already have'], ['1 tap', 'to compare your last two rides']].map(([n, l]) => (
            <div key={n} className="border-l px-5 py-2 first:border-l-0 max-md:border-l-0 max-md:border-t max-md:py-6 max-md:first:border-t-0"><div className="num text-4xl font-semibold tracking-tight">{n}</div><p className="mt-2 text-sm text-muted-foreground">{l}</p></div>))}
        </section>

        <section id="faq" className="mx-auto max-w-3xl px-4 pb-24 md:px-6">
          <h2 className="text-4xl font-semibold tracking-tight">Questions</h2>
          <div className="mt-8 divide-y border-y">
            {faq.map(([q, a], n) => (
              <details key={q} className="group py-5" open={n === 0}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-medium [&::-webkit-details-marker]:hidden">{q}<ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary>
                <p className="mt-3 max-w-[60ch] text-muted-foreground">{a}</p>
              </details>))}
          </div>
        </section>

        <section className="relative isolate overflow-hidden border-t px-4 py-32 text-center md:px-6 md:py-40">
          <div aria-hidden="true" className="absolute inset-0 -z-20"><Photo k="lightTrails" grade="deep" /><div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--ink)_40%,transparent),var(--ink)_85%)]" /></div>
          <Arc className="top-[55%] -z-10 h-[700px] w-[1200px]" />
          <h2 className="mx-auto max-w-2xl text-4xl font-semibold tracking-tight md:text-6xl">Your next ride writes itself</h2>
          <p className="mx-auto mt-4 max-w-[46ch] text-lg text-muted-foreground">Try the demo ride now. Create an account when you want your rides on every device.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link className={cn(buttonVariants({ size: 'lg' }), 'rounded-full px-6')} to={primary.to}>{primary.label}</Link>
            {!data && <Link className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'rounded-full bg-transparent px-6')} to="/signup">Create a free account</Link>}
          </div>
        </section>
      </main>

      <footer className="border-t"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground md:px-6"><Logo className="text-foreground" /><nav className="flex gap-5"><Link to="/app" className="hover:text-foreground">Ride</Link><Link to="/login" className="hover:text-foreground">Sign in</Link><a href="#faq" className="hover:text-foreground">Questions</a></nav><span>Set it up before you set off.</span></div>
        <p className="mx-auto max-w-6xl px-4 pb-8 text-xs text-muted-foreground md:px-6">Photos on Unsplash by {(['wetStreet', 'vegas', 'bikeMilan', 'openRoad', 'lightTrails'] as PhotoKey[]).map((k, i, a) => <span key={k}><a className="underline underline-offset-2 hover:text-foreground" href={photos[k].page} target="_blank" rel="noreferrer">{photos[k].by}</a>{i < a.length - 2 ? ', ' : i === a.length - 2 ? ' and ' : '.'}</span>)}</p>
      </footer>
    </div>
  );
}

function Feature({ title, body, flip, children }: { title: string; body: string; flip?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid items-center gap-8 md:grid-cols-2 md:gap-16">
      <div className={cn(flip && 'md:order-2')}><h3 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h3><p className="mt-3 max-w-[46ch] text-muted-foreground">{body}</p></div>
      <div className="overflow-hidden rounded-3xl border bg-card shadow-float">{children}</div>
    </div>
  );
}
