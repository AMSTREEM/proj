'use client'

import Link from 'next/link'
import { motion, useScroll, useTransform } from 'motion/react'
import { useRef } from 'react'
import { ArrowRight, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StarField } from './star-field'
import { ProductPreview } from './product-preview'

const ease = [0.22, 1, 0.36, 1] as const

export function Hero() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const rotateX = useTransform(scrollYProgress, [0, 0.5], [18, 0])
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.92, 1])
  const y = useTransform(scrollYProgress, [0, 0.5], [40, 0])

  const words = ['The', 'operating', 'system', 'for', 'your', 'whole', 'life.']

  return (
    <section ref={ref} className="relative overflow-hidden pb-24 pt-36 md:pt-44">
      <StarField className="absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.14),transparent_65%)]" />
      <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 text-center">
        <motion.a
          href="#copilot"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease }}
          className="group inline-flex items-center gap-2 whitespace-nowrap border-b border-primary/40 pb-1 text-sm font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
        >
          <Sparkles className="size-3.5 text-primary" />
          <span>Meet the new voice copilot</span>
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </motion.a>

        <h1 className="font-display mt-8 max-w-4xl text-balance text-5xl font-semibold leading-[1.02] md:text-7xl">
          {words.map((word, i) => (
            <motion.span
              key={word + i}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.08 + i * 0.045, ease }}
              className={i >= 5 ? 'text-shimmer mr-[0.22em] inline-block' : 'mr-[0.22em] inline-block'}
            >
              {word}
            </motion.span>
          ))}
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.36, ease }}
          className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground"
        >
          Tasks, habits, goals, clients, money, and notes in one calm command center. Navigate it all by voice with a copilot
          that knows your day.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.46, ease }}
          className="mt-10 flex flex-col gap-3 sm:flex-row"
        >
          <Button asChild size="lg" className="h-12 whitespace-nowrap rounded-xl px-6 text-base shadow-[0_0_32px_-8px_hsl(var(--primary)/0.65)]">
            <Link href="/signup">
              Start your workspace
              <ArrowRight className="size-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="secondary" className="h-12 whitespace-nowrap rounded-xl px-6 text-base">
            <Link href="/login">I already have an account</Link>
          </Button>
        </motion.div>

        <motion.div
          style={{ rotateX, scale, y, transformPerspective: 1400 }}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.55, ease }}
          className="mt-16 w-full"
        >
          <ProductPreview />
        </motion.div>
      </div>
    </section>
  )
}
