'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Menu, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { OrynMark } from '@/components/oryn/oryn-mark'
import { cn } from '@/lib/utils'

const links = [
  { href: '#features', label: 'Features' },
  { href: '#copilot', label: 'Copilot' },
  { href: '#workflow', label: 'Workflow' },
  { href: '#faq', label: 'FAQ' },
]

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-4"
    >
      <nav
        className={cn(
          'flex w-full max-w-5xl items-center justify-between rounded-2xl border px-4 py-2.5 transition-all duration-500',
          scrolled ? 'border-border bg-background/70 shadow-2xl shadow-background backdrop-blur-xl' : 'border-transparent',
        )}
      >
        <Link href="/" className="flex items-center gap-2" aria-label="ORYN home">
          <OrynMark className="size-7" />
          <span className="font-display text-lg font-semibold tracking-tight">ORYN</span>
        </Link>
        <ul className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <Button asChild variant="ghost" size="sm" className="whitespace-nowrap">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm" className="whitespace-nowrap rounded-lg">
            <Link href="/signup">Get started</Link>
          </Button>
        </div>
        <button
          type="button"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg md:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute inset-x-4 top-20 flex flex-col gap-1 rounded-2xl border bg-popover p-3 md:hidden"
        >
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm hover:bg-secondary"
            >
              {l.label}
            </a>
          ))}
          <div className="mt-2 flex gap-2">
            <Button asChild variant="secondary" className="h-11 flex-1">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild className="h-11 flex-1">
              <Link href="/signup">Get started</Link>
            </Button>
          </div>
        </motion.div>
      )}
    </motion.header>
  )
}
