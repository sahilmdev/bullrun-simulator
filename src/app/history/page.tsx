'use client';

import { useSession } from 'next-auth/react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { Trade } from '@/lib/types';
import { format } from 'date-fns';
import useSWR from 'swr';
import { formatPrice, formatUSD } from '@/lib/format';


export default function HistoryPage() {
  const { data: session } = useSession();
  const { data: trades, isLoading } = useSWR<Trade[]>(
    session?.user?.id ? `/api/users/${session.user.id}/trades` : null
  );

  const renderSkeleton = () => (
    <div className="space-y-2">
      {[...Array(5)].map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Transaction History</h1>
      <Card>
        <CardHeader>
          <CardTitle>Your Trades</CardTitle>
          <CardDescription>A complete log of all your simulated trades.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            renderSkeleton()
          ) : !trades || trades.length === 0 ? (
            <p className="text-muted-foreground">You have not made any trades yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Quantity</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trades.map((trade, index) => (
                  <TableRow key={index}>
                    <TableCell>
                      {trade.timestamp ? format(new Date(trade.timestamp), 'PPpp') : 'N/A'}
                    </TableCell>
                    <TableCell className="font-medium">{trade.assetSymbol}</TableCell>
                    <TableCell>
                      <Badge variant={trade.orderType === 'buy' ? 'default' : 'destructive'}>
                        {trade.orderType.toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell>{trade.quantity}</TableCell>
                    <TableCell className="text-right font-mono">{formatPrice(trade.price)}</TableCell>
                    <TableCell className="text-right font-mono">{formatUSD(trade.totalAmount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

    