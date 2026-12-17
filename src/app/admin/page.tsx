'use client';

import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { signOut, useSession } from 'next-auth/react';
import {
  Activity,
  ArrowLeftRight,
  DollarSign,
  Download,
  LogOut,
  MoreHorizontal,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { BullRunLogo } from '@/components/icons';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { useToast } from '@/hooks/use-toast';

interface AdminStats {
  users: number;
  newUsers7d: number;
  activeUsers24h: number;
  trades: number;
  tradeVolume: number;
  trades24h: number;
  totalCash: number;
}

interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  role: 'user' | 'admin';
  cashBalance: number;
  holdingsValue: number;
  totalValue: number;
  profit: number;
  holdingsCount: number;
  trades: number;
  badges: number;
  loginStreak: number;
  createdAt: string;
  lastActive: string;
}

interface AdminUserDetail {
  user: AdminUserRow & { badgeIds: string[] };
  holdings: { assetSymbol: string; quantity: number; avgBuyPrice: number; currentPrice: number; value: number; pnl: number }[];
  trades: { id: string; assetSymbol: string; orderType: 'buy' | 'sell'; quantity: number; price: number; totalAmount: number; timestamp: string }[];
  ledger: { type: string; amount: number; description: string; balanceAfter: number; createdAt: string }[];
}

const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const compactMoney = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
const date = (s?: string) => (s ? new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const dateTime = (s?: string) =>
  s ? new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function StatCard({ title, value, sub, icon: Icon }: { title: string; value: string; sub?: string; icon: typeof Users }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export default function AdminPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);

  const { data: stats, mutate: refreshStats } = useSWR<AdminStats>('/api/admin/stats', { refreshInterval: 60_000 });
  const usersKey = `/api/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`;
  const { data: usersData, error: usersError, isLoading, mutate: refreshUsers } = useSWR<{ users: AdminUserRow[] }>(usersKey, {
    keepPreviousData: true,
  });
  const users = useMemo(() => (usersData?.users ?? []).filter((u) => u.role !== 'admin'), [usersData]);

  const [viewId, setViewId] = useState<string | null>(null);
  const { data: detail, mutate: refreshDetail } = useSWR<AdminUserDetail>(viewId ? `/api/admin/users/${viewId}` : null);

  const [adjustTarget, setAdjustTarget] = useState<AdminUserRow | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'reset' | 'delete'; user: AdminUserRow } | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshAll = () => {
    refreshStats();
    refreshUsers();
    if (viewId) refreshDetail();
  };

  async function call(url: string, init: RequestInit, success: string) {
    setBusy(true);
    try {
      const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Request failed');
      toast({ title: success });
      refreshAll();
      return true;
    } catch (e) {
      toast({ variant: 'destructive', title: 'Action failed', description: e instanceof Error ? e.message : String(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submitAdjust() {
    if (!adjustTarget) return;
    const amount = Number(adjustAmount);
    if (!Number.isFinite(amount) || amount === 0) {
      toast({ variant: 'destructive', title: 'Enter a non-zero amount' });
      return;
    }
    const ok = await call(
      `/api/admin/users/${adjustTarget.id}`,
      { method: 'PATCH', body: JSON.stringify({ action: 'adjust', amount, note: adjustNote }) },
      `${amount > 0 ? 'Added' : 'Removed'} ${money(Math.abs(amount))} ${amount > 0 ? 'to' : 'from'} ${adjustTarget.email}`
    );
    if (ok) {
      setAdjustTarget(null);
      setAdjustAmount('');
      setAdjustNote('');
    }
  }

  async function submitConfirm() {
    if (!confirm) return;
    const { kind, user } = confirm;
    const ok =
      kind === 'reset'
        ? await call(`/api/admin/users/${user.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'reset' }) }, `Reset ${user.email}`)
        : await call(`/api/admin/users/${user.id}`, { method: 'DELETE' }, `Deleted ${user.email}`);
    if (ok) {
      setConfirm(null);
      if (kind === 'delete' && viewId === user.id) setViewId(null);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b bg-card">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"><BullRunLogo className="h-5 w-5" /></span>
            <span className="text-lg font-semibold">BullRun</span>
            <Badge variant="secondary">Admin</Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-muted-foreground sm:inline">{session?.user?.email}</span>
            <ThemeToggle />
            <Button variant="outline" size="sm" onClick={() => signOut({ callbackUrl: '/login' })}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl">Admin dashboard</h1>
            <p className="text-sm text-muted-foreground">Manage players, balances and activity.</p>
          </div>
          <Button variant="outline" size="sm" onClick={refreshAll}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats ? (
            <>
              <StatCard title="Players" value={stats.users.toLocaleString()} sub={`${stats.newUsers7d} new this week`} icon={Users} />
              <StatCard title="Active (24h)" value={stats.activeUsers24h.toLocaleString()} sub="Players with activity today" icon={Activity} />
              <StatCard
                title="Trades"
                value={stats.trades.toLocaleString()}
                sub={`${stats.trades24h} in the last 24h · ${compactMoney(stats.tradeVolume)} volume`}
                icon={ArrowLeftRight}
              />
              <StatCard title="Cash held by players" value={compactMoney(stats.totalCash)} sub="Across all accounts" icon={Wallet} />
            </>
          ) : (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[108px] rounded-lg" />)
          )}
        </div>

        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Players</CardTitle>
              <CardDescription>{usersData ? `${users.length} shown` : 'Loading…'}</CardDescription>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-72">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search name or email"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button variant="outline" asChild disabled={users.length === 0}>
                <a href={`/api/admin/users/export${q ? `?q=${encodeURIComponent(q)}` : ''}`} download>
                  <Download className="h-4 w-4" /> Export CSV
                </a>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0 sm:p-6 sm:pt-0">
            {usersError ? (
              <p className="p-6 text-sm text-destructive">Couldn&apos;t load players: {usersError.message}</p>
            ) : isLoading && !usersData ? (
              <div className="space-y-2 p-6">
                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10" />)}
              </div>
            ) : users.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-10 text-center text-muted-foreground">
                <UserPlus className="h-8 w-8" />
                <p className="text-sm">{q ? 'No players match that search.' : 'No players yet. New signups will appear here.'}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Player</TableHead>
                      <TableHead className="text-right">Portfolio</TableHead>
                      <TableHead className="text-right">Cash</TableHead>
                      <TableHead className="text-right">Trades</TableHead>
                      <TableHead className="text-right">Badges</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead>Last active</TableHead>
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((u) => {
                      const pnl = u.profit;
                      return (
                        <TableRow key={u.id} className="cursor-pointer" onClick={() => setViewId(u.id)}>
                          <TableCell>
                            <div className="font-medium">{u.fullName}</div>
                            <div className="text-xs text-muted-foreground">{u.email}</div>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            <div>{money(u.totalValue)}</div>
                            <div className={`text-xs ${pnl >= 0 ? 'text-gain' : 'text-loss'}`}>
                              {pnl >= 0 ? '+' : ''}
                              {money(pnl)}
                            </div>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{money(u.cashBalance)}</TableCell>
                          <TableCell className="text-right">{u.trades}</TableCell>
                          <TableCell className="text-right">{u.badges}</TableCell>
                          <TableCell className="whitespace-nowrap text-sm">{date(u.createdAt)}</TableCell>
                          <TableCell className="whitespace-nowrap text-sm">{dateTime(u.lastActive)}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label={`Actions for ${u.email}`}>
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setViewId(u.id)}>View details</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setAdjustTarget(u)}>
                                  <DollarSign className="mr-2 h-4 w-4" /> Adjust cash
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => setConfirm({ kind: 'reset', user: u })}>
                                  <RefreshCw className="mr-2 h-4 w-4" /> Reset account
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => setConfirm({ kind: 'delete', user: u })}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" /> Delete player
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Player detail */}
      <Sheet open={!!viewId} onOpenChange={(o) => !o && setViewId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {!detail ? (
            <div className="space-y-3 pt-8">
              <SheetTitle className="sr-only">Loading player</SheetTitle>
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-24" />
              <Skeleton className="h-40" />
            </div>
          ) : (
            <>
              <SheetHeader>
                <SheetTitle>{detail.user.fullName}</SheetTitle>
                <SheetDescription>
                  {detail.user.email} · joined {date(detail.user.createdAt)}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-6 grid grid-cols-3 gap-3">
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">Portfolio</div>
                  <div className="tabular-nums font-semibold">{money(detail.user.totalValue)}</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">Cash</div>
                  <div className="tabular-nums font-semibold">{money(detail.user.cashBalance)}</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">Streak</div>
                  <div className="tabular-nums font-semibold">{detail.user.loginStreak} {detail.user.loginStreak === 1 ? 'day' : 'days'}</div>
                </div>
              </div>

              <section className="mt-6">
                <h3 className="mb-2 text-sm font-semibold">Holdings</h3>
                {detail.holdings.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No open positions.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Asset</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Value</TableHead>
                        <TableHead className="text-right">P&amp;L</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.holdings.map((h) => (
                        <TableRow key={h.assetSymbol}>
                          <TableCell className="font-medium">{h.assetSymbol}</TableCell>
                          <TableCell className="text-right tabular-nums">{h.quantity.toLocaleString(undefined, { maximumFractionDigits: 6 })}</TableCell>
                          <TableCell className="text-right tabular-nums">{money(h.value)}</TableCell>
                          <TableCell className={`text-right tabular-nums ${h.pnl >= 0 ? 'text-gain' : 'text-loss'}`}>
                            {h.pnl >= 0 ? '+' : ''}
                            {money(h.pnl)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </section>

              <section className="mt-6">
                <h3 className="mb-2 text-sm font-semibold">Recent trades</h3>
                {detail.trades.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No trades yet.</p>
                ) : (
                  <ul className="divide-y rounded-lg border text-sm">
                    {detail.trades.map((t) => (
                      <li key={t.id} className="flex items-center justify-between p-2.5">
                        <span>
                          <Badge variant={t.orderType === 'buy' ? 'default' : 'secondary'} className="mr-2 uppercase">
                            {t.orderType}
                          </Badge>
                          {t.quantity.toLocaleString(undefined, { maximumFractionDigits: 6 })} {t.assetSymbol} @ {money(t.price)}
                        </span>
                        <span className="text-xs text-muted-foreground">{dateTime(t.timestamp)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="mt-6">
                <h3 className="mb-2 text-sm font-semibold">Balance history</h3>
                <ul className="divide-y rounded-lg border text-sm">
                  {detail.ledger.map((l, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 p-2.5">
                      <div className="min-w-0">
                        <div className="truncate">{l.description}</div>
                        <div className="text-xs text-muted-foreground">{dateTime(l.createdAt)}</div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className={l.amount > 0 ? 'text-gain' : undefined}>
                          {l.amount >= 0 ? '+' : ''}
                          {money(l.amount)}
                        </div>
                        <div className="text-xs text-muted-foreground">{money(l.balanceAfter)}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              <div className="mt-6 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setAdjustTarget(detail.user)}>
                  <DollarSign className="h-4 w-4" /> Adjust cash
                </Button>
                <Button size="sm" variant="outline" onClick={() => setConfirm({ kind: 'reset', user: detail.user })}>
                  <RefreshCw className="h-4 w-4" /> Reset
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setConfirm({ kind: 'delete', user: detail.user })}>
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Adjust cash */}
      <Dialog open={!!adjustTarget} onOpenChange={(o) => !o && setAdjustTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust cash</DialogTitle>
            <DialogDescription>
              {adjustTarget?.email} currently has {money(adjustTarget?.cashBalance ?? 0)}. Use a negative amount to remove cash.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="adjust-amount">Amount (USD)</Label>
              <Input
                id="adjust-amount"
                type="number"
                step="0.01"
                placeholder="e.g. 5000 or -2500"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="adjust-note">Note (shown in the player&apos;s balance history)</Label>
              <Input id="adjust-note" maxLength={120} placeholder="Optional" value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjustTarget(null)}>
              Cancel
            </Button>
            <Button onClick={submitAdjust} disabled={busy}>
              {busy ? 'Saving…' : 'Apply'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset / delete confirmation */}
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.kind === 'delete' ? 'Delete this player?' : 'Reset this account?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === 'delete'
                ? `${confirm?.user.email} and all their portfolio, trades and history will be permanently deleted. This can't be undone.`
                : `${confirm?.user.email} goes back to $10,000 cash with no holdings, trades, badges or history. This can't be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className={confirm?.kind === 'delete' ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : ''}
              onClick={(e) => {
                e.preventDefault();
                submitConfirm();
              }}
            >
              {busy ? 'Working…' : confirm?.kind === 'delete' ? 'Delete player' : 'Reset account'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
