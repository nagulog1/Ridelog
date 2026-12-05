import { useEffect, useState } from 'react';
import { ChevronDown, Gauge } from 'lucide-react';
import { setAlertPrefs, useAlertPrefs } from '../lib/speedlimit';
import { getUnits, kmh, su } from '../lib/ride';
import { useUnits } from '../lib/prefs';
import { Input } from './ui/input';
import { cn } from '../lib/utils';

const MI = 1.609344;
const toShown = (k: number) => k ? String(kmh(k)) : '';
const fromShown = (s: string) => { const n = Math.max(0, Math.min(250, Math.round(Number(s) || 0))); return getUnits() === 'mi' ? n * MI : n };

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', on ? 'bg-primary' : 'bg-muted')}>
      <span className={cn('absolute top-1 left-1 size-5 rounded-full transition-transform', on ? 'translate-x-5 bg-primary-foreground' : 'bg-muted-foreground')} />
    </button>
  );
}

/** Speed limit alert settings. compact: one row on the Ride card that opens the full controls in place. */
export function SpeedAlertSettings({ compact = false }: { compact?: boolean }) {
  const p = useAlertPrefs();
  useUnits();
  const [open, setOpen] = useState(!compact);
  const [fb, setFb] = useState(toShown(p.fallback));
  useEffect(() => setFb(toShown(p.fallback)), [p.fallback, getUnits()]);
  const saveFb = () => setAlertPrefs({ fallback: fromShown(fb) });
  const summary = !p.on ? 'Off' : p.fallback ? `Road limits, else ${kmh(p.fallback)} ${su()}` : 'Road limits from OpenStreetMap';

  const body = (
    <div className="divide-y">
      <div className="flex items-center justify-between gap-3 py-3">
        <div><div className="font-medium">Speed limit alerts</div><div className="text-sm text-muted-foreground">Buzz and flash when you ride over the road’s limit.</div></div>
        <Switch on={p.on} onChange={on => setAlertPrefs({ on })} label="Speed limit alerts" />
      </div>
      {p.on && <>
        <div className="flex items-center justify-between gap-3 py-3">
          <div><div className="font-medium">Beep too</div><div className="text-sm text-muted-foreground">You can also mute it from the ride card.</div></div>
          <Switch on={p.sound} onChange={sound => setAlertPrefs({ sound })} label="Beep" />
        </div>
        <form className="flex flex-wrap items-center justify-between gap-3 py-3" onSubmit={e => { e.preventDefault(); saveFb() }}>
          <div className="min-w-0 flex-1"><label htmlFor="sa-fb" className="font-medium">Your limit</label><div className="text-sm text-muted-foreground">Used where the map has no posted limit. Empty for none.</div></div>
          <div className="relative w-28"><Input id="sa-fb" type="number" inputMode="numeric" min={0} max={250} placeholder="None" className="pr-14 text-right" value={fb} onChange={e => setFb(e.target.value)} onBlur={saveFb} />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">{su()}</span></div>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><div className="font-medium">Warn at</div><div className="text-sm text-muted-foreground">How far over the limit before it warns.</div></div>
          <div role="radiogroup" aria-label="Warn at" className="grid grid-cols-4 rounded-xl bg-muted p-1">
            {[0, 3, 5, 10].map(m => (
              <button key={m} role="radio" aria-checked={Math.round(p.margin) === m} onClick={() => setAlertPrefs({ margin: m })}
                className={cn('num h-9 rounded-lg px-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', Math.round(p.margin) === m ? 'bg-card text-foreground shadow-float' : 'text-muted-foreground')}>
                {m ? `+${m}` : 'At'}
              </button>))}
          </div>
        </div>
      </>}
      <p className="pt-3 text-xs text-muted-foreground">Limits come from OpenStreetMap and can be missing or out of date. Road signs always win.</p>
    </div>
  );

  if (!compact) return body;
  return (
    <div className="-mt-1 border-t pt-2">
      <button className="flex w-full items-center gap-2 rounded-xl px-1 py-1.5 text-left text-sm hover:bg-muted" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Gauge className={cn('size-4 shrink-0', p.on ? 'text-primary' : 'text-muted-foreground')} />
        <span className="font-medium">Speed alerts</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">{summary}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="max-h-[42dvh] overflow-y-auto px-1">{body}</div>}
    </div>
  );
}
