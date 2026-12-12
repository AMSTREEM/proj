'use client'

import { motion } from 'motion/react'
import { useState } from 'react'
import { Briefcase, Flame, GraduationCap, Inbox, ListChecks, Target, Wallet } from 'lucide-react'
import { cn } from '@/lib/utils'

const ease = [0.22, 1, 0.36, 1] as const

function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.7, delay, ease }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

function SpotlightCard({ children, className }: { children: React.ReactNode; className?: string }) {
  const [pos, setPos] = useState({ x: 50, y: 50 })
  return (
    <div
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        setPos({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 })
      }}
      className={cn('surface group relative h-full overflow-hidden rounded-2xl p-6', className)}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: `radial-gradient(400px circle at ${pos.x}% ${pos.y}%, hsl(var(--primary) / 0.09), transparent 60%)` }}
      />
      <div className="relative flex h-full flex-col">{children}</div>
    </div>
  )
}

function HabitGrid() {
  return (
    <div className="mt-auto grid grid-cols-14 gap-1 pt-6" style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}>
      {Array.from({ length: 56 }, (_, i) => {
        const v = (Math.sin(i * 1.7) + Math.cos(i * 0.6)) * 0.5
        return (
          <motion.span
            key={i}
            initial={{ opacity: 0, scale: 0.4 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.012 }}
            className={cn(
              'aspect-square rounded-[3px]',
              v > 0.4 ? 'bg-primary' : v > 0 ? 'bg-primary/50' : v > -0.4 ? 'bg-primary/20' : 'bg-muted',
            )}
          />
        )
      })}
    </div>
  )
}

const pipeline = [
  { stage: 'Lead', n: 4 },
  { stage: 'Proposal', n: 2 },
  { stage: 'Active', n: 6 },
]

export function Features() {
  return (
    <section id="features" className="relative py-28">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-medium text-primary">Everything in one orbit</p>
          <h2 className="font-display mt-3 text-balance text-4xl font-semibold md:text-5xl">
            Seven tools you used to juggle. One place to think.
          </h2>
          <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
            Every module shares the same data, so a client deadline shows up in your day, and a habit streak lives next to
            your goals.
          </p>
        </Reveal>

        <div className="mt-16 grid gap-4 md:grid-cols-6">
          <Reveal className="md:col-span-4">
            <SpotlightCard>
              <ListChecks className="size-5 text-primary" />
              <h3 className="font-display mt-4 text-xl font-semibold">Tasks that know what matters now</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                Priority lanes, due dates, and life areas. Drag between todo, doing, and done on a board that keeps up.
              </p>
              <div className="mt-6 grid grid-cols-3 gap-3">
                {['Todo', 'Doing', 'Done'].map((col, ci) => (
                  <div key={col} className="flex flex-col gap-2 rounded-xl border bg-background/60 p-2.5">
                    <p className="text-[11px] text-muted-foreground">{col}</p>
                    {Array.from({ length: 3 - ci }, (_, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -10 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 + ci * 0.15 + i * 0.08 }}
                        className="h-7 rounded-md border bg-card"
                      />
                    ))}
                  </div>
                ))}
              </div>
            </SpotlightCard>
          </Reveal>
          <Reveal delay={0.1} className="md:col-span-2">
            <SpotlightCard>
              <Flame className="size-5 text-primary" />
              <h3 className="font-display mt-4 text-xl font-semibold">Habits with honest streaks</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Good habits to build, bad ones to break.</p>
              <HabitGrid />
            </SpotlightCard>
          </Reveal>
          <Reveal delay={0.05} className="md:col-span-2">
            <SpotlightCard>
              <Target className="size-5 text-accent" />
              <h3 className="font-display mt-4 text-xl font-semibold">Goals to action steps</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Quarterly goals broken into steps you can check off.</p>
              <div className="mt-auto flex flex-col gap-3 pt-6">
                {[78, 45, 92].map((p, i) => (
                  <div key={i} className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <motion.div
                      initial={{ width: 0 }}
                      whileInView={{ width: `${p}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 1.2, delay: 0.2 + i * 0.15, ease }}
                      className="h-full rounded-full bg-accent"
                    />
                  </div>
                ))}
              </div>
            </SpotlightCard>
          </Reveal>
          <Reveal delay={0.1} className="md:col-span-2">
            <SpotlightCard>
              <Briefcase className="size-5 text-primary" />
              <h3 className="font-display mt-4 text-xl font-semibold">A pipeline for clients</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Leads to retainers, with recurring revenue at a glance.</p>
              <div className="mt-auto flex items-end gap-2 pt-6">
                {pipeline.map((p) => (
                  <div key={p.stage} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex w-full flex-col-reverse gap-1">
                      {Array.from({ length: p.n }, (_, i) => (
                        <span key={i} className="h-2 rounded-sm bg-primary/70" />
                      ))}
                    </div>
                    <span className="text-[11px] text-muted-foreground">{p.stage}</span>
                  </div>
                ))}
              </div>
            </SpotlightCard>
          </Reveal>
          <Reveal delay={0.15} className="md:col-span-2">
            <SpotlightCard>
              <Wallet className="size-5 text-accent" />
              <h3 className="font-display mt-4 text-xl font-semibold">Money, simply</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Accounts, transactions, and subscriptions in 11 currencies.
              </p>
              <svg viewBox="0 0 200 60" className="mt-auto w-full pt-6" aria-hidden="true">
                <motion.path
                  d="M0 50 C30 45, 40 20, 70 28 S120 50, 140 22 S180 8, 200 12"
                  fill="none"
                  stroke="hsl(var(--accent))"
                  strokeWidth="2"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 1.6, ease }}
                />
              </svg>
            </SpotlightCard>
          </Reveal>
          <Reveal className="md:col-span-3">
            <SpotlightCard>
              <Inbox className="size-5 text-primary" />
              <h3 className="font-display mt-4 text-xl font-semibold">A second brain vault</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Inbox, notes, ideas, books, journal, and contacts. Capture fast, review later.
              </p>
            </SpotlightCard>
          </Reveal>
          <Reveal delay={0.1} className="md:col-span-3">
            <SpotlightCard>
              <GraduationCap className="size-5 text-accent" />
              <h3 className="font-display mt-4 text-xl font-semibold">Academics built in</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Courses, exams, and GPA on 4.0 or 5.0 scales for students who also run a life.
              </p>
            </SpotlightCard>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
