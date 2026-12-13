/* Profile → Devices: pair a RideLog Device (the handlebar unit in firmware/) with a 6-digit code, see paired
   devices and remove them. The device types the code with its three buttons, then uploads rides on its own. */
import { useEffect, useState } from 'react';
import { Cpu, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';

export type Device = { id: string; name: string; firmware: string | null; createdAt: number; lastSeenAt: number | null };

async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch('/api' + path, { credentials: 'include', ...init, headers: { 'content-type': 'application/json', ...(init.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body as T;
}

/** "123 456": easier to read across to the device's screen. */
export const spaced = (code: string) => code.slice(0, 3) + ' ' + code.slice(3);
/** "Last synced 3 days ago" style, from epoch ms. */
export function ago(t: number | null, now = Date.now()) {
  if (!t) return 'Not synced yet';
  const m = Math.round((now - t) / 60000);
  if (m < 2) return 'Synced just now';
  if (m < 60) return `Synced ${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `Synced ${h} h ago`;
  const d = Math.round(h / 24); return `Synced ${d} day${d === 1 ? '' : 's'} ago`;
}

export function DevicesSection() {
  const [list, setList] = useState<Device[] | null>(null);
  const [code, setCode] = useState<{ code: string; expiresAt: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const load = () => api<{ devices: Device[] }>('/devices').then(r => setList(r.devices)).catch(e => setErr(e.message));
  useEffect(() => { load() }, []);
  // While a code is showing: count down, and look for the new device every few seconds so the card updates by itself.
  useEffect(() => {
    if (!code) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(async () => {
      const r = await api<{ devices: Device[] }>('/devices').catch(() => null);
      if (r && list && r.devices.length > list.length) { setList(r.devices); setCode(null) }
    }, 4000);
    return () => { clearInterval(tick); clearInterval(poll) };
  }, [code, list]);
  const left = code ? Math.max(0, Math.round((code.expiresAt - now) / 1000)) : 0;
  useEffect(() => { if (code && left === 0) setCode(null) }, [code, left]);

  async function newCode() {
    setBusy(true); setErr(null);
    try { setCode(await api('/devices/code', { method: 'POST' })); setNow(Date.now()) } catch (e: any) { setErr(e.message) }
    setBusy(false);
  }
  async function cancel() { setCode(null); await api('/devices/code', { method: 'DELETE' }).catch(() => {}) }
  async function remove(d: Device) {
    if (!confirm(`Remove ${d.name}? It stops syncing until you pair it again.`)) return;
    setErr(null);
    try { await api('/devices/' + encodeURIComponent(d.id), { method: 'DELETE' }); setList(l => l?.filter(x => x.id !== d.id) ?? null) } catch (e: any) { setErr(e.message) }
  }

  return (
    <Card className="divide-y">
      {list === null && !err && <div className="grid place-items-center p-6"><LoaderCircle className="size-5 animate-spin text-muted-foreground" /></div>}
      {list?.map(d => (
        <div key={d.id} className="flex items-center gap-3 p-4">
          <Cpu className="size-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1"><div className="truncate font-medium">{d.name}</div>
            <div className="text-sm text-muted-foreground">{ago(d.lastSeenAt, now)}{d.firmware ? ` · firmware ${d.firmware}` : ''}</div></div>
          <Button variant="ghost" size="sm" aria-label={`Remove ${d.name}`} onClick={() => remove(d)}><Trash2 /></Button>
        </div>
      ))}
      {code ? (
        <div className="grid gap-3 p-4">
          <div className="text-sm text-muted-foreground">On the device, open <b className="text-foreground">Menu → Pair with RideLog</b> and enter this code.</div>
          <div aria-live="polite" className="font-mono text-4xl font-semibold tracking-[0.2em] text-primary tabular-nums">{spaced(code.code)}</div>
          <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>Works for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} more</span>
            <Button variant="ghost" size="sm" onClick={cancel}>Cancel</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><div className="font-medium">{list?.length ? 'Add another device' : 'No devices yet'}</div>
            <div className="text-sm text-muted-foreground">A RideLog Device records rides on its own and syncs them here over Wi‑Fi.</div></div>
          <Button variant="outline" onClick={newCode} disabled={busy}><Plus />Pair a device</Button>
        </div>
      )}
      {err && <p role="alert" className="p-4 text-sm text-brake">{err}</p>}
    </Card>
  );
}
