'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ChangeText } from '@/components/shared/change-text';
import { useAssetPrices } from '@/hooks/use-asset-prices';
import { useWatchlist } from '@/hooks/use-watchlist';
import { formatPrice } from '@/lib/format';

export function Watchlist() {
  const { assets, isLoading: areAssetsLoading } = useAssetPrices();
  const { watchlist, isLoading: isWatchlistLoading } = useWatchlist();
  const watched = useMemo(() => assets.filter((a) => watchlist.includes(a.symbol)).slice(0, 5), [watchlist, assets]);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>Watchlist</CardTitle>
        {watched.length > 0 && (
          <Button asChild variant="outline" size="sm">
            <Link href="/watchlist">View all</Link>
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {isWatchlistLoading || areAssetsLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : watched.length === 0 ? (
          <div className="py-4 text-center">
            <p className="mb-3 text-muted-foreground">Star an asset on the Trade page to follow it here.</p>
            <Button asChild variant="outline" size="sm">
              <Link href="/trade">Go to Trade</Link>
            </Button>
          </div>
        ) : (
          <ul className="-mx-2 divide-y">
            {watched.map((asset) => (
              <li key={asset.symbol}>
                <Link
                  href={`/trade/${asset.symbol}`}
                  className="flex items-center justify-between gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">{asset.symbol}</span>
                    <span className="block truncate text-sm text-muted-foreground">{asset.name}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-medium tabular-nums">{formatPrice(asset.price)}</span>
                    <ChangeText value={asset.changePercent} className="text-sm" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
