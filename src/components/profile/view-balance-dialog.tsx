'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CreditCard, TrendingUp, TrendingDown, Gift, Calendar, ArrowRight } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { formatSignedUSD, formatUSD } from '@/lib/format';


interface BalanceTransaction {
  type: 'initial' | 'trade' | 'achievement' | 'daily-bonus' | 'manual-add';
  amount: number;
  description: string;
  reference?: string;
  balanceAfter: number;
  createdAt: string;
}

interface BalanceHistoryResponse {
  userId: string;
  currentBalance: number;
  totalEarned: number;
  initialBalance: number;
  transactions: BalanceTransaction[];
}

export function ViewBalanceDialog({ userId }: { userId: string }) {
  const [isOpen, setIsOpen] = useState(false);

  const { data: balanceData, isLoading } = useSWR<BalanceHistoryResponse>(
    isOpen ? `/api/users/${userId}/balance-history` : null
  );

  const getTransactionIcon = (type: string, amount: number) => {
    switch (type) {
      case 'trade':
        return amount < 0 ? <TrendingDown className="h-4 w-4 text-muted-foreground" /> : <TrendingUp className="h-4 w-4 text-gain" />;
      case 'achievement':
        return <Gift className="h-4 w-4 text-muted-foreground" />;
      case 'daily-bonus':
        return <Calendar className="h-4 w-4 text-muted-foreground" />;
      case 'manual-add':
        return <TrendingUp className="h-4 w-4 text-gain" />;
      case 'initial':
      default:
        return <CreditCard className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getTransactionColor = (amount: number) => {
    return amount > 0 ? 'text-gain' : 'text-foreground'; // spending on a buy isn't a loss
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <CreditCard />
          View balance
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Balance History</DialogTitle>
          <DialogDescription>
            Complete breakdown of your cash balance transactions
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 space-y-4">
            <div className="h-12 w-12 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
            <p className="text-muted-foreground">Loading balance history...</p>
            <div className="space-y-3 w-full pt-4">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          </div>
        ) : !balanceData ? (
          <p className="text-center text-muted-foreground">Failed to load balance history</p>
        ) : (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid gap-3 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Starting Balance
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-semibold tabular-nums">
                    {formatUSD(balanceData.initialBalance)}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Total Earned
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-semibold tabular-nums">
                    {formatUSD(Math.max(0, balanceData.totalEarned))}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Current Balance
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-semibold tabular-nums">
                    {formatUSD(balanceData.currentBalance)}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Transactions List */}
            <div>
              <h3 className="font-semibold mb-4">All Transactions</h3>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {balanceData?.transactions && balanceData.transactions.length > 0 ? (
                  balanceData.transactions.map((tx, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-lg border border-border hover:bg-accent transition-colors"
                    >
                      <div className="flex items-center gap-3 flex-1">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                          {getTransactionIcon(tx.type, tx.amount)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{tx.description}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(tx.createdAt).toLocaleDateString()} at{' '}
                            {new Date(tx.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <div className="text-right">
                          <p className={`text-sm font-semibold ${getTransactionColor(tx.amount)}`}>
                            {formatSignedUSD(tx.amount)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Balance: {formatUSD(tx.balanceAfter)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No transactions yet
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
