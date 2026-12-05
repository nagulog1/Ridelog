import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crosshair, Lock, LoaderCircle, MapPin, Users } from 'lucide-react';
import { hereNow, places, usePlaces, type FriendPlace, type Place } from '../lib/places';
import { useSession } from '../lib/auth';
import { PlacesMap, type MapPlace } from '../components/maps';
import { PlaceSheet } from '../components/PlaceSheet';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/ui/button';
import { cn } from '../lib/utils';

type Sheet = { mode: 'new'; spot: { lat: number; lng: number } } | { mode: 'edit'; place: Place } | { mode: 'friend'; place: FriendPlace } | null;

/** Your pinned places on a map and in a list. Long-press the map or tap "Pin where I am" to add one. */
export default function Places() {
  const { data } = useSession();
  const { list, friends, error } = usePlaces();
  const [tab, setTab] = useState<'mine' | 'friends'>('mine');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [focus, setFocus] = useState<{ lat: number; lng: number; k: number } | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (data) places.pull().catch(() => {}) }, [data?.user.id]);

  const pins: MapPlace[] = useMemo(() => [
    ...friends.map(p => ({ id: p.id, lat: p.lat, lng: p.lng, caption: p.caption, friend: p.rider.name })),
    ...list.map(p => ({ id: p.id, lat: p.lat, lng: p.lng, caption: p.caption })),
  ], [list, friends]);
  const select = (id: string) => {
    const mine = list.find(p => p.id === id); if (mine) return setSheet({ mode: 'edit', place: mine });
    const f = friends.find(p => p.id === id); if (f) setSheet({ mode: 'friend', place: f });
  };
  const show = (p: { lat: number; lng: number }) => setFocus({ lat: p.lat, lng: p.lng, k: Date.now() });
  const pinHere = async () => {
    setLocating(true); setMsg(null);
    try { const h = await hereNow(); setMe(h); show(h); setSheet({ mode: 'new', spot: h }) }
    catch (e: any) { setMsg(e.message) } finally { setLocating(false) }
  };
  const shown = tab === 'mine' ? list : friends;

  return (
    <div className="flex min-h-full flex-col">
      <div className="relative h-[46dvh] min-h-64 shrink-0 border-b">
        <PlacesMap places={pins} focus={focus} me={me} draft={sheet?.mode === 'new' ? sheet.spot : null}
          onPick={spot => setSheet({ mode: 'new', spot })} onSelect={select} padding={{ top: 88, bottom: 40, left: 40, right: 64 }} />
        <p className="pointer-events-none absolute top-3 left-3 rounded-full bg-card/90 px-3 py-1.5 text-xs font-medium shadow-float backdrop-blur">Long-press the map to pin a spot</p>
      </div>

      <div className="mx-auto grid w-full max-w-2xl flex-1 content-start gap-4 px-4 pt-5 pb-28 md:px-6">
        <div className="flex items-end justify-between gap-3">
          <h1 className="text-3xl font-semibold">Places</h1>
          <span className="num pb-1 text-sm text-muted-foreground">{list.length} pinned</span>
        </div>
        {data && <div role="tablist" aria-label="Whose places" className="grid grid-cols-2 rounded-full border bg-card p-1 text-sm font-medium">
          {(['mine', 'friends'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={cn('rounded-full py-2 transition-colors', tab === t ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>
            {t === 'mine' ? 'Yours' : `Friends’${friends.length ? ` · ${friends.length}` : ''}`}</button>)}
        </div>}
        {(msg || error) && <p role="status" className="rounded-xl bg-muted p-3 text-sm">{msg || error}</p>}
        {!shown.length
          ? <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              <MapPin className="mx-auto mb-2 size-5" />
              {tab === 'mine' ? 'No places yet. Pin a café, a view or a bad pothole, and add a caption so you remember why.'
                : <>Places your friends share show up here. <Link to="/app/friends" className="text-foreground underline underline-offset-4">Add friends</Link></>}
            </div>
          : <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{shown.map(p => (
            <li key={p.id}>
              <button className="flex w-full items-center gap-3 p-3 text-left hover:bg-muted/60" onClick={() => { show(p); select(p.id) }}>
                {'rider' in p
                  ? <Avatar src={(p as FriendPlace).rider.image} name={(p as FriendPlace).rider.name} className="size-10 text-sm" />
                  : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><MapPin className="size-5" /></span>}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{p.caption || <span className="text-muted-foreground">No caption</span>}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {'rider' in p ? (p as FriendPlace).rider.name + ' · ' : ''}{new Date(p.created).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                  </div>
                </div>
                {!('rider' in p) && <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">{p.shared ? <><Users className="size-3.5" />Friends</> : <><Lock className="size-3.5" />Only me</>}</span>}
              </button>
            </li>))}
          </ul>}
      </div>

      {/* Under the thumb, just above the tab bar. */}
      <div className="pointer-events-none sticky bottom-0 z-10 mt-auto px-4 pb-3 md:px-6">
        <div className="pointer-events-auto mx-auto max-w-2xl">
          <Button size="xl" className="w-full shadow-float" onClick={pinHere} disabled={locating}>
            {locating ? <LoaderCircle className="animate-spin" /> : <Crosshair />}{locating ? 'Finding you…' : 'Pin where I am'}
          </Button>
        </div>
      </div>

      {sheet?.mode === 'new' && <PlaceSheet mode="new" spot={sheet.spot} signedIn={!!data} onClose={() => setSheet(null)} />}
      {sheet?.mode === 'edit' && <PlaceSheet mode="edit" place={sheet.place} signedIn={!!data} onClose={() => setSheet(null)} />}
      {sheet?.mode === 'friend' && <PlaceSheet mode="friend" place={sheet.place} onClose={() => setSheet(null)} />}
    </div>
  );
}
