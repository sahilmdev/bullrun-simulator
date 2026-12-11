import { NextRequest, NextResponse } from 'next/server';
import { PortfolioModel } from '@/lib/models/schemas';
import { requireOwner, errorResponse } from '@/lib/api-auth';

// Holdings change only through /execute-trade; there is intentionally no PATCH here.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireOwner(id);
    const mode = request.nextUrl.searchParams.get('mode') === 'real' ? 'real' : 'simulated';

    const portfolio = await PortfolioModel.findOne({ userId: user._id.toString(), mode }).lean();
    if (!portfolio) {
      return NextResponse.json({ userId: user._id.toString(), mode, holdings: [] });
    }
    return NextResponse.json({
      id: portfolio._id.toString(),
      userId: portfolio.userId,
      mode: portfolio.mode,
      holdings: portfolio.holdings,
    });
  } catch (error) {
    return errorResponse(error, 'Error fetching portfolio');
  }
}
