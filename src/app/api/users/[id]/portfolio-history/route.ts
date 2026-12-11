import { NextRequest, NextResponse } from 'next/server';
import { requireOwner, errorResponse } from '@/lib/api-auth';
import { PortfolioModel, PortfolioSnapshotModel } from '@/lib/models/schemas';
import { currentPrices, valuePortfolio } from '@/lib/snapshots';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const range = (req.nextUrl.searchParams.get('range') || '1W').toUpperCase();
  if (!['1D', '1W', '1M', '3M', '6M', '1Y', 'ALL'].includes(range)) {
    return NextResponse.json({ error: 'Invalid range' }, { status: 400 });
  }

  try {
    const { id } = await params;
    const user = await requireOwner(id);
    const userId = user._id.toString();

    let startDate = new Date();
    switch (range) {
      case '1D': startDate.setDate(startDate.getDate() - 1); break;
      case '1W': startDate.setDate(startDate.getDate() - 7); break;
      case '1M': startDate.setMonth(startDate.getMonth() - 1); break;
      case '3M': startDate.setMonth(startDate.getMonth() - 3); break;
      case '6M': startDate.setMonth(startDate.getMonth() - 6); break;
      case '1Y': startDate.setFullYear(startDate.getFullYear() - 1); break;
      case 'ALL': startDate = new Date(0); break;
      default: startDate.setDate(startDate.getDate() - 7);
    }

    const snapshots = await PortfolioSnapshotModel.find({
      userId,
      timestamp: { $gte: startDate }
    })
    .sort({ timestamp: 1 })
    .lean();

    const data = snapshots.map(s => ({
      time: s.timestamp.getTime(),
      value: s.totalValue
    }));

    // Always end on a live point, so the chart shows today's value even before
    // the nightly snapshot job has run.
    try {
      const portfolio = await PortfolioModel.findOne({ userId, mode: 'simulated' }, { holdings: 1 }).lean();
      const live = valuePortfolio(user.cashBalance ?? 0, portfolio?.holdings ?? [], await currentPrices());
      data.push({ time: Date.now(), value: live.totalValue });
    } catch (e) {
      console.error('Live portfolio value failed:', e);
    }

    return NextResponse.json({ data });
  } catch (error) {
    return errorResponse(error, 'Fetch portfolio history failed');
  }
}
