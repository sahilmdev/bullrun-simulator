import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPercent } from '@/lib/format';

/** Daily change, coloured and with an arrow so it doesn't rely on colour alone. */
export function ChangeText({ value, className }: { value: number | null | undefined; className?: string }) {
  const v = value ?? 0;
  const Icon = v >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center gap-0.5 font-medium tabular-nums', v >= 0 ? 'text-gain' : 'text-loss', className)}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {formatPercent(v)}
    </span>
  );
}
