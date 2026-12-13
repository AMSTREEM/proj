'use client'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Loader2, Mic, MicOff, Send, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/components/oryn/auth-provider'
import type { OrbState } from '@/components/oryn/voice-orb'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import type {
  ClientStage,
  DomainType,
  FinanceEntryType,
  FinanceTxType,
  HabitPolarity,
  ProjectKind,
  ProjectQuarter,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  VaultKind,
  VaultStatus,
} from '@/lib/oryn/types'
import { cn } from '@/lib/utils'
import { PageContainer, PageHeader } from './shared'

const VoiceOrb = dynamic(() => import('@/components/oryn/voice-orb').then((m) => m.VoiceOrb), { ssr: false })

interface AssistantAction {
  type: string
  payload: Record<string, unknown>
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  appliedActions?: string[]
  error?: boolean
}

type SpeechRecognitionLike = {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

const SUGGESTIONS = [
  "What's left for me today?",
  'Summarize my habits and monthly cash flow',
  'Add a high-priority task to send the client invoice tomorrow',
  'Capture an idea in my vault about weekly deep-work blocks',
]

export function AssistantView() {
  const { user } = useAuth()
  const router = useRouter()
  const {
    data,
    today,
    addTask,
    updateTask,
    removeTask,
    addHabit,
    toggleHabit,
    removeHabit,
    addProject,
    updateProject,
    removeProject,
    addClient,
    updateClient,
    removeClient,
    addFinance,
    removeFinance,
    addVault,
    updateVault,
    removeVault,
  } = useWorkspace()

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [orbState, setOrbState] = useState<OrbState>('idle')
  const [shareContext, setShareContext] = useState(true)
  const [speakReplies, setSpeakReplies] = useState(true)
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const speechSupported = useSyncExternalStore(
    () => () => {},
    () => {
      const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
      return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
    },
    () => false,
  )

  const levelRef = useRef(0)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const meterRafRef = useRef<number>(0)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, busy])

  const stopMeter = useCallback(() => {
    if (meterRafRef.current) cancelAnimationFrame(meterRafRef.current)
    meterRafRef.current = 0
    levelRef.current = 0
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop())
    mediaStreamRef.current = null
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {})
    }
    audioCtxRef.current = null
  }, [])

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop()
    } catch {
      // ignore
    }
    recognitionRef.current = null
    setListening(false)
    stopMeter()
    setOrbState((prev) => (prev === 'listening' ? 'idle' : prev))
  }, [stopMeter])

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setOrbState((prev) => (prev === 'speaking' ? 'idle' : prev))
  }, [])

  useEffect(() => {
    return () => {
      stopListening()
      stopSpeaking()
    }
  }, [stopListening, stopSpeaking])

  const speakText = useCallback(
    (text: string) => {
      if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) return
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = 1.02
      utterance.onstart = () => setOrbState('speaking')
      utterance.onend = () => setOrbState('idle')
      utterance.onerror = () => setOrbState('idle')
      window.speechSynthesis.speak(utterance)
    },
    [speakReplies],
  )

  const executeActions = useCallback(
    async (actions: AssistantAction[]): Promise<string[]> => {
      const applied: string[] = []
      for (const action of actions) {
        const p = action.payload ?? {}
        try {
          switch (action.type) {
            case 'create_task': {
              const title = String(p.title ?? '').trim()
              if (!title) break
              await addTask({
                title,
                domain: (['life', 'student', 'agency'].includes(String(p.domain)) ? p.domain : 'life') as DomainType,
                priority: (['now', 'high', 'normal', 'quick'].includes(String(p.priority)) ? p.priority : 'normal') as TaskPriority,
                status: (['todo', 'doing', 'done'].includes(String(p.status)) ? p.status : 'todo') as TaskStatus,
                dueDate: typeof p.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.dueDate) ? p.dueDate : today,
                areaId: typeof p.areaId === 'string' && p.areaId ? p.areaId : 'life',
                isExam: Boolean(p.isExam),
              })
              applied.push(`Created task "${title}"`)
              break
            }
            case 'update_task': {
              const existing = data.tasks.find((t) => t.id === p.id)
              if (!existing) break
              await updateTask({
                ...existing,
                ...(typeof p.title === 'string' && p.title.trim() ? { title: p.title.trim() } : {}),
                ...(p.status && ['todo', 'doing', 'done'].includes(String(p.status)) ? { status: p.status as TaskStatus } : {}),
                ...(p.priority && ['now', 'high', 'normal', 'quick'].includes(String(p.priority))
                  ? { priority: p.priority as TaskPriority }
                  : {}),
                ...(typeof p.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.dueDate) ? { dueDate: p.dueDate } : {}),
              })
              applied.push(`Updated task "${existing.title}"`)
              break
            }
            case 'complete_task': {
              const existing = data.tasks.find((t) => t.id === p.id)
              if (!existing) break
              await updateTask({ ...existing, status: 'done' })
              applied.push(`Completed "${existing.title}"`)
              break
            }
            case 'delete_task': {
              const existing = data.tasks.find((t) => t.id === p.id)
              if (!existing) break
              await removeTask(existing.id)
              applied.push(`Deleted task "${existing.title}"`)
              break
            }
            case 'create_habit': {
              const title = String(p.title ?? '').trim()
              if (!title) break
              await addHabit({
                title,
                category: typeof p.category === 'string' && p.category.trim() ? p.category.trim() : 'General',
                polarity: p.polarity === 'bad' ? ('bad' as HabitPolarity) : 'good',
                targetDaysPerMonth: Number(p.targetDaysPerMonth) > 0 ? Math.min(31, Number(p.targetDaysPerMonth)) : 20,
              })
              applied.push(`Created habit "${title}"`)
              break
            }
            case 'toggle_habit': {
              const existing = data.habits.find((h) => h.id === p.id)
              if (!existing) break
              const date = typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : today
              await toggleHabit(existing, date)
              applied.push(`Toggled habit "${existing.title}"`)
              break
            }
            case 'delete_habit': {
              const existing = data.habits.find((h) => h.id === p.id)
              if (!existing) break
              await removeHabit(existing.id)
              applied.push(`Deleted habit "${existing.title}"`)
              break
            }
            case 'create_project': {
              const title = String(p.title ?? '').trim()
              if (!title) break
              const steps = Array.isArray(p.actionSteps) ? p.actionSteps.map(String).filter(Boolean).slice(0, 15) : []
              await addProject({
                kind: (['goal', 'project', 'milestone'].includes(String(p.kind)) ? p.kind : 'goal') as ProjectKind,
                title,
                domain: 'life',
                areaId: 'life',
                quarter: (['Q1', 'Q2', 'Q3', 'Q4', '2027'].includes(String(p.quarter)) ? p.quarter : 'Q1') as ProjectQuarter,
                status: 'in_progress',
                actionSteps: steps,
                actionStepIds: steps.map(() => crypto.randomUUID()),
                completedActionStepIds: [],
                dueDate: today,
              })
              applied.push(`Created goal "${title}"`)
              break
            }
            case 'update_project': {
              const existing = data.projects.find((g) => g.id === p.id)
              if (!existing) break
              if (p.status && ['not_started', 'in_progress', 'on_hold', 'completed'].includes(String(p.status))) {
                await updateProject({ ...existing, status: p.status as ProjectStatus })
                applied.push(`Updated goal "${existing.title}"`)
              }
              break
            }
            case 'delete_project': {
              const existing = data.projects.find((g) => g.id === p.id)
              if (!existing) break
              await removeProject(existing.id)
              applied.push(`Deleted goal "${existing.title}"`)
              break
            }
            case 'create_client': {
              const name = String(p.name ?? '').trim()
              if (!name) break
              await addClient({
                name,
                company: typeof p.company === 'string' ? p.company.trim() : '',
                serviceType: typeof p.serviceType === 'string' ? p.serviceType.trim() : '',
                stage: 'lead',
                monthlyValue: Math.max(0, Number(p.monthlyValue) || 0),
                nextAction: typeof p.nextAction === 'string' ? p.nextAction.trim() : '',
                nextActionDate: today,
              })
              applied.push(`Added client "${name}"`)
              break
            }
            case 'update_client': {
              const existing = data.clients.find((c) => c.id === p.id)
              if (!existing) break
              await updateClient({
                ...existing,
                ...(p.stage && ['lead', 'discovery', 'proposal', 'active', 'completed'].includes(String(p.stage))
                  ? { stage: p.stage as ClientStage }
                  : {}),
                ...(typeof p.nextAction === 'string' ? { nextAction: p.nextAction.trim() } : {}),
              })
              applied.push(`Updated client "${existing.name}"`)
              break
            }
            case 'delete_client': {
              const existing = data.clients.find((c) => c.id === p.id)
              if (!existing) break
              await removeClient(existing.id)
              applied.push(`Deleted client "${existing.name}"`)
              break
            }
            case 'create_finance': {
              const title = String(p.title ?? '').trim()
              const amount = Math.abs(Number(p.amount))
              if (!title || !Number.isFinite(amount) || amount <= 0) break
              const entryType = (['transaction', 'account', 'subscription'].includes(String(p.entryType))
                ? p.entryType
                : 'transaction') as FinanceEntryType
              const txType = (
                entryType === 'account'
                  ? 'balance'
                  : entryType === 'subscription'
                    ? 'expense'
                    : p.txType === 'income'
                      ? 'income'
                      : 'expense'
              ) as FinanceTxType
              await addFinance({
                entryType,
                title,
                amount,
                txType,
                category: typeof p.category === 'string' && p.category.trim() ? p.category.trim() : 'General',
                accountName: '',
                date: today,
                cadence: entryType === 'subscription' ? 'monthly' : undefined,
              })
              applied.push(`Logged ${entryType} "${title}"`)
              break
            }
            case 'delete_finance': {
              const existing = data.finance.find((f) => f.id === p.id)
              if (!existing) break
              await removeFinance(existing.id)
              applied.push(`Deleted finance entry "${existing.title}"`)
              break
            }
            case 'create_vault': {
              const title = String(p.title ?? '').trim()
              if (!title) break
              const kind = (['inbox', 'note', 'idea', 'resource', 'book', 'journal', 'health', 'contact'].includes(String(p.kind))
                ? p.kind
                : 'inbox') as VaultKind
              await addVault({
                kind,
                title,
                body: typeof p.body === 'string' ? p.body : '',
                url: typeof p.url === 'string' ? p.url : undefined,
                topic: '',
                areaId: 'life',
                favorite: false,
                status: 'to_review',
              })
              applied.push(`Captured "${title}" in Vault`)
              break
            }
            case 'update_vault': {
              const existing = data.vault.find((v) => v.id === p.id)
              if (!existing) break
              await updateVault({
                ...existing,
                ...(typeof p.favorite === 'boolean' ? { favorite: p.favorite } : {}),
                ...(p.status && ['to_review', 'active', 'archived'].includes(String(p.status))
                  ? { status: p.status as VaultStatus }
                  : {}),
              })
              applied.push(`Updated "${existing.title}"`)
              break
            }
            case 'delete_vault': {
              const existing = data.vault.find((v) => v.id === p.id)
              if (!existing) break
              await removeVault(existing.id)
              applied.push(`Deleted "${existing.title}"`)
              break
            }
            case 'navigate': {
              const href = String(p.href ?? '')
              if (href.startsWith('/dashboard')) {
                router.push(href)
                applied.push(`Opened ${href}`)
              }
              break
            }
          }
        } catch {
          // provider already surfaces persistence failure toast
        }
      }
      return applied
    },
    [
      addClient,
      addFinance,
      addHabit,
      addProject,
      addTask,
      addVault,
      data.clients,
      data.finance,
      data.habits,
      data.projects,
      data.tasks,
      data.vault,
      removeClient,
      removeFinance,
      removeHabit,
      removeProject,
      removeTask,
      removeVault,
      router,
      today,
      toggleHabit,
      updateClient,
      updateProject,
      updateTask,
      updateVault,
    ],
  )

  const sendMessage = useCallback(
    async (textArg?: string) => {
      const prompt = (textArg ?? input).trim()
      if (!prompt || busy || !user) return

      stopSpeaking()
      if (listening) stopListening()

      const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: prompt }
      const historyPayload = messages.slice(-10).map((m) => ({ role: m.role, content: m.content }))

      setMessages((prev) => [...prev, userMsg])
      if (!textArg) setInput('')
      setBusy(true)
      setOrbState('thinking')

      try {
        const token = await user.getIdToken()
        const workspaceContext = shareContext
          ? {
              displayName: data.displayName,
              currencyCode: data.currencyCode ?? 'USD',
              tasks: data.tasks,
              habits: data.habits,
              projects: data.projects,
              clients: data.clients,
              finance: data.finance,
              vault: data.vault.map((v) => ({ ...v, body: v.body.slice(0, 500) })),
            }
          : undefined

        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message: prompt,
            history: historyPayload,
            includeWorkspaceContext: shareContext,
            runtimeContext: {
              todayIso: today,
              currentTimeIso: new Date().toISOString(),
              activeView: 'assistant',
              enabledModules: data.enabledModules ?? [],
              currencyCode: data.currencyCode ?? 'USD',
              lifeAreas: [],
            },
            workspaceContext,
          }),
        })

        const payload = (await res.json().catch(() => ({}))) as {
          response?: string
          reply?: string
          actions?: AssistantAction[]
          error?: string
        }

        const assistantReply = payload.response ?? payload.reply

        if (!res.ok || !assistantReply) {
          const msg = payload.error || `Copilot could not respond right now (HTTP ${res.status}).`
          setMessages((prev) => [
            ...prev,
            { id: crypto.randomUUID(), role: 'assistant', content: msg, error: true },
          ])
          setOrbState('idle')
          return
        }

        const appliedActions = payload.actions?.length ? await executeActions(payload.actions) : []
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: assistantReply,
            appliedActions,
          },
        ])
        setOrbState('idle')
        speakText(assistantReply)
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: 'Network error while reaching the copilot.',
            error: true,
          },
        ])
        setOrbState('idle')
      } finally {
        setBusy(false)
      }
    },
    [
      busy,
      data,
      executeActions,
      input,
      listening,
      messages,
      shareContext,
      speakText,
      stopListening,
      stopSpeaking,
      today,
      user,
    ],
  )

  const toggleVoice = async () => {
    if (listening) {
      stopListening()
      return
    }
    stopSpeaking()

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const RecognitionCtor = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!RecognitionCtor) {
      toast.error('Voice recognition is not supported in this browser. Type your message instead.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      const ctx = new AudioContext()
      audioCtxRef.current = ctx
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      const buf = new Uint8Array(analyser.frequencyBinCount)
      const tick = () => {
        analyser.getByteFrequencyData(buf)
        const avg = buf.reduce((s, v) => s + v, 0) / buf.length / 255
        levelRef.current = Math.min(1, avg * 2.2)
        meterRafRef.current = requestAnimationFrame(tick)
      }
      meterRafRef.current = requestAnimationFrame(tick)
    } catch {
      toast.error('Microphone access was denied.')
      return
    }

    const recognition = new RecognitionCtor()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.lang = 'en-US'

    let finalTranscript = ''
    recognition.onresult = (event) => {
      let combined = ''
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i]
        combined += res[0]?.transcript ?? ''
        if (res.isFinal) finalTranscript = combined
      }
      setInput(combined)
    }
    recognition.onerror = () => {
      stopListening()
    }
    recognition.onend = () => {
      stopListening()
      if (finalTranscript.trim()) {
        void sendMessage(finalTranscript.trim())
      }
    }

    recognitionRef.current = recognition
    setListening(true)
    setOrbState('listening')
    try {
      recognition.start()
    } catch {
      stopListening()
      toast.error('Could not start voice recognition.')
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Copilot"
        description="Voice and chat agent grounded in your workspace."
        actions={
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Switch id="share-ctx" checked={shareContext} onCheckedChange={setShareContext} />
              <Label htmlFor="share-ctx" className="text-xs text-muted-foreground">
                Workspace context
              </Label>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                if (speakReplies) stopSpeaking()
                setSpeakReplies((v) => !v)
              }}
              className="rounded-xl"
            >
              {speakReplies ? <Volume2 className="size-4 text-primary" /> : <VolumeX className="size-4 text-muted-foreground" />}
              <span className="hidden sm:inline">{speakReplies ? 'Voice on' : 'Voice muted'}</span>
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <div className="surface flex flex-col items-center justify-center rounded-2xl p-6 text-center">
          <div className="relative aspect-square w-full max-w-[260px]">
            <VoiceOrb state={orbState} levelRef={levelRef} className="absolute inset-0" />
          </div>
          <span className="mt-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {orbState}
          </span>
          <p className="mt-3 text-sm text-muted-foreground">
            {listening
              ? 'Listening... speak naturally.'
              : busy
                ? 'Thinking through your workspace...'
                : 'Tap the mic to speak, or type a prompt.'}
          </p>
          <Button
            type="button"
            onClick={toggleVoice}
            disabled={busy}
            variant={listening ? 'destructive' : 'default'}
            className="mt-5 h-11 w-full rounded-xl"
          >
            {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            {listening ? 'Stop listening' : speechSupported ? 'Start voice' : 'Voice unavailable'}
          </Button>
        </div>

        <div className="surface flex min-h-[520px] flex-col rounded-2xl p-5">
          <div className="flex-1 space-y-4 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 py-10 text-center">
                <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10">
                  <Sparkles className="size-5 text-primary" />
                </div>
                <div>
                  <p className="font-display text-lg font-semibold">Ask anything about your day</p>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    Create tasks, log habits, review your cash flow, or capture notes into your vault.
                  </p>
                </div>
                <div className="flex max-w-lg flex-wrap justify-center gap-2 pt-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void sendMessage(s)}
                      className="rounded-md border bg-secondary/40 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((m) => (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      'flex max-w-[85%] flex-col gap-2 rounded-2xl px-4 py-3 text-sm leading-relaxed',
                      m.role === 'user'
                        ? 'ml-auto rounded-br-sm bg-secondary text-foreground'
                        : m.error
                          ? 'mr-auto rounded-bl-sm border border-red-400/40 bg-red-500/10 text-red-300'
                          : 'mr-auto rounded-bl-sm border border-primary/30 bg-primary/10 text-foreground',
                    )}
                  >
                    <p className="whitespace-pre-line">{m.content}</p>
                    {m.appliedActions && m.appliedActions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {m.appliedActions.map((a, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-background/60 px-2.5 py-0.5 text-[11px] text-primary"
                          >
                            <Check className="size-3" />
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                Thinking...
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              void sendMessage()
            }}
            className="mt-4 flex items-end gap-2 rounded-2xl border bg-background/60 p-2"
          >
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void sendMessage()
                }
              }}
              placeholder="Ask ORYN to plan, summarize, or create..."
              rows={2}
              className="min-h-[44px] resize-none border-0 bg-transparent px-2 py-2 shadow-none focus-visible:ring-0"
              aria-label="Message ORYN Copilot"
            />
            <Button type="submit" size="icon" disabled={busy || !input.trim()} className="size-10 shrink-0 rounded-xl" aria-label="Send">
              <Send className="size-4" />
            </Button>
          </form>
        </div>
      </div>
    </PageContainer>
  )
}
