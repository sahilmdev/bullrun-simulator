'use client';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useMemo } from 'react';
import type { Asset } from '@/lib/types';
import { useWatchlist } from '@/hooks/use-watchlist';
import { Star, CheckCircle2, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAssetPrices } from '@/hooks/use-asset-prices';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { formatCompactUSD, formatPrice } from '@/lib/format';
import { ChangeText } from '@/components/shared/change-text';
import { PageHeader } from '@/components/shared/page-header';

// Pulls in lightweight-charts; only loaded when a comparison is shown.
const WatchlistComparison = dynamic(() => import('@/components/dashboard/watchlist-comparison').then((m) => m.WatchlistComparison), { ssr: false });


export default function WatchlistPage() {
  const { watchlist, isLoading: isWatchlistLoading, toggleWatchlist } = useWatchlist();
  const { assets: allAssets, isLoading: areAssetsLoading } = useAssetPrices();
  const router = useRouter();
  const [selectedAssets, setSelectedAssets] = useState<string[]>([]);
  const [showComparison, setShowComparison] = useState(false);

  const watchedAssets = useMemo(() => {
    return allAssets.filter(asset => watchlist.includes(asset.symbol));
  }, [allAssets, watchlist]);

  const handleRowClick = (symbol: string) => {
    if (selectedAssets.length === 0) {
      router.push(`/trade/${symbol}`);
    }
  };

  const toggleAssetSelection = (symbol: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedAssets.includes(symbol)) {
      setSelectedAssets(selectedAssets.filter(s => s !== symbol));
    } else if (selectedAssets.length < 3) {
      setSelectedAssets([...selectedAssets, symbol]);
    }
  };

  const handleCompare = () => {
    if (selectedAssets.length >= 2) {
      setShowComparison(true);
    }
  };

  const handleClearSelection = () => {
    setSelectedAssets([]);
    setShowComparison(false);
  };

  const renderSkeleton = () => (
    <div className="space-y-2">
      {[...Array(3)].map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Watchlist" subtitle="Select two or three assets to compare them side by side.">
        {selectedAssets.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">
              {selectedAssets.length} of 3 selected
            </span>
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleClearSelection}
            >
              Clear
            </Button>
            {selectedAssets.length >= 2 && (
              <Button 
                size="sm"
                onClick={handleCompare}
              >
                Compare {selectedAssets.length} assets
              </Button>
            )}
          </div>
        )}
      </PageHeader>

      {showComparison && selectedAssets.length >= 2 && (
        <WatchlistComparison 
          watchedAssets={watchedAssets.filter(asset => selectedAssets.includes(asset.symbol))}
          onClose={handleClearSelection}
        />
      )}
      
      <Card>
        <CardContent className="p-0">
          {isWatchlistLoading || areAssetsLoading ? (
            <div className="p-4">{renderSkeleton()}</div>
          ) : watchedAssets.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-semibold">Your watchlist is empty</p>
              <p className="mb-4 mt-1 text-sm text-muted-foreground">Star an asset on the Trade page to follow its price here.</p>
              <Button asChild><Link href="/trade">Go to Trade</Link></Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 pr-0"><span className="sr-only">Compare</span></TableHead>
                  <TableHead className="w-12 px-0"><span className="sr-only">Watchlist</span></TableHead>
                  <TableHead className="px-2 sm:px-4">Asset</TableHead>
                  <TableHead className="hidden md:table-cell">Type</TableHead>
                  <TableHead className="px-2 text-right sm:px-4">Price</TableHead>
                  <TableHead className="px-2 text-right sm:px-4">Today</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Market cap</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {watchedAssets.map((asset) => {
                  const price = asset.price || 0;
                  const changePercent = asset.changePercent || 0;
                  const marketCap = asset.marketCap || 0;
                  const isSelected = selectedAssets.includes(asset.symbol);

                  return (
                    <TableRow 
                      key={asset.symbol} 
                      onClick={() => handleRowClick(asset.symbol)} 
                      className={cn(
                        "cursor-pointer transition-colors",
                        isSelected && "bg-primary/10"
                      )}
                    >
                      <TableCell className="pl-2 pr-0 sm:pl-4" onClick={(e) => toggleAssetSelection(asset.symbol, e)}>
                        <Button
                          variant={isSelected ? "default" : "outline"}
                          size="icon"
                          className="h-8 w-8"
                          title={isSelected ? 'Deselect for comparison' : 'Select for comparison'}
                          aria-label={`${isSelected ? 'Deselect' : 'Select'} ${asset.symbol} for comparison`}
                          aria-pressed={isSelected}
                          disabled={!isSelected && selectedAssets.length >= 3}
                        >
                          {isSelected ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </Button>
                      </TableCell>
                      <TableCell className="px-0" onClick={(e) => { e.stopPropagation(); toggleWatchlist(asset.symbol); }}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          title="Remove from watchlist"
                          aria-label={`Remove ${asset.symbol} from watchlist`}
                        >
                          <Star className={cn("h-4 w-4", "fill-amber-400 text-amber-500")} />
                        </Button>
                      </TableCell>
                      <TableCell className="px-2 sm:px-4">
                        <Link href={`/trade/${asset.symbol}`} onClick={(e) => e.stopPropagation()} className="rounded-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          {asset.symbol}
                        </Link>
                        <span className="block max-w-[5.5rem] truncate text-muted-foreground sm:max-w-none">{asset.name}</span>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant="outline">
                          {asset.type === 'crypto' ? 'Crypto' : 'Stock'}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-2 text-right font-medium sm:px-4">{formatPrice(price)}</TableCell>
                      <TableCell className="px-2 text-right sm:px-4"><ChangeText value={changePercent} /></TableCell>
                      <TableCell className="hidden text-right text-muted-foreground sm:table-cell">
                        {formatCompactUSD(marketCap)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
