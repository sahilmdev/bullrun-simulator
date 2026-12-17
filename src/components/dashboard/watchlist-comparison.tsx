'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowRight, X } from 'lucide-react';
import { ChangeText } from '@/components/shared/change-text';
import { StockChart } from '@/components/charts/stock-chart';
import Link from 'next/link';
import type { Asset, PriceData } from '@/lib/types';
import useSWR from 'swr';
import { formatCompactUSD, formatPrice } from '@/lib/format';

interface WatchlistComparisonProps {
  watchedAssets: Asset[];
  onClose?: () => void;
}


export function WatchlistComparison({ watchedAssets, onClose }: WatchlistComparisonProps) {
  return (
    <Card className="col-span-full">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Comparison</CardTitle>
          </div>
          {onClose && (
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close comparison">
              <X className="h-5 w-5" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className={`grid gap-6 ${watchedAssets.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
          {watchedAssets.map((asset) => (
            <div key={asset.symbol} className="min-w-0 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-semibold">{asset.symbol}</h3>
                  <p className="text-sm text-muted-foreground">{asset.name}</p>
                </div>
                <Badge variant="outline">
                  {asset.type === 'crypto' ? 'Crypto' : 'Stock'}
                </Badge>
              </div>

              <div>
                <p className="text-sm text-muted-foreground">Price</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatPrice(asset.price)}
                </p>
              </div>

              <div>
                <p className="text-sm text-muted-foreground">Today</p>
                <ChangeText value={asset.changePercent} className="text-lg" />
              </div>

              <div>
                <p className="text-sm text-muted-foreground">Market cap</p>
                <p className="font-medium tabular-nums">
                  {formatCompactUSD(asset.marketCap)}
                </p>
              </div>

              <div className="h-48 w-full overflow-hidden relative rounded-md">
                <ComparisonChart symbol={asset.symbol} isPositive={asset.changePercent >= 0} />
              </div>

              <Button asChild className="w-full">
                <Link href={`/trade/${asset.symbol}`}>
                  Trade {asset.symbol}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// Fetched per symbol and cached, so live price updates don't reload the charts.
function ComparisonChart({ symbol, isPositive }: { symbol: string; isPositive: boolean }) {
  const { data, error } = useSWR<PriceData[]>(`/api/price-history?symbol=${symbol}&range=1D`);
  if (data?.length) return <StockChart data={data} isPositive={isPositive} duration="1D" />;
  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      {data || error ? 'No chart data right now.' : 'Loading chart...'}
    </div>
  );
}
