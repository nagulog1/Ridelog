import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';

/* Privacy policy and terms. Plain words, kept short; update UPDATED when either text changes. */
const UPDATED = '6 December 2026';

function Page({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-4"><Link to="/" aria-label="RideLog home"><Logo /></Link>
        <nav className="flex gap-5 text-sm text-muted-foreground"><Link to="/privacy" className="hover:text-foreground">Privacy</Link><Link to="/terms" className="hover:text-foreground">Terms</Link></nav></header>
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-10">
        <p className="text-xs uppercase tracking-[.14em] text-muted-foreground">Updated {UPDATED}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">{title}</h1>
        <p className="mt-4 max-w-[60ch] text-lg text-muted-foreground">{intro}</p>
        <div className="mt-12 grid gap-10">{children}</div>
      </main>
    </div>
  );
}
const S = ({ n, h, children }: { n: string; h: string; children: ReactNode }) => (
  <section className="grid gap-3 border-t pt-6 md:grid-cols-[4rem_1fr]">
    <span className="font-mono text-sm text-primary">{n}</span>
    <div><h2 className="text-xl font-semibold">{h}</h2><div className="mt-3 grid gap-3 leading-relaxed text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">{children}</div></div>
  </section>
);

export function Privacy() {
  return (
    <Page title="Privacy policy" intro="RideLog is a ride diary. It keeps your rides for you and doesn’t sell, rent or share your data for advertising.">
      <S n="01" h="Without an account">
        <p>You can record rides without signing in. Those rides stay on your phone or in your browser and never reach our server.</p>
      </S>
      <S n="02" h="What we keep when you sign in">
        <p><strong>Account:</strong> your name, email address and a password (stored only as a secure hash). If you sign in with Google or GitHub, we receive your name and email address from them. We don’t get your Google or GitHub password, and we don’t use their profile photo.</p>
        <p><strong>Rides:</strong> the GPS route, times, speeds, distance, hard brakes and the weather at ride time, for each ride you save.</p>
        <p><strong>Profile and social:</strong> anything you add yourself, such as a username, photo, bio, vehicle, city, weekly goal, places you pin, friends and kudos.</p>
        <p><strong>Security:</strong> sign-in sessions (with the device’s IP address and browser name) and short-lived counters that stop people guessing passwords.</p>
      </S>
      <S n="03" h="Who can see it">
        <p>Your rides are private. Friends you accept can see your rides, kudos and a few stats. Pinned places marked “Only me” stay private. Nobody else at RideLog looks at your data except to fix a problem you report.</p>
      </S>
      <S n="04" h="Services RideLog uses">
        <p>RideLog runs on <strong>Vercel</strong> (hosting) and <strong>Neon</strong> (database). Map tiles come from <strong>CARTO</strong>. To show weather, speed limits and directions, the app sends the location it needs to <strong>Open-Meteo</strong>, <strong>OpenStreetMap Overpass</strong>, <strong>Photon</strong> and <strong>openrouteservice</strong>. Google and GitHub are used only if you choose to sign in with them. None of these get your name or email from us.</p>
      </S>
      <S n="05" h="Cookies">
        <p>One cookie keeps you signed in, and a short-lived one protects the Google or GitHub sign-in step. There are no advertising or tracking cookies, and no analytics.</p>
      </S>
      <S n="06" h="Your choices">
        <p>You can edit your profile, delete any ride, or delete your whole account from <strong>Profile → Account → Delete account</strong>. Deleting the account removes your profile, photo and synced rides from our database straight away.</p>
      </S>
      <S n="07" h="Changes">
        <p>If this policy changes, the new version appears on this page with a new date at the top.</p>
      </S>
    </Page>
  );
}

export function Terms() {
  return (
    <Page title="Terms of use" intro="The short version: ride safely, use RideLog for your own riding, and don’t rely on it for anything safety-critical.">
      <S n="01" h="Using RideLog">
        <p>RideLog is free to use. By using it you agree to these terms. You need to be old enough to agree to them where you live.</p>
      </S>
      <S n="02" h="Ride safely">
        <p>Keep your eyes on the road. Don’t handle your phone while riding. Speed limit alerts, hard-brake detection and directions come from GPS and open map data, which can be wrong or out of date. Always follow the road signs and the law.</p>
      </S>
      <S n="03" h="Your account and content">
        <p>Keep your sign-in details to yourself; you’re responsible for what happens in your account. Your rides and photos stay yours. You let RideLog store and show them to you and to the friends you choose. Don’t upload anything you don’t have the right to share, or anything offensive.</p>
      </S>
      <S n="04" h="Fair use">
        <p>Don’t try to break, overload or get around the security of RideLog, or use it to bother other riders. We may suspend accounts that do.</p>
      </S>
      <S n="05" h="No warranty">
        <p>RideLog is provided as it is, without any warranty. We do our best to keep it running and your rides safe, but we can’t promise it will always be available or free of errors, and we aren’t liable for losses from using it, as far as the law allows.</p>
      </S>
      <S n="06" h="Leaving and changes">
        <p>You can stop using RideLog and delete your account at any time. We may update these terms; the new version appears on this page with a new date at the top. See also the <Link to="/privacy" className="text-foreground underline underline-offset-4">privacy policy</Link>.</p>
      </S>
    </Page>
  );
}
