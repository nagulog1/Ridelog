import { useEffect, useState } from 'react';
import { Button } from './ui/button';
import { continueWith, onOAuthReturn, PROVIDER_NAME, useProviders, type Provider } from '../lib/oauth';

/* Single-colour marks so they sit in RideLog's black, white and lime like everything else. */
const Mark = ({ p }: { p: Provider }) => p === 'google'
  ? <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.6 12.23c0-.71-.06-1.4-.18-2.05H12v3.88h5.4a4.62 4.62 0 0 1-2 3.03v2.52h3.24c1.9-1.75 2.96-4.33 2.96-7.38ZM12 22c2.7 0 4.97-.9 6.63-2.43l-3.24-2.52c-.9.6-2.04.96-3.39.96-2.6 0-4.81-1.76-5.6-4.12H3.06v2.6A10 10 0 0 0 12 22Zm-5.6-8.11a6 6 0 0 1 0-3.78V7.5H3.06a10 10 0 0 0 0 9Zm5.6-7.9c1.47 0 2.79.5 3.83 1.5l2.87-2.88A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.5l3.34 2.6C7.19 7.76 9.4 6 12 6Z"/></svg>
  : <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.1.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.3 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/></svg>;

/** "Continue with Google / GitHub" plus an "or" rule. Renders nothing until the server has keys for one. */
export function OAuthButtons({ onError }: { onError: (m: string | null) => void }) {
  const providers = useProviders();
  const [busy, setBusy] = useState<Provider | 'return' | null>(null);
  useEffect(() => onOAuthReturn(m => { setBusy(m ? null : 'return'); onError(m) }), [onError]);
  if (!providers.length) return null;
  async function go(p: Provider) {
    onError(null); setBusy(p);
    const m = await continueWith(p);
    setBusy(null);
    if (m) onError(m);
  }
  return (
    <div className="grid gap-3">
      {providers.map(p => (
        <Button key={p} type="button" variant="outline" size="lg" disabled={!!busy} onClick={() => go(p)} className="w-full">
          <Mark p={p} />{busy === 'return' ? 'Signing you in…' : busy === p ? 'Opening ' + PROVIDER_NAME[p] + '…' : 'Continue with ' + PROVIDER_NAME[p]}
        </Button>
      ))}
      <div className="flex items-center gap-3 text-xs uppercase tracking-[.14em] text-muted-foreground" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />or with email<span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
