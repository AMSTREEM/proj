'use client'

import dynamic from 'next/dynamic'
import { motion, AnimatePresence } from 'motion/react'
import { useEffect, useState } from 'react'
import { Mic } from 'lucide-react'
import type { OrbState } from '@/components/oryn/voice-orb'

const VoiceOrb = dynamic(() => import('@/components/oryn/voice-orb').then((m) => m.VoiceOrb), { ssr: false })

const script: { state: OrbState; you?: string; oryn?: string }[] = [
  { state: 'listening', you: 'Add a task to send the Lumen invoice tomorrow, high priority.' },
  { state: 'thinking' },
  { state: 'speaking', oryn: 'Done. "Send Lumen invoice" is due tomorrow in Agency, marked high.' },
  { state: 'listening', you: 'How am I doing on habits this month?' },
  { state: 'thinking' },
  { state: 'speaking', oryn: 'You hit 82% of check-ins. Reading is your longest streak at 14 days.' },
]

export function CopilotSection() {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % script.length), 2600)
    return () => clearInterval(id)
  }, [])

  const current = script[step]
  const lastYou = [...script.slice(0, step + 1)].reverse().find((s) => s.you)?.you
  const lastOryn = script[step].state === 'speaking' ? current.oryn : undefined

  return (
    <section id="copilot" className="relative overflow-hidden border-y bg-card/30 py-28">
      <div className="grid-lines pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 md:grid-cols-2">
        <div>
          <p className="text-sm font-medium text-primary">Voice copilot</p>
          <h2 className="font-display mt-3 text-balance text-4xl font-semibold md:text-5xl">Talk to your life. It talks back.</h2>
          <p className="mt-4 max-w-md text-pretty leading-relaxed text-muted-foreground">
            Speak naturally and ORYN creates tasks, logs habits, summarizes your finances, and answers questions about your
            week, grounded in your real workspace data.
          </p>
          <ul className="mt-8 flex flex-col gap-3 text-sm">
            {['Hands-free capture with live transcription', 'Actions run on your data, with your permission', 'Spoken replies you can interrupt anytime'].map(
              (t) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="size-1.5 rounded-full bg-primary" />
                  {t}
                </li>
              ),
            )}
          </ul>
        </div>

        <div className="relative flex flex-col items-center">
          <div className="relative aspect-square w-full max-w-sm">
            <div className="absolute inset-8 rounded-full bg-primary/10 blur-3xl" />
            <VoiceOrb state={current.state} className="absolute inset-0" />
          </div>
          <div className="mt-2 flex min-h-36 w-full max-w-md flex-col gap-3">
            <AnimatePresence mode="popLayout">
              {lastYou && (
                <motion.div
                  key={lastYou}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-start gap-2 self-end rounded-2xl rounded-br-sm bg-secondary px-4 py-2.5 text-sm"
                >
                  <Mic className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  {lastYou}
                </motion.div>
              )}
              {lastOryn && (
                <motion.div
                  key={lastOryn}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="self-start rounded-2xl rounded-bl-sm border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm"
                >
                  {lastOryn}
                </motion.div>
              )}
            </AnimatePresence>
            <p className="text-center text-xs uppercase tracking-widest text-muted-foreground">{current.state}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
