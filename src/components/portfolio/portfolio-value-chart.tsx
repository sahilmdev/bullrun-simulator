'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { useSession } from 'next-auth/react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { LightweightChart } from '@/components/charts/lightweight-chart';

const RANGES = ['1D', '1W', '1M', '1Y', 'ALL'] as const;

/** Account value over time: a point at signup, after each trade, nightly, and live "now". */
export function PortfolioValueChart() {
  const { data: session } = useSession();
  const [range, setRange] = useState<(typeof RANGES)[number]>('1W');
  const { data, error, isLoading } = useSWR<{ data: { time: number; value: number }[] }>(
    session?.user?.id ? `/api/users/${session.user.id}/portfolio-history?range=${range}` : null
  );
  const points = useMemo(() => data?.data ?? [], [data]);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle>Value over time</CardTitle>
        <ToggleGroup type="single" size="sm" aria-label="Chart range" value={range} onValueChange={(v) => v && setRange(v as typeof range)}>
          {RANGES.map((r) => <ToggleGroupItem key={r} value={r}>{r}</ToggleGroupItem>)}
        </ToggleGroup>
      </CardHeader>
      <CardContent className="flex-1">
        <div className="h-72 w-full">
          {isLoading ? (
            <Skeleton className="h-full w-full" />
          ) : error ? (
            <p className="flex h-full items-center justify-center text-muted-foreground">Couldn&apos;t load the chart. Refresh to try again.</p>
          ) : points.length < 2 ? (
            <p className="flex h-full items-center justify-center text-center text-muted-foreground">
              Not enough history for this range yet. Make a trade to add a point.
            </p>
          ) : (
            <LightweightChart data={points} neutral />
          )}
        </div>
      </CardContent>
    </Card>
  );
}
