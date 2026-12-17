'use client';

import React, { useMemo } from 'react';
import { LightweightChart } from './lightweight-chart';
import type { PriceData } from '@/lib/types';

type Duration = '6H' | '1D' | '1W' | '1M' | '1Y' | '5Y' | 'ALL';

interface StockChartProps {
  data: PriceData[];
  isPositive: boolean;
  duration: Duration;
}

export function StockChart({ data, isPositive }: StockChartProps) {
  // Memoised so a parent re-render doesn't rebuild the whole chart.
  const chartData = useMemo(() => (data ?? []).map((item) => ({ time: item.time, value: item.price })), [data]);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-border bg-background/50">
        <p className="text-sm text-muted-foreground animate-pulse">Loading market data...</p>
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      <LightweightChart data={chartData} isPositive={isPositive} />
    </div>
  );
}
