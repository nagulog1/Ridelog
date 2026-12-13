import { SpeedAlertSettings } from '../components/SpeedAlertSettings';
import { DevicesSection } from '../components/DevicesSection';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Bike, Camera, Car, Check, Ellipsis, Flame, KeyRound, LoaderCircle, LogOut, MapPin, Motorbike, Scooter, Trash2, Zap } from 'lucide-react';
import { authClient, signOut, useSession, type SessionUser } from '../lib/auth';
import { applyUnits, useUnits } from '../lib/prefs';
import { ThemePicker } from '../components/ThemeSwitch';
import { rides, useRides } from '../lib/store';
import { riderStats } from '../lib/stats';
import { distNum, du, dur, km, kmh, per10, su, type Units } from '../lib/ride';
import { Avatar } from '../components/Avatar';
import { Stat } from '../components/bits';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input, Label } from '../components/ui/input';
import { cn } from '../lib/utils';

const VEHICLES = [
  { id: 'bicycle', label: 'Bicycle', Icon: Bike },
  { id: 'ebike', label: 'E-bike', Icon: Zap },
  { id: 'scooter', label: 'Scooter', Icon: Scooter },
  { id: 'motorbike', label: 'Motorbike', Icon: Motorbike },
  { id: 'car', label: 'Car', Icon: Car },
  { id: 'other', label: 'Other', Icon: Ellipsis },
] as const;
const PRESETS = [
  ['cyclist', 'Cyclist'], ['motorbike', 'Motorbike'], ['scooter', 'Scooter'], ['ebike', 'E-bike'],
  ['car', 'Car'], ['helmet', 'Helmet'], ['pin', 'Map pin'], ['compass', 'Compass'],
] as const;
const vehicleOf = (id?: string | null) => VEHICLES.find(v => v.id === id);

async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch('/api' + path, { credentials: 'include', ...init, headers: { 'content-type': 'application/json', ...(init.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body as T;
}

/** Square-crops and shrinks a photo in the browser, so uploads stay small on mobile data. */
async function squarePhoto(file: File, size = 320): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d')!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  bmp.close?.();
  const webp = c.toDataURL('image/webp', 0.85);
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.85);
}

export default function Profile() {
  const { data, isPending, refetch } = useSession();
  if (isPending) return <div className="grid h-full place-items-center"><LoaderCircle className="size-5 animate-spin text-muted-foreground" /></div>;
  if (!data) return <Navigate to="/login" replace />;
  return <ProfileView user={data.user} refresh={() => refetch()} />;
}

function ProfileView({ user: u, refresh }: { user: SessionUser; refresh: () => void }) {
  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 py-6 md:px-6 md:py-10">
      <RiderCard u={u} refresh={refresh} />
      <Riding goalKm={u.weeklyGoalKm ?? 0} />
      <Details u={u} refresh={refresh} />
      <Preferences u={u} refresh={refresh} />
      <Section title="Speed alerts" hint="Saved on this phone."><Card className="px-4 pb-4"><SpeedAlertSettings /></Card></Section>
      <Section title="Devices" hint="RideLog Devices paired with your account."><DevicesSection /></Section>
      <AccountSection u={u} />
    </div>
  );
}

const Section = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section className="grid gap-3">
    <div><h2 className="text-lg font-semibold">{title}</h2>{hint && <p className="text-sm text-muted-foreground">{hint}</p>}</div>
    {children}
  </section>
);

/* ---------- photo, name, handle ---------- */
function RiderCard({ u, refresh }: { u: SessionUser; refresh: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const v = vehicleOf(u.vehicle);
  async function pick(f?: File) {
    if (!f) return;
    setErr(null); setBusy(true);
    try { await api('/me/avatar', { method: 'PUT', body: JSON.stringify({ data: await squarePhoto(f) }) }); refresh() }
    catch (e: any) { setErr(e?.message?.includes('decode') || e instanceof DOMException ? 'That file isn’t a photo this browser can read.' : e.message) }
    finally { setBusy(false); if (file.current) file.current.value = '' }
  }
  async function preset(k: string) {
    setErr(null); setBusy(true);
    try { await api('/me', { method: 'PATCH', body: JSON.stringify({ preset: k }) }); refresh() } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  async function remove() {
    setErr(null); setBusy(true);
    try { await api('/me/avatar', { method: 'DELETE' }); refresh() } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <Card className="relative overflow-hidden p-5 md:p-6">
      <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:text-left">
        <button type="button" onClick={() => file.current?.click()} disabled={busy} aria-label={u.image ? 'Change profile photo' : 'Add a profile photo'}
          className="group relative shrink-0 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <Avatar src={u.image} name={u.name || u.email} className="size-24 text-3xl ring-4 ring-background" />
          <span className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full border-2 border-card bg-primary text-primary-foreground transition-transform group-active:scale-95">
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Camera className="size-4" />}
          </span>
        </button>
        <input ref={file} type="file" accept="image/*" hidden onChange={e => pick(e.target.files?.[0])} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold">{u.name || 'Rider'}</h1>
          <p className="truncate text-muted-foreground">{u.username ? '@' + u.username : 'Pick a username below'}</p>
          {(v || u.city) && <p className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm sm:justify-start">
            {v && <span className="flex items-center gap-1.5"><v.Icon className="size-4 text-primary" />{v.label}</span>}
            {u.city && <span className="flex items-center gap-1.5"><MapPin className="size-4 text-muted-foreground" />{u.city}</span>}
          </p>}
          {u.bio && <p className="mt-2 text-sm text-pretty">{u.bio}</p>}
        </div>
      </div>
      <div className="relative mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
        <Button variant="outline" size="sm" onClick={() => file.current?.click()} disabled={busy}><Camera />{u.image ? 'Change photo' : 'Add photo'}</Button>
        {u.image && <Button variant="ghost" size="sm" onClick={remove} disabled={busy}><Trash2 />Remove photo</Button>}
      </div>
      <div className="relative mt-5">
        <div className="mb-2 text-sm text-muted-foreground">Or pick a rider avatar</div>
        <div className="-mx-1 flex snap-x gap-3 overflow-x-auto p-1.5 sm:grid sm:grid-cols-8 sm:overflow-visible">
          {PRESETS.map(([k, label]) => {
            const on = u.image === `/avatars/${k}.svg`;
            return <button key={k} type="button" onClick={() => preset(k)} disabled={busy || on} aria-pressed={on} aria-label={`Use the ${label} avatar`} title={label}
              className={cn('relative size-14 shrink-0 snap-start rounded-full outline-none transition-transform focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-95 disabled:cursor-default sm:size-auto sm:aspect-square', on ? 'ring-[3px] ring-primary ring-offset-2 ring-offset-card' : 'hover:scale-105')}>
              <img src={`/avatars/${k}.svg`} alt="" className="size-full rounded-full" />
            </button>;
          })}
        </div>
      </div>
      {err && <p role="alert" className="relative mt-3 rounded-xl bg-brake/10 p-3 text-sm text-brake">{err}</p>}
    </Card>
  );
}

/* ---------- lifetime numbers and the weekly goal ---------- */
function Riding({ goalKm }: { goalKm: number }) {
  const { list } = useRides();
  const s = useMemo(() => riderStats(list), [list]);
  const max = Math.max(...s.weeks.map(w => w.dist), goalKm * 1000, 1);
  if (!s.count) return (
    <Section title="Your riding">
      <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Your totals, best ride and weekly streak show up here after your first ride. <Link to="/app" className="font-medium text-foreground underline underline-offset-4">Start one</Link></div>
    </Section>
  );
  return (
    <Section title="Your riding">
      <Card className="grid grid-cols-2 gap-y-4 p-4 sm:grid-cols-4 [&>*]:px-1">
        <Stat n={s.count} label="Rides" />
        <Stat n={km(s.dist)} unit={du()} label="Distance" />
        <Stat n={dur(s.moving)} label="Riding time" />
        <Stat n={s.streak} unit={s.streak === 1 ? 'week' : 'weeks'} label="Streak" />
      </Card>
      <Card className="p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-semibold">Last 8 weeks</h3>
          <span className="num text-sm text-muted-foreground">This week <b className="font-semibold text-foreground">{km(s.thisWeek)}</b>{goalKm ? ` of ${km(goalKm * 1000)}` : ''} {du()}</span>
        </div>
        <div className="relative mt-4 flex h-28 items-end gap-1.5" role="img" aria-label={`Distance per week for the last 8 weeks, in ${du()}`}>
          {goalKm > 0 && <div className="absolute inset-x-0 border-t border-dashed border-primary/60" style={{ bottom: `${goalKm * 1000 / max * 100}%` }}><span className="absolute -top-5 right-0 text-[11px] text-primary">Goal</span></div>}
          {s.weeks.map((w, i) => (
            <div key={w.start} className="flex h-full flex-1 flex-col justify-end">
              <div title={`${km(w.dist)} ${du()}`} className={cn('min-h-[3px] rounded-md', i === 7 ? 'bg-primary' : 'bg-r2/50')} style={{ height: `${w.dist / max * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground"><span>{new Date(s.weeks[0].start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span><span>This week</span></div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        {s.top && <Link to={`/app/rides/${s.top.id}`} className="rounded-2xl border bg-card p-4 transition-colors hover:bg-muted">
          <div className="text-xs text-muted-foreground">Top speed</div>
          <div className="num text-xl font-semibold">{kmh(s.top.max)}<span className="ml-0.5 text-sm font-normal text-muted-foreground">{su()}</span></div>
          <div className="truncate text-sm text-muted-foreground">{s.top.name}</div>
        </Link>}
        {s.smoothest && <Link to={`/app/rides/${s.smoothest.id}`} className="rounded-2xl border bg-card p-4 transition-colors hover:bg-muted">
          <div className="text-xs text-muted-foreground">Smoothest ride</div>
          <div className="num text-xl font-semibold">{per10(s.smoothest).toFixed(1)}<span className="ml-1 text-sm font-normal text-muted-foreground">brakes per 10 {du()}</span></div>
          <div className="truncate text-sm text-muted-foreground">{s.smoothest.name}</div>
        </Link>}
      </div>
      {s.streak >= 2 && <p className="flex items-center gap-2 text-sm"><Flame className="size-4 text-primary" />You’ve ridden {s.streak} weeks in a row.</p>}
    </Section>
  );
}

/* ---------- name, username, bio, vehicle, city ---------- */
function Details({ u, refresh }: { u: SessionUser; refresh: () => void }) {
  const [f, setF] = useState({ name: u.name ?? '', username: u.username ?? '', bio: u.bio ?? '', vehicle: u.vehicle ?? '', city: u.city ?? '' });
  const [avail, setAvail] = useState<{ ok: boolean; msg?: string } | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [saved, setSaved] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF(p => ({ ...p, [k]: e.target.value })); setSaved(false) };
  const handle = f.username.trim().toLowerCase();
  const dirty = f.name !== (u.name ?? '') || handle !== (u.username ?? '') || f.bio !== (u.bio ?? '') || f.vehicle !== (u.vehicle ?? '') || f.city !== (u.city ?? '');

  // Check the username while typing, after a short pause.
  useEffect(() => {
    if (!handle || handle === u.username) { setAvail(null); return }
    const t = setTimeout(async () => {
      try { const r = await api<{ available: boolean; reason?: string }>('/username?u=' + encodeURIComponent(handle)); setAvail({ ok: r.available, msg: r.reason }) }
      catch { setAvail(null) }
    }, 350);
    return () => clearTimeout(t);
  }, [handle, u.username]);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    if (!f.name.trim()) return setErr('Add your name.');
    if (avail && !avail.ok) return setErr(avail.msg ?? 'Choose another username.');
    setBusy(true);
    try {
      await api('/me', { method: 'PATCH', body: JSON.stringify({ name: f.name.trim(), username: handle, bio: f.bio.trim(), vehicle: f.vehicle, city: f.city.trim() }) });
      setF(p => ({ ...p, username: handle })); setSaved(true); refresh();
    } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <Section title="Profile details">
      <Card className="p-4 md:p-5">
        <form className="grid gap-4" onSubmit={save} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5"><Label htmlFor="p-name">Name</Label><Input id="p-name" autoComplete="name" maxLength={50} value={f.name} onChange={set('name')} /></div>
            <div className="grid gap-1.5">
              <Label htmlFor="p-user">Username</Label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">@</span>
                <Input id="p-user" className="pl-7" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} placeholder="your_handle"
                  value={f.username} onChange={set('username')} aria-invalid={avail ? !avail.ok : undefined} aria-describedby="p-user-hint" />
                {avail?.ok && <Check className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-primary" aria-hidden />}
              </div>
              <span id="p-user-hint" className={cn('text-xs', avail && !avail.ok ? 'text-brake' : 'text-muted-foreground')}>
                {avail ? (avail.ok ? `@${handle} is free.` : avail.msg) : '3 to 20 letters, numbers, dots or underscores.'}
              </span>
            </div>
          </div>
          <div className="grid gap-1.5">
            <div className="flex justify-between"><Label htmlFor="p-bio">Bio</Label><span className="num text-xs text-muted-foreground">{f.bio.length}/160</span></div>
            <textarea id="p-bio" rows={3} maxLength={160} placeholder="Weekday commuter, weekend hill hunter."
              className="w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
              value={f.bio} onChange={set('bio')} />
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">What you ride</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {VEHICLES.map(v => {
                const on = f.vehicle === v.id;
                return <button key={v.id} type="button" aria-pressed={on} onClick={() => { setF(p => ({ ...p, vehicle: on ? '' : v.id })); setSaved(false) }}
                  className={cn('flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                    on ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:bg-muted')}>
                  <v.Icon className={cn('size-5', on && 'text-primary')} />{v.label}
                </button>;
              })}
            </div>
          </fieldset>
          <div className="grid gap-1.5"><Label htmlFor="p-city">Home city</Label><Input id="p-city" autoComplete="address-level2" maxLength={60} placeholder="Optional" value={f.city} onChange={set('city')} /></div>
          {err && <p role="alert" className="rounded-xl bg-brake/10 p-3 text-sm text-brake">{err}</p>}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={busy || !dirty}>{busy ? <LoaderCircle className="animate-spin" /> : null}Save profile</Button>
            {saved && !dirty && <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><Check className="size-4 text-primary" />Saved</span>}
          </div>
        </form>
      </Card>
    </Section>
  );
}

/* ---------- units and weekly goal ---------- */
function Preferences({ u, refresh }: { u: SessionUser; refresh: () => void }) {
  const units = useUnits();
  const [goal, setGoal] = useState(() => u.weeklyGoalKm ? String(Math.round(distNum(u.weeklyGoalKm * 1000))) : '');
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setGoal(u.weeklyGoalKm ? String(Math.round(distNum(u.weeklyGoalKm * 1000))) : '') }, [units]);

  async function pickUnits(next: Units) {
    if (next === units) return;
    applyUnits(next); setMsg(null);
    try { await api('/me', { method: 'PATCH', body: JSON.stringify({ units: next }) }); refresh() } catch (e: any) { setMsg(e.message) }
  }
  async function saveGoal() {
    // The server caps the goal at 5000 km, so clamp after converting from miles.
    const n = Math.max(0, Math.round(Number(goal) || 0));
    const goalKm = Math.min(5000, Math.round(units === 'mi' ? n * 1.609344 : n));
    setGoal(goalKm ? String(Math.round(distNum(goalKm * 1000))) : '');
    if (goalKm === (u.weeklyGoalKm ?? 0)) return;
    try { await api('/me', { method: 'PATCH', body: JSON.stringify({ weeklyGoalKm: goalKm }) }); setMsg(goalKm ? 'Weekly goal saved.' : 'Weekly goal cleared.'); refresh() }
    catch (e: any) { setMsg(e.message) }
  }
  return (
    <Section title="Preferences">
      <Card className="divide-y">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><div className="font-medium">Appearance</div><div className="text-sm text-muted-foreground">Auto follows your phone’s setting.</div></div>
          <ThemePicker />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><div className="font-medium">Units</div><div className="text-sm text-muted-foreground">For distance and speed everywhere.</div></div>
          <div role="radiogroup" aria-label="Units" className="grid grid-cols-2 rounded-xl bg-muted p-1">
            {(['km', 'mi'] as const).map(k => (
              <button key={k} role="radio" aria-checked={units === k} onClick={() => pickUnits(k)}
                className={cn('h-9 rounded-lg px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', units === k ? 'bg-card text-foreground shadow-float' : 'text-muted-foreground')}>
                {k === 'km' ? 'km, km/h' : 'mi, mph'}
              </button>))}
          </div>
        </div>
        <form className="flex flex-wrap items-center justify-between gap-3 p-4" onSubmit={e => { e.preventDefault(); saveGoal() }}>
          <div><Label htmlFor="p-goal" className="font-medium">Weekly goal</Label><div className="text-sm text-muted-foreground">Shows as a bar on the Ride screen. Leave empty for none.</div></div>
          <div className="flex items-center gap-2">
            <div className="relative w-28"><Input id="p-goal" type="number" inputMode="numeric" min={0} max={5000} placeholder="0" className="pr-10 text-right" value={goal} onChange={e => setGoal(e.target.value)} onBlur={saveGoal} />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">{du()}</span></div>
            <Button type="submit" variant="outline">Set</Button>
          </div>
        </form>
      </Card>
      {msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
    </Section>
  );
}

/* ---------- email, password, sign out, delete ---------- */
function AccountSection({ u }: { u: SessionUser }) {
  const nav = useNavigate();
  const { list } = useRides();
  const [open, setOpen] = useState<'pw' | 'del' | null>(null);
  const [cur, setCur] = useState(''), [next, setNext] = useState(''), [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null);
  // Accounts made with Google or GitHub have no RideLog password: no password change, and delete skips it.
  const [linked, setLinked] = useState<string[] | null>(null);
  useEffect(() => { authClient.listAccounts().then(r => setLinked(r.data?.map(a => a.providerId) ?? null)).catch(() => {}) }, []);
  const hasPassword = linked?.includes('credential') ?? true;
  const social = (linked ?? []).filter(p => p === 'google' || p === 'github').map(p => p === 'google' ? 'Google' : 'GitHub');
  const toggle = (k: 'pw' | 'del') => { setOpen(o => o === k ? null : k); setErr(null); setOk(null); setCur(''); setNext(''); setConfirm('') };

  async function changePw(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    if (next.length < 8) return setErr('Use at least 8 characters for the new password.');
    setBusy(true);
    const r = await authClient.changePassword({ currentPassword: cur, newPassword: next, revokeOtherSessions: true });
    setBusy(false);
    if (r.error) return setErr(r.error.message || 'The current password is wrong.');
    setOk('Password changed. Other devices have been signed out.'); setOpen(null); setCur(''); setNext('');
  }
  async function del(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    if (confirm.trim().toLowerCase() !== 'delete') return setErr('Type DELETE to confirm.');
    setBusy(true);
    const r = await authClient.deleteUser(hasPassword ? { password: cur } : {});
    setBusy(false);
    if (r.error) return setErr(hasPassword ? r.error.message || 'The password is wrong.' : 'For safety, sign out and back in, then delete the account right away.');
    rides.forget(u.id);
    await signOut().catch(() => {});
    nav('/');
  }

  return (
    <Section title="Account">
      <Card className="divide-y">
        <div className="flex items-center justify-between gap-3 p-4"><div className="min-w-0"><div className="text-sm text-muted-foreground">Email</div><div className="truncate font-medium">{u.email}</div></div>{social.length > 0 && <span className="shrink-0 text-xs text-muted-foreground">via {social.join(' and ')}</span>}</div>
        {hasPassword && <div className="p-4">
          <button className="flex w-full items-center gap-3 text-left font-medium" aria-expanded={open === 'pw'} onClick={() => toggle('pw')}><KeyRound className="size-4 text-muted-foreground" />Change password</button>
          {open === 'pw' && <form className="mt-4 grid gap-3" onSubmit={changePw} noValidate>
            <div className="grid gap-1.5"><Label htmlFor="pw-cur">Current password</Label><Input id="pw-cur" type="password" autoComplete="current-password" value={cur} onChange={e => setCur(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label htmlFor="pw-new">New password</Label><Input id="pw-new" type="password" autoComplete="new-password" minLength={8} value={next} onChange={e => setNext(e.target.value)} /><span className="text-xs text-muted-foreground">At least 8 characters. Other devices get signed out.</span></div>
            {err && <p role="alert" className="rounded-xl bg-brake/10 p-3 text-sm text-brake">{err}</p>}
            <Button type="submit" disabled={busy} className="justify-self-start">Change password</Button>
          </form>}
          {ok && <p role="status" className="mt-3 flex items-center gap-2 text-sm"><Check className="size-4 text-primary" />{ok}</p>}
        </div>}
        <div className="p-4">
          <button className="flex w-full items-center gap-3 text-left font-medium" onClick={async () => { await signOut(); nav('/app') }}><LogOut className="size-4 text-muted-foreground" />Sign out</button>
        </div>
        <div className="p-4">
          <button className="flex w-full items-center gap-3 text-left font-medium text-brake" aria-expanded={open === 'del'} onClick={() => toggle('del')}><Trash2 className="size-4" />Delete account</button>
          {open === 'del' && <form className="mt-4 grid gap-3" onSubmit={del} noValidate>
            <p className="text-sm text-muted-foreground">This deletes your account, your profile photo and all {list.length === 1 ? '1 synced ride' : `${list.length} synced rides`} for good. It can’t be undone.</p>
            {hasPassword && <div className="grid gap-1.5"><Label htmlFor="del-pw">Password</Label><Input id="del-pw" type="password" autoComplete="current-password" value={cur} onChange={e => setCur(e.target.value)} /></div>}
            <div className="grid gap-1.5"><Label htmlFor="del-confirm">Type DELETE to confirm</Label><Input id="del-confirm" autoCapitalize="characters" autoComplete="off" value={confirm} onChange={e => setConfirm(e.target.value)} /></div>
            {err && <p role="alert" className="rounded-xl bg-brake/10 p-3 text-sm text-brake">{err}</p>}
            <Button type="submit" variant="destructive" disabled={busy} className="justify-self-start">Delete my account</Button>
          </form>}
        </div>
      </Card>
    </Section>
  );
}
