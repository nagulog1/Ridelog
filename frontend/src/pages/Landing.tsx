import { Link } from 'react-router-dom';
import { ArrowUp, ChevronDown, Download } from 'lucide-react';
import { useSession } from '../lib/auth';
import { buttonVariants } from '../components/ui/button';
import { Logo } from '../components/Logo';
import { Phone } from '../components/Phone';
import { AppTour, Notice, Odometer, RouteLine } from '../components/landing';
import { Photo, photos, type PhotoKey } from '../components/Photo';
import { cn } from '../lib/utils';
import { useForceDark } from '../lib/theme';

/** Served from the site itself (the repo's GitHub releases are private). The Android workflow refreshes it. */
export const APK_URL = '/download/RideLog.apk';
const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

const tour = [
  { src: '/screens/live.webp', title: 'Ride', body: 'Big speed you can read at a glance, the limit for the road you’re on, and a nudge when you go over it.' },
  { src: '/screens/detail.webp', title: 'After the ride', body: 'Your route coloured by speed, with every hard brake pinned where it happened. Tap a pin and the map flies there.' },
  { src: '/screens/rides.webp', title: 'Rides', body: 'Your week at a glance, your streak, and the rides of people you follow.' },
  { src: '/screens/progress.webp', title: 'Progress', body: 'Kilometres by month, ride days, and a heatmap of the streets you ride most.' },
  { src: '/screens/share.webp', title: 'Share', body: 'Turn a ride into a poster or a story and post it straight from the app.' },
];

const faq = [
  ['Is RideLog on the Play Store?', 'Not yet. Download RideLog.apk from this page and tap Install. Each new version installs over the old one, so your rides and sign-in stay put.'],
  ['My phone warns about an unknown app', 'That’s Android’s standard message for any app that isn’t from the Play Store. Tap Settings, turn on “Allow from this source” for Chrome, then go back and tap Install.'],
  ['Does it record with the screen off?', 'Yes. The app keeps recording with the screen locked or another app open, and Android shows a “Recording your ride” notification while it does. Hold Stop in the app to finish.'],
  ['What about iPhone?', 'There’s no iPhone app yet. RideLog runs in Safari: tap Share, then Add to Home Screen. Keep the screen on while you ride, because the browser pauses GPS when it locks.'],
  ['What counts as a hard brake?', 'Losing about 12 km/h in one second (0.35 g) from above 15 km/h, or a softer slowdown when the phone feels a sharp jolt at the same moment.'],
  ['Who can see my rides?', 'You, and riders you let follow you. Without an account, rides stay on your phone. With one, they back up to your account and show up on the web too.'],
];

function DownloadButton({ className }: { className?: string }) {
  return <a href={APK_URL} download className={cn(buttonVariants({ size: 'xl' }), 'rounded-full px-7 max-sm:w-full', className)}><Download className="size-5!" />Download for Android</a>;
}

export default function Landing() {
  useForceDark();
  const { data } = useSession();
  const web = data ? { to: '/app', label: 'Open in the browser' } : { to: '/app?demo=1', label: 'Or try it in the browser' };
  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 md:px-6">
          <Link to="/" aria-label="RideLog home"><Logo /></Link>
          <nav className="hidden gap-6 text-sm text-muted-foreground md:flex"><a className="hover:text-foreground" href="#screen-off">Screen off</a><a className="hover:text-foreground" href="#tour">The app</a><a className="hover:text-foreground" href="#install">Install</a><a className="hover:text-foreground" href="#faq">Questions</a></nav>
          <div className="ml-auto flex items-center gap-1.5">
            {data ? <Link className={buttonVariants({ variant: 'ghost', size: 'sm' })} to="/app">Open</Link> : <Link className={buttonVariants({ variant: 'ghost', size: 'sm' })} to="/login">Sign in</Link>}
            <a href={APK_URL} download className={cn(buttonVariants({ size: 'sm' }), 'rounded-full px-4')}>Get the app</a>
          </div>
        </div>
      </header>

      <main>
        {/* Hero: the trip odometer and a route drawing itself, type first, no photo. */}
        <section className="relative isolate overflow-hidden">
          <RouteLine className="absolute inset-x-0 top-6 -z-10 h-[380px] w-full md:top-10 md:h-[430px]" />
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-8 pb-16 md:grid-cols-[1fr_300px] md:gap-12 md:px-6 md:pt-14 md:pb-24">
            <div>
              <Odometer value="018.1" unit="km" />
              <h1 className="mt-[150px] max-w-[13ch] text-[44px] leading-[1.02] font-semibold tracking-[-0.035em] md:mt-[250px] md:text-[80px]">Every kilometre, logged from your pocket.</h1>
              <p className="mt-5 max-w-[44ch] text-lg text-muted-foreground">RideLog for Android draws your route, counts every hard brake and keeps recording with the screen off.</p>
              <dl className="mt-8 grid max-w-md grid-cols-3 border-t pt-4">
                {[['35 min', 'riding'], ['62 km/h', 'top speed'], ['3', 'hard brakes']].map(([v, k], i) => <div key={k}><dt className="sr-only">{k}</dt><dd className={cn('num text-2xl font-semibold', i === 2 && 'text-primary')}>{v}</dd><dd className="text-sm text-muted-foreground">{k}</dd></div>)}
              </dl>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <DownloadButton />
                <Link className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }), 'rounded-full text-muted-foreground')} to={web.to}>{web.label}</Link>
              </div>
              <p className="mt-3 text-xs text-muted-foreground max-sm:text-center">{isIOS ? 'On iPhone? Use the browser version for now.' : 'Free · 4 MB · Android 7 or newer · No account needed'}</p>
            </div>
            <Phone src="/screens/live.webp" alt="RideLog recording a ride at 38 km/h, over the 30 km/h limit" eager className="hidden self-end md:block" />
          </div>
        </section>

        {/* What only the app does: a locked phone that is still recording. */}
        <section id="screen-off" className="relative isolate overflow-hidden border-y">
          <div aria-hidden="true" className="absolute inset-0 -z-10"><Photo k="wetStreet" grade="deep" /><div className="absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--ink)_30%,transparent),var(--ink)_92%)] md:bg-[linear-gradient(to_right,color-mix(in_srgb,var(--ink)_20%,transparent),var(--ink)_70%)]" /></div>
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 md:grid-cols-2 md:gap-16 md:px-6 md:py-28">
            <div className="mx-auto w-full max-w-[380px]">
              <p className="text-center text-sm text-muted-foreground">Saturday 6 June</p>
              <p className="num text-center text-[88px] leading-none font-medium tracking-[-0.05em]">07:42</p>
              <div className="mt-8 grid gap-2.5">
                <Notice when="Recording · 12 min" title="Recording your ride" body="5.4 km so far, top speed 48 km/h. Tap to open, hold Stop to finish." />
                <Notice when="2 min ago" title="Over the 30 km/h limit" body="Türkenstraße. Ease off." />
              </div>
            </div>
            <div>
              <h2 className="text-4xl leading-[1.04] font-semibold tracking-tight md:text-6xl">Lock your phone. <span className="text-primary">RideLog keeps recording.</span></h2>
              <p className="mt-5 max-w-[44ch] text-lg text-muted-foreground">A browser has to keep the screen on to track you. The app doesn’t. Pocket the phone, open another app, ride an hour: the route is all there when you hold Stop.</p>
            </div>
          </div>
        </section>

        <section id="tour" className="mx-auto max-w-6xl px-4 pt-24 md:px-6 md:pt-32">
          <h2 className="max-w-xl text-4xl font-semibold tracking-tight md:text-5xl">One app, from Start to the write-up</h2>
          <div className="mt-6 md:mt-12"><AppTour steps={tour} /></div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-20 px-4 py-24 md:px-6 md:py-32">
          <Feature title="Find the spots that make you brake" body="Each hard brake is pinned where it happened, with how fast you were going and how hard you stopped.">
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
                <li key={t} className="border-t pt-6"><span className="num grid size-9 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n + 1}</span><h3 className="mt-4 text-xl font-semibold">{t}</h3><p className="mt-2 text-muted-foreground">{d}</p></li>))}
            </ol>
            <DownloadButton className="mt-12" />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-24 md:px-6 md:py-32">
          <h2 className="max-w-xl text-4xl font-semibold tracking-tight md:text-5xl">Any ride, any road</h2>
          <p className="mt-4 max-w-[52ch] text-lg text-muted-foreground">Motorbike, bicycle or scooter. If it moves and your phone comes along, RideLog keeps the log.</p>
          <div className="mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] md:grid md:grid-cols-3 md:overflow-visible">
            {([['vegas', 'City commutes', 'See which junctions make you brake every morning.'], ['bikeMilan', 'Bike rides', 'Pocket the phone and pedal. The route draws itself.'], ['openRoad', 'Open roads', 'Long rides, top speeds and every stop, kept for later.']] as [PhotoKey, string, string][]).map(([k, t, d]) => (
              <figure key={k} className="group relative aspect-[3/4] w-[78%] shrink-0 snap-center overflow-hidden rounded-3xl border md:w-auto">
                <Photo k={k} sizes="(min-width: 768px) 33vw, 80vw" className="transition-transform duration-500 group-hover:scale-[1.03]" />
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

        <section className="relative isolate overflow-hidden border-t px-4 py-28 md:px-6 md:py-36">
          <div aria-hidden="true" className="absolute inset-0 -z-20"><Photo k="lightTrails" grade="deep" /><div className="absolute inset-0 bg-[linear-gradient(to_top,var(--ink)_20%,color-mix(in_srgb,var(--ink)_50%,transparent))]" /></div>
          <div className="mx-auto max-w-6xl">
            <img src="/icon.svg" alt="" className="size-16 rounded-2xl" />
            <h2 className="mt-6 max-w-[14ch] text-5xl leading-[1.02] font-semibold tracking-tight md:text-7xl">Your next ride writes itself.</h2>
            <p className="mt-4 max-w-[44ch] text-lg text-muted-foreground">Get the app, lock your screen and go. Sign in when you want your rides on the web too.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <DownloadButton />
              <Link className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }), 'rounded-full text-muted-foreground')} to={web.to}>{web.label}</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground md:px-6"><Logo className="text-foreground" /><nav className="flex flex-wrap gap-5"><a href={APK_URL} download className="hover:text-foreground">Android app</a><Link to="/app" className="hover:text-foreground">Web app</Link><Link to="/login" className="hover:text-foreground">Sign in</Link><a href="#faq" className="hover:text-foreground">Questions</a></nav></div>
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
