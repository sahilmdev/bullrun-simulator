import { PortfolioModel, TradeModel, UserModel } from '@/lib/models/schemas';
import { currentPrices, valuePortfolio } from '@/lib/snapshots';

export interface AdminUserRow {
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
  createdAt?: Date;
  lastActive?: Date;
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Players (optionally filtered by name/email) with live portfolio value, profit and trade count. */
export async function listAdminUsers(q = '', limit = 500): Promise<AdminUserRow[]> {
  const filter: Record<string, unknown> = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ email: rx }, { fullName: rx }];
  }

  const users = await UserModel.find(filter, {
    email: 1, fullName: 1, role: 1, cashBalance: 1, badgeIds: 1, loginStreak: 1,
    netContributions: 1, createdAt: 1, updatedAt: 1,
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  const ids = users.map((u) => String(u._id));
  const [portfolios, tradeCounts, prices] = await Promise.all([
    PortfolioModel.find({ userId: { $in: ids }, mode: 'simulated' }, { userId: 1, holdings: 1 }).lean(),
    TradeModel.aggregate([{ $match: { userId: { $in: ids } } }, { $group: { _id: '$userId', n: { $sum: 1 } } }]),
    currentPrices().catch(() => ({} as Record<string, number>)),
  ]);
  const holdingsBy = new Map(portfolios.map((p) => [String(p.userId), p.holdings ?? []]));
  const tradesBy = new Map(tradeCounts.map((t) => [String(t._id), t.n as number]));

  return users.map((u) => {
    const id = String(u._id);
    const holdings = holdingsBy.get(id) ?? [];
    const v = valuePortfolio(u.cashBalance ?? 0, holdings, prices);
    return {
      id,
      email: u.email,
      fullName: u.fullName,
      role: u.role === 'admin' ? 'admin' : 'user',
      cashBalance: u.cashBalance ?? 0,
      holdingsValue: v.holdingsValue,
      totalValue: v.totalValue,
      profit: v.totalValue - (u.netContributions ?? 10000),
      holdingsCount: holdings.length,
      trades: tradesBy.get(id) ?? 0,
      badges: u.badgeIds?.length ?? 0,
      loginStreak: u.loginStreak ?? 0,
      createdAt: u.createdAt,
      lastActive: u.updatedAt,
    };
  });
}

/** RFC 4180 CSV; also neutralises spreadsheet formula injection (=, +, -, @). */
export function toCsv(rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    let s = String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
