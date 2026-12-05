import { Link } from 'react-router-dom';
import { ArrowUp, ChevronDown, Download } from 'lucide-react';
import { useSession } from '../lib/auth';
import { buttonVariants } from '../components/ui/button';
import { Logo } from '../components/Logo';
import { Phone } from '../components/Phone';
import { Photo, photos, type PhotoKey } from '../components/Photo';
import { cn } from '../lib/utils';
import { useForceDark } from '../lib/theme';

export const APK_URL = '/download/RideLog.apk';
const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

const faq = [
  ['Is RideLog on the Play Store?', 'Not yet. Download RideLog.apk from this page and tap Install. Each new version installs over the old one, so your rides and sign-in stay put.'],
  ['My phone says the app is from an unknown source', 'That’s Android’s standard message for any app that isn’t from the Play Store. Tap Settings, turn on “Allow from this source” for Chrome, then go back and tap Install.'],
  ['Does it record with the screen off?', 'Yes. The app keeps recording with the screen locked or another app open, and Android shows a “Recording your ride” notification while it does. Hold Stop in the app to finish.'],
  ['What about iPhone?', 'There’s no iPhone app yet. RideLog runs in Safari: tap Share, then Add to Home Screen. Keep the screen on while you ride, because the browser pauses GPS when it locks.'],
  ['What counts as a hard brake?', 'Losing about 12 km/h in one second (0.35 g) from above 15 km/h, or a softer slowdown when the phone feels a sharp jolt at the same moment.'],
  ['Who can see my rides?', 'You, and riders you let follow you. Without an account, rides stay on your phone. With one, they back up to your account and show up on the web too.'],
];

const tour: [string, string, string][] = [
  ['/screens/live.webp', 'Ride', 'Big speed, the limit for the road you’re on, and a nudge when you go over it.'],
  ['/screens/detail.webp', 'After the ride', 'Your route coloured by speed, with every hard brake pinned where it happened.'],
  ['/screens/rides.webp', 'Rides', 'Your week at a glance, and the rides of people you follow.'],
  ['/screens/progress.webp', 'Progress', 'Kilometres by month, ride days and a heatmap of the streets you ride most.'],
  ['/screens/share.webp', 'Share', 'Turn a ride into a poster or a story and post it straight from the app.'],
];

function Arc({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('pointer-events-none absolute left-1/2 -translate-x-1/2', className)}><div className="arc absolute inset-0" /></div>;
}

/** The app's real foreground-service notification, drawn the way Android shows it. */
function RecordingNotice({ className }: { className?: string }) {
  return (
    <div className={cn('flex w-[272px] items-start gap-3 rounded-[22px] border bg-card/95 p-3.5 text-left shadow-float backdrop-blur', className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary"><img src="/icon.svg" alt="" className="size-6" /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">RideLog <span aria-hidden="true">·</span> now <span className="rec-dot ml-auto size-1.5 rounded-full bg-primary" /></span>
        <span className="mt-0.5 block text-sm font-semibold">Recording your ride</span>
        <span className="block text-xs leading-snug text-muted-foreground">RideLog keeps tracking with the screen off. Tap to open, hold Stop to finish.</span>
      </span>
    </div>
  );
}

function DownloadButton({ className, label = 'Download for Android' }: { className?: string; label?: string }) {
  return <a href={APK_URL} download className={cn(buttonVariants({ size: 'lg' }), 'h-14 rounded-full px-7 text-base font-semibold', className)}><Download />{label}</a>;
}

export default function Landing() {
  useForceDark();
  const { data } = useSession();
  const web = data ? { to: '/app', label: 'Open in the browser' } : { to: '/app?demo=1', label: 'Try it in the browser' };
  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 md:px-6">
          <Link to="/" aria-label="RideLog home"><Logo /></Link>
          <nav className="hidden gap-6 text-sm text-muted-foreground md:flex"><a className="hover:text-foreground" href="#tour">The app</a><a className="hover:text-foreground" href="#install">Install</a><a className="hover:text-foreground" href="#faq">Questions</a></nav>
          <div className="ml-auto flex items-center gap-2">
            {data ? <Link className={buttonVariants({ variant: 'ghost', size: 'sm' })} to="/app">Open</Link> : <Link className={buttonVariants({ variant: 'ghost', size: 'sm' })} to="/login">Sign in</Link>}
            <a href={APK_URL} download className={cn(buttonVariants({ size: 'sm' }), 'rounded-full px-4')}><Download />Get the app</a>
          </div>
        </div>
      </header>

      <main>
        <section className="relative isolate px-4 pt-12 md:px-6 md:pt-20">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-20 h-[640px] md:h-[760px]">
            <Photo k="wetStreet" eager grade="deep" />
            <div className="absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--ink)_55%,transparent),color-mix(in_srgb,var(--ink)_35%,transparent)_40%,var(--ink))]" />
          </div>
          <div className="grain -z-10" />
          <Arc className="top-[52%] -z-10 h-[900px] w-[1500px] md:top-[30%]" />
          <div className="mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-[1.1fr_1fr] md:gap-8">
            <div className="text-center md:text-left">
              <a href="#install" className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground hover:text-foreground"><span className="rounded-full bg-primary px-1.5 py-px text-[10px] font-semibold text-primary-foreground">New</span>RideLog for Android is here</a>
              <h1 className="mt-6 text-[46px] leading-[1.02] font-semibold tracking-[-0.035em] md:text-[72px]">Pocket your phone. RideLog does the rest.</h1>
              <p className="mx-auto mt-5 max-w-[46ch] text-lg text-muted-foreground md:mx-0">Tap Start, lock the screen and ride. The app maps your route, warns you over the speed limit and pins every spot where you braked hard.</p>
              <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center md:justify-start">
                <DownloadButton />
                <Link className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-14 rounded-full bg-transparent px-6')} to={web.to}>{web.label}</Link>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">{isIOS ? 'On iPhone? Use it in Safari for now. The Android app is a 4 MB download.' : 'Free · 4 MB · Android 7 or newer · No account needed'}</p>
            </div>
            <div className="relative mx-auto w-[248px] md:w-[300px]">
              <Phone src="/screens/live.webp" alt="RideLog recording a ride: 38 km/h, over the 30 km/h limit, with the route on a map" eager className="md:rotate-[3deg]" />
              <RecordingNotice className="absolute -bottom-6 left-1/2 -translate-x-1/2 md:top-16 md:bottom-auto md:-left-44 md:translate-x-0" />
            </div>
          </div>
        </section>

        <section className="mx-auto mt-24 grid max-w-6xl gap-px px-4 md:mt-32 md:grid-cols-4 md:px-6">
          {[['Screen off', 'and still recording, with a notification while it runs'], ['0.35 g', 'is a hard brake: about 12 km/h lost in one second'], ['Live limits', 'for the road you’re on, with a buzz when you go over'], ['1 second', 'hold to stop, so a pocket bump can’t end a ride']].map(([n, l]) => (
            <div key={n} className="border-l px-5 py-2 first:border-l-0 max-md:border-l-0 max-md:border-t max-md:px-0 max-md:py-6 max-md:first:border-t-0"><div className="num text-3xl font-semibold tracking-tight md:text-4xl">{n}</div><p className="mt-2 text-sm text-muted-foreground">{l}</p></div>))}
        </section>

        <section id="tour" className="py-24 md:py-32">
          <div className="mx-auto max-w-6xl px-4 md:px-6">
            <h2 className="max-w-xl text-4xl font-semibold tracking-tight md:text-5xl">Five screens, no setup</h2>
            <p className="mt-4 max-w-[52ch] text-lg text-muted-foreground">This is the app as it is on your phone. Swipe through.</p>
          </div>
          <ol className="mt-12 flex snap-x snap-mandatory scroll-px-4 gap-5 overflow-x-auto px-4 pb-4 [scrollbar-width:none] md:mx-auto md:max-w-6xl md:scroll-px-6 md:px-6">
            {tour.map(([src, t, d], n) => (
              <li key={t} className="w-[62%] shrink-0 snap-start sm:w-[40%] md:w-[calc((100%-4*1.25rem)/4.3)]">
                <Phone src={src} alt={`RideLog ${t} screen`} />
                <div className="mt-5 flex items-baseline gap-2"><span className="num text-sm text-muted-foreground">0{n + 1}</span><h3 className="text-lg font-semibold">{t}</h3></div>
                <p className="mt-1 text-sm text-muted-foreground">{d}</p>
              </li>))}
          </ol>
        </section>

        <section className="mx-auto grid max-w-6xl gap-20 px-4 pb-24 md:px-6 md:pb-32">
          <Feature title="Find the spots that make you brake" body="Each hard brake is pinned where it happened, with how fast you were going and how hard you stopped. Tap one and the map flies there.">
            <ul className="divide-y">
              {[['62 to 21 km/h', '0.52 g', '4:18 into the ride'], ['48 to 17 km/h', '0.41 g', '12:05 into the ride, phone felt a jolt'], ['55 to 24 km/h', '0.38 g', '27:40 into the ride']].map(([a, g, t], n) => (
                <li key={n} className="flex items-center gap-4 px-6 py-4"><span className="grid size-8 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n + 1}</span><span className="flex-1"><span className="num block font-medium">{a}</span><span className="block text-xs text-muted-foreground">{t}</span></span><span className="num text-lg font-semibold">{g}</span></li>))}
            </ul>
          </Feature>

          <Feature flip title="Ride against ride" body="Put any two rides side by side. Same commute, smoother this week? The arrows tell you which ride came out better.">
            <div className="grid gap-5 p-6 md:p-8">
              {[['Average speed', 31, 27, 'km/h', true], ['Hard brakes per 10 km', 1.1, 2.4, '', false]].map(([l, a, b, u, up]) => (
                <div key={l as string} className="grid gap-2"><div className="text-sm font-medium">{l}</div>
                  {[a, b].map((v, j) => <div key={j} className="flex items-center gap-3"><div className="h-2 flex-1 rounded-full bg-muted"><div className={cn('h-full rounded-full', j ? 'bg-r1' : 'bg-foreground')} style={{ width: `${(v as number) / Math.max(a as number, b as number) * 100}%` }} /></div><span className={cn('num w-24 text-right text-sm', !j && 'font-semibold')}>{String(v)} {u}{!j && <ArrowUp className={cn('ml-1 inline size-3.5 text-primary', !up && 'rotate-180')} />}</span></div>)}
                </div>))}
            </div>
          </Feature>
        </section>

        <section id="install" className="border-y bg-card/50">
          <div className="mx-auto max-w-6xl px-4 py-24 md:px-6">
            <h2 className="max-w-xl text-4xl font-semibold tracking-tight md:text-5xl">Installed before you’ve buckled up</h2>
            <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
              {[['Download', 'Tap Download for Android on your phone. RideLog.apk is about 4 MB.'],
                ['Install', 'Open the file and tap Install. If Android asks, allow installs from Chrome. That’s normal for apps outside the Play Store.'],
                ['Tap Start', 'Allow location “all the time” so it keeps recording with the screen off. Hold Stop when you arrive.']].map(([t, d], n) => (
                <li key={t} className="border-t pt-6"><span className="num grid size-8 place-items-center rounded-full border text-sm">{n + 1}</span><h3 className="mt-4 text-xl font-semibold">{t}</h3><p className="mt-2 text-muted-foreground">{d}</p></li>))}
            </ol>
            <DownloadButton className="mt-12" />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-24 md:px-6 md:py-32">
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

        <section className="relative isolate overflow-hidden border-t px-4 py-28 text-center md:px-6 md:py-36">
          <div aria-hidden="true" className="absolute inset-0 -z-20"><Photo k="lightTrails" grade="deep" /><div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--ink)_40%,transparent),var(--ink)_85%)]" /></div>
          <Arc className="top-[55%] -z-10 h-[700px] w-[1200px]" />
          <img src="/icon.svg" alt="" className="mx-auto size-16 rounded-2xl shadow-float" />
          <h2 className="mx-auto mt-6 max-w-2xl text-4xl font-semibold tracking-tight md:text-6xl">Your next ride writes itself</h2>
          <p className="mx-auto mt-4 max-w-[44ch] text-lg text-muted-foreground">Get the app, lock your screen and go. Sign in when you want your rides on the web too.</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <DownloadButton />
            <Link className={cn(buttonVariants({ variant: 'link' }), 'text-muted-foreground')} to={web.to}>{web.label}</Link>
          </div>
        </section>
      </main>

      <footer className="border-t"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground md:px-6"><Logo className="text-foreground" /><nav className="flex gap-5"><a href={APK_URL} download className="hover:text-foreground">Android app</a><Link to="/app" className="hover:text-foreground">Web app</Link><Link to="/login" className="hover:text-foreground">Sign in</Link><a href="#faq" className="hover:text-foreground">Questions</a></nav><span>Set it up before you set off.</span></div>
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
