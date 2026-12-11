import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, errorResponse } from '@/lib/api-auth';
import { listAdminUsers } from '@/lib/admin-users';

// GET /api/admin/users?q=search - every user with live portfolio value and trade count
export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const q = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 100);
    return NextResponse.json({ users: await listAdminUsers(q) });
  } catch (error) {
    return errorResponse(error, 'Failed to load users');
  }
}
