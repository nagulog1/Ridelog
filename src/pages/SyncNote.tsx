import { Link } from 'react-router-dom';
import { CloudCheck, CloudOff, RefreshCw } from 'lucide-react';
import { rides, useRides } from '../lib/store';
import { Button, buttonVariants } from '../components/ui/button';
import { cn } from '../lib/utils';

/** Says where rides are kept, and what to do about it. `compact` is the one-line version for the Ride card. */
export default function SyncNote({ compact }: { compact?: boolean }) {
  const { user, syncing, error, canSave } = useRides();
  const retry = () => { rides.clearError(); rides.pull().catch(() => rides.clearError()) };
  if (error) return <div role="status" className="flex items-center gap-2 text-sm text-brake"><CloudOff className="size-4" />{compact ? 'Sync failed' : error}<Button variant="ghost" size="sm" onClick={retry}><RefreshCw />Try again</Button></div>;
  if (!canSave) return <p className="text-sm text-muted-foreground">{compact ? 'Storage is blocked' : 'This browser is blocking storage, so rides only last until you close the page.'}</p>;
  if (user) return <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CloudCheck className="size-4" />{syncing ? 'Syncing…' : compact ? 'Backed up' : <>Rides back up to {user.email} automatically.</>}</p>;
  if (compact) return <Link to="/signup" className={cn(buttonVariants({ variant: 'link', size: 'sm' }), 'h-auto px-0 text-xs text-muted-foreground')}>Back up your rides</Link>;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4">
      <div className="flex items-center gap-3 text-sm"><CloudOff className="size-5 text-muted-foreground" /><span>Rides are kept on this phone only.</span></div>
      <Link to="/signup" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Back them up free</Link>
    </div>
  );
}
