import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  CalendarDays,
  CheckCircle2,
  Command,
  Inbox,
  Layers,
  Mic,
  Sparkles,
  Wallet,
} from 'lucide-react';

interface LandingPageProps {
  onGetStarted: () => void;
  onSignIn: () => void;
}

const EASE = [0.16, 1, 0.3, 1] as const;

const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 18, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  transition: { duration: 0.8, delay, ease: EASE },
});

const MODULES = ['Tasks', 'Calendar', 'Finance', 'Habits', 'Projects', 'Goals', 'CRM', 'Health', 'Vault', 'Weekly reset'];

const FEATURES = [
  {
    icon: Bot,
    title: 'An assistant that acts',
    body: 'Talk or type. ORYN drafts tasks, logs expenses and schedules focus blocks straight into your workspace.',
    span: 'md:col-span-2',
  },
  {
    icon: Command,
    title: 'Keyboard-first',
    body: 'Command palette, quick capture and single-key navigation everywhere.',
    span: '',
  },
  {
    icon: Wallet,
    title: 'Money, in context',
    body: 'Budgets and cash flow sit next to the plans they fund.',
    span: '',
  },
  {
    icon: BarChart3,
    title: 'Signals, not noise',
    body: 'Streaks, trends and weekly reviews turn activity into direction you can read at a glance.',
    span: 'md:col-span-2',
  },
];

const PreviewMock: React.FC = () => (
  <div className="oryn-border-glow rounded-2xl">
    <div className="relative overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-shell)] p-2 shadow-[0_40px_120px_-30px_rgba(76,141,255,0.35)]">
      <div className="flex gap-2">
        <div className="hidden w-44 shrink-0 flex-col gap-1 p-2 sm:flex">
          <div className="mb-2 flex items-center gap-2">
            <span className="h-5 w-5 rounded-md bg-[var(--accent-primary)]" />
            <span className="text-xs font-semibold text-[var(--text-primary)]">ORYN</span>
          </div>
          {[CheckCircle2, Inbox, CalendarDays, Wallet, Layers].map((Icon, i) => (
            <div
              key={i}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] ${
                i === 0 ? 'bg-[var(--bg-active)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {['Command center', 'Inbox', 'Calendar', 'Finance', 'Projects'][i]}
            </div>
          ))}
        </div>
        <div className="flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Focus hours', '32.5h', '+12%'],
              ['Tasks closed', '148', '+8%'],
              ['Net this month', '$2,340', '+4%'],
              ['Habit streak', '21d', 'best'],
            ].map(([label, value, delta], i) => (
              <motion.div
                key={label}
                {...rise(0.6 + i * 0.08)}
                className="rounded-lg border border-[var(--border-default)] bg-gradient-to-t from-[var(--accent-primary-soft)] to-transparent p-3"
              >
                <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">{value}</div>
                <div className="mt-1 text-[11px] text-[var(--accent-primary-hover)]">{delta}</div>
              </motion.div>
            ))}
          </div>
          <div className="mt-3 h-36 rounded-lg border border-[var(--border-default)] p-3">
            <svg viewBox="0 0 400 100" className="h-full w-full" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="lp-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <motion.path
                d="M0,80 C40,70 60,40 100,48 C140,56 160,20 200,26 C240,32 260,60 300,44 C340,28 360,14 400,10 L400,100 L0,100 Z"
                fill="url(#lp-area)"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 1.2, delay: 1 }}
              />
              <motion.path
                d="M0,80 C40,70 60,40 100,48 C140,56 160,20 200,26 C240,32 260,60 300,44 C340,28 360,14 400,10"
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="2"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.6, delay: 0.8, ease: EASE }}
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  </div>
);

export const LandingPage: React.FC<LandingPageProps> = ({ onGetStarted, onSignIn }) => (
  <div className="relative min-h-screen overflow-x-hidden bg-[var(--bg-shell)] font-sans text-[var(--text-primary)]">
    <div className="oryn-grid-bg pointer-events-none absolute inset-x-0 top-0 h-[900px]" aria-hidden="true" />
    <div className="oryn-beam pointer-events-none absolute inset-x-0 top-0 h-[700px]" aria-hidden="true" />

    <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--text-on-accent)]">
          <span className="h-3 w-3 rounded-full border-2 border-current" />
        </span>
        <span className="text-sm font-semibold tracking-tight">ORYN</span>
      </div>
      <nav className="hidden items-center gap-8 text-sm text-[var(--text-muted)] md:flex" aria-label="Primary">
        <a href="#features" className="transition-colors hover:text-[var(--text-primary)]">Features</a>
        <a href="#assistant" className="transition-colors hover:text-[var(--text-primary)]">Assistant</a>
        <a href="#modules" className="transition-colors hover:text-[var(--text-primary)]">Modules</a>
      </nav>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex min-h-[44px] cursor-pointer items-center whitespace-nowrap rounded-lg px-3 text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] sm:h-9 sm:min-h-0"
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={onGetStarted}
          className="oryn-btn-primary inline-flex min-h-[44px] cursor-pointer items-center whitespace-nowrap rounded-lg px-4 text-sm font-medium sm:h-9 sm:min-h-0"
        >
          Get started
        </button>
      </div>
    </header>

    <main className="relative z-10">
      <section className="mx-auto flex max-w-6xl flex-col items-center px-6 pb-20 pt-16 text-center md:pt-24">
        <motion.a
          {...rise(0)}
          href="#assistant"
          className="inline-flex items-center gap-2 whitespace-nowrap border-b border-[var(--accent-primary-border)] pb-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary-hover)]" />
          New: voice mode for the ORYN assistant
          <ArrowRight className="h-3 w-3" />
        </motion.a>
        <motion.h1
          {...rise(0.1)}
          className="font-display mt-6 max-w-4xl text-balance text-5xl font-semibold leading-[1.05] tracking-[-0.035em] md:text-7xl"
        >
          The operating system <span className="oryn-text-shine">for your whole life</span>
        </motion.h1>
        <motion.p
          {...rise(0.2)}
          className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-[var(--text-muted)] md:text-lg"
        >
          Tasks, money, habits, projects and people in one calm workspace, with an AI assistant that
          turns what you say into what gets done.
        </motion.p>
        <motion.div {...rise(0.3)} className="mt-9 flex flex-col items-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={onGetStarted}
            className="oryn-btn-primary group flex h-11 cursor-pointer items-center gap-2 rounded-xl px-6 text-sm font-medium"
          >
            Start for free
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>
          <button
            type="button"
            onClick={onSignIn}
            className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-6 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            I already have an account
          </button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 60, rotateX: 18 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={{ duration: 1.2, delay: 0.4, ease: EASE }}
          style={{ transformPerspective: 1400 }}
          className="mt-16 w-full max-w-5xl text-left"
        >
          <PreviewMock />
        </motion.div>
      </section>

      <section id="modules" className="border-y border-[var(--border-subtle)] py-6" aria-label="Modules">
        <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_15%,#000_85%,transparent)]">
          <div className="oryn-marquee gap-12">
            {[...MODULES, ...MODULES].map((m, i) => (
              <span key={i} className="flex shrink-0 items-center gap-12 text-sm font-medium text-[var(--text-faint)]">
                {m}
                <span className="h-1 w-1 bg-[var(--border-strong)]" aria-hidden="true" />
              </span>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-6 py-24">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--accent-primary-hover)]">Why ORYN</p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-[-0.02em] md:text-5xl">
            One ledger for everything you run.
          </h2>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.article
              key={f.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-80px' }}
              transition={{ duration: 0.7, delay: i * 0.08, ease: EASE }}
              whileHover={{ y: -4 }}
              className={`group relative overflow-hidden rounded-2xl border border-[var(--border-default)] bg-gradient-to-b from-[var(--bg-surface)] to-[var(--bg-shell)] p-6 ${f.span}`}
            >
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent-primary)] to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary-hover)]">
                <f.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--text-muted)]">{f.body}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section id="assistant" className="mx-auto max-w-6xl px-6 pb-24">
        <div className="relative overflow-hidden rounded-3xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-6 py-16 text-center md:px-16">
          <div className="oryn-beam pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="absolute inset-0 rounded-full border border-[var(--accent-primary)]"
                initial={{ scale: 0.6, opacity: 0.6 }}
                animate={{ scale: 1.8, opacity: 0 }}
                transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.8, ease: 'easeOut' }}
              />
            ))}
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--text-on-accent)] shadow-[var(--accent-glow)]">
              <Mic className="h-6 w-6" />
            </span>
          </div>
          <h2 className="relative mt-8 text-balance text-3xl font-semibold tracking-[-0.02em] md:text-4xl">
            {'"Move gym to 7am and log $14 for lunch."'}
          </h2>
          <p className="relative mx-auto mt-4 max-w-lg text-pretty leading-relaxed text-[var(--text-muted)]">
            Say it once. The assistant proposes the changes, you approve, and the workspace updates.
          </p>
          <button
            type="button"
            onClick={onGetStarted}
            className="oryn-btn-primary relative mt-8 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-6 text-sm font-medium"
          >
            Open your workspace
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    </main>

    <footer className="border-t border-[var(--border-subtle)] py-8 text-center text-xs text-[var(--text-faint)]">
      ORYN — Personal operations, calmly run.
    </footer>
  </div>
);

export default LandingPage;
