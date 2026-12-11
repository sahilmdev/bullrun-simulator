import { NextRequest, NextResponse } from 'next/server';
import { requireOwner, errorResponse, ApiError } from '@/lib/api-auth';
import { adjustBalance } from '@/lib/ledger';

// POST /api/users/[id]/add-funds - Add virtual funds to the user's cash balance
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireOwner(id);
    const body = await request.json().catch(() => null);
    const amount = body?.amount;

    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      throw new ApiError(400, 'Invalid amount. Must be a positive number.');
    }
    if (amount > 100000) {
      throw new ApiError(400, 'Maximum deposit is $100,000 per transaction.');
    }
    const rounded = Math.round(amount * 100) / 100;

    const updated = await adjustBalance({
      userId: user._id,
      amount: rounded,
      type: 'manual-add',
      description: 'Added funds to account',
    });
    if (!updated) throw new ApiError(404, 'User not found');

    return NextResponse.json({
      success: true,
      previousBalance: updated.cashBalance - rounded,
      amountAdded: rounded,
      newBalance: updated.cashBalance,
    });
  } catch (error) {
    return errorResponse(error, 'Error adding funds');
  }
}
