import { useEffect, useRef, useState } from 'react';
import { Download, LoaderCircle, Share2, X } from 'lucide-react';
import { cardBlob, fileName, type CardFormat } from '../lib/sharecard';
import type { Ride } from '../lib/ride';
import { Button } from './ui/button';
import { cn } from '../lib/utils';
import { APP_DOWNLOAD, appTooOld, nativeImage } from '../lib/native';

/** Bottom sheet (dialog on wide screens) with the share card preview, a Post/Story switch, and Share / Save. */
export function ShareSheet({ ride, onClose }: { ride: Ride; onClose: () => void }) {
  const [format, setFormat] = useState<CardFormat>('post');
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let url = '', live = true; setImg(null); setMsg(null);
    cardBlob(ride, format).then(blob => { if (!live) return; url = URL.createObjectURL(blob); setImg({ url, blob }) }).catch(e => setMsg(e.message));
    return () => { live = false; if (url) URL.revokeObjectURL(url) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the parent passes a fresh object each render
  }, [ride.id, ride.name, !!ride.pts, !!ride.weather, format]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() };
    document.addEventListener('keydown', k); panel.current?.focus();
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);

  const file = img ? new File([img.blob], fileName(ride, format), { type: 'image/png' }) : null;
  // In the Android app the shell's plugin saves and shares; on the web it's Web Share and <a download>.
  const canShare = !!file && (!!nativeImage || (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })));

  const save = async () => {
    if (!img || !file) return;
    if (appTooOld) { setMsg('old-app'); return }
    if (nativeImage) {
      setBusy(true);
      try { await nativeImage.save(img.blob, file.name); setMsg('Saved to your gallery, in Pictures/RideLog.') }
      catch (e: any) { setMsg(`Couldn’t save the image. ${e?.message ?? ''}`.trim()) }
      finally { setBusy(false) }
      return;
    }
    const a = document.createElement('a'); a.href = img.url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setMsg('Image downloaded. Post it from your photos or downloads.');
  };
  const share = async () => {
    if (!file || !img) return; setBusy(true); setMsg(null);
    try {
      if (nativeImage) await nativeImage.share(img.blob, file.name, ride.name);
      else await navigator.share({ files: [file], title: ride.name });
    } catch (e: any) { if (e?.name !== 'AbortError') { setBusy(false); await save() } }
    finally { setBusy(false) }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 md:items-center" onClick={onClose}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Share this ride" onClick={e => e.stopPropagation()}
        className="pb-safe grid max-h-[94dvh] w-full gap-4 rounded-t-3xl border bg-card p-4 shadow-float outline-none md:max-w-md md:rounded-3xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Share this ride</h2>
          <Button variant="ghost" size="icon" className="-mr-2 rounded-full" aria-label="Close" onClick={onClose}><X /></Button>
        </div>
        <div className="grid min-h-0 place-items-center rounded-2xl bg-background p-2">
          {img
            ? <img src={img.url} alt={`Share card for ${ride.name}`} className={cn('w-auto rounded-xl object-contain', format === 'story' ? 'max-h-[46dvh]' : 'max-h-[46dvh]')} />
            : <div className={cn('grid w-full place-items-center', format === 'story' ? 'aspect-[9/16] max-h-[46dvh]' : 'aspect-[4/5] max-h-[46dvh]')}><LoaderCircle className="size-5 animate-spin text-muted-foreground" /></div>}
        </div>
        <div role="radiogroup" aria-label="Card size" className="grid grid-cols-2 rounded-xl bg-muted p-1">
          {([['post', 'Post', '4:5'], ['story', 'Story', '9:16']] as const).map(([k, l, r]) => (
            <button key={k} role="radio" aria-checked={format === k} onClick={() => setFormat(k)}
              className={cn('h-10 rounded-lg text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', format === k ? 'bg-card text-foreground shadow-float' : 'text-muted-foreground')}>
              {l} <span className="num text-muted-foreground">{r}</span>
            </button>))}
        </div>
        {msg === 'old-app'
          ? <p role="status" className="text-sm text-muted-foreground">This version of the app can’t save images. <a className="text-foreground underline underline-offset-4" href={APP_DOWNLOAD} target="_blank" rel="noreferrer">Get the latest RideLog app</a>, then try again.</p>
          : msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
        <div className={cn('grid gap-2', canShare && 'grid-cols-[auto_1fr]')}>
          {canShare && <Button variant="outline" size="xl" aria-label="Save image" onClick={save} disabled={!img || busy}><Download /></Button>}
          {canShare
            ? <Button size="xl" onClick={share} disabled={!img || busy}><Share2 />Share image</Button>
            : <Button size="xl" onClick={save} disabled={!img || busy}><Download />Save image</Button>}
        </div>
      </div>
    </div>
  );
}
