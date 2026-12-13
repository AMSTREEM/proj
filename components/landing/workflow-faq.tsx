'use client'

import Link from 'next/link'
import { motion } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { OrynMark } from '@/components/oryn/oryn-mark'

const steps = [
  { title: 'Capture', body: 'Dump anything into your inbox by typing or speaking. No sorting required.' },
  { title: 'Organize', body: 'Route items into tasks, goals, clients, or notes across your life areas.' },
  { title: 'Execute', body: 'Work from one daily view with what is due, what is streaking, and what is next.' },
  { title: 'Review', body: 'Weekly resets and monthly analytics show how you are actually spending your life.' },
]

const faqs = [
  { q: 'Is my data private?', a: 'Yes. Every record is stored under your own account and protected by server-side security rules that only allow you to read or write it.' },
  { q: 'Do I need to use every module?', a: 'No. Academics, Agency, and Finance are optional modules. Keep only what fits your life.' },
  { q: 'How does the voice copilot work?', a: 'Tap the orb and speak. Your words are transcribed in the browser, the AI reads your workspace summary, and can create tasks or log habits on your behalf.' },
  { q: 'Does it work across devices?', a: 'Your workspace syncs to the cloud and caches locally, so it loads instantly and stays consistent wherever you sign in.' },
]

export function Workflow() {
  return (
    <section id="workflow" className="py-28">
      <div className="mx-auto max-w-6xl px-4">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-primary">The loop</p>
          <h2 className="font-display mt-3 text-balance text-4xl font-semibold md:text-5xl">A system you will actually keep using.</h2>
        </div>
        <ol className="relative mt-16 grid gap-8 md:grid-cols-4">
          <motion.div
            aria-hidden="true"
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 right-0 top-[7px] hidden h-px origin-left bg-gradient-to-r from-primary via-accent to-transparent md:block"
          />
          {steps.map((s, i) => (
            <motion.li
              key={s.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 + i * 0.15 }}
              className="relative flex flex-col gap-3"
            >
              <span className="relative size-3.5 rounded-full border-2 border-primary bg-background" />
              <h3 className="font-display text-xl font-semibold">{s.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function Faq() {
  return (
    <section id="faq" className="border-t py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 md:grid-cols-[1fr_1.4fr]">
        <div>
          <p className="text-sm font-medium text-primary">FAQ</p>
          <h2 className="font-display mt-3 text-balance text-4xl font-semibold">Questions, answered.</h2>
        </div>
        <Accordion type="single" collapsible className="w-full">
          {faqs.map((f) => (
            <AccordionItem key={f.q} value={f.q}>
              <AccordionTrigger className="text-left text-base">{f.q}</AccordionTrigger>
              <AccordionContent className="leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  )
}

export function FinalCta() {
  return (
    <section className="px-4 pb-24">
      <div className="surface relative mx-auto flex max-w-5xl flex-col items-center overflow-hidden rounded-3xl px-6 py-20 text-center">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,hsl(var(--primary)/0.16),transparent_60%)]" />
        <OrynMark className="relative size-12" />
        <h2 className="font-display relative mt-6 max-w-2xl text-balance text-4xl font-semibold md:text-5xl">
          Bring your whole life into orbit.
        </h2>
        <p className="relative mt-4 max-w-md text-pretty text-muted-foreground">Free to start. Set up in under a minute.</p>
        <Button asChild size="lg" className="relative mt-8 h-12 rounded-xl px-6 text-base">
          <Link href="/signup">
            Create your workspace <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground md:flex-row">
        <div className="flex items-center gap-2">
          <OrynMark className="size-5" />
          <span>ORYN Personal OS</span>
        </div>
        <p suppressHydrationWarning>{`\u00A9 ${new Date().getFullYear()} ORYN. All rights reserved.`}</p>
      </div>
    </footer>
  )
}
