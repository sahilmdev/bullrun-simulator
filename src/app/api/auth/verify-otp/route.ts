import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { rateLimit, clientIp } from '@/lib/rate-limit';
import { verifyOtp } from '@/lib/otp';

// POST /api/auth/verify-otp - Verify the OTP code (limited attempts)
export async function POST(request: NextRequest) {
  try {
    if (!(await rateLimit('otp:' + clientIp(request), 20, 900))) {
      return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429 });
    }
    await connectToDatabase();
    const { email, otp } = await request.json();
    if (!email || !otp) {
      return NextResponse.json({ error: 'Email and OTP are required' }, { status: 400 });
    }
    const user = await verifyOtp(String(email), String(otp));
    if (!user) {
      return NextResponse.json({ error: 'Invalid or expired verification code' }, { status: 400 });
    }
    return NextResponse.json({ success: true, message: 'OTP verified successfully.' });
  } catch (error) {
    console.error('Error verifying OTP:', error);
    return NextResponse.json({ error: 'Failed to verify OTP' }, { status: 500 });
  }
}
