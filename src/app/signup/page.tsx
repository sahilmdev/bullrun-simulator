'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn, useSession } from 'next-auth/react';
import {
  AuthField, AuthForm, AuthScreen, EMAIL_HINT, NewPasswordField, OFFLINE_HINT, PASSWORD_HINT, authStyles, isEmail, postJson,
} from '@/components/auth/auth-screen';
import { validatePassword } from '@/lib/password';

type Problem = { fields: string[]; text: React.ReactNode };

export default function SignupPage() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const router = useRouter();
  const { data: session } = useSession();

  useEffect(() => {
    if (session?.user) router.replace('/');
  }, [session, router]);

  const signUp = async (form: FormData) => {
    const fullName = String(form.get('name')).trim();
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    if (!fullName) return setProblem({ fields: ['name'], text: 'Enter your name.' });
    if (!isEmail(email)) return setProblem({ fields: ['email'], text: EMAIL_HINT });
    if (validatePassword(password)) return setProblem({ fields: ['password'], text: PASSWORD_HINT });

    setBusy(true);
    setProblem(null);
    try {
      const { ok, status, data } = await postJson('/api/auth/signup', { fullName, email, password });
      if (ok) {
        const result = await signIn('credentials', { email, password, redirect: false });
        if (result?.ok && !result.error) return router.push('/'); // stays busy while the app loads
        setProblem({ fields: [], text: <>Your account is ready, but we couldn’t log you in. <Link href="/login">Log in here</Link>.</> });
      } else if (status === 409) {
        setProblem({ fields: ['email'], text: <>An account with this email already exists. <Link href="/login">Log in instead?</Link></> });
      } else {
        setProblem({ fields: [], text: data.error || 'We couldn’t create your account. Try again.' });
      }
    } catch {
      setProblem({ fields: [], text: OFFLINE_HINT });
    }
    setBusy(false);
  };

  const bad = (field: string) => !!problem?.fields.includes(field);

  return (
    <AuthScreen headline="Trade without the risk.">
      <AuthForm
        title="Create your account"
        lead="Start with $10,000 in practice cash."
        submit="Create account"
        busyLabel="Creating account..."
        busy={busy}
        error={problem?.text}
        onSubmit={signUp}
        onEdit={() => setProblem(null)}
        footer={<span>Already have an account? <Link href="/login" className={authStyles.link}>Log in</Link></span>}
      >
        <AuthField name="name" label="Name" placeholder="Your name" autoComplete="name" maxLength={80} invalid={bad('name')} disabled={busy} />
        <AuthField name="email" type="email" label="Email" placeholder="you@example.com" autoComplete="email" invalid={bad('email')} disabled={busy} />
        <NewPasswordField label="Password" invalid={bad('password')} disabled={busy} />
      </AuthForm>
    </AuthScreen>
  );
}
