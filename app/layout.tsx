import type { Metadata, Viewport } from 'next'
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { Toaster } from '@/components/ui/sonner'
import { AuthProvider } from '@/components/oryn/auth-provider'
import '@xyflow/react/dist/style.css'
import './globals.css'

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
})

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
})

export const metadata: Metadata = {
  title: 'ORYN — The operating system for your whole life',
  description:
    'ORYN unifies tasks, habits, goals, clients, finances, and notes into one calm command center with a voice-first AI copilot.',
  openGraph: {
    title: 'ORYN — The operating system for your whole life',
    description:
      'ORYN unifies tasks, habits, goals, clients, finances, and notes into one calm command center with a voice-first AI copilot.',
    type: 'website',
  },
  icons: {
    icon: [
      { url: '/icon-light-32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#08090B',
  colorScheme: 'dark',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark bg-background ${dmSans.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body suppressHydrationWarning className="font-sans antialiased">
        <AuthProvider>{children}</AuthProvider>
        <Toaster position="bottom-right" theme="dark" />
        {process.env.VERCEL === '1' && <Analytics />}
      </body>
    </html>
  )
}
