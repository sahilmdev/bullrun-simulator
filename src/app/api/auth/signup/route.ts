import { NextRequest, NextResponse } from 'next/server';
import { hash } from 'bcryptjs';
import connectToDatabase from '@/lib/mongodb';
import { UserModel, PortfolioModel, PortfolioSnapshotModel } from '@/lib/models/schemas';
import { validatePassword } from '@/lib/password';
import { rateLimit, clientIp } from '@/lib/rate-limit';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const STARTING_BALANCE = 10000;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = typeof body.email === 'string' ? body.email.toLowerCase().trim() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const password = body.password;

    if (!email || !password || !fullName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    if (!EMAIL_RE.test(email) || email.length > 254) {
      return NextResponse.json({ error: 'Please enter a valid email address' }, { status: 400 });
    }
    if (fullName.length > 80) {
      return NextResponse.json({ error: 'Name is too long' }, { status: 400 });
    }
    const pwError = validatePassword(password);
    if (pwError) return NextResponse.json({ error: pwError }, { status: 400 });

    // Counted only for valid requests, so typos don't use up the hourly quota.
    if (!(await rateLimit(`signup:${clientIp(request)}`, 5, 3600))) {
      return NextResponse.json({ error: 'Too many sign-ups from this network. Try again later.' }, { status: 429 });
    }

    await connectToDatabase();
    if (await UserModel.exists({ email })) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
    }

    const user = await UserModel.create({
      email,
      password: await hash(password, 12),
      fullName,
      cashBalance: STARTING_BALANCE,
      portfolioValue: STARTING_BALANCE,
      totalReturn: 0,
      totalReturnPercent: 0,
      netContributions: STARTING_BALANCE,
      lowestProfitPercent: 0,
      badgeIds: [],
      watchlist: [],
      themePreference: 'system',
      balanceHistory: [{
        type: 'initial',
        amount: STARTING_BALANCE,
        description: 'Starting balance',
        reference: 'signup',
        balanceAfter: STARTING_BALANCE,
        createdAt: new Date(),
      }],
    });

    await PortfolioModel.create({ userId: user._id.toString(), mode: 'simulated', holdings: [] });
    // First point on the portfolio-value chart, so it isn't empty on day one.
    await PortfolioSnapshotModel.create({
      userId: user._id.toString(),
      timestamp: new Date(),
      totalValue: STARTING_BALANCE,
      cashBalance: STARTING_BALANCE,
      holdingsValue: 0,
      priceSnapshot: {},
    }).catch((e) => console.error('Initial snapshot failed:', e));

    return NextResponse.json({ id: user._id.toString(), email: user.email, fullName: user.fullName }, { status: 201 });
  } catch (error: any) {
    if (error?.code === 11000) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
    }
    console.error('Error creating user:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
