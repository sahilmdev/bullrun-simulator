'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { CandlestickChart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/shared/page-header';
import { SummaryCards } from '@/components/dashboard/summary-cards';
import { Watchlist } from '@/components/dashboard/watchlist';
import { RecentTrades } from '@/components/dashboard/recent-trades';

// Keep the AI action code out of the first load.
const AiInsights = dynamic(() => import('@/components/dashboard/ai-insights').then((m) => m.AiInsights), {
  ssr: false,
  loading: () => <Skeleton className="h-64 w-full" />,
});

export function Dashboard() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Market Dashboard" subtitle="Real-time overview of your portfolio and market activity">
        <Button asChild>
          <Link href="/trade">
            <CandlestickChart /> Browse the market
          </Link>
        </Button>
      </PageHeader>
      <SummaryCards />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <Watchlist />
          <RecentTrades />
        </div>
        <AiInsights />
      </div>
    </div>
  );
}
