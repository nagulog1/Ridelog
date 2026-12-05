import { cn } from '../lib/utils';

/** A plain Android phone drawn in CSS around a real app screenshot: black bezel, punch-hole camera, no brand. */
export function Phone({ src, alt, className, eager }: { src: string; alt: string; className?: string; eager?: boolean }) {
  return (
    <div className={cn('relative rounded-[2.4rem] bg-[#050505] p-[7px] shadow-[0_0_0_1px_color-mix(in_srgb,var(--light)_14%,transparent),0_40px_80px_-24px_rgb(0_0_0/.9)]', className)}>
      <div className="relative overflow-hidden rounded-[2rem] bg-surface">
        <img src={src} alt={alt} width={600} height={1298} loading={eager ? 'eager' : 'lazy'} decoding="async" className="block h-auto w-full" />
        <span aria-hidden="true" className="absolute top-2.5 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-[#050505] ring-1 ring-white/10" />
      </div>
    </div>
  );
}
