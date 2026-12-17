'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn, useSession } from 'next-auth/react';
import { AuthField, AuthForm, AuthScreen, EMAIL_HINT, OFFLINE_HINT, authStyles, isEmail } from '@/components/auth/auth-screen';

type Problem = { fields: string[]; text: React.ReactNode };

export default function LoginPage() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const router = useRouter();
  const { data: session } = useSession();

  useEffect(() => {
    if (session?.user) router.replace('/');
  }, [session, router]);

  const logIn = async (form: FormData) => {
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    if (!isEmail(email)) return setProblem({ fields: ['email'], text: EMAIL_HINT });
    if (!password) return setProblem({ fields: ['password'], text: 'Enter your password.' });

    setBusy(true);
    setProblem(null);
    try {
      const result = await signIn('credentials', { email, password, redirect: false });
      if (result?.ok && !result.error) return router.push('/'); // stays busy while the app loads
      setProblem({
        fields: ['email', 'password'],
        text: <>That email and password don’t match. Try again or <Link href="/forgot-password">reset your password</Link>.</>,
      });
    } catch {
      setProblem({ fields: [], text: OFFLINE_HINT });
    }
    setBusy(false);
  };

  const bad = (field: string) => !!problem?.fields.includes(field);

  return (
    <AuthScreen headline="The market’s moving.">
      <AuthForm
        title="Welcome back"
        lead="Log in to your trading dashboard."
        submit="Log in"
        busyLabel="Logging in..."
        busy={busy}
        error={problem?.text}
        onSubmit={logIn}
        onEdit={() => setProblem(null)}
        footer={
          <>
            <span>New here? <Link href="/signup" className={authStyles.link}>Create an account</Link></span>
            <Link href="/guide" className={authStyles.link}>See how BullRun works</Link>
          </>
        }
      >
        <AuthField name="email" type="email" label="Email" placeholder="you@example.com" autoComplete="email" invalid={bad('email')} disabled={busy} />
        <AuthField
          name="password"
          type="password"
          label="Password"
          autoComplete="current-password"
          invalid={bad('password')}
          disabled={busy}
          aside={<Link href="/forgot-password" className={authStyles.link}>Forgot password?</Link>}
        />
      </AuthForm>
    </AuthScreen>
  );
}
