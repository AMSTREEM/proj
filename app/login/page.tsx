import type { Metadata } from 'next'
import { AuthCard } from '@/components/auth/auth-card'

export const metadata: Metadata = { title: 'Sign in — ORYN' }

export default function LoginPage() {
  return <AuthCard mode="login" />
}
