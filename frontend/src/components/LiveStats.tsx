import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Plus, RotateCcw, X } from 'lucide-react';
import { MAX_TILES, PRESETS, STATS, STAT_IDS, resetLiveLayout, same, setLiveLayout, useLiveLayout, type LiveLayout, type LiveVals, type StatId } from '../lib/livelayout';
import { useUnits } from '../lib/prefs';
import { cn } from '../lib/utils';
import { ICONS, iconSvg, setRiderIcon, useRiderIcon } from '../lib/riderIcon';

type Slot = { k: 'big' } | { k: 'side' } | { k: 'tile'; i: number };

const BIG = ['text-4xl', 'text-5xl', 'text-6xl', 'text-7xl', 'text-8xl', 'text-[7.25rem]'];
const BASE = { compact: 1, standard: 3, big: 5 } as const;
/** Long values (a clock, an hour-long time) step down a size or two so they never spill out of the card. */
const bigClass = (size: LiveLayout['size'], n: string | number) => { const len = String(n).length; return BIG[Math.max(0, BASE[size] - (len >= 6 ? 2 : len >= 4 ? 1 : 0))] };
const cols = (n: number) => n <= 3 ? n : n === 4 ? 2 : 3;

/** One slot of the card: plain in a ride, a button with a dashed outline while editing. */
function SlotBox({ editing, on, onPick, className, children, label }: { editing: boolean; on: boolean; onPick: () => void; className?: string; children: ReactNode; label: string }) {
  if (!editing) return <div className={className}>{children}</div>;
  return <button type="button" aria-pressed={on} aria-label={`Change ${label}`} onClick={onPick}
    className={cn('cursor-pointer text-left rounded-2xl outline-2 outline-offset-2 transition-[outline-color]', className, on ? 'outline-primary' : 'outline-dashed outline-foreground/25 hover:outline-foreground/50')}>{children}</button>;
}

/** The stats part of the live card, drawn from the rider's layout. In edit mode every slot is a button. */
export function LiveStats({ vals, layout, over, aside, sel, onSel }: {
  vals: LiveVals; layout: LiveLayout; over?: boolean; aside?: ReactNode;
  sel?: Slot | null; onSel?: (s: Slot) => void;
}) {
  useUnits();
  const editing = !!onSel;
  const big = STATS[layout.big].read(vals), side = layout.side && STATS[layout.side].read(vals);
  const isSel = (s: Slot) => !!sel && sel.k === s.k && (s.k !== 'tile' || (sel as { i: number }).i === s.i);
  const n = layout.tiles.length;
  const tileText = layout.size === 'big' ? 'text-2xl' : layout.size === 'compact' ? 'text-lg' : 'text-xl';
  return (
    <div className={cn('grid', layout.size === 'compact' ? 'gap-2' : 'gap-3')}>
      <div className="flex items-end justify-between gap-3">
        <SlotBox editing={editing} on={isSel({ k: 'big' })} onPick={() => onSel?.({ k: 'big' })} label="the big number" className="min-w-0">
          {layout.size !== 'compact' && layout.big !== 'speed' && <div className="mb-1 text-xs text-muted-foreground">{STATS[layout.big].label}</div>}
          <div className={cn('num leading-none font-semibold tracking-tighter whitespace-nowrap transition-colors', bigClass(layout.size, big.n), layout.big === 'speed' && over && 'text-primary', big.brake && 'text-brake')} aria-live="off">
            {big.n}{big.unit && <span className="ml-1.5 text-base font-normal tracking-normal text-muted-foreground">{big.unit}</span>}
          </div>
        </SlotBox>
        <div className="flex items-end gap-4">
          {(side || editing) && <SlotBox editing={editing} on={isSel({ k: 'side' })} onPick={() => onSel?.({ k: 'side' })} label="the stat beside it" className={cn('pb-1 text-right text-xs text-muted-foreground', editing && 'min-w-14 px-1')}>
            {side ? <>{STATS[layout.side!].label}<div className={cn('num text-base font-semibold text-foreground', side.brake && 'text-brake')}>{side.n}{side.unit && ` ${side.unit}`}</div></> : <span className="block py-2">Empty</span>}
          </SlotBox>}
          {aside}
        </div>
      </div>
      {(n > 0 || editing) && <div className={cn('grid gap-px overflow-hidden rounded-2xl bg-border', editing && 'overflow-visible bg-transparent gap-2')} style={{ gridTemplateColumns: `repeat(${Math.max(1, cols(n))}, minmax(0, 1fr))` }}>
        {layout.tiles.map((id, i) => {
          const v = STATS[id].read(vals);
          return <SlotBox key={id} editing={editing} on={isSel({ k: 'tile', i })} onPick={() => onSel?.({ k: 'tile', i })} label={STATS[id].label} className={cn('min-w-0 bg-muted px-3', layout.size === 'compact' ? 'py-2' : 'py-3', editing && 'rounded-2xl')}>
            <div className="truncate text-xs text-muted-foreground">{STATS[id].label}</div>
            <div className={cn('num truncate font-semibold leading-tight', tileText, v.brake && 'text-brake')}>{v.n}{v.unit && <span className="ml-0.5 text-sm font-normal text-muted-foreground">{v.unit}</span>}</div>
          </SlotBox>;
        })}
      </div>}
    </div>
  );
}

const chip = (on: boolean) => cn('h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition-colors', on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground');

/** Edit the live card in place: tap a slot, pick what goes in it. Changes save as you make them. */
export function LayoutEditor({ vals, aside, over, onDone }: { vals: LiveVals; aside?: ReactNode; over?: boolean; onDone: () => void }) {
  const l = useLiveLayout();
  const [sel, setSel] = useState<Slot | null>({ k: 'big' });
  const current: StatId | null = !sel ? null : sel.k === 'big' ? l.big : sel.k === 'side' ? l.side : l.tiles[sel.i] ?? null;
  const pick = (id: StatId | null) => {
    if (!sel) return;
    if (sel.k === 'big' && id) setLiveLayout({ big: id });
    else if (sel.k === 'side') setLiveLayout({ side: id });
    else if (sel.k === 'tile') {
      const t = [...l.tiles];
      if (!id) { t.splice(sel.i, 1); setLiveLayout({ tiles: t }); setSel(t.length ? { k: 'tile', i: Math.min(sel.i, t.length - 1) } : { k: 'big' }); return }
      const j = t.indexOf(id); if (j >= 0) t[j] = t[sel.i]; t[sel.i] = id; setLiveLayout({ tiles: t });
    }
  };
  const move = (d: -1 | 1) => {
    if (sel?.k !== 'tile') return; const i = sel.i, j = i + d, t = [...l.tiles];
    if (j < 0 || j >= t.length) return; [t[i], t[j]] = [t[j], t[i]]; setLiveLayout({ tiles: t }); setSel({ k: 'tile', i: j });
  };
  const add = () => { const id = STAT_IDS.find(s => !l.tiles.includes(s)); if (!id || l.tiles.length >= MAX_TILES) return; setLiveLayout({ tiles: [...l.tiles, id] }); setSel({ k: 'tile', i: l.tiles.length }) };
  const icon = useRiderIcon();
  const where = !sel ? '' : sel.k === 'big' ? 'Big number' : sel.k === 'side' ? 'Beside it' : `Tile ${sel.i + 1} of ${l.tiles.length}`;
  return (
    <div className="grid gap-3">
      <LiveStats vals={vals} layout={l} over={over} aside={aside} sel={sel} onSel={setSel} />
      {l.tiles.length < MAX_TILES && <button type="button" onClick={add} className="-mt-1 flex h-9 items-center justify-center gap-1.5 rounded-2xl border border-dashed text-sm text-muted-foreground hover:text-foreground"><Plus className="size-4" />Add a tile</button>}
      {sel && <div className="grid gap-2 rounded-2xl bg-muted p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium uppercase tracking-wider text-muted-foreground">{where}</span>
          {sel.k === 'tile' && <span className="-my-1 flex items-center">
            <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-card disabled:opacity-30" disabled={sel.i === 0} aria-label="Move tile left" onClick={() => move(-1)}><ChevronLeft className="size-4" /></button>
            <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-card disabled:opacity-30" disabled={sel.i === l.tiles.length - 1} aria-label="Move tile right" onClick={() => move(1)}><ChevronRight className="size-4" /></button>
            <button type="button" className="ml-1 flex h-8 items-center gap-1 rounded-full px-2 text-muted-foreground hover:bg-card hover:text-foreground" onClick={() => pick(null)}><X className="size-3.5" />Remove</button>
          </span>}
        </div>
        <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none]">
          {sel.k === 'side' && <button type="button" className={chip(current === null)} onClick={() => pick(null)}>None</button>}
          {STAT_IDS.map(id => <button type="button" key={id} className={chip(current === id)} aria-pressed={current === id} onClick={() => pick(id)}>{STATS[id].label}</button>)}
        </div>
      </div>}
      <div className="grid gap-2">
        <div className="grid gap-1.5">
          <span className="text-sm text-muted-foreground">Your icon on the map</span>
          <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Your icon on the map">
            {ICONS.map(i => <button type="button" key={i.id} role="radio" aria-checked={icon === i.id} aria-label={i.label} title={i.label} onClick={() => setRiderIcon(i.id)}
              className={cn('grid aspect-square place-items-center rounded-2xl border transition-colors', icon === i.id ? 'border-primary bg-muted' : 'border-transparent bg-muted/60 hover:bg-muted')}>
              {i.id === 'dot' ? <span className="size-3.5 rounded-full border-[3px] border-[var(--ink)] bg-primary shadow-[0_0_0_4px_color-mix(in_srgb,var(--amber)_28%,transparent)]" />
                : <span className="rider-icon" dangerouslySetInnerHTML={{ __html: iconSvg(i.id, 30) }} />}
            </button>)}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Card size</span>
          <div className="flex rounded-full bg-muted p-1" role="radiogroup" aria-label="Card size">
            {(['compact', 'standard', 'big'] as const).map(s => <button type="button" key={s} role="radio" aria-checked={l.size === s} onClick={() => setLiveLayout({ size: s })}
              className={cn('h-8 rounded-full px-3 text-sm font-medium capitalize transition-colors', l.size === s ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>{s}</button>)}
          </div>
        </div>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">GPS and sensor line</span>
          <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={l.status} onChange={e => setLiveLayout({ status: e.target.checked })} />
        </label>
        <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
          <span className="shrink-0 pr-1 text-sm text-muted-foreground">Start from</span>
          {PRESETS.map(p => <button type="button" key={p.name} className={chip(same(p.l, l))} onClick={() => setLiveLayout(p.l)}>{p.name}</button>)}
        </div>
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <button type="button" className="flex h-11 items-center gap-1.5 rounded-2xl px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => { resetLiveLayout(); setSel({ k: 'big' }) }}><RotateCcw className="size-4" />Reset</button>
        <button type="button" className="h-11 rounded-2xl bg-foreground font-semibold text-background" onClick={onDone}>Done</button>
      </div>
    </div>
  );
}
