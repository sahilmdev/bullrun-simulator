'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AuthField, AuthForm, AuthScreen, CodeField, DoneTick, EMAIL_HINT, NewPasswordField, OFFLINE_HINT, PASSWORD_HINT, authStyles, isEmail, postJson,
} from '@/components/auth/auth-screen';
import { validatePassword } from '@/lib/password';

type Step = 'email' | 'code' | 'password' | 'done';

const HEADLINES: Record<Step, string> = {
  email: 'Small dip. Easy fix.',
  code: 'Nearly there.',
  password: 'Back on the way up.',
  done: 'All-time high.',
};
const EMPTY_CODE = ['', '', '', '', '', ''];
const RESEND_WAIT = 60; // seconds; the server sends at most one code a minute

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState(EMPTY_CODE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<React.ReactNode>(null);
  const [wait, setWait] = useState(0);
  const [devCode, setDevCode] = useState(''); // only ever set in local development

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const show = (next: Step) => {
    setError(null);
    setStep(next);
  };

  // Runs one request and shows any failure next to the form.
  const request = async (url: string, body: unknown, onOk: (data: any) => void, onFail?: (status: number) => React.ReactNode) => {
    setBusy(true);
    setError(null);
    try {
      const { ok, status, data } = await postJson(url, body);
      if (ok) onOk(data);
      else setError((status !== 429 && onFail?.(status)) || data.error || 'Something went wrong. Try again.');
    } catch {
      setError(OFFLINE_HINT);
    }
    setBusy(false);
  };

  const sendCode = (to: string) =>
    request('/api/auth/request-reset', { email: to }, (data) => {
      setCode(EMPTY_CODE);
      setWait(RESEND_WAIT);
      show('code');
      setDevCode(data.devOTP ?? '');
    });

  const backToLogin = <Link href="/login" className={authStyles.link}>Back to login</Link>;

  return (
    <AuthScreen headline={HEADLINES[step]}>
      {step === 'email' && (
        <AuthForm
          title="Reset your password"
          lead="Enter your email and we’ll send you a 6-digit code."
          submit="Send code"
          busyLabel="Sending code..."
          busy={busy}
          error={error}
          onEdit={() => setError(null)}
          onSubmit={(form) => {
            const to = String(form.get('email')).trim();
            if (!isEmail(to)) return setError(EMAIL_HINT);
            setEmail(to);
            void sendCode(to);
          }}
          footer={backToLogin}
        >
          <AuthField name="email" type="email" label="Email" placeholder="you@example.com" autoComplete="email" defaultValue={email} invalid={error === EMAIL_HINT} disabled={busy} />
        </AuthForm>
      )}

      {step === 'code' && (
        <AuthForm
          key="code"
          title="Check your email"
          lead={<>If <b>{email}</b> has an account, a 6-digit code is on its way. It works for 10 minutes.{devCode && <> Development mode: your code is <b>{devCode}</b>.</>}</>}
          submit="Verify code"
          busyLabel="Checking..."
          busy={busy}
          error={error}
          onEdit={() => setError(null)}
          onSubmit={() => {
            const otp = code.join('');
            if (otp.length < 6) return setError('Enter all 6 digits of the code.');
            void request('/api/auth/verify-otp', { email, otp }, () => show('password'), (status) =>
              status === 400 ? 'That code is wrong or has expired. Check it or send a new one.' : null);
          }}
          footer={
            <>
              <button type="button" className={authStyles.link} disabled={busy || wait > 0} onClick={() => sendCode(email)}>
                {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
              </button>
              <button type="button" className={authStyles.link} disabled={busy} onClick={() => show('email')}>Use a different email</button>
            </>
          }
        >
          <CodeField value={code} onChange={(digits) => { setCode(digits); setError(null); }} invalid={!!error} disabled={busy} />
        </AuthForm>
      )}

      {step === 'password' && (
        <AuthForm
          key="password"
          title="Choose a new password"
          lead="You’ll use it the next time you log in."
          submit="Update password"
          busyLabel="Updating..."
          busy={busy}
          error={error}
          onEdit={() => setError(null)}
          onSubmit={(form) => {
            const password = String(form.get('password'));
            if (validatePassword(password)) return setError(PASSWORD_HINT);
            void request('/api/auth/reset-password', { email, otp: code.join(''), password }, () => show('done'), (status) =>
              status === 400
                ? <>Your code has expired. <button type="button" onClick={() => show('email')}>Get a new one</button></>
                : null);
          }}
          footer={backToLogin}
        >
          <NewPasswordField label="New password" invalid={error === PASSWORD_HINT} disabled={busy} />
        </AuthForm>
      )}

      {step === 'done' && (
        <div className={authStyles.form} role="status">
          <DoneTick />
          <div>
            <h1>Password updated</h1>
            <p className={authStyles.lead}>You can log in with your new password now.</p>
          </div>
          <Link href="/login" className={authStyles.submit}>Go to login</Link>
        </div>
      )}
    </AuthScreen>
  );
}
