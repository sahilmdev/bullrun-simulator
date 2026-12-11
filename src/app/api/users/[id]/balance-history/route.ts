// GET /api/users/[id]/balance-history - The signed-in user's balance transactions
import { NextRequest, NextResponse } from 'next/server';
import { requireOwner, errorResponse } from '@/lib/api-auth';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireOwner(id);
    const transactions = [...(user.balanceHistory || [])]
      .map((t: any) => (t.toObject ? t.toObject() : t))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return NextResponse.json({
      userId: user._id.toString(),
      currentBalance: user.cashBalance,
      totalEarned: user.cashEarned || 0,
      initialBalance: 10000,
      transactions,
    });
  } catch (error) {
    return errorResponse(error, 'Failed to fetch balance history');
  }
}
