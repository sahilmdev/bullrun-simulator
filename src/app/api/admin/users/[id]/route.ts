import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { requireAdmin, errorResponse, ApiError } from '@/lib/api-auth';
import {
  PortfolioModel,
  PortfolioSnapshotModel,
  TradeModel,
  UserModel,
  WatchlistModel,
} from '@/lib/models/schemas';
import { adjustBalance } from '@/lib/ledger';
import { currentPrices, valuePortfolio } from '@/lib/snapshots';

const STARTING_BALANCE = 10000;
const MAX_ADJUST = 1_000_000;

type Params = { params: Promise<{ id: string }> };

async function loadTarget(id: string) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid user id');
  const user = await UserModel.findById(id, { password: 0, resetOTP: 0, resetPasswordToken: 0 }).lean();
  if (!user) throw new ApiError(404, 'User not found');
  return user;
}

// GET /api/admin/users/[id] - one user's holdings, recent trades and ledger
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
    const { id } = await params;
    const user = await loadTarget(id);

    const [portfolio, trades, prices] = await Promise.all([
      PortfolioModel.findOne({ userId: id, mode: 'simulated' }, { holdings: 1 }).lean(),
      TradeModel.find({ userId: id }).sort({ timestamp: -1 }).limit(50).lean(),
      currentPrices().catch(() => ({} as Record<string, number>)),
    ]);
    const holdings = (portfolio?.holdings ?? []).map((h) => {
      const price = prices[h.assetSymbol] ?? h.avgBuyPrice;
      return { ...h, currentPrice: price, value: h.quantity * price, pnl: (price - h.avgBuyPrice) * h.quantity };
    });
    const v = valuePortfolio(user.cashBalance ?? 0, portfolio?.holdings ?? [], prices);

    return NextResponse.json({
      user: {
        id,
        email: user.email,
        fullName: user.fullName,
        role: user.role ?? 'user',
        cashBalance: user.cashBalance ?? 0,
        totalValue: v.totalValue,
        badgeIds: user.badgeIds ?? [],
        loginStreak: user.loginStreak ?? 0,
        createdAt: user.createdAt,
        lastActive: user.updatedAt,
      },
      holdings,
      trades: trades.map((t) => ({
        id: String(t._id),
        assetSymbol: t.assetSymbol,
        orderType: t.orderType,
        quantity: t.quantity,
        price: t.price,
        totalAmount: t.totalAmount,
        timestamp: t.timestamp,
      })),
      ledger: (user.balanceHistory ?? []).slice(-30).reverse(),
    });
  } catch (error) {
    return errorResponse(error, 'Failed to load user');
  }
}

// PATCH /api/admin/users/[id]
//   { action: 'adjust', amount: number, note?: string }  add or remove cash
//   { action: 'reset' }                                   back to a fresh $10,000 account
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;
    const target = await loadTarget(id);
    if (target.role === 'admin') throw new ApiError(400, 'Admin accounts cannot be modified here');

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') throw new ApiError(400, 'Request body must be JSON');

    if (body.action === 'adjust') {
      const amount = typeof body.amount === 'number' ? Math.round(body.amount * 100) / 100 : NaN;
      if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > MAX_ADJUST) {
        throw new ApiError(400, `Amount must be a non-zero number of at most ${MAX_ADJUST.toLocaleString('en-US')}`);
      }
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : '';
      const updated = await adjustBalance({
        userId: id,
        amount,
        type: 'manual-add',
        description: `Admin adjustment${note ? `: ${note}` : ''}`,
        reference: `admin:${admin.email}`,
        // Never let an adjustment push the balance below zero.
        extraFilter: amount < 0 ? { cashBalance: { $gte: -amount } } : {},
      });
      if (!updated) throw new ApiError(400, 'Balance is too low for that deduction');
      return NextResponse.json({ success: true, cashBalance: updated.cashBalance });
    }

    if (body.action === 'reset') {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const now = new Date();
          await UserModel.updateOne(
            { _id: id },
            {
              $set: {
                cashBalance: STARTING_BALANCE,
                portfolioValue: STARTING_BALANCE,
                maxPortfolioValue: STARTING_BALANCE,
                totalReturn: 0,
                totalReturnPercent: 0,
                cashEarned: 0,
                badgeIds: [],
                loginStreak: 0,
                netContributions: STARTING_BALANCE,
                lowestProfitPercent: 0,
                balanceHistory: [{
                  type: 'initial',
                  amount: STARTING_BALANCE,
                  description: 'Account reset by admin',
                  reference: `admin:${admin.email}`,
                  balanceAfter: STARTING_BALANCE,
                  createdAt: now,
                }],
              },
              $unset: { lastDailyBonusDate: '' },
            },
            { session }
          );
          await PortfolioModel.updateOne({ userId: id, mode: 'simulated' }, { $set: { holdings: [] } }, { session, upsert: true });
          await TradeModel.deleteMany({ userId: id }, { session });
          await PortfolioSnapshotModel.deleteMany({ userId: id }, { session });
          await PortfolioSnapshotModel.create(
            [{ userId: id, timestamp: now, totalValue: STARTING_BALANCE, cashBalance: STARTING_BALANCE, holdingsValue: 0, priceSnapshot: {} }],
            { session }
          );
        });
      } finally {
        await session.endSession();
      }
      return NextResponse.json({ success: true });
    }

    throw new ApiError(400, 'Unknown action');
  } catch (error) {
    return errorResponse(error, 'Failed to update user');
  }
}

// DELETE /api/admin/users/[id] - permanently remove a user and all their data
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
    const { id } = await params;
    const target = await loadTarget(id);
    if (target.role === 'admin') throw new ApiError(400, 'Admin accounts cannot be deleted here');

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await UserModel.deleteOne({ _id: id }, { session });
        await PortfolioModel.deleteMany({ userId: id }, { session });
        await TradeModel.deleteMany({ userId: id }, { session });
        await PortfolioSnapshotModel.deleteMany({ userId: id }, { session });
        await WatchlistModel.deleteMany({ userId: id }, { session });
      });
    } finally {
      await session.endSession();
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, 'Failed to delete user');
  }
}
