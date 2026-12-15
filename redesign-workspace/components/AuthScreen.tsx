import React, { useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';

interface AuthScreenProps {
  initialMode?: 'signin' | 'signup';
  onBack: () => void;
  onAuthenticated: () => void;
  onContinueLocal: () => void;
}

const EASE = [0.16, 1, 0.3, 1] as const;

const friendlyError = (err: unknown) => {
  const code = (err as { code?: string })?.code ?? '';
  if (code.includes('invalid-credential') || code.includes('wrong-password')) return 'Email or password is incorrect.';
  if (code.includes('email-already-in-use')) return 'An account with this email already exists.';
  if (code.includes('weak-password')) return 'Use at least 6 characters for your password.';
  if (code.includes('invalid-email')) return 'Enter a valid email address.';
  if (code.includes('popup-closed')) return 'Sign-in was cancelled.';
  if (code.includes('operation-not-allowed')) return 'This sign-in method is not enabled for this workspace.';
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
};

const inputClass =
  'h-10 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-sunken)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none transition-[border-color,box-shadow] focus:border-[var(--accent-primary)] focus:shadow-[0_0_0_3px_var(--accent-primary-soft)]';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode = 'signin',
  onBack,
  onAuthenticated,
  onContinueLocal,
}) => {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<'email' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isSignup = mode === 'signup';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy('email');
    try {
      if (isSignup) {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      onAuthenticated();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setBusy('google');
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthenticated();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-shell)] p-4 font-sans text-[var(--text-primary)] md:p-8">
      <div className="oryn-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
      <button
        type="button"
        onClick={onBack}
        className="absolute left-4 top-4 flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:left-8 md:top-8"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: EASE }}
        className="relative grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8)] md:grid-cols-2"
      >
        <div className="flex flex-col p-6 md:p-10">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--text-on-accent)]">
              <span className="h-3 w-3 rounded-full border-2 border-current" />
            </span>
            <span className="text-sm font-semibold">ORYN</span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={mode}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.3, ease: EASE }}
              className="mt-8"
            >
              <h1 className="text-2xl font-semibold tracking-tight">
                {isSignup ? 'Create your account' : 'Welcome back'}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {isSignup ? 'Sync your workspace across every device.' : 'Sign in to sync your ORYN workspace.'}
              </p>
            </motion.div>
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <AnimatePresence initial={false}>
              {isSignup && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex flex-col gap-1.5 overflow-hidden"
                >
                  <label htmlFor="auth-name" className="text-xs font-medium text-[var(--text-secondary)]">Name</label>
                  <input id="auth-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" autoComplete="name" />
                </motion.div>
              )}
            </AnimatePresence>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="auth-email" className="text-xs font-medium text-[var(--text-secondary)]">Email</label>
              <input id="auth-email" type="email" required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="auth-password" className="text-xs font-medium text-[var(--text-secondary)]">Password</label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  className={`${inputClass} pr-10`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-[var(--danger-border,rgba(229,115,107,0.3))] bg-[rgba(229,115,107,0.08)] px-3 py-2 text-xs text-[var(--chart-expense)]">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy !== null} className="oryn-btn-primary flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium disabled:opacity-60">
              {busy === 'email' && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSignup ? 'Create account' : 'Sign in'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-[var(--text-faint)]">
            <span className="h-px flex-1 bg-[var(--border-default)]" />
            Or continue with
            <span className="h-px flex-1 bg-[var(--border-default)]" />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy !== null}
              className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-sunken)] text-sm font-medium transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
            >
              {busy === 'google' ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path fill="currentColor" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.47C16.68 3.7 14.55 2.75 12 2.75 6.9 2.75 2.75 6.9 2.75 12S6.9 21.25 12 21.25c5.34 0 8.88-3.75 8.88-9.04 0-.6-.07-1.06-.15-1.51Z" />
                </svg>
              )}
              Google
            </button>
            <button
              type="button"
              onClick={onContinueLocal}
              className="flex h-10 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-sunken)] text-sm font-medium transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
            >
              Use offline
            </button>
          </div>

          <p className="mt-6 text-center text-sm text-[var(--text-muted)]">
            {isSignup ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              type="button"
              onClick={() => { setMode(isSignup ? 'signin' : 'signup'); setError(null); }}
              className="cursor-pointer font-medium text-[var(--text-primary)] underline-offset-4 hover:underline"
            >
              {isSignup ? 'Sign in' : 'Sign up'}
            </button>
          </p>
        </div>

        <div className="relative hidden md:block">
          <Image
            src="/images/auth-constellation.png"
            alt="ORYN orbital productivity constellation"
            fill
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-shell)] via-[var(--bg-shell)]/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-8">
            <p className="text-pretty text-lg font-medium leading-snug">
              {'"ORYN replaced four apps and gave me my Sunday evenings back."'}
            </p>
            <p className="mt-3 text-sm text-[var(--text-muted)]">Weekly reset, every Sunday</p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default AuthScreen;
