'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PageHeader } from '@/components/shared/page-header';
import { MarketOverview, type AssetTypeFilter } from '@/components/dashboard/market-overview';

export default function TradePage() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AssetTypeFilter>('all');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Trade" subtitle="Pick an asset to see its chart and place an order." />
      <Card className="overflow-hidden">
        <div data-tour="search" className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              data-search-input
              aria-label="Search assets"
              placeholder="Search by name or symbol"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <ToggleGroup
            type="single"
            aria-label="Asset type"
            value={filter}
            onValueChange={(v) => v && setFilter(v as AssetTypeFilter)}
            className="justify-start"
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="stock">Stocks</ToggleGroupItem>
            <ToggleGroupItem value="crypto">Crypto</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <MarketOverview filter={filter} search={search} />
      </Card>
    </div>
  );
}
