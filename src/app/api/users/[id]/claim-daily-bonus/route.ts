import { NextRequest, NextResponse } from 'next/server';
import { requireOwner, errorResponse } from '@/lib/api-auth';
import { adjustBalance } from '@/lib/ledger';
import { checkAndAwardBadges } from '@/lib/badges-server';

const BONUS_AMOUNT = 1000;

// The bonus resets at 00:00 UTC for everyone, so client and server always agree.
function utcDayStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
function nextReset() {
  const t = utcDayStart();
  t.setUTCDate(t.getUTCDate() + 1);
  return t;
}

// POST /api/users/[id]/claim-daily-bonus - Claim daily login bonus (once per UTC day, atomically)
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireOwner(id);
    const now = new Date();
    const yesterdayStart = new Date(utcDayStart(now).getTime() - 24 * 60 * 60 * 1000);

    const updated = await adjustBalance({
      userId: user._id,
      amount: BONUS_AMOUNT,
      type: 'daily-bonus',
      description: 'Daily login bonus',
      reference: 'daily-bonus',
      // Only matches if not yet claimed today; a concurrent second request won't match.
      extraFilter: {
        $or: [{ lastDailyBonusDate: { $exists: false } }, { lastDailyBonusDate: null }, { lastDailyBonusDate: { $lt: utcDayStart(now) } }],
      },
      extraSet: {
        lastDailyBonusDate: now,
        lastLoginDate: now,
        // Claimed yesterday (UTC) -> streak continues; otherwise it restarts at 1.
        // Evaluated against the pre-update document, so it reads the old date.
        loginStreak: {
          $cond: [
            { $gte: [{ $ifNull: ['$lastDailyBonusDate', new Date(0)] }, yesterdayStart] },
            { $add: [{ $ifNull: ['$loginStreak', 0] }, 1] },
            1,
          ],
        },
      },
    });

    if (!updated) {
      return NextResponse.json(
        {
          success: false,
          alreadyClaimed: true,
          message: 'You have already claimed your daily bonus today.',
          nextBonusAvailable: nextReset(),
        },
        { status: 409 }
      );
    }

    let newBadges: Awaited<ReturnType<typeof checkAndAwardBadges>> = [];
    try {
      newBadges = await checkAndAwardBadges(String(user._id));
    } catch (e) {
      console.error('Badge check failed after bonus:', e);
    }

    return NextResponse.json({
      success: true,
      newBadges,
      loginStreak: (updated as { loginStreak?: number }).loginStreak ?? 1,
      bonusAmount: BONUS_AMOUNT,
      previousBalance: updated.cashBalance - BONUS_AMOUNT,
      newBalance: updated.cashBalance,
      nextBonusAvailable: nextReset(),
      message: `You've received your daily bonus of $${BONUS_AMOUNT}!`,
    });
  } catch (error) {
    return errorResponse(error, 'Error claiming daily bonus');
  }
}

// GET /api/users/[id]/claim-daily-bonus - Check if daily bonus is available
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireOwner(id);
    const last = user.lastDailyBonusDate ? new Date(user.lastDailyBonusDate) : null;
    const canClaim = !last || last < utcDayStart();
    return NextResponse.json({
      canClaim,
      bonusAmount: BONUS_AMOUNT,
      lastClaimedDate: last,
      nextBonusAvailable: canClaim ? null : nextReset(),
    });
  } catch (error) {
    return errorResponse(error, 'Error checking daily bonus');
  }
}
