import { NextRequest } from 'next/server';
import { requireAdmin, errorResponse } from '@/lib/api-auth';
import { listAdminUsers, toCsv } from '@/lib/admin-users';

const money = (n: number) => n.toFixed(2);
const iso = (d?: Date) => (d ? new Date(d).toISOString() : '');

// GET /api/admin/users/export?q=search - players as a CSV download (admins excluded)
export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const q = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 100);
    const users = (await listAdminUsers(q, 100_000)).filter((u) => u.role !== 'admin');

    const csv = toCsv([
      ['Name', 'Email', 'Portfolio value (USD)', 'Cash (USD)', 'Holdings value (USD)', 'Profit (USD)', 'Positions', 'Trades', 'Badges', 'Login streak', 'Joined (UTC)', 'Last active (UTC)'],
      ...users.map((u) => [
        u.fullName, u.email, money(u.totalValue), money(u.cashBalance), money(u.holdingsValue), money(u.profit),
        u.holdingsCount, u.trades, u.badges, u.loginStreak, iso(u.createdAt), iso(u.lastActive),
      ]),
    ]);

    const stamp = new Date().toISOString().slice(0, 10);
    return new Response('﻿' + csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="bullrun-players-${stamp}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return errorResponse(error, 'Failed to export players');
  }
}
