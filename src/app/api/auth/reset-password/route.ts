import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import connectToDatabase from '@/lib/mongodb';
import { rateLimit, clientIp } from '@/lib/rate-limit';
import { UserModel } from '@/lib/models/schemas';
import { verifyOtp } from '@/lib/otp';
import { validatePassword } from '@/lib/password';

// POST /api/auth/reset-password - Reset password with OTP
export async function POST(request: NextRequest) {
  try {
    if (!(await rateLimit('otp:' + clientIp(request), 20, 900))) {
      return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429 });
    }
    await connectToDatabase();
    const { email, otp, password } = await request.json();
    if (!email || !otp || !password) {
      return NextResponse.json({ error: 'Email, OTP, and password are required' }, { status: 400 });
    }
    const pwError = validatePassword(password);
    if (pwError) return NextResponse.json({ error: pwError }, { status: 400 });

    const user = await verifyOtp(String(email), String(otp));
    if (!user) {
      return NextResponse.json({ error: 'Invalid or expired verification code' }, { status: 400 });
    }

    await UserModel.updateOne(
      { _id: user._id },
      {
        $set: { password: await bcrypt.hash(password, 12) },
        $unset: { resetOTP: 1, resetOTPExpires: 1, resetOTPAttempts: 1 },
        // Signs out every session that was open before the reset.
        $inc: { sessionVersion: 1 },
      }
    );
    return NextResponse.json({
      success: true,
      message: 'Password has been reset successfully. You can now log in with your new password.',
    });
  } catch (error) {
    console.error('Error resetting password:', error);
    return NextResponse.json({ error: 'Failed to reset password' }, { status: 500 });
  }
}
