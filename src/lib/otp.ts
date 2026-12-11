import crypto from 'crypto';
import { UserModel } from '@/lib/models/schemas';

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

export const hashOtp = (otp: string) => crypto.createHash('sha256').update(otp).digest('hex');
export const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

/**
 * Checks an OTP for `email`. Every wrong guess counts; after OTP_MAX_ATTEMPTS the
 * code is invalidated so it can't be brute-forced. Returns the user on success.
 */
export async function verifyOtp(email: string, otp: string) {
  if (typeof email !== 'string' || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) return null;
  const user = await UserModel.findOne({ email: email.toLowerCase().trim() });
  if (!user || !user.resetOTP || !user.resetOTPExpires || user.resetOTPExpires.getTime() < Date.now()) return null;
  if ((user.resetOTPAttempts || 0) >= OTP_MAX_ATTEMPTS) return null;

  const ok = crypto.timingSafeEqual(Buffer.from(hashOtp(otp)), Buffer.from(user.resetOTP));
  if (!ok) {
    const attempts = (user.resetOTPAttempts || 0) + 1;
    await UserModel.updateOne(
      { _id: user._id },
      attempts >= OTP_MAX_ATTEMPTS
        ? { $set: { resetOTPAttempts: attempts }, $unset: { resetOTP: 1, resetOTPExpires: 1 } }
        : { $set: { resetOTPAttempts: attempts } }
    );
    return null;
  }
  return user;
}
