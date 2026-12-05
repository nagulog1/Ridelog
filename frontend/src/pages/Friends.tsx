import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Clock, MapPin, Search, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { social, type FeedRide, type Friend, type Friends as FriendsData, type FriendState, type Rider } from '../lib/social';
import { useSession } from '../lib/auth';
import { du, km, plural } from '../lib/ride';
import { FriendCard } from '../components/social';
import { Avatar } from '../components/Avatar';
import { Button, buttonVariants } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { cn } from '../lib/utils';

/** Friends, Instagram style: send a request, they accept or decline. Friends see a few key numbers and each other's rides. */
export default function Friends() {
  const { data, isPending } = useSession();
  const [tab, setTab] = useState<'people' | 'rides'>('people');
  const [d, setD] = useState<FriendsData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => social.friends().then(x => { setD(x); setErr(null) }).catch(e => setErr(e.message));
  useEffect(() => { if (data) load() }, [data?.user.id]);

  if (!isPending && !data) return (
    <div className="mx-auto grid max-w-2xl gap-4 px-4 py-6 md:px-6 md:py-10">
      <h1 className="text-3xl font-semibold">Friends</h1>
      <div className="grid gap-4 rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">
        <p>Add friends to see their week, their rides and the places they pin. Sign in first so they can find you.</p>
        <Link to="/login" className={cn(buttonVariants({ size: 'lg' }), 'w-full')}>Sign in</Link>
      </div>
    </div>
  );
  const noUsername = data && !data.user.username;
  return (
    <div className="mx-auto grid max-w-2xl gap-5 px-4 py-6 md:px-6 md:py-10">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-3xl font-semibold">Friends</h1>
        <Link to="/app/places" className={buttonVariants({ variant: 'outline', size: 'sm' })}><MapPin />Places</Link>
      </div>
      <div role="tablist" aria-label="Friends view" className="grid grid-cols-2 rounded-full border bg-card p-1 text-sm font-medium">
        {(['people', 'rides'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
          className={cn('flex items-center justify-center gap-1.5 rounded-full py-2 transition-colors', tab === t ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>
          {t === 'people' ? <>Friends{d && d.incoming.length > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground">{d.incoming.length}</span>}</> : 'Their rides'}
        </button>)}
      </div>
      {tab === 'rides' ? <FriendsFeed /> : <>
        {noUsername && <p className="rounded-2xl bg-muted p-3 text-sm">Pick a username on your <Link to="/app/profile" className="font-medium underline underline-offset-4">Profile</Link> so friends can find you.</p>}
        <FindRiders onChange={load} />
        {err && <p className="text-sm text-muted-foreground">{err}</p>}
        {!d && !err && <p className="text-sm text-muted-foreground">Loading friends…</p>}
        {d && <>
          {d.incoming.length > 0 && <section className="grid gap-2" aria-label="Friend requests">
            <h2 className="text-sm font-medium text-muted-foreground">Requests · {d.incoming.length}</h2>
            <ul className="grid gap-2">{d.incoming.map(r => <RequestRow key={r.id} r={r} onDone={load} />)}</ul>
          </section>}
          <section className="grid gap-2" aria-label="Your friends">
            <h2 className="text-sm font-medium text-muted-foreground">{d.friends.length ? `${plural(d.friends.length, 'friend')} · this week first` : 'Your friends'}</h2>
            {d.friends.length
              ? <ul className="grid gap-3">{d.friends.map((f, i) => <FriendRow key={f.id} f={f} top={i === 0 && f.stats.week > 0 && d.friends.length > 1} onRemoved={load} />)}</ul>
              : <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground"><Users className="mx-auto mb-2 size-5" />No friends yet. Search above to send a request. They’ll see it on their Friends tab.</div>}
          </section>
          {d.outgoing.length > 0 && <section className="grid gap-2" aria-label="Requests you sent">
            <h2 className="text-sm font-medium text-muted-foreground">Sent · waiting for them</h2>
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{d.outgoing.map(r => <li key={r.id} className="flex items-center gap-3 p-3">
              <Avatar src={r.image} name={r.name} className="size-9 text-xs" />
              <Who r={r} />
              <StateButton r={{ ...r, state: 'sent' }} onChange={load} />
            </li>)}</ul>
          </section>}
        </>}
      </>}
    </div>
  );
}

const Who = ({ r, sub }: { r: Rider; sub?: string }) => (
  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{r.name}</div><div className="truncate text-xs text-muted-foreground">{sub ?? (r.username ? '@' + r.username : '')}</div></div>
);

function RequestRow({ r, onDone }: { r: Rider; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const act = (f: (r: Rider) => Promise<unknown>) => async () => { setBusy(true); try { await f(r) } finally { setBusy(false); onDone() } };
  return (
    <li className="flex items-center gap-3 rounded-2xl border bg-card p-3">
      <Avatar src={r.image} name={r.name} className="size-11 text-sm" />
      <Who r={r} sub={(r.username ? '@' + r.username + ' · ' : '') + 'wants to be friends'} />
      <Button size="sm" variant="outline" disabled={busy} aria-label={`Decline ${r.name}`} onClick={act(social.remove)}><X /></Button>
      <Button size="sm" disabled={busy} onClick={act(social.accept)}><Check />Accept</Button>
    </li>
  );
}

/** A friend and the four numbers friends get to see. Tap the name row for the remove option. */
function FriendRow({ f, top, onRemoved }: { f: Friend; top: boolean; onRemoved: () => void }) {
  const [open, setOpen] = useState(false), [sure, setSure] = useState(false);
  return (
    <li className={cn('overflow-hidden rounded-2xl border bg-card', top && 'border-primary')}>
      <button className="flex w-full items-center gap-3 px-4 pt-4 text-left" aria-expanded={open} onClick={() => { setOpen(o => !o); setSure(false) }}>
        <Avatar src={f.image} name={f.name} className="size-10 text-sm" />
        <Who r={f} />
        {top && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Top this week</span>}
      </button>
      <div className="num grid grid-cols-4 gap-2 px-4 pt-3 pb-4">
        <Num label="This week" n={km(f.stats.week)} unit={du()} lime />
        <Num label="Total" n={Math.round(+km(f.stats.total)).toLocaleString()} unit={du()} />
        <Num label="Rides" n={f.stats.rides} />
        <Num label="Longest" n={km(f.stats.longest)} unit={du()} />
      </div>
      {open && <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <span>Friends since {new Date(f.since).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        <Button size="sm" variant={sure ? 'destructive' : 'ghost'} className="-mr-2" onClick={async () => { if (!sure) return setSure(true); await social.remove(f).catch(() => {}); onRemoved() }}>
          <UserMinus />{sure ? 'Tap again to remove' : 'Remove friend'}</Button>
      </div>}
    </li>
  );
}
const Num = ({ label, n, unit, lime }: { label: string; n: React.ReactNode; unit?: string; lime?: boolean }) => (
  <div className="min-w-0"><div className="truncate text-[11px] text-muted-foreground">{label}</div><div className={cn('truncate text-lg font-semibold leading-tight', lime && 'text-primary')}>{n}{unit && <span className="ml-0.5 text-[11px] font-normal text-muted-foreground">{unit}</span>}</div></div>
);

const LABEL: Record<FriendState, string> = { none: 'Add', sent: 'Requested', received: 'Accept', friends: 'Friends' };
/** One button that follows the request: Add → Requested (tap to cancel) · Accept → Friends. */
function StateButton({ r, onChange }: { r: Rider; onChange: (s: FriendState) => void }) {
  const [busy, setBusy] = useState(false);
  const s = r.state ?? 'none';
  const go = async () => {
    setBusy(true);
    try { onChange(s === 'none' ? await social.add(r) : s === 'received' ? await social.accept(r) : s === 'sent' ? await social.remove(r) : s) }
    catch { /* keep as is */ } finally { setBusy(false) }
  };
  const Icon = s === 'none' ? UserPlus : s === 'sent' ? Clock : Check;
  return <Button size="sm" variant={s === 'none' || s === 'received' ? 'default' : 'outline'} disabled={busy || s === 'friends'} onClick={go}
    aria-label={s === 'sent' ? `Cancel request to ${r.name}` : undefined}><Icon />{LABEL[s]}</Button>;
}

/** Search for riders by @username or name. */
function FindRiders({ onChange }: { onChange: () => void }) {
  const [q, setQ] = useState(''); const [res, setRes] = useState<Rider[] | null>(null);
  const t = useRef<number>(0);
  useEffect(() => {
    clearTimeout(t.current);
    if (q.trim().length < 2) { setRes(null); return }
    t.current = window.setTimeout(() => social.search(q).then(setRes).catch(() => setRes([])), 250);
  }, [q]);
  return (
    <div className="grid gap-2">
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Add friends by @username or name" className="h-12 rounded-2xl pl-9" aria-label="Find riders" />
      </label>
      {res && <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {res.length ? res.map(r => <li key={r.id} className="flex items-center gap-3 p-3">
          <Avatar src={r.image} name={r.name} className="size-9 text-xs" />
          <Who r={r} />
          <StateButton r={r} onChange={s => { setRes(res.map(x => x.id === r.id ? { ...x, state: s } : x)); onChange() }} />
        </li>) : <li className="p-4 text-sm text-muted-foreground">No riders found. They need a username, set on their Profile page.</li>}
      </ul>}
    </div>
  );
}

/** Rides from friends, with kudos. */
function FriendsFeed() {
  const [feed, setFeed] = useState<FeedRide[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { social.feed().then(setFeed).catch(e => setErr(e.message)) }, []);
  return err ? <p className="text-sm text-muted-foreground">{err}</p>
    : !feed ? <p className="text-sm text-muted-foreground">Loading rides…</p>
    : !feed.length ? <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Your friends’ rides show up here once they accept your request.</div>
    : <ul className="grid gap-4">{feed.map(r => <li key={r.id}><FriendCard r={r} onChange={n => setFeed(f => f!.map(x => x.id === n.id ? n : x))} /></li>)}</ul>;
}
