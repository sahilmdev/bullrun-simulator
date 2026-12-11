import { NextRequest, NextResponse } from 'next/server';
import { refreshPriceCache } from '@/lib/market-fetchers';
import { isCronAuthorized } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const quotes = await refreshPriceCache();
    return NextResponse.json({ success: true, timestamp: Date.now(), count: Object.keys(quotes).length });
  } catch (error) {
    console.error('Cache warmer failed:', error);
    return NextResponse.json({ error: 'Cache warm failed' }, { status: 500 });
  }
}
