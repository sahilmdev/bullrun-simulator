import { NextRequest, NextResponse, after } from 'next/server';
import mongoose from 'mongoose';
import { UserModel, PortfolioModel, TradeModel, AssetModel } from '@/lib/models/schemas';
import { requireOwner, errorResponse, ApiError } from '@/lib/api-auth';
import { getServerPrice, getCachedQuotes } from '@/lib/market-fetchers';
import { checkAndAwardBadges } from '@/lib/badges-server';
import { recordSnapshot } from '@/lib/snapshots';
import { formatPrice, formatQuantity, formatUSD } from '@/lib/format';

const MAX_QTY = 1e9;
const EPS = 1e-9;

// POST /api/users/[id]/execute-trade - Execute a buy or sell at the server's live price
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const owner = await requireOwner(id);
    const userId = owner._id.toString();

    const body = await request.json().catch(() => null);
    const assetSymbol = typeof body?.assetSymbol === 'string' ? body.assetSymbol.toUpperCase() : '';
    const orderType = body?.orderType;
    let quantity = typeof body?.quantity === 'number' ? body.quantity : NaN;

    if (!assetSymbol || (orderType !== 'buy' && orderType !== 'sell')) {
      throw new ApiError(400, 'Missing or invalid fields');
    }
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_QTY) {
      throw new ApiError(400, 'Quantity must be a positive number');
    }

    const asset = await AssetModel.findOne({ symbol: assetSymbol }, { symbol: 1, type: 1 }).lean();
    if (!asset) throw new ApiError(404, 'Unknown asset');

    // Never trust a client-supplied price.
    const price = await getServerPrice(assetSymbol);
    if (!price) throw new ApiError(503, 'Live price unavailable right now. Please try again shortly.');
    const totalAmount = quantity * price;

    let after_: { cashBalance: number; holdingQuantity: number } = { cashBalance: 0, holdingQuantity: 0 };
    const mongoSession = await mongoose.startSession();
    try {
      await mongoSession.withTransaction(async () => {
        const user = await UserModel.findById(userId, { cashBalance: 1, cashEarned: 1, maxPortfolioValue: 1, netContributions: 1, lowestProfitPercent: 1 }).session(mongoSession);
        if (!user) throw new ApiError(404, 'User not found');
        let cash = typeof user.cashBalance === 'number' ? user.cashBalance : 0;

        let portfolio = await PortfolioModel.findOne({ userId, mode: 'simulated' }).session(mongoSession);
        if (!portfolio) portfolio = new PortfolioModel({ userId, mode: 'simulated', holdings: [] });

        const holdings = (portfolio.holdings || []).map((h) => ({
          assetSymbol: h.assetSymbol,
          quantity: h.quantity,
          avgBuyPrice: h.avgBuyPrice,
        }));
        const idx = holdings.findIndex((h) => h.assetSymbol === assetSymbol);
        let realizedProfit = 0;

        if (orderType === 'buy') {
          if (cash + EPS < totalAmount) {
            throw new ApiError(400, `Insufficient funds. You have ${formatUSD(cash)} but need ${formatUSD(totalAmount)}.`);
          }
          cash = Math.max(0, cash - totalAmount);
          if (idx >= 0) {
            const h = holdings[idx];
            const q = h.quantity + quantity;
            holdings[idx] = { ...h, quantity: q, avgBuyPrice: (h.avgBuyPrice * h.quantity + totalAmount) / q };
          } else {
            holdings.push({ assetSymbol, quantity, avgBuyPrice: price });
          }
        } else {
          if (idx === -1) throw new ApiError(400, 'You do not own this asset to sell.');
          const h = holdings[idx];
          if (h.quantity + EPS < quantity) throw new ApiError(400, 'You cannot sell more than you own.');
          // Within rounding tolerance: sell exactly what is held, never more.
          if (quantity > h.quantity) quantity = h.quantity;
          realizedProfit = (price - h.avgBuyPrice) * quantity;
          cash += totalAmount;
          const remaining = h.quantity - quantity;
          if (remaining <= EPS) holdings.splice(idx, 1);
          else holdings[idx] = { ...h, quantity: remaining };
        }

        // Value holdings at live prices where available (falls back to cost basis).
        let quotes: Record<string, { price: number }> = {};
        try { quotes = (await getCachedQuotes()) || {}; } catch {}
        quotes[assetSymbol] = { price };
        let holdingsValue = 0;
        let costBasis = 0;
        for (const h of holdings) {
          holdingsValue += h.quantity * (quotes[h.assetSymbol]?.price ?? h.avgBuyPrice);
          costBasis += h.quantity * h.avgBuyPrice;
        }
        const portfolioValue = cash + holdingsValue;
        // Real profit: everything the account is worth minus all money put in.
        const contributed = user.netContributions ?? 10000;
        const totalReturn = portfolioValue - contributed;
        const totalReturnPercent = contributed > 0 ? (totalReturn / contributed) * 100 : 0;

        await UserModel.updateOne(
          { _id: userId },
          {
            $set: {
              cashBalance: cash,
              portfolioValue,
              totalReturn,
              totalReturnPercent,
              maxPortfolioValue: Math.max(user.maxPortfolioValue || 0, portfolioValue),
              lowestProfitPercent: Math.min(user.lowestProfitPercent ?? 0, totalReturnPercent),
            },
            ...(realizedProfit > 0 ? { $inc: { cashEarned: realizedProfit } } : {}),
            $push: {
              balanceHistory: {
                $each: [{
                  type: 'trade',
                  amount: orderType === 'buy' ? -totalAmount : totalAmount,
                  description: `${orderType === 'buy' ? 'Bought' : 'Sold'} ${formatQuantity(quantity)} ${assetSymbol} @ ${formatPrice(price)}`,
                  reference: assetSymbol,
                  balanceAfter: cash,
                  createdAt: new Date(),
                }],
                $slice: -500,
              },
            },
          },
          { session: mongoSession }
        );

        portfolio.holdings = holdings;
        await portfolio.save({ session: mongoSession });
        after_ = { cashBalance: cash, holdingQuantity: holdings.find((h) => h.assetSymbol === assetSymbol)?.quantity ?? 0 };

        await TradeModel.create(
          [{ userId, mode: 'simulated', assetSymbol, assetType: asset.type, quantity, orderType, price, totalAmount, timestamp: new Date() }],
          { session: mongoSession }
        );
      });
    } finally {
      await mongoSession.endSession();
    }

    let newBadges: Awaited<ReturnType<typeof checkAndAwardBadges>> = [];
    try {
      newBadges = await checkAndAwardBadges(userId);
    } catch (e) {
      console.error('Badge check failed after trade:', e);
    }
    // Add a point to the portfolio-value chart without delaying the response.
    after(() => recordSnapshot(userId).then(() => {}, (e) => console.error('Snapshot after trade failed:', e)));

    return NextResponse.json({
      success: true,
      price,
      totalAmount,
      cashBalance: after_.cashBalance,
      holdingQuantity: after_.holdingQuantity,
      newBadges,
      message: `Successfully ${orderType === 'buy' ? 'bought' : 'sold'} ${formatQuantity(quantity)} ${assetSymbol} at ${formatPrice(price)}`,
    });
  } catch (error) {
    return errorResponse(error, 'Failed to execute trade');
  }
}
