import { Resend } from 'resend';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
// resend.dev can only deliver to the Resend account owner's address; set
// EMAIL_FROM to a sender on your own verified domain for real users.
const FROM = process.env.EMAIL_FROM || 'BullRun <onboarding@resend.dev>';
const isDev = process.env.NODE_ENV !== 'production';

async function send(to: string, subject: string, html: string, devLog: string) {
  if (!resend) {
    if (isDev) {
      // Local development only: print instead of sending.
      console.info(`[dev email] to=${to} ${devLog}`);
      return { success: true, mock: true };
    }
    // Never write secrets to production logs.
    console.error('RESEND_API_KEY is not set; cannot send email.');
    return { success: false, error: 'Email not configured' };
  }
  try {
    const { error } = await resend.emails.send({ from: FROM, to, subject, html });
    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error('Error sending email:', error);
    return { success: false, error };
  }
}

export function sendPasswordResetEmail(email: string, resetUrl: string) {
  return send(email, 'Reset your BullRun password', `<p>Click <a href="${resetUrl}">here</a> to reset your password.</p>`, `reset url=${resetUrl}`);
}

export function sendOTPEmail(email: string, otp: string) {
  return send(
    email,
    'Your BullRun verification code',
    `<p>Your BullRun verification code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${otp}</p><p>It expires in 10 minutes. If you didn't request this, you can ignore this email.</p>`,
    `otp=${otp}`
  );
}
