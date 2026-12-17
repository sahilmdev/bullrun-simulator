'use client';

import dynamic from 'next/dynamic';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { HoldingsTable } from '@/components/portfolio/holdings-table';
import { PageHeader } from '@/components/shared/page-header';
import { usePortfolioSummary } from '@/hooks/use-portfolio-summary';
import { formatPercent, formatSignedUSD, formatUSD } from '@/lib/format';
import { cn } from '@/lib/utils';

// Chart libraries are only needed here; load them lazily.
const PortfolioCharts = dynamic(() => import('@/components/portfolio/portfolio-charts').then((m) => m.PortfolioCharts), {
  ssr: false,
  loading: () => <Skeleton className="h-96 w-full" />,
});
const PortfolioValueChart = dynamic(() => import('@/components/portfolio/portfolio-value-chart').then((m) => m.PortfolioValueChart), {
  ssr: false,
  loading: () => <Skeleton className="h-96 w-full" />,
});

export default function PortfolioPage() {
  const { cash, holdingsValue, totalValue, profit, profitPercent, isLoading } = usePortfolioSummary();

  const stats = [
    { label: 'Total value', value: formatUSD(totalValue) },
    { label: 'Cash', value: formatUSD(cash) },
    { label: 'Holdings', value: formatUSD(holdingsValue) },
    { label: 'Total profit', value: formatSignedUSD(profit), note: formatPercent(profitPercent), tone: profit >= 0 ? 'text-gain' : 'text-loss' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Portfolio" subtitle="Manage your investments and track performance in real time" />

      <Card>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-6 p-6 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{s.label}</dt>
              {isLoading ? (
                <dd><Skeleton className="mt-1 h-8 w-28" /></dd>
              ) : (
                <dd className={cn('mt-1 text-lg font-semibold tabular-nums sm:text-2xl', s.tone)}>
                  {s.value}
                  {s.note && <span className="ml-2 text-sm font-medium">{s.note}</span>}
                </dd>
              )}
            </div>
          ))}
        </dl>
        <p className="border-t px-6 py-3 text-sm text-muted-foreground">
          Profit counts trading only. Your starting cash, deposits, bonuses and badge rewards are left out.
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2"><PortfolioValueChart /></div>
        <div className="min-w-0"><PortfolioCharts /></div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Your holdings</CardTitle>
        </CardHeader>
        <CardContent>
          <HoldingsTable />
        </CardContent>
      </Card>
    </div>
  );
}
