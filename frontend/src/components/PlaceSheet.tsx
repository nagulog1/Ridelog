import { useEffect, useRef, useState } from 'react';
import { Lock, Navigation, Trash2, Users, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { places, type FriendPlace, type Place } from '../lib/places';
import { planTo } from '../lib/nav';
import { when } from '../lib/ride';
import { Avatar } from './Avatar';
import { Button } from './ui/button';
import { cn } from '../lib/utils';

type Props =
  | { mode: 'new'; spot: { lat: number; lng: number }; signedIn: boolean; onClose: (saved?: Place) => void }
  | { mode: 'edit'; place: Place; signedIn: boolean; onClose: (saved?: Place) => void }
  | { mode: 'friend'; place: FriendPlace; onClose: () => void };

/** Bottom sheet to caption a new pin, edit or delete one of yours, or look at a friend's. */
export function PlaceSheet(p: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const start = p.mode === 'new' ? null : p.place;
  const [caption, setCaption] = useState(start?.caption ?? '');
  const [shared, setShared] = useState(start?.shared ?? false);
  const [sure, setSure] = useState(false);
  const spot = p.mode === 'new' ? p.spot : p.place;
  const nav = useNavigate();
  /** Turn-by-turn to this place on the Ride screen. */
  const go = () => { planTo({ name: (start?.caption || 'Pinned place').slice(0, 60), label: p.mode === 'friend' ? `${p.place.rider.name}’s pin` : 'Your pin', lat: spot.lat, lng: spot.lng }); p.onClose(); nav('/app') };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') p.onClose() };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [p.onClose]);
  const save = async () => {
    if (p.mode === 'new') p.onClose(await places.add({ ...p.spot, caption, shared }));
    else if (p.mode === 'edit') { await places.update(p.place.id, { caption, shared }); p.onClose(p.place) }
  };
  const title = p.mode === 'new' ? 'Pin this place' : p.mode === 'edit' ? 'Your place' : `${p.place.rider.name}’s place`;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center" onClick={() => p.onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
        className="pb-safe grid w-full gap-4 rounded-t-3xl border bg-card p-4 shadow-float md:max-w-md md:rounded-3xl">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="num truncate text-xs text-muted-foreground">{start ? `Pinned ${when(start.created)}` : 'Long-press elsewhere to move it'} · {spot.lat.toFixed(5)}, {spot.lng.toFixed(5)}</p>
          </div>
          <Button variant="ghost" size="icon" className="-mr-2 shrink-0 rounded-full" aria-label="Close" onClick={() => p.onClose()}><X /></Button>
        </div>

        {p.mode === 'friend' ? <>
          <div className="flex items-start gap-3 rounded-2xl bg-muted p-3">
            <Avatar src={p.place.rider.image} name={p.place.rider.name} className="size-9 text-xs" />
            <p className="min-w-0 flex-1 text-base">{p.place.caption || <span className="text-muted-foreground">No caption</span>}</p>
          </div>
          <Button size="xl" className="w-full" onClick={go}><Navigation />Ride here</Button>
        </> : <>
          <label className="grid gap-1.5">
            <span className="flex justify-between text-sm font-medium">Caption<span className="num font-normal text-muted-foreground">{caption.length}/140</span></span>
            <textarea value={caption} onChange={e => setCaption(e.target.value.slice(0, 140))} rows={2} autoFocus={p.mode === 'new'}
              placeholder="Best chai stop, sunrise view, watch the pothole…"
              className="w-full resize-none rounded-xl border border-input bg-background px-3 py-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30" />
          </label>
          <div role="radiogroup" aria-label="Who can see it" className="grid grid-cols-2 rounded-xl bg-muted p-1">
            {([[false, 'Only me', Lock], [true, 'Friends', Users]] as const).map(([v, l, I]) => (
              <button key={l} role="radio" aria-checked={shared === v} onClick={() => setShared(v)} disabled={v && !p.signedIn}
                className={cn('flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-40', shared === v ? 'bg-card text-foreground shadow-float' : 'text-muted-foreground')}>
                <I className="size-4" />{l}</button>))}
          </div>
          {!p.signedIn && <p className="-mt-2 text-xs text-muted-foreground">Sign in to share places with friends. Pins stay on this phone until then.</p>}
          <div className={cn('grid gap-2', p.mode === 'edit' && 'grid-cols-[auto_auto_1fr]')}>
            {p.mode === 'edit' && <>
              <Button variant={sure ? 'destructive' : 'outline'} size="xl" aria-label={sure ? 'Tap again to delete' : 'Delete place'} className={sure ? 'px-4' : 'px-0 w-14'}
                onClick={async () => { if (!sure) return setSure(true); await places.remove(p.place.id); p.onClose() }}><Trash2 />{sure && 'Delete'}</Button>
              <Button variant="outline" size="xl" aria-label="Ride here" className="w-14 px-0" onClick={go}><Navigation /></Button>
            </>}
            <Button size="xl" className="w-full" onClick={save}>{p.mode === 'new' ? 'Save pin' : 'Save'}</Button>
          </div>
        </>}
      </div>
    </div>
  );
}
