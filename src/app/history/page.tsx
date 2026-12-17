'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { format } from 'date-fns';
import { useSession } from 'next-auth/react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PageHeader } from '@/components/shared/page-header';
import { formatSignedUSD, formatUSD } from '@/lib/format';
import { cn } from '@/lib/utils';

type LedgerType = 'initial' | 'trade' | 'achievement' | 'daily-bonus' | 'manual-add';
interface LedgerEntry {
  type: LedgerType;
  amount: number;
  description: string;
  balanceAfter: number;
  createdAt: string;
}

const FILTERS: { value: string; label: string; types?: LedgerType[] }[] = [
  { value: 'all', label: 'All' },
  { value: 'trades', label: 'Trades', types: ['trade'] },
  { value: 'deposits', label: 'Deposits', types: ['initial', 'manual-add'] },
  { value: 'bonuses', label: 'Daily bonuses', types: ['daily-bonus'] },
  { value: 'rewards', label: 'Badge rewards', types: ['achievement'] },
];
const PAGE_SIZE = 25;

function typeLabel(e: LedgerEntry) {
  switch (e.type) {
    case 'trade': return e.amount < 0 ? 'Buy' : 'Sell';
    case 'achievement': return 'Badge reward';
    case 'daily-bonus': return 'Daily bonus';
    case 'initial': return 'Starting cash';
    default: return e.amount < 0 ? 'Withdrawal' : 'Deposit';
  }
}

export default function HistoryPage() {
  const { data: session } = useSession();
  // The cash ledger already holds every event in order: trades, deposits, bonuses, rewards.
  const { data, error, isLoading } = useSWR<{ transactions: LedgerEntry[] }>(
    session?.user?.id ? `/api/users/${session.user.id}/balance-history` : null
  );
  const [filter, setFilter] = useState('all');
  const [shown, setShown] = useState(PAGE_SIZE);

  const entries = useMemo(() => {
    const types = FILTERS.find((f) => f.value === filter)?.types;
    return (data?.transactions ?? []).filter((e) => !types || types.includes(e.type));
  }, [data, filter]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="History" subtitle="Every trade, deposit, bonus and reward on your account." />
      <Card className="overflow-hidden">
        <div className="border-b p-4">
          <ToggleGroup
            type="single"
            aria-label="Filter history"
            value={filter}
            onValueChange={(v) => {
              if (!v) return;
              setFilter(v);
              setShown(PAGE_SIZE);
            }}
            className="flex-wrap justify-start"
          >
            {FILTERS.map((f) => <ToggleGroupItem key={f.value} value={f.value}>{f.label}</ToggleGroupItem>)}
          </ToggleGroup>
        </div>

        {isLoading || (!data && !error) ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : error ? (
          <p className="p-10 text-center text-muted-foreground">Couldn&apos;t load your history. Refresh to try again.</p>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-muted-foreground">Nothing here yet.</p>
            {(filter === 'all' || filter === 'trades') && (
              <Button asChild variant="outline" size="sm" className="mt-3"><Link href="/trade">Go to Trade</Link></Button>
            )}
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Date</TableHead>
                  <TableHead className="hidden sm:table-cell">Type</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Cash after</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.slice(0, shown).map((e, i) => (
                  <TableRow key={`${e.createdAt}-${i}`}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {format(new Date(e.createdAt), 'd MMM yyyy')}
                      <span className="block">{format(new Date(e.createdAt), 'HH:mm')}</span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant={e.type === 'trade' && e.amount < 0 ? 'default' : 'secondary'} className="whitespace-nowrap">{typeLabel(e)}</Badge>
                    </TableCell>
                    <TableCell>{e.description}</TableCell>
                    {/* Cash spent on a buy isn't a loss, so only money coming in is coloured. */}
                    <TableCell className={cn('whitespace-nowrap text-right font-medium', e.amount > 0 && 'text-gain')}>{formatSignedUSD(e.amount)}</TableCell>
                    <TableCell className="hidden whitespace-nowrap text-right text-muted-foreground md:table-cell">{formatUSD(e.balanceAfter)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {entries.length > shown && (
              <div className="border-t p-4 text-center">
                <Button variant="outline" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                  Show more ({entries.length - shown} left)
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
