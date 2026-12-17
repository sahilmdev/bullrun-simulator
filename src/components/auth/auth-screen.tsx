'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, CircleAlert } from 'lucide-react';
import { BullRunLogo } from '@/components/icons';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { PASSWORD_MIN_LENGTH } from '@/lib/password';
import { cn } from '@/lib/utils';
import styles from './auth.module.css';

export { styles as authStyles };

// A fixed wobble on a rising curve, filled down to the bottom edge.
function chartPath(steps: number, trend: (x: number) => number, wobble: number) {
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const x = i / steps;
    const noise = Math.sin(i * 1.7) * 1.3 + Math.sin(i * 0.63 + 1) * 2 + Math.sin(i * 3.1) * 0.8;
    return `${(x * 100).toFixed(2)} ${(trend(x) + noise * wobble).toFixed(2)}`;
  });
  return `M0 101L${points.join('L')}L100 101Z`;
}
const WIDE = chartPath(64, (x) => 90 - 76 / (1 + Math.exp(-(x - 0.46) * 13)), 1);
const PHONE = chartPath(26, (x) => 90 - x * 34, 1.8);

/** The page around every login, signup and password-reset form. */
export function AuthScreen({ headline, children }: { headline: string; children: React.ReactNode }) {
  return (
    <main className={styles.page}>
      <svg className={styles.chart} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={WIDE} /></svg>
      <svg className={cn(styles.chart, styles.chartPhone)} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={PHONE} /></svg>
      <div className={styles.say}>
        <span className="flex items-center gap-2.5">
          <BullRunLogo className="h-7 w-7" />
          <span className="font-wide text-xl">BullRun</span>
        </span>
        <h2 className="font-wide">{headline}</h2>
        <p>Real prices on 35 stocks and cryptocurrencies. Practice money only.</p>
      </div>
      <div className={styles.toggle}><ThemeToggle /></div>
      <div className={styles.box}>{children}</div>
    </main>
  );
}

type AuthFormProps = {
  title: string;
  lead: React.ReactNode;
  submit: string;
  busyLabel: string;
  busy: boolean;
  error?: React.ReactNode;
  onSubmit: (data: FormData) => void;
  onEdit?: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
};

export function AuthForm({ title, lead, submit, busyLabel, busy, error, onSubmit, onEdit, footer, children }: AuthFormProps) {
  // Off until the page is interactive. Submitting earlier would make the
  // browser reload the page with the password in the address bar.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);

  return (
    <form
      noValidate
      method="post"
      className={styles.form}
      onChange={onEdit}
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) onSubmit(new FormData(e.currentTarget));
      }}
    >
      <div>
        <h1>{title}</h1>
        <p className={styles.lead}>{lead}</p>
      </div>
      {children}
      {error && (
        <div ref={errorRef} id="auth-error" role="alert" className={styles.error}>
          <CircleAlert fill="#d11226" stroke="#ffe8e8" aria-hidden="true" />
          <div>{error}</div>
        </div>
      )}
      <button type="submit" className={styles.submit} disabled={busy || !ready}>{busy ? busyLabel : submit}</button>
      {footer && <div className={styles.foot}>{footer}</div>}
    </form>
  );
}

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  name: string;
  label: string;
  invalid?: boolean;
  aside?: React.ReactNode;
};

export function AuthField({ name, label, invalid = false, aside, type = 'text', ...input }: FieldProps) {
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  return (
    <div className={styles.field}>
      <div className={styles.labels}>
        <label htmlFor={name}>{label}</label>
        {aside}
      </div>
      <div className={cn(styles.control, isPassword && styles.password)}>
        <input
          id={name}
          name={name}
          type={shown ? 'text' : type}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'auth-error' : undefined}
          {...input}
        />
        {isPassword && (
          <button type="button" className={styles.show} aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>
            {shown ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
    </div>
  );
}

/** Password box that ticks off the rules while you type. */
export function NewPasswordField({ label, invalid, disabled }: { label: string; invalid: boolean; disabled: boolean }) {
  const [value, setValue] = useState('');
  const rules: [string, boolean][] = [
    [`${PASSWORD_MIN_LENGTH} or more characters`, value.length >= PASSWORD_MIN_LENGTH],
    ['Letters and numbers', /[A-Za-z]/.test(value) && /\d/.test(value)],
  ];
  return (
    <div className="grid gap-1.5">
      <AuthField name="password" type="password" label={label} autoComplete="new-password" maxLength={128} invalid={invalid} disabled={disabled} onChange={(e) => setValue(e.target.value)} />
      <ul className={styles.rules}>
        {rules.map(([text, met]) => (
          <li key={text} className={met ? styles.met : undefined}>
            <span aria-hidden="true">{met ? '✓' : '○'}</span> {text}
            {met && <span className="sr-only"> (done)</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Six one-digit boxes. Pasting or autofilling the whole code fills them all. */
export function CodeField({ value, onChange, invalid, disabled }: { value: string[]; onChange: (digits: string[]) => void; invalid: boolean; disabled: boolean }) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => boxes.current[0]?.focus(), []);

  const fill = (from: number, text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 6 - from);
    const next = [...value];
    if (digits) [...digits].forEach((d, i) => (next[from + i] = d));
    else next[from] = '';
    onChange(next);
    if (digits) boxes.current[Math.min(from + digits.length, 5)]?.focus();
  };

  return (
    <div className={styles.field} role="group" aria-labelledby="code-label">
      <span id="code-label" className={styles.label}>6-digit code</span>
      <div className={styles.code}>
        {value.map((digit, i) => (
          <input
            key={i}
            ref={(el) => { boxes.current[i] = el; }}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            aria-label={`Digit ${i + 1}`}
            aria-invalid={invalid}
            aria-describedby={invalid ? 'auth-error' : undefined}
            disabled={disabled}
            value={digit}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const text = e.target.value.replace(/\D/g, '');
              // Typing next to an existing digit replaces it.
              fill(i, digit && text.length === 2 ? text.replace(digit, '') : text);
            }}
            onPaste={(e) => {
              e.preventDefault();
              const text = e.clipboardData.getData('text').replace(/\D/g, '');
              if (text) fill(text.length >= 6 ? 0 : i, text);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !digit) boxes.current[i - 1]?.focus();
              if (e.key === 'ArrowLeft') boxes.current[i - 1]?.focus();
              if (e.key === 'ArrowRight') boxes.current[i + 1]?.focus();
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function DoneTick() {
  return <span className={styles.tick}><Check strokeWidth={3} aria-hidden="true" /></span>;
}

export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text);
export const EMAIL_HINT = 'Enter a full email address, like you@example.com.';
export const PASSWORD_HINT = 'Use at least 8 characters, with letters and numbers.';
export const OFFLINE_HINT = 'We couldn’t reach BullRun. Check your connection and try again.';

/** POSTs JSON and returns the parsed body, or throws an error that is safe to show. */
export async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => { throw new Error(OFFLINE_HINT); });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}
