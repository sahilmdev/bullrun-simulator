import { NextRequest, NextResponse } from 'next/server';
import { UserModel } from '@/lib/models/schemas';
import { requireOwner, errorResponse, ApiError } from '@/lib/api-auth';
import { STOCK_SYMBOLS, CRYPTO_SYMBOLS } from '@/lib/symbols';

const ALLOWED_THEMES = new Set(['light', 'dark', 'system']);
const ALLOWED_SYMBOLS = new Set<string>([...STOCK_SYMBOLS, ...CRYPTO_SYMBOLS]);
const MAX_AVATAR_BYTES = 300 * 1024; // base64 data URL stored in the user doc

function serialize(user: any) {
  return {
    id: user._id.toString(),
    email: user.email,
    fullName: user.fullName,
    avatar: user.avatar,
    cashBalance: user.cashBalance,
    cashEarned: user.cashEarned || 0,
    netContributions: user.netContributions ?? 10000,
    portfolioValue: user.portfolioValue,
    maxPortfolioValue: user.maxPortfolioValue || 0,
    totalReturn: user.totalReturn,
    totalReturnPercent: user.totalReturnPercent,
    badgeIds: user.badgeIds || [],
    watchlist: user.watchlist || [],
    themePreference: user.themePreference || 'system',
    // Newest 100 entries only; the full log can grow without bound.
    balanceHistory: (user.balanceHistory || []).slice(-100),
  };
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireOwner(id);
    return NextResponse.json(serialize(user.toObject()));
  } catch (error) {
    return errorResponse(error, 'Error fetching user');
  }
}

/** Only profile fields are editable here. Balances, badges, etc. are server-managed. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireOwner(id);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') throw new ApiError(400, 'Invalid body');

    const update: Record<string, unknown> = {};
    if ('fullName' in body) {
      const name = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      if (!name || name.length > 80) throw new ApiError(400, 'Name must be 1-80 characters');
      update.fullName = name;
    }
    if ('avatar' in body) {
      const a = body.avatar;
      if (a !== null && (typeof a !== 'string' || !/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(a) || a.length > MAX_AVATAR_BYTES)) {
        throw new ApiError(400, 'Avatar must be a PNG/JPEG/WebP/GIF image under 300 KB');
      }
      update.avatar = a ?? undefined;
    }
    if ('themePreference' in body) {
      if (!ALLOWED_THEMES.has(body.themePreference)) throw new ApiError(400, 'Invalid theme');
      update.themePreference = body.themePreference;
    }
    if ('watchlist' in body) {
      const w = body.watchlist;
      if (!Array.isArray(w) || w.length > 50 || !w.every((s) => typeof s === 'string' && ALLOWED_SYMBOLS.has(s))) {
        throw new ApiError(400, 'Invalid watchlist');
      }
      update.watchlist = [...new Set(w)];
    }
    if (Object.keys(update).length === 0) throw new ApiError(400, 'No editable fields provided');

    const updated = await UserModel.findByIdAndUpdate(user._id, { $set: update }, { new: true }).lean();
    return NextResponse.json(serialize(updated));
  } catch (error) {
    return errorResponse(error, 'Error updating user');
  }
}
