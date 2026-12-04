import { useState } from 'react';
import { cn } from '../lib/utils';

/** Profile photo, or the rider's initial on lime when there isn't one (or it fails to load). */
export function Avatar({ src, name, className }: { src?: string | null; name?: string | null; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const initial = (name || '?').trim()[0]?.toUpperCase() ?? '?';
  return src && broken !== src
    ? <img src={src} alt="" onError={() => setBroken(src)} className={cn('shrink-0 rounded-full bg-muted object-cover', className)} />
    : <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full bg-primary font-semibold text-primary-foreground', className)}>{initial}</span>;
}
