import { Moon, Sun } from 'lucide-react';
import { cn } from '../lib/utils';
import { setThemePref, useTheme, useThemePref, type ThemePref } from '../lib/theme';

/** One tap between light and dark, for the header. */
export function ThemeToggle({ className }: { className?: string }) {
  const t = useTheme();
  const next = t === 'dark' ? 'light' : 'dark';
  return (
    <button aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`} onClick={() => setThemePref(next)}
      className={cn('grid size-10 place-items-center rounded-full bg-card text-foreground transition-colors hover:bg-muted active:scale-95', className)}>
      {t === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  );
}

/** Light, dark, or follow the phone, for Profile. */
export function ThemePicker() {
  const p = useThemePref();
  const opts: [ThemePref, string][] = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']];
  return (
    <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 rounded-xl bg-muted p-1">
      {opts.map(([k, label]) => (
        <button key={k} role="radio" aria-checked={p === k} onClick={() => setThemePref(k)}
          className={cn('h-9 rounded-lg px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50', p === k ? 'bg-card text-foreground shadow-float' : 'text-muted-foreground')}>
          {label}
        </button>))}
    </div>
  );
}
