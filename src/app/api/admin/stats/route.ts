import { NextResponse } from 'next/server';
import { requireAdmin, errorResponse } from '@/lib/api-auth';
import { TradeModel, UserModel } from '@/lib/models/schemas';

// GET /api/admin/stats - platform totals for the admin dashboard
export async function GET() {
  try {
    await requireAdmin();
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [users, newUsers7d, activeUsers24h, tradeAgg, trades24h, cashAgg] = await Promise.all([
      UserModel.countDocuments({ role: { $ne: 'admin' } }),
      UserModel.countDocuments({ role: { $ne: 'admin' }, createdAt: { $gte: weekAgo } }),
      UserModel.countDocuments({ role: { $ne: 'admin' }, updatedAt: { $gte: dayAgo } }),
      TradeModel.aggregate([{ $group: { _id: null, count: { $sum: 1 }, volume: { $sum: '$totalAmount' } } }]),
      TradeModel.countDocuments({ timestamp: { $gte: dayAgo } }),
      UserModel.aggregate([
        { $match: { role: { $ne: 'admin' } } },
        { $group: { _id: null, cash: { $sum: '$cashBalance' } } },
      ]),
    ]);

    return NextResponse.json({
      users,
      newUsers7d,
      activeUsers24h,
      trades: tradeAgg[0]?.count ?? 0,
      tradeVolume: tradeAgg[0]?.volume ?? 0,
      trades24h,
      totalCash: cashAgg[0]?.cash ?? 0,
    });
  } catch (error) {
    return errorResponse(error, 'Failed to load admin stats');
  }
}
