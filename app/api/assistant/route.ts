import { NextRequest, NextResponse } from 'next/server'
import fallbackConfig from '@/lib/oryn/firebase-config.json'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type ChatMessage = { role: 'user' | 'assistant'; content: string }
type AssistantAction = { type: string; payload: Record<string, unknown> }
type AssistantResult = { response: string; actions?: AssistantAction[]; provider?: string }

const MAX_BODY_BYTES = 120_000
const MAX_MESSAGE_CHARS = 4_000
const MAX_HISTORY_ITEMS = 8
const MAX_CONTEXT_CHARS = 36_000

const ALLOWED_ACTIONS = [
  'create_task', 'update_task', 'complete_task', 'delete_task',
  'create_habit', 'update_habit', 'log_habit', 'delete_habit',
  'create_project', 'update_project', 'delete_project',
  'create_course', 'update_course', 'delete_course',
  'create_client', 'update_client', 'delete_client',
  'create_finance', 'update_finance', 'delete_finance',
  'create_vault', 'update_vault', 'delete_vault',
  'promote_inbox_to_task', 'promote_inbox_to_project', 'file_inbox_to_vault',
  'set_gpa_scale', 'increment_study_streak', 'toggle_reset_step', 'clear_reset_steps',
  'navigate', 'set_display_name', 'set_currency', 'set_theme', 'toggle_module',
  'update_preferences',
] as const

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function safeText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

async function verifyFirebaseToken(token: string) {
  const apiKey = process.env.FIREBASE_API_KEY || fallbackConfig.apiKey
  if (!apiKey) throw new Error('Firebase token verification is not configured.')

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    },
  )
  if (!response.ok) return null
  const data = await response.json() as { users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }> }
  const user = data.users?.[0]
  if (!user?.localId) return null
  return { uid: user.localId, email: user.email ?? '', emailVerified: user.emailVerified === true }
}

function buildSystemPrompt(input: {
  todayIso: string
  currentTimeIso: string
  activeView: string
  enabledModules: unknown
  currencyCode: string
  lifeAreas: unknown
  responseStyle: string
  workspaceContext?: unknown
}) {
  const context = input.workspaceContext === undefined
    ? 'No workspace records were shared. Do not claim to know the user’s records or invent facts.'
    : JSON.stringify(input.workspaceContext).slice(0, MAX_CONTEXT_CHARS)

  return `You are ORYN, the user's personal operating-system assistant. Be precise, calm, useful, and concise.
You can answer questions and propose actions that the client can execute in the user's workspace.
Return ONLY one valid JSON object with this shape:
{"response":"plain text response","actions":[{"type":"create_task","payload":{"title":"Example","dueDate":"YYYY-MM-DD","priority":"normal","domain":"life"}}]}
If no action is needed, return {"response":"...","actions":[]}.
Allowed action types: ${ALLOWED_ACTIONS.join(', ')}.
Never invent workspace facts, records, dates, financial figures, progress, or completed actions. Distinguish recorded facts from estimates and unknowns.
Only return actions when the user clearly requests an operation. Do not claim an action was completed; the client will execute it and report the result. Use existing record IDs from context for updates/deletes. For creates, provide only fields relevant to the action. Do not make destructive changes unless clearly requested.
Use ISO dates (YYYY-MM-DD). The user's currency is ${input.currencyCode || 'USD'}.
Current date: ${input.todayIso || 'unknown'}; current time: ${input.currentTimeIso || 'unknown'}.
Active workspace view: ${input.activeView || 'unknown'}.
Enabled modules: ${JSON.stringify(input.enabledModules ?? [])}.
Life areas: ${JSON.stringify(input.lifeAreas ?? [])}.
Preferred response style: ${input.responseStyle || 'balanced'}.
Workspace data (may be absent or truncated): ${context}`
}

function extractJsonResult(raw: string): AssistantResult {
  const cleaned = raw.trim().replace(/^\`\`\`(?:json)?\s*/i, '').replace(/\s*\`\`\`$/, '')
  try {
    const parsed: unknown = JSON.parse(cleaned)
    if (isRecord(parsed) && typeof parsed.response === 'string') {
      const actions = Array.isArray(parsed.actions)
        ? parsed.actions.slice(0, 12).filter((item): item is AssistantAction =>
            isRecord(item) &&
            typeof item.type === 'string' &&
            (ALLOWED_ACTIONS as readonly string[]).includes(item.type) &&
            isRecord(item.payload),
          )
        : []
      return { response: parsed.response.slice(0, 12_000), actions }
    }
  } catch {
    // Fall back to a plain-text response if the model did not follow the JSON instruction.
  }
  return { response: raw.slice(0, 12_000), actions: [] }
}

async function callGemini(apiKey: string, model: string, system: string, messages: ChatMessage[]) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((message) => ({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: message.content }],
        })),
        generationConfig: { temperature: 0.35, responseMimeType: 'application/json', maxOutputTokens: 1800 },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(45_000),
    },
  )
  if (!response.ok) throw new Error(`Gemini returned HTTP ${response.status}`)
  const data = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim()
  if (!text) throw new Error('Gemini returned an empty response.')
  return text
}

async function callOpenAICompatible(options: {
  endpoint: string
  apiKey: string
  model: string
  system: string
  messages: ChatMessage[]
  openRouter?: boolean
}) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${options.apiKey}`,
    'Content-Type': 'application/json',
  }
  if (options.openRouter) {
    headers['HTTP-Referer'] = process.env.APP_URL || 'http://localhost:3000'
    headers['X-Title'] = 'ORYN'
  }
  const response = await fetch(options.endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: options.model,
      messages: [
        { role: 'system', content: options.system },
        ...options.messages.map((message) => ({ role: message.role, content: message.content })),
      ],
      temperature: 0.35,
      max_tokens: 1800,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(45_000),
  })
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`)
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> }
  const text = data.choices?.[0]?.message?.content?.trim()
  if (!text) throw new Error('Provider returned an empty response.')
  return text
}

export async function POST(request: NextRequest) {
  try {
    const contentLength = Number(request.headers.get('content-length') || 0)
    if (contentLength > MAX_BODY_BYTES) return jsonError('Request is too large.', 413)

    const authorization = request.headers.get('authorization') || ''
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
    if (!token || token.length > 10_000) return jsonError('Sign in to use ORYN intelligence.', 401)

    const user = await verifyFirebaseToken(token)
    if (!user) return jsonError('Your session could not be verified. Sign in again.', 401)

    const rawBody = await request.text()
    if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) return jsonError('Request is too large.', 413)
    const body: unknown = JSON.parse(rawBody)
    if (!isRecord(body)) return jsonError('Invalid request body.', 400)
    const message = safeText(body.message, MAX_MESSAGE_CHARS).trim()
    if (!message) return jsonError('Enter a message first.', 400)

    const history = Array.isArray(body.history)
      ? body.history.slice(-MAX_HISTORY_ITEMS).flatMap((item): ChatMessage[] => {
          if (!isRecord(item) || (item.role !== 'user' && item.role !== 'assistant')) return []
          const content = safeText(item.content, MAX_MESSAGE_CHARS).trim()
          return content ? [{ role: item.role, content }] : []
        })
      : []
    const runtime = isRecord(body.runtimeContext) ? body.runtimeContext : {}
    const includeContext = body.includeWorkspaceContext === true
    const workspaceContext = includeContext && isRecord(body.workspaceContext)
      ? body.workspaceContext
      : undefined

    const system = buildSystemPrompt({
      todayIso: safeText(runtime.todayIso, 32),
      currentTimeIso: safeText(runtime.currentTimeIso, 48),
      activeView: safeText(runtime.activeView, 48),
      enabledModules: runtime.enabledModules,
      currencyCode: safeText(runtime.currencyCode, 8),
      lifeAreas: runtime.lifeAreas,
      responseStyle: safeText(body.responseStyle, 32),
      workspaceContext,
    })
    const messages: ChatMessage[] = [...history, { role: 'user', content: message }]

    const providers: Array<{ name: string; run: () => Promise<string> }> = []
    if (process.env.GEMINI_API_KEY) {
      providers.push({
        name: 'Gemini',
        run: () => callGemini(process.env.GEMINI_API_KEY!, process.env.GEMINI_MODEL || 'gemini-2.5-flash', system, messages),
      })
    }
    if (process.env.GROQ_API_KEY) {
      providers.push({
        name: 'Groq',
        run: () => callOpenAICompatible({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: process.env.GROQ_API_KEY!,
          model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
          system,
          messages,
        }),
      })
    }
    if (process.env.OPENROUTER_API_KEY) {
      providers.push({
        name: 'OpenRouter',
        run: () => callOpenAICompatible({
          endpoint: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey: process.env.OPENROUTER_API_KEY!,
          model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
          system,
          messages,
          openRouter: true,
        }),
      })
    }

    if (providers.length === 0) {
      return jsonError('ORYN intelligence is not configured. Add a server-side Gemini, Groq, or OpenRouter API key.', 503)
    }

    const failures: string[] = []
    for (const provider of providers) {
      try {
        const raw = await provider.run()
        const result = extractJsonResult(raw)
        if (!result.response.trim()) throw new Error('Provider returned no usable response.')
        return NextResponse.json({ ...result, provider: provider.name })
      } catch (error) {
        failures.push(`${provider.name}: ${error instanceof Error ? error.message : 'request failed'}`)
      }
    }

    console.error('ORYN providers unavailable:', failures.join('; '))
    return jsonError('ORYN intelligence is temporarily unavailable across configured providers. Check the server connection and provider keys, then try again.', 503)
  } catch (error) {
    if (error instanceof SyntaxError) return jsonError('The request body is not valid JSON.', 400)
    console.error('ORYN assistant request failed:', error instanceof Error ? error.message : 'unknown error')
    return jsonError('ORYN could not process that request. Please try again.', 500)
  }
}
