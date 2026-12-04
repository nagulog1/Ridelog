/* Unit choice, kept on the device and, when signed in, in the account. Changing it re-renders the app. */
import { useSyncExternalStore } from 'react';
import { getUnits, setUnits, type Units } from './ride';

const KEY = 'ridelog.units';
const subs = new Set<() => void>();
try { const u = localStorage.getItem(KEY); if (u === 'mi' || u === 'km') setUnits(u) } catch { /* private mode */ }

export function applyUnits(u: Units | string | null | undefined) {
  const next: Units = u === 'mi' ? 'mi' : 'km';
  if (next === getUnits()) return;
  setUnits(next);
  try { localStorage.setItem(KEY, next) } catch { /* private mode */ }
  subs.forEach(f => f());
}
export const useUnits = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, getUnits, () => 'km' as Units);
