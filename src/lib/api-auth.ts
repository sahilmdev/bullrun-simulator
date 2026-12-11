import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import mongoose from 'mongoose';
import { authOptions } from '@/lib/auth.config';
import connectToDatabase from '@/lib/mongodb';
import { UserModel } from '@/lib/models/schemas';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * Resolves the `[id]` route param (email or ObjectId) and verifies it belongs
 * to the signed-in user. Throws ApiError(401/403/404) otherwise.
 */
export async function requireOwner(id: string) {
  const session = await getServerSession(authOptions);
  const sessionEmail = session?.user?.email?.toLowerCase();
  const sessionId = session?.user?.id;
  if (!sessionEmail) throw new ApiError(401, 'Unauthorized');

  const decoded = decodeURIComponent(id);
  const isEmail = decoded.includes('@');
  if (!isEmail && !mongoose.Types.ObjectId.isValid(decoded)) {
    throw new ApiError(400, 'Invalid user identifier');
  }
  const matches = isEmail ? decoded.toLowerCase() === sessionEmail : decoded === sessionId;
  if (!matches) throw new ApiError(403, 'Forbidden');

  await connectToDatabase();
  const user = sessionId && mongoose.Types.ObjectId.isValid(sessionId)
    ? await UserModel.findById(sessionId)
    : await UserModel.findOne({ email: sessionEmail });
  if (!user || user.email.toLowerCase() !== sessionEmail) throw new ApiError(404, 'User not found');
  return user;
}

export function errorResponse(error: unknown, fallback = 'Internal server error') {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/** Cron/internal routes: require `Authorization: Bearer $CRON_SECRET`. */
export function isCronAuthorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get('authorization') === `Bearer ${secret}`;
}
