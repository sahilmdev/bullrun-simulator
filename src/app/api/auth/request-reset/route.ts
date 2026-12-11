import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { rateLimit, clientIp } from '@/lib/rate-limit';
import { UserModel } from '@/lib/models/schemas';
import { sendOTPEmail } from '@/lib/email';
import { generateOtp, hashOtp, OTP_TTL_MS, OTP_RESEND_COOLDOWN_MS } from '@/lib/otp';

const GENERIC = 'If an account exists with this email, a verification code has been sent.';

// POST /api/auth/request-reset - Request password reset with OTP
export async function POST(request: NextRequest) {
  try {
    if (!(await rateLimit('otp:' + clientIp(request), 20, 900))) {
      return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429 });
    }
    await connectToDatabase();
    const { email } = await request.json();
    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }
    const normalized = email.toLowerCase().trim();
    const user = await UserModel.findOne({ email: normalized }, { resetOTPRequestedAt: 1 }).lean();
    if (!user) return NextResponse.json({ success: true, message: GENERIC });

    // Throttle: one code per minute per account (prevents email spam and attempt resets).
    const last = user.resetOTPRequestedAt ? new Date(user.resetOTPRequestedAt).getTime() : 0;
    if (Date.now() - last < OTP_RESEND_COOLDOWN_MS) {
      // Same answer as for unknown emails, so the response never reveals
      // whether an account exists. No new code is sent.
      return NextResponse.json({ success: true, message: GENERIC });
    }

    const otp = generateOtp();
    await UserModel.updateOne(
      { _id: user._id },
      {
        $set: {
          resetOTP: hashOtp(otp),
          resetOTPExpires: new Date(Date.now() + OTP_TTL_MS),
          resetOTPAttempts: 0,
          resetOTPRequestedAt: new Date(),
        },
      }
    );

    try {
      await sendOTPEmail(normalized, otp);
    } catch (emailError) {
      console.error('Failed to send OTP email:', emailError);
    }

    return NextResponse.json({
      success: true,
      message: GENERIC,
      ...(process.env.NODE_ENV === 'development' ? { devOTP: otp } : {}),
    });
  } catch (error) {
    console.error('Error requesting password reset:', error);
    return NextResponse.json({ error: 'Failed to process password reset request' }, { status: 500 });
  }
}
