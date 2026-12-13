'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft, Eye, EyeOff, Loader2, MailCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { OrynMark } from '@/components/oryn/oryn-mark'
import { describeAuthError, useAuth } from '@/components/oryn/auth-provider'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  )
}

export function AuthCard({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter()
  const { user, loading, signIn, signUp, signInWithGoogle, resendVerification, refreshUser, signOut, resetPassword } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const needsVerification = !!user && !user.emailVerified

  useEffect(() => {
    if (!loading && user?.emailVerified) router.replace('/dashboard')
  }, [loading, user, router])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const trimmedEmail = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid email address.')
      return
    }
    if (!password) {
      setError('Enter your password.')
      return
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Use at least 8 characters for your password.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'signup') {
        await signUp(name, trimmedEmail, password)
        toast.success('Account created. Check your inbox to verify your email.')
      } else {
        await signIn(trimmedEmail, password)
      }
    } catch (err) {
      setError(describeAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const google = async () => {
    setError('')
    setBusy(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(describeAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const checkVerified = async () => {
    setBusy(true)
    const ok = await refreshUser().catch(() => false)
    setBusy(false)
    if (ok) router.replace('/dashboard')
    else toast.message('Not verified yet. Click the link in your email, then try again.')
  }

  const isLogin = mode === 'login'

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative flex flex-col px-6 py-8 md:px-12">
        <Link href="/" className="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="size-4" />
          Back to home
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12"
        >
          <OrynMark className="size-10" />

          {needsVerification ? (
            <div className="mt-8 flex flex-col gap-4">
              <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10">
                <MailCheck className="size-6 text-primary" />
              </div>
              <h1 className="font-display text-3xl font-semibold">Verify your email</h1>
              <p className="leading-relaxed text-muted-foreground">
                {'We sent a link to '}
                <span className="text-foreground">{user?.email}</span>
                {'. Open it, then come back here.'}
              </p>
              <Button onClick={checkVerified} disabled={busy} className="h-11 rounded-xl">
                {busy && <Loader2 className="size-4 animate-spin" />}
                {"I've verified my email"}
              </Button>
              <Button
                variant="secondary"
                className="h-11 rounded-xl"
                onClick={() => resendVerification().then(() => toast.success('Verification email sent.')).catch((e) => toast.error(describeAuthError(e)))}
              >
                Resend email
              </Button>
              <button type="button" onClick={() => signOut()} className="text-sm text-muted-foreground hover:text-foreground">
                Use a different account
              </button>
            </div>
          ) : (
            <>
              <h1 className="font-display mt-8 text-3xl font-semibold">{isLogin ? 'Welcome back' : 'Create your workspace'}</h1>
              <p className="mt-2 text-muted-foreground">
                {isLogin ? 'Sign in to pick up where you left off.' : 'Your whole life, organized in one place.'}
              </p>

              <Button variant="secondary" onClick={google} disabled={busy} className="mt-8 h-11 rounded-xl">
                <GoogleIcon />
                Continue with Google
              </Button>

              <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                or with email
                <span className="h-px flex-1 bg-border" />
              </div>

              <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
                {!isLogin && (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Rivera" className="h-11 rounded-xl" />
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-11 rounded-xl"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    {isLogin && (
                      <button
                        type="button"
                        className="text-xs text-muted-foreground hover:text-primary"
                        onClick={() => {
                          if (!email) return setError('Enter your email first, then click forgot password.')
                          resetPassword(email)
                            .then(() => toast.success('Password reset email sent.'))
                            .catch((e) => setError(describeAuthError(e)))
                        }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPw ? 'text' : 'password'}
                      autoComplete={isLogin ? 'current-password' : 'new-password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-11 rounded-xl pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                    >
                      {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/15 px-3 py-2 text-sm text-red-300">
                    {error}
                  </p>
                )}

                <Button type="submit" disabled={busy} className="mt-2 h-11 rounded-xl text-base">
                  {busy && <Loader2 className="size-4 animate-spin" />}
                  {isLogin ? 'Sign in' : 'Create account'}
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-muted-foreground">
                {isLogin ? "Don't have an account? " : 'Already have an account? '}
                <Link href={isLogin ? '/signup' : '/login'} className="font-medium text-primary hover:underline">
                  {isLogin ? 'Sign up' : 'Sign in'}
                </Link>
              </p>
            </>
          )}
        </motion.div>
      </div>

      <div className="relative hidden overflow-hidden lg:block">
        <Image src="/images/auth-constellation.png" alt="" fill priority className="object-cover" sizes="50vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent" />
        <motion.blockquote
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.8 }}
          className="absolute inset-x-12 bottom-12 flex flex-col gap-4"
        >
          <p className="font-display text-balance text-3xl font-medium leading-tight">
            {'"For the first time, my tasks, my habits, and my clients finally live in the same sky."'}
          </p>
          <footer className="text-sm text-muted-foreground">Built for people who run more than one life at once.</footer>
        </motion.blockquote>
      </div>
    </div>
  )
}
