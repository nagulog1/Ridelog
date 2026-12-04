import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
const badge = cva('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', {
  variants: { variant: { default: 'bg-muted text-muted-foreground', brake: 'bg-brake/10 text-brake', calm: 'bg-muted text-muted-foreground', outline: 'border border-border text-muted-foreground' } },
  defaultVariants: { variant: 'default' },
});
export const Badge = ({ className, variant, ...p }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>) => <span className={cn(badge({ variant }), className)} {...p} />;
