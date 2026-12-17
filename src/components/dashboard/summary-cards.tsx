'use client';

import { Card } from '@/components/ui/card';
import { Gift, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Skeleton } from '../ui/skeleton';
import { usePortfolioSummary } from '@/hooks/use-portfolio-summary';
import { useSession } from 'next-auth/react';
import useSWR, { mutate } from 'swr';
import { Button } from '../ui/button';
import { useToast } from '@/hooks/use-toast';
import { showBadgeToasts } from '@/lib/badge-service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { cn } from '@/lib/utils';
import { formatPercent, formatSignedUSD, formatUSD } from '@/lib/format';


export function SummaryCards() {
  const { data: session } = useSession();
  const { cash, holdingsValue, invested, totalValue, profit, profitPercent, isLoading } = usePortfolioSummary();
  const { toast } = useToast();
  const [isClaimingBonus, setIsClaimingBonus] = useState(false);
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);
  const [fundAmount, setFundAmount] = useState('');
  const [isAddingFunds, setIsAddingFunds] = useState(false);

  const { data: bonusData } = useSWR(
    session?.user?.id ? `/api/users/${session.user.id}/claim-daily-bonus` : null,
    { refreshInterval: 60000 } // Check every minute
  );

  const handleClaimBonus = async () => {
    if (!session?.user?.id || !session?.user?.email) return;

    setIsClaimingBonus(true);
    try {
      const response = await fetch(`/api/users/${session.user.id}/claim-daily-bonus`, {
        method: 'POST',
      });

      const data = await response.json();

      if (data.success) {
        toast({
          title: 'Daily bonus claimed',
          description: data.loginStreak > 1 ? `${data.message} ${data.loginStreak}-day streak!` : data.message,
          duration: 7000,
        });
        if (data.newBadges?.length) showBadgeToasts(data.newBadges, toast);
        
        // Update local SWR cache immediately to hide the button
        mutate(
          session?.user?.id ? `/api/users/${session.user.id}/claim-daily-bonus` : null,
          {
            canClaim: false,
            bonusAmount: 1000,
            nextBonusAvailable: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
          false
        );
        
        // Refresh everything that shows the balance (cards, history, value chart).
        const prefix = `/api/users/${session.user.id}`;
        mutate((key) => typeof key === 'string' && key.startsWith(prefix) && !key.endsWith('/claim-daily-bonus'));
      } else {
        toast({
          variant: 'destructive',
          title: 'Already Claimed',
          description: data.message,
        });
      }
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to claim daily bonus',
      });
    } finally {
      setIsClaimingBonus(false);
    }
  };

  const handleAddFunds = async () => {
    if (!session?.user?.id) return;

    const amount = parseFloat(fundAmount);
    if (isNaN(amount) || amount <= 0) {
      toast({
        variant: 'destructive',
        title: 'Invalid Amount',
        description: 'Please enter a valid amount greater than $0.',
      });
      return;
    }

    if (amount > 100000) {
      toast({
        variant: 'destructive',
        title: 'Amount Too Large',
        description: 'Maximum deposit is $100,000 per transaction.',
      });
      return;
    }

    setIsAddingFunds(true);
    try {
      const response = await fetch(`/api/users/${session.user.id}/add-funds`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to add funds');
      }

      const data = await response.json();
      
      // Show the new balance immediately, then refetch.
      mutate(
        `/api/users/${session.user.id}`,
        (cur: Record<string, unknown> | undefined) => (cur
          ? { ...cur, cashBalance: data.newBalance, netContributions: Number(cur.netContributions ?? 10000) + data.amountAdded }
          : cur),
        { revalidate: false }
      );
      const prefix = `/api/users/${session.user.id}`;
      mutate((key) => typeof key === 'string' && key.startsWith(prefix));

      toast({
        title: 'Funds Added Successfully',
        description: `${formatUSD(data.amountAdded)} added. New balance: ${formatUSD(data.newBalance)}`,
      });

      setFundAmount('');
      setIsAddFundsOpen(false);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Failed to Add funds',
        description: error instanceof Error ? error.message : 'An error occurred',
      });
    } finally {
      setIsAddingFunds(false);
    }
  };

  return (
    <div className="space-y-4">
      {bonusData?.canClaim && (
        <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gain/10 text-gain">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold">Your daily bonus is ready</p>
              <p className="text-sm text-muted-foreground">Claim it 5 days in a row to earn the Streak badge.</p>
            </div>
          </div>
          <Button onClick={handleClaimBonus} disabled={isClaimingBonus}>
            {isClaimingBonus ? 'Claiming...' : 'Claim $1,000'}
          </Button>
        </Card>
      )}

      <Card className="grid divide-y md:grid-cols-3 md:divide-x md:divide-y-0">
        <Stat tourId="portfolio-value" label="Portfolio value" value={totalValue} isLoading={isLoading} emphasis>
          <span className={cn('text-sm font-medium tabular-nums', profit >= 0 ? 'text-gain' : 'text-loss')}>
            {formatSignedUSD(profit)} ({formatPercent(profitPercent)})
          </span>
          <span className="text-sm text-muted-foreground">total profit</span>
        </Stat>
        <Stat tourId="cash" label="Cash" value={cash} isLoading={isLoading}>
          <Dialog open={isAddFundsOpen} onOpenChange={setIsAddFundsOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" >
                <Plus />
                Add funds
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add practice cash</DialogTitle>
                <DialogDescription>
                  Add simulated cash to your trading account. Current balance: {formatUSD(cash)}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="amount">Amount ($)</Label>
                  <Input
                    id="amount"
                    type="number"
                    placeholder="Enter amount"
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value)}
                    disabled={isAddingFunds}
                    min="1"
                    max="100000"
                    step="100"
                  />
                  <p className="text-xs text-muted-foreground">
                    Maximum $100,000 per transaction
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFundAmount('1000')}
                    disabled={isAddingFunds}
                  >
                    $1,000
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFundAmount('5000')}
                    disabled={isAddingFunds}
                  >
                    $5,000
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFundAmount('10000')}
                    disabled={isAddingFunds}
                  >
                    $10,000
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFundAmount('50000')}
                    disabled={isAddingFunds}
                  >
                    $50,000
                  </Button>
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setIsAddFundsOpen(false)}
                  disabled={isAddingFunds}
                >
                  Cancel
                </Button>
                <Button onClick={handleAddFunds} disabled={isAddingFunds}>
                  {isAddingFunds ? 'Adding...' : 'Add funds'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </Stat>
        <Stat label="Holdings" value={holdingsValue} isLoading={isLoading}>
          <span className="text-sm text-muted-foreground tabular-nums">{formatUSD(invested)} invested</span>
        </Stat>
      </Card>

      {bonusData && !bonusData.canClaim && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Gift className="h-4 w-4" aria-hidden="true" />
          Daily bonus claimed. The next $1,000 unlocks at midnight UTC.
        </p>
      )}
    </div>
  );
}

function Stat({ tourId, label, value, isLoading, emphasis, children }: {
  tourId?: string;
  label: string;
  value: number;
  isLoading: boolean;
  emphasis?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="p-6" data-tour={tourId}>
      <p className="text-sm text-muted-foreground">{label}</p>
      {isLoading ? (
        <Skeleton className="mt-2 h-16 w-40" />
      ) : (
        <>
          <p className={cn('mt-1 tabular-nums', emphasis ? 'font-wide text-2xl xl:text-3xl' : 'text-2xl font-semibold xl:leading-10')}>
            {formatUSD(value)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">{children}</div>
        </>
      )}
    </div>
  );
}
