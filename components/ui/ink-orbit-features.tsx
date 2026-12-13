"use client"

import { useState } from "react"
import { motion, useReducedMotion } from "motion/react"
import { Activity, ArrowUpRight, Check, Command, Layers3, Sparkles, Target } from "lucide-react"
import { cn } from "@/lib/utils"

type FeatureCopy = { title: string; description: string }

export type InkOrbitFeaturesProps = {
  theme?: "light" | "dark" | "auto"
  brand?: string
  tag?: string
  title?: string
  collaboration?: Partial<FeatureCopy>
  reports?: Partial<FeatureCopy>
  integrations?: Partial<FeatureCopy> & { tools?: string[] }
  insights?: Partial<FeatureCopy> & { values?: number[]; forecastFrom?: number }
  className?: string
}

const defaultTools = ["Tasks", "Vault", "Study", "Goals"]
const defaultValues = [24, 29, 27, 35, 33, 42, 39, 47, 45, 54, 59, 66]

function Reveal({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

function FlowDiagram({ brand, reduce }: { brand: string; reduce: boolean }) {
  const people = [
    { x: 48, y: 42, label: "Capture" },
    { x: 104, y: 22, label: "Reflect" },
    { x: 158, y: 48, label: "Plan" },
    { x: 60, y: 112, label: "Study" },
    { x: 158, y: 126, label: "Build" },
  ]
  const left = "M120 82 C185 82 204 91 260 91"
  const right = "M380 91 C420 91 426 91 464 91"
  return (
    <svg viewBox="0 0 640 178" className="w-full" role="img" aria-label="Your actions flow into one connected personal system">
      <defs>
        <radialGradient id="oryn-flow-glow"><stop stopColor="var(--io-accent)" stopOpacity=".16" /><stop offset="1" stopColor="var(--io-accent)" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="320" cy="90" rx="230" ry="100" fill="url(#oryn-flow-glow)" />
      {people.map((p, i) => (
        <g key={p.label}>
          <path d={`M${p.x + 8} ${p.y + 8} L104 84`} stroke="var(--io-line-strong)" strokeDasharray="3 5" fill="none" />
          <circle cx={p.x + 8} cy={p.y + 8} r="12" fill="var(--io-panel)" stroke="var(--io-line-strong)" />
          <text x={p.x + 8} y={p.y + 11} textAnchor="middle" fontSize="8" fill="var(--io-muted)">{["＋", "↻", "◎", "▤", "↗"][i]}</text>
        </g>
      ))}
      <rect x="91" y="70" width="30" height="30" rx="7" fill="var(--io-panel)" stroke="var(--io-line-strong)" />
      <path d="M98 92V78h4l8 10V78h4v14h-4l-8-10v10z" fill="var(--io-ink)" />
      <path d={left} stroke="var(--io-line-strong)" strokeWidth="1.4" fill="none" />
      <path d={right} stroke="var(--io-line-strong)" strokeWidth="1.4" fill="none" />
      {!reduce && <><circle r="3" fill="var(--io-accent)"><animateMotion dur="2.4s" repeatCount="indefinite" path={left} /></circle><circle r="3" fill="var(--io-accent)"><animateMotion dur="2.8s" begin=".7s" repeatCount="indefinite" path={right} /></circle></>}
      <rect x="260" y="67" width="120" height="48" rx="8" fill="var(--io-panel)" stroke="var(--io-line-strong)" />
      <rect x="268" y="75" width="32" height="32" rx="6" fill="var(--io-accent-soft)" />
      <path d="M275 100V82h4l9 11V82h4v18h-4l-9-11v11z" fill="var(--io-accent)" />
      <text x="308" y="87" fontSize="8" letterSpacing="1.2" fill="var(--io-muted)" fontWeight="700">{brand.toUpperCase().slice(0, 12)}</text>
      <text x="308" y="101" fontSize="7" fill="var(--io-faint)">PERSONAL OS</text>
      {[0, 1, 2].map((n) => (
        <g key={n} transform={`translate(${464 + n * 12} ${45 - n * 8})`} opacity={1 - n * .22}>
          <rect width="126" height="92" rx="4" fill="var(--io-panel)" stroke="var(--io-line-strong)" />
          {n === 0 && <>
            <text x="10" y="16" fontSize="7" fill="var(--io-muted)">YOUR SYSTEM</text>
            <rect x="10" y="25" width="70" height="5" rx="2" fill="var(--io-ink)" opacity=".65" />
            {[0, 1, 2].map((k) => <g key={k}><rect x="10" y={39 + k * 14} width="8" height="8" rx="2" fill="var(--io-accent)" opacity=".7" /><rect x="24" y={41 + k * 14} width={72 - k * 12} height="4" rx="2" fill="var(--io-line-strong)" /></g>)}
          </>}
        </g>
      ))}
    </svg>
  )
}

function IntegrationDiagram({ tools, reduce }: { tools: string[]; reduce: boolean }) {
  const [active, setActive] = useState(0)
  return (
    <div className="relative mt-2">
      <svg viewBox="0 0 300 150" className="w-full" role="img" aria-label="Tasks, vault, study and goals connected through ORYN">
        {[{ x: 66, y: 34 }, { x: 66, y: 116 }, { x: 234, y: 34 }, { x: 234, y: 116 }].map((p, i) => (
          <path key={i} d={`M150 75 L${p.x} ${p.y}`} stroke={active === i ? "var(--io-accent)" : "var(--io-line-strong)"} strokeWidth={active === i ? 1.8 : 1.1} strokeDasharray="4 5" fill="none" />
        ))}
        <rect x="132" y="57" width="36" height="36" rx="8" fill="var(--io-accent-soft)" stroke="var(--io-accent)" />
        <path d="M141 84V66h4l10 12V66h4v18h-4l-10-12v12z" fill="var(--io-accent)" />
        {tools.slice(0, 4).map((tool, i) => {
          const p = [{ x: 66, y: 34 }, { x: 66, y: 116 }, { x: 234, y: 34 }, { x: 234, y: 116 }][i]
          return <g key={tool} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} tabIndex={0} role="button" aria-label={`Highlight ${tool}`} className="cursor-pointer">
            <rect x={p.x - 17} y={p.y - 17} width="34" height="34" rx="7" fill={active === i ? "var(--io-accent-soft)" : "var(--io-panel)"} stroke={active === i ? "var(--io-accent)" : "var(--io-line-strong)"} />
            <text x={p.x} y={p.y + 3} textAnchor="middle" fontSize="8" fill="var(--io-ink)">{["✓", "▤", "⌘", "◎"][i]}</text>
            <text x={p.x} y={p.y + (p.y < 75 ? -24 : 29)} textAnchor="middle" fontSize="8" fill="var(--io-muted)">{tool}</text>
          </g>
        })}
        {!reduce && <circle r="3" fill="var(--io-accent)"><animateMotion dur="1.8s" repeatCount="indefinite" path={`M150 75 L${[{ x: 66, y: 34 }, { x: 66, y: 116 }, { x: 234, y: 34 }, { x: 234, y: 116 }][active].x} ${[{ x: 66, y: 34 }, { x: 66, y: 116 }, { x: 234, y: 34 }, { x: 234, y: 116 }][active].y}`} /></circle>}
      </svg>
      <div className="text-center font-mono text-[9px] uppercase tracking-[.18em] text-[var(--io-faint)]">{tools[active] ?? "Workspace"} connected</div>
    </div>
  )
}

function InsightDiagram({ values, forecastFrom, reduce }: { values: number[]; forecastFrom: number; reduce: boolean }) {
  const [point, setPoint] = useState(values.length - 1)
  const width = 300
  const height = 130
  const min = Math.min(...values)
  const max = Math.max(...values)
  const coords = values.map((v, i) => [14 + i / (values.length - 1) * (width - 28), height - 14 - (v - min) / (max - min || 1) * (height - 30)])
  const path = coords.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")
  const active = coords[point] ?? coords[coords.length - 1]
  return <div className="mt-2">
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full touch-pan-y" role="img" aria-label="Illustrative progress trend and forecast">
      {[.25, .5, .75].map((v) => <line key={v} x1="14" x2="286" y1={height * v} y2={height * v} stroke="var(--io-line)" />)}
      <path d={path} fill="none" stroke="var(--io-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={reduce ? "0" : "420"} className={reduce ? "" : "io-chart-line"} />
      <line x1={coords[Math.max(0, Math.min(coords.length - 1, forecastFrom))][0]} x2={coords[Math.max(0, Math.min(coords.length - 1, forecastFrom))][0]} y1="10" y2="116" stroke="var(--io-line-strong)" strokeDasharray="3 4" />
      <text x={coords[Math.max(0, Math.min(coords.length - 1, forecastFrom))][0] - 4} y="12" textAnchor="end" fontSize="7" fill="var(--io-faint)">PROJECTION</text>
      <line x1={active[0]} x2={active[0]} y1="14" y2="116" stroke="var(--io-accent)" opacity=".35" />
      <circle cx={active[0]} cy={active[1]} r="4" fill="var(--io-accent)" stroke="var(--io-panel)" strokeWidth="2" />
      <rect x={Math.max(8, Math.min(232, active[0] - 30))} y={Math.max(18, active[1] - 25)} width="60" height="16" rx="3" fill="var(--io-ink)" />
      <text x={Math.max(38, Math.min(262, active[0]))} y={Math.max(29, active[1] - 14)} textAnchor="middle" fontSize="8" fill="var(--io-page)">PERIOD {point + 1}</text>
      <rect x="8" y="8" width="284" height="112" fill="transparent" onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * width; setPoint(coords.reduce((best, p, i) => Math.abs(p[0] - x) < Math.abs(coords[best][0] - x) ? i : best, 0)) }} onPointerLeave={() => setPoint(values.length - 1)} />
    </svg>
    <div className="flex justify-between px-1 font-mono text-[9px] uppercase tracking-wider text-[var(--io-faint)]"><span>Recorded activity</span><span>Forecast</span></div>
  </div>
}

export default function InkOrbitFeatures({
  theme = "dark",
  brand = "ORYN",
  tag = "One connected system",
  title = "Your life, *in one orbit*.",
  collaboration = {},
  reports = {},
  integrations = {},
  insights = {},
  className,
}: InkOrbitFeaturesProps) {
  const reduce = Boolean(useReducedMotion())
  const copy = {
    collaboration: {
      title: "Everything works together",
      description: "Capture an idea, connect it to an area of life, and turn it into a real next action. Nothing lives in isolation.",
      ...collaboration,
    },
    reports: {
      title: "A record of how you grow",
      description: "Your plans, attempts, completed work and reflections build a clearer picture of your progress over time.",
      ...reports,
    },
    integrations: {
      title: "One system. Every domain.",
      description: "Move between the work that matters without splitting your attention across disconnected tools.",
      ...integrations,
    },
    insights: {
      title: "See the direction, not just the day",
      description: "Patterns in your activity make consistency, momentum and areas needing attention easier to recognise.",
      ...insights,
      values: insights.values?.length && insights.values.length > 1 ? insights.values : defaultValues,
      forecastFrom: insights.forecastFrom ?? 8,
    },
  }
  const tools = integrations.tools ?? defaultTools
  const titleLines = title.split("\n")
  const titleParts = titleLines.map((line) => line.split("*"))
  return (
    <section className={cn("ink-orbit relative overflow-hidden py-24 sm:py-28", className)} data-theme={theme}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="mx-auto mb-14 max-w-2xl text-center sm:mb-16">
          <div className="mb-5 inline-flex items-center gap-2 border border-[var(--io-border)] bg-[var(--io-panel)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[.2em] text-[var(--io-muted)]">
            <span className="size-1.5 rounded-full bg-[var(--io-accent)] shadow-[0_0_12px_var(--io-accent)]" />{tag}
          </div>
          <h2 className="font-display text-balance text-4xl font-medium tracking-tight text-[var(--io-ink)] sm:text-5xl md:text-6xl">
            {titleParts.map((parts, i) => <span key={i} className="block">{parts.map((part, j) => <span key={j} className={j % 2 ? "text-[var(--io-muted)]" : ""}>{part}</span>)}</span>)}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-[var(--io-muted)] sm:text-base">A single place to capture, organise, execute and understand the things that shape your life.</p>
        </Reveal>

        <div className="grid gap-5 md:grid-cols-2">
          <Reveal className="md:col-span-2">
            <article className="io-card overflow-hidden">
              <div className="grid items-center gap-5 lg:grid-cols-[1.15fr_.85fr]">
                <div className="order-2 px-5 pb-6 sm:px-7 lg:order-1 lg:py-8">
                  <div className="mb-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.18em] text-[var(--io-faint)]"><Layers3 className="size-3.5" /> Capture → Anchor → Execute</div>
                  <h3 className="font-display text-xl font-semibold text-[var(--io-ink)] sm:text-2xl">{copy.collaboration.title}</h3>
                  <p className="mt-2 max-w-lg text-sm leading-6 text-[var(--io-muted)]">{copy.collaboration.description}</p>
                  <div className="mt-5 flex flex-wrap gap-2">{["Second Brain", "Life Pillars", "Core OS", "Reflection"].map((s) => <span key={s} className="border border-[var(--io-border)] px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-[var(--io-muted)]">{s}</span>)}</div>
                </div>
                <div className="order-1 flex min-h-48 items-center border-b border-[var(--io-border)] bg-[radial-gradient(ellipse_at_center,var(--io-glow),transparent_68%)] px-2 py-5 sm:px-5 lg:order-2 lg:min-h-64 lg:border-b-0 lg:border-l"><FlowDiagram brand={brand} reduce={reduce} /></div>
              </div>
              <div className="grid gap-4 border-t border-[var(--io-border)] bg-[var(--io-panel)]/60 px-5 py-5 sm:grid-cols-2 sm:px-7">
                <div><div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[var(--io-ink)]"><Command className="size-3.5 text-[var(--io-accent)]" /> {copy.reports.title}</div><p className="text-xs leading-5 text-[var(--io-muted)]">{copy.reports.description}</p></div>
                <div className="flex items-center gap-3 sm:justify-end"><div className="flex -space-x-2">{[0,1,2].map((i) => <span key={i} className="grid size-8 place-items-center rounded-full border-2 border-[var(--io-page)] bg-[var(--io-panel)] text-[var(--io-accent)]"><Check className="size-3.5" /></span>)}</div><span className="max-w-40 text-[10px] leading-4 text-[var(--io-faint)]">Small actions accumulate into meaningful progress.</span></div>
              </div>
            </article>
          </Reveal>

          <Reveal>
            <article className="io-card flex h-full flex-col p-5 sm:p-7">
              <div className="mb-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.18em] text-[var(--io-faint)]"><Activity className="size-3.5" /> Connected domains</div>
              <h3 className="font-display text-xl font-semibold text-[var(--io-ink)]">{copy.integrations.title}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--io-muted)]">{copy.integrations.description}</p>
              <IntegrationDiagram tools={tools} reduce={reduce} />
            </article>
          </Reveal>

          <Reveal>
            <article className="io-card flex h-full flex-col p-5 sm:p-7">
              <div className="mb-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.18em] text-[var(--io-faint)]"><Sparkles className="size-3.5" /> Intelligence layer</div>
              <h3 className="font-display text-xl font-semibold text-[var(--io-ink)]">{copy.insights.title}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--io-muted)]">{copy.insights.description}</p>
              <InsightDiagram values={copy.insights.values} forecastFrom={copy.insights.forecastFrom} reduce={reduce} />
              <div className="mt-3 flex items-center justify-between border-t border-[var(--io-border)] pt-3 text-[10px] text-[var(--io-faint)]"><span className="flex items-center gap-1.5"><Target className="size-3.5" /> Activity patterns</span><span className="flex items-center gap-1">Direction <ArrowUpRight className="size-3" /></span></div>
            </article>
          </Reveal>
        </div>
      </div>
      <style jsx global>{`
        .ink-orbit { --io-page:#08090b;--io-panel:#111317;--io-border:rgba(255,255,255,.09);--io-line:rgba(255,255,255,.07);--io-line-strong:rgba(255,255,255,.2);--io-ink:#f0f1f3;--io-muted:#969ba5;--io-faint:#656b76;--io-accent:#e0a94f;--io-accent-soft:rgba(224,169,79,.12);--io-glow:rgba(224,169,79,.11); color:var(--io-ink); background:radial-gradient(ellipse at 50% 0%,rgba(224,169,79,.055),transparent 48%),var(--io-page); }
        .ink-orbit[data-theme="light"] { --io-page:#f3f3f2;--io-panel:#fff;--io-border:rgba(0,0,0,.1);--io-line:rgba(0,0,0,.06);--io-line-strong:rgba(0,0,0,.2);--io-ink:#171717;--io-muted:#686868;--io-faint:#999;--io-accent:#9a681d;--io-accent-soft:rgba(154,104,29,.1);--io-glow:rgba(154,104,29,.08); }
        .ink-orbit[data-theme="auto"] { color-scheme: light dark; }
        @media(prefers-color-scheme:light){.ink-orbit[data-theme="auto"]{--io-page:#f3f3f2;--io-panel:#fff;--io-border:rgba(0,0,0,.1);--io-line:rgba(0,0,0,.06);--io-line-strong:rgba(0,0,0,.2);--io-ink:#171717;--io-muted:#686868;--io-faint:#999;--io-accent:#9a681d;--io-accent-soft:rgba(154,104,29,.1);--io-glow:rgba(154,104,29,.08)}}
        .io-card { position:relative; overflow:hidden; border:1px solid var(--io-border); background:linear-gradient(145deg,var(--io-panel),color-mix(in srgb,var(--io-panel),var(--io-page) 30%)); transition:border-color .3s,transform .4s,box-shadow .4s; }
        .io-card:hover { border-color:var(--io-line-strong); transform:translateY(-3px); box-shadow:0 18px 50px rgba(0,0,0,.18); }
        .io-chart-line { stroke-dasharray:420;stroke-dashoffset:420;animation:io-draw 1.8s cubic-bezier(.2,.7,.2,1) .2s forwards; }
        @keyframes io-draw { to { stroke-dashoffset:0; } }
        @media(prefers-reduced-motion:reduce){.io-card,.io-chart-line{transition:none!important;animation:none!important;transform:none!important}.io-chart-line{stroke-dashoffset:0}}
      `}</style>
    </section>
  )
}
