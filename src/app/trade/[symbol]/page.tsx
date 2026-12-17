'use client';

import { useState, useMemo } from 'react';
import { useParams, notFound } from 'next/navigation';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Tabs,
  TabsContent,
  TabsTrigger,
  TabsList,
} from '@/components/ui/tabs';
import dynamic from 'next/dynamic';

// lightweight-charts touches window; load it client-side, after the page shell.
const StockChart = dynamic(() => import('@/components/charts/stock-chart').then((m) => m.StockChart), { ssr: false, loading: () => <div className='h-96 w-full animate-pulse rounded-md bg-muted' /> });
import type { Asset, PriceData } from '@/lib/types';
import { ArrowLeft, Star } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useSession } from 'next-auth/react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { useWatchlist } from '@/hooks/use-watchlist';
import { useAssetPrices, useAssetHistory, useAssetList } from '@/hooks/use-asset-prices';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { mutate } from 'swr';
import { showBadgeToasts } from '@/lib/badge-service';
import useSWR from 'swr';
import { formatPrice, formatQuantity, formatUSD } from '@/lib/format';


type Duration = '6H' | '1D' | '1W' | '1M' | '1Y' | '5Y' | 'ALL';

export default function TradePage() {
  const params = useParams();
  const symbol = typeof params.symbol === 'string' ? params.symbol.toUpperCase() : '';
  
  const { getAsset } = useAssetPrices();
  const { data: assetList } = useAssetList();
  const asset = getAsset(symbol);
  
  const [quantity, setQuantity] = useState('');
  const [activeTab, setActiveTab] = useState('buy');
  const [duration, setDuration] = useState<Duration>('1D');
  const [isTrading, setIsTrading] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<{ side: 'buy' | 'sell'; quantity: number; price: number } | null>(null);
  const { data: session } = useSession();
  const { toast } = useToast();

  const { watchlist, toggleWatchlist } = useWatchlist();
  const isWatched = useMemo(() => watchlist.includes(symbol), [watchlist, symbol]);

  // Fetch user data to check balance
  const { data: userData } = useSWR(
    session?.user?.id ? `/api/users/${session.user.id}` : null
  );

  const { data: portfolio } = useSWR<{ holdings: { assetSymbol: string; quantity: number }[] }>(
    session?.user?.id ? `/api/users/${session.user.id}/portfolio` : null
  );
  const ownedQuantity = portfolio?.holdings?.find((h) => h.assetSymbol === symbol)?.quantity ?? 0;

  // Fetch price history from MongoDB based on duration
  const { data: priceHistory, isLoading: isHistoryLoading } = useAssetHistory(symbol, duration);

  const livePrice = asset?.price || 0;
  
  // Prepare chart data: Merge historical data with the latest live tick
  const chartData = useMemo(() => {
    if (!priceHistory || priceHistory.length === 0) {
      return [{ time: Date.now(), price: livePrice }];
    }

    // Append the current live price as the most recent data point
    // This ensures the graph "moves" as livePrice updates from SWR
    const latestHistoryTime = priceHistory[priceHistory.length - 1].time;
    const now = Date.now();

    // Only append if the live tick is newer than our last history point
    if (now > latestHistoryTime) {
      return [...priceHistory, { time: now, price: livePrice }];
    }

    return priceHistory;
  }, [priceHistory, livePrice]);
  
  const estimatedTotal = Math.max(0, parseFloat(quantity) || 0) * livePrice;
  
  // Calculate price change based on the selected range
  const rangeChangeData = useMemo(() => {
    if (duration === '1D' && typeof asset?.changePercent === 'number' && asset.changePercent !== 0) {
      return { percent: asset.changePercent, isPositive: asset.changePercent >= 0 };
    }
    if (!chartData || chartData.length < 2) {
      return { percent: 0, isPositive: true };
    }
    
    // For 1D, we want to show change since the very first point of the 24h period
    // which is standard for most finance apps.
    const startPrice = chartData[0].price;
    const currentPrice = livePrice;
    
    if (startPrice === 0) return { percent: 0, isPositive: true };
    
    const percent = ((currentPrice - startPrice) / startPrice) * 100;
    
    // If the change is suspiciously high (like 988%), fallback to asset initial price
    if (Math.abs(percent) > 500 && asset?.initialPrice) {
       const altPercent = ((currentPrice - asset.initialPrice) / asset.initialPrice) * 100;
       return { percent: altPercent, isPositive: altPercent >= 0 };
    }

    return {
      percent: percent,
      isPositive: percent >= 0
    };
  }, [chartData, livePrice, asset, duration]);

  const isPositiveChange = rangeChangeData.isPositive;
  const changePercent = rangeChangeData.percent;
  
  // The DB asset list is authoritative: once it has loaded, an unknown symbol is a 404 right away.
  if (assetList && !asset) {
    notFound();
  }

  if (!asset) {
    return <TradePageSkeleton />;
  }

  // Step 1: validate and open the confirmation dialog.
  const handleTrade = () => {
    if (!asset) return;
    if (!session?.user?.id) {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in to trade.' });
      return;
    }

    const tradeQuantity = parseFloat(quantity);
    if (isNaN(tradeQuantity) || tradeQuantity <= 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please enter a valid quantity.' });
      return;
    }

    const totalCost = tradeQuantity * livePrice;
    const userBalance = userData?.cashBalance || 0;

    // Client-side validation for buy orders
    if (activeTab === 'buy') {
      if (userBalance <= 0) {
        toast({ 
          variant: 'destructive', 
          title: 'Insufficient Balance', 
          description: 'You have no cash balance. Please add funds to your account.' 
        });
        return;
      }
      if (userBalance < totalCost) {
        toast({ 
          variant: 'destructive', 
          title: 'Insufficient Funds', 
          description: `You have ${formatUSD(userBalance)} but need ${formatUSD(totalCost)}.` 
        });
        return;
      }
    }

    if (activeTab === 'sell' && tradeQuantity > ownedQuantity + 1e-9) {
      toast({ variant: 'destructive', title: 'Not enough to sell', description: `You own ${ownedQuantity} ${asset.symbol}.` });
      return;
    }

    setPendingOrder({ side: activeTab as 'buy' | 'sell', quantity: tradeQuantity, price: livePrice });
  };

  // Step 2: user confirmed; the server fills at its live price.
  const executeTrade = async () => {
    if (!asset || !session?.user?.id || !pendingOrder) return;
    const { side, quantity: tradeQuantity } = pendingOrder;
    setPendingOrder(null);
    setIsTrading(true);
    try {
      const response = await fetch(`/api/users/${session.user.id}/execute-trade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetSymbol: asset.symbol,
          assetType: asset.type,
          quantity: tradeQuantity,
          orderType: side,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Trade failed');
      }

      // Revalidate every cache key that shows balance, holdings or trades
      // (some components key by email, others by id).
      const userPrefix = `/api/users/${session.user.id}`;
      type Holding = { assetSymbol: string; quantity: number; avgBuyPrice?: number };
      // Show the result immediately from the server's response...
      mutate(
        `${userPrefix}/portfolio`,
        (cur: { holdings: Holding[] } | undefined) => {
          if (!cur || typeof data.holdingQuantity !== 'number') return cur;
          const others = cur.holdings.filter((h) => h.assetSymbol !== asset.symbol);
          const prev = cur.holdings.find((h) => h.assetSymbol === asset.symbol);
          return {
            ...cur,
            holdings: data.holdingQuantity > 0
              ? [...others, { ...(prev ?? { assetSymbol: asset.symbol, avgBuyPrice: data.price }), quantity: data.holdingQuantity }]
              : others,
          };
        },
        { revalidate: false }
      );
      mutate(
        userPrefix,
        (cur: Record<string, unknown> | undefined) =>
          cur && typeof data.cashBalance === 'number' ? { ...cur, cashBalance: data.cashBalance } : cur,
        { revalidate: false }
      );
      // ...then refetch everything that shows balance, holdings or trades.
      mutate((key) => typeof key === 'string' && key.startsWith(userPrefix));

      toast({
        title: 'Trade Successful',
        description: data.message || `Your order to ${side} ${tradeQuantity} ${asset.symbol} has been executed.`,
      });

      // Badges are evaluated server-side as part of the trade
      if (Array.isArray(data.newBadges)) showBadgeToasts(data.newBadges, toast);

      setQuantity('');

    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Trade Failed',
        description: e.message || 'An unexpected error occurred.',
      });
    } finally {
      setIsTrading(false);
    }
  };
  
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" size="sm" className="-ml-3" asChild>
            <Link href="/trade"><ArrowLeft /> All assets</Link>
        </Button>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <h1 className="text-2xl md:text-3xl">
          {asset!.name} ({asset!.symbol})
        </h1>
        <Badge variant="outline" className="hidden sm:inline-flex">
          {asset!.type === 'crypto' ? 'Crypto' : 'Stock'}
        </Badge>
        <Button data-tour="watch" variant="ghost" size="icon" className="shrink-0" onClick={() => toggleWatchlist(symbol)} title={isWatched ? 'Remove from watchlist' : 'Add to watchlist'} aria-label={`${isWatched ? 'Remove' : 'Add'} ${symbol} ${isWatched ? 'from' : 'to'} watchlist`} aria-pressed={isWatched}>
          <Star className={cn("h-5 w-5", isWatched ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-baseline gap-2">
                 <CardTitle className="font-wide text-3xl tabular-nums">
                  {formatPrice(livePrice)}
                </CardTitle>
                 <p className={cn("text-base font-semibold tabular-nums", isPositiveChange ? 'text-gain' : 'text-loss')}>
                    {isPositiveChange ? '+' : ''}{changePercent.toFixed(2)}% ({duration})
                </p>
              </div>
              <CardDescription>Live price</CardDescription>
            </CardHeader>
            <CardContent>
              <div className='h-96 w-full'>
                 {isHistoryLoading ? (
                   <Skeleton className="h-full w-full" />
                 ) : (
                   <StockChart data={chartData} isPositive={isPositiveChange} duration={duration} />
                 )}
              </div>
              <div className="mt-4 flex justify-center">
                <ToggleGroup type="single" aria-label="Chart range" value={duration} onValueChange={(value: Duration) => value && setDuration(value)}>
                  {(['6H', '1D', '1W', '1M', '1Y', '5Y', 'ALL'] as Duration[]).map(d => (
                    <ToggleGroupItem key={d} value={d} aria-label={`Select ${d}`} className="px-2 sm:px-3">
                      {d}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-1">
          <Card data-tour="order">
            <CardHeader>
              <CardTitle>Trade</CardTitle>
              <CardDescription>Orders fill at the live market price.</CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="buy">Buy</TabsTrigger>
                  <TabsTrigger value="sell">Sell</TabsTrigger>
                </TabsList>
                <TabsContent value="buy" className="mt-4 space-y-4">
                   <div className="space-y-2">
                    <Label htmlFor="quantity-buy">Quantity</Label>
                    <Input 
                      id="quantity-buy" 
                      type="number" 
                      placeholder="0" 
                      value={quantity} 
                      onChange={e => setQuantity(e.target.value)}
                      step="any"
                      min="0"
                      inputMode="decimal"
                      aria-describedby="buy-hint"
                    />
                    <p id="buy-hint" className="text-sm text-muted-foreground tabular-nums">{formatUSD(userData?.cashBalance ?? 0)} available. Fractions allowed.</p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Estimated total</p>
                    <p className="text-2xl font-semibold tabular-nums">{formatUSD(estimatedTotal)}</p>
                  </div>
                  <Button className="w-full" onClick={handleTrade} disabled={isTrading}>
                    {isTrading ? 'Executing...' : 'Review buy order'}
                  </Button>
                </TabsContent>
                 <TabsContent value="sell" className="mt-4 space-y-4">
                   <div className="space-y-2">
                    <Label htmlFor="quantity-sell">Quantity</Label>
                    <Input id="quantity-sell" type="number" inputMode="decimal" step="any" min="0" placeholder="0" value={quantity} onChange={e => setQuantity(e.target.value)} aria-describedby="sell-hint" />
                    <div id="sell-hint" className="flex items-center justify-between text-sm text-muted-foreground tabular-nums">
                      <span>You own {formatQuantity(ownedQuantity)}.</span>
                      {ownedQuantity > 0 && (
                        <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setQuantity(String(ownedQuantity))}>
                          Sell all
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Estimated proceeds</p>
                    <p className="text-2xl font-semibold tabular-nums">{formatUSD(estimatedTotal)}</p>
                  </div>
                  <Button className="w-full" variant="destructive" onClick={handleTrade} disabled={isTrading}>
                    {isTrading ? 'Executing...' : 'Review sell order'}
                  </Button>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </div>

      <AlertDialog open={!!pendingOrder} onOpenChange={(open) => !open && setPendingOrder(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Confirm {pendingOrder?.side === 'sell' ? 'sell' : 'buy'} order
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 pt-2 text-sm">
                <div className="grid grid-cols-2 gap-y-2 tabular-nums text-foreground">
                  <span className="text-muted-foreground">Asset</span>
                  <span className="text-right">{asset.symbol}</span>
                  <span className="text-muted-foreground">Quantity</span>
                  <span className="text-right">{formatQuantity(pendingOrder?.quantity)}</span>
                  <span className="text-muted-foreground">Current price</span>
                  <span className="text-right">{formatPrice(pendingOrder?.price)}</span>
                  <span className="text-muted-foreground font-semibold">Estimated {pendingOrder?.side === 'sell' ? 'proceeds' : 'total'}</span>
                  <span className="text-right font-bold">
                    {formatUSD((pendingOrder?.quantity ?? 0) * (pendingOrder?.price ?? 0))}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Orders fill at the live market price at the moment you confirm, which may differ slightly from the price shown.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={executeTrade}
              className={cn(pendingOrder?.side === 'sell' && 'bg-destructive text-destructive-foreground hover:bg-destructive/90')}
            >
              Confirm {pendingOrder?.side === 'sell' ? 'sell' : 'buy'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function TradePageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-10 w-48" />
      <div className="flex items-center gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-6 w-16 rounded-full" />
        <Skeleton className="h-8 w-8 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-4 w-32" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-96 w-full" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-4 w-48" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
