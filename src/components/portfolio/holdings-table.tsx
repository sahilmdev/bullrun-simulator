'use client';

import Link from 'next/link';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { usePortfolioSummary } from '@/hooks/use-portfolio-summary';
import { formatPercent, formatPrice, formatQuantity, formatSignedUSD, formatUSD } from '@/lib/format';
import { cn } from '@/lib/utils';

export function HoldingsTable() {
  const { holdings, isLoading } = usePortfolioSummary();

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
      </div>
    );
  }

  if (holdings.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="font-semibold">{"You don't have any holdings yet"}</p>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">Start trading to build your portfolio</p>
        <Button asChild><Link href="/trade">Go to Trade</Link></Button>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-0">Asset</TableHead>
          <TableHead className="hidden text-right sm:table-cell">Quantity</TableHead>
          <TableHead className="hidden text-right sm:table-cell">Avg. price</TableHead>
          <TableHead className="text-right">Value</TableHead>
          <TableHead className="pr-0 text-right">Profit</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {holdings.map((h) => (
          <TableRow key={h.assetSymbol}>
            <TableCell className="pl-0">
              <Link href={`/trade/${h.assetSymbol}`} className="rounded-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {h.assetSymbol}
              </Link>
              <span className="hidden text-muted-foreground sm:block">{h.assetName}</span>
              <span className="block text-muted-foreground sm:hidden">{formatQuantity(h.quantity)} at {formatPrice(h.avgBuyPrice)}</span>
            </TableCell>
            <TableCell className="hidden text-right sm:table-cell">{formatQuantity(h.quantity)}</TableCell>
            <TableCell className="hidden text-right sm:table-cell">{formatPrice(h.avgBuyPrice)}</TableCell>
            <TableCell className="text-right font-medium">{formatUSD(h.currentValue)}</TableCell>
            <TableCell className={cn('pr-0 text-right font-medium', h.totalPL >= 0 ? 'text-gain' : 'text-loss')}>
              {formatSignedUSD(h.totalPL)}
              <span className="block">{formatPercent(h.changePercent)}</span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
