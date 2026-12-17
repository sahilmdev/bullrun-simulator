'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Star } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ChangeText } from '@/components/shared/change-text';
import { useWatchlist } from '@/hooks/use-watchlist';
import { useAssetPrices } from '@/hooks/use-asset-prices';
import { formatCompactUSD, formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';

export type AssetTypeFilter = 'all' | 'stock' | 'crypto';

/** The full market table: every tradable asset, filtered by type and search text. */
export function MarketOverview({ filter = 'all', search = '' }: { filter?: AssetTypeFilter; search?: string }) {
  const { assets, isLoading } = useAssetPrices();
  const { watchlist, toggleWatchlist } = useWatchlist();
  const router = useRouter();

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter(
      (a) =>
        (filter === 'all' || a.type === filter) &&
        (!q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
    );
  }, [assets, filter, search]);

  if (isLoading) {
    return (
      <div className="space-y-2 p-4">
        {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}
      </div>
    );
  }

  if (visible.length === 0) {
    return (
      <p className="p-10 text-center text-muted-foreground" role="status">
        {search.trim() ? <>No assets match &ldquo;{search.trim()}&rdquo;. Try a symbol like AAPL or BTC.</> : 'No assets available right now.'}
      </p>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-12 pr-0"><span className="sr-only">Watchlist</span></TableHead>
          <TableHead className="px-2 sm:px-4">Asset</TableHead>
          <TableHead className="hidden md:table-cell">Type</TableHead>
          <TableHead className="px-2 text-right sm:px-4">Price</TableHead>
          <TableHead className="px-2 text-right sm:px-4">Today</TableHead>
          <TableHead className="hidden text-right sm:table-cell">Market cap</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {visible.map((asset) => {
          const isWatched = watchlist.includes(asset.symbol);
          const open = () => router.push(`/trade/${asset.symbol}`);
          return (
            <TableRow
              key={asset.symbol}
              onClick={open}
              // Keyboard users can Tab to a row and press Enter/Space to open it.
              tabIndex={0}
              role="link"
              aria-label={`Open ${asset.name} (${asset.symbol})`}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  open();
                }
              }}
              className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <TableCell className="py-2 pl-2 pr-0 sm:pl-4">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleWatchlist(asset.symbol);
                  }}
                  title={isWatched ? 'Remove from watchlist' : 'Add to watchlist'}
                  aria-label={`${isWatched ? 'Remove' : 'Add'} ${asset.symbol} ${isWatched ? 'from' : 'to'} watchlist`}
                  aria-pressed={isWatched}
                >
                  <Star className={cn(isWatched ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground')} />
                </Button>
              </TableCell>
              <TableCell className="px-2 py-2 sm:px-4">
                <span className="block font-semibold">{asset.symbol}</span>
                <span className="block max-w-[6.5rem] truncate text-muted-foreground sm:max-w-none">{asset.name}</span>
              </TableCell>
              <TableCell className="hidden py-2 md:table-cell">
                <Badge variant="outline">{asset.type === 'crypto' ? 'Crypto' : 'Stock'}</Badge>
              </TableCell>
              <TableCell className="px-2 py-2 text-right font-medium sm:px-4">{formatPrice(asset.price)}</TableCell>
              <TableCell className="px-2 py-2 text-right sm:px-4"><ChangeText value={asset.changePercent} /></TableCell>
              <TableCell className="hidden py-2 text-right text-muted-foreground sm:table-cell">{formatCompactUSD(asset.marketCap)}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
