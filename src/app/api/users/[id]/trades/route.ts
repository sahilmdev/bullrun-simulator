import { NextRequest, NextResponse } from 'next/server';
import { TradeModel } from '@/lib/models/schemas';
import { requireOwner, errorResponse } from '@/lib/api-auth';

// Trades are created only by /execute-trade; there is intentionally no POST here.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireOwner(id);
    const trades = await TradeModel.find({ userId: user._id.toString() })
      .sort({ timestamp: -1 })
      .limit(100)
      .lean();

    return NextResponse.json(
      trades.map((trade) => ({
        id: trade._id.toString(),
        userId: trade.userId,
        mode: trade.mode,
        assetSymbol: trade.assetSymbol,
        assetType: trade.assetType,
        quantity: trade.quantity,
        orderType: trade.orderType,
        price: trade.price,
        totalAmount: trade.totalAmount,
        timestamp: trade.timestamp,
      }))
    );
  } catch (error) {
    return errorResponse(error, 'Error fetching trades');
  }
}
