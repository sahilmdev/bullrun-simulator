import { NextRequest, NextResponse } from 'next/server';
import { requireOwner, errorResponse } from '@/lib/api-auth';
import { checkAndAwardBadges } from '@/lib/badges-server';

// POST /api/users/[id]/check-badges - evaluate and award any newly earned badges
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireOwner(id);
    const awarded = await checkAndAwardBadges(user._id.toString());
    return NextResponse.json({ awarded });
  } catch (error) {
    return errorResponse(error, 'Error checking badges');
  }
}
