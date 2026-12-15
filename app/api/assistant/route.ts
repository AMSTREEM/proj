import { GoogleGenAI, Type } from '@google/genai'
import { NextRequest, NextResponse } from 'next/server'
import firebaseConfig from '@/lib/oryn/firebase-config.json'

interface ChatHistoryItem {
  role: string
  content: string
}

interface AssistantRequestBody {
  message?: string
  history?: ChatHistoryItem[]
  today?: string
  includeWorkspaceContext?: boolean
  responseStyle?: string
  runtimeContext?: Record<string, unknown>
  workspaceContext?: Record<string, unknown>
}

interface VerifiedFirebaseUser {
  localId?: string
  email?: string
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  const apiKey =
    process.env.FIREBASE_API_KEY ||
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    firebaseConfig.apiKey
  if (!apiKey) return null

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      cache: 'no-store',
    },
  )
  if (!res.ok) return null
  const data = (await res.json()) as { users?: VerifiedFirebaseUser[] }
  return data.users?.[0] ?? null
}

function summarizeWorkspaceContext(context: Record<string, unknown> | undefined): string {
  if (!context) return 'No workspace context shared.'
  try {
    const raw = JSON.stringify(context)
    return raw.length > 24000 ? `${raw.slice(0, 24000)}... [truncated]` : raw
  } catch {
    return 'Workspace context unavailable.'
  }
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || ''
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    if (!token) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }

    const verifiedUser = await verifyFirebaseIdToken(token)
    if (!verifiedUser) {
      return NextResponse.json({ error: 'Invalid or expired session token.' }, { status: 401 })
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' },
        { status: 503 },
      )
    }

    const body = (await req.json().catch(() => null)) as AssistantRequestBody | null
    const message = typeof body?.message === 'string' ? body.message.trim() : ''
    if (!message) {
      return NextResponse.json({ error: 'Message is required.' }, { status: 400 })
    }

    const history = Array.isArray(body?.history)
      ? body.history
          .filter((item) => item && typeof item.content === 'string')
          .slice(-10)
          .map((item) => `${item.role === 'assistant' ? 'Assistant' : 'User'}: ${item.content.slice(0, 1200)}`)
          .join('\n')
      : ''

    const todayIso =
      typeof body?.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.today)
        ? body.today
        : typeof body?.runtimeContext?.todayIso === 'string'
          ? String(body.runtimeContext.todayIso)
          : new Date().toISOString().slice(0, 10)

    const shouldIncludeWorkspace =
      body?.includeWorkspaceContext !== false && Boolean(body?.workspaceContext)

    const systemInstruction = [
      'You are ORYN, a calm, precise personal operating system assistant.',
      `Today's date is ${todayIso}.`,
      body?.responseStyle
        ? `Preferred response style: ${String(body.responseStyle)}.`
        : 'Respond concisely in plain, grounded language.',
      'Only reference records actually present in the provided workspace context; never fabricate tasks, habits, balances, or completions.',
      'Supported action types in actions array inside payloadJson: create_task, update_task, complete_task, delete_task, create_habit, update_habit, log_habit, toggle_habit, delete_habit, create_project, update_project, delete_project, create_course, update_course, delete_course, create_client, update_client, delete_client, create_finance, update_finance, delete_finance, create_vault, update_vault, delete_vault, navigate.',
      'Each action must be { "type": string, "payload": object }.',
      'Return valid JSON matching the schema with a helpful reply string and payloadJson set to a JSON object string like {"actions":[]}.',
    ].join(' ')

    const promptParts = [
      body?.runtimeContext ? `Runtime context:\n${JSON.stringify(body.runtimeContext)}` : '',
      shouldIncludeWorkspace
        ? `Workspace context:\n${summarizeWorkspaceContext(body?.workspaceContext)}`
        : 'Workspace context sharing is disabled for this request.',
      history ? `Recent conversation:\n${history}` : '',
      `User message:\n${message}`,
    ].filter(Boolean)

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })

    const result = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: promptParts.join('\n\n'),
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Concise assistant response grounded in user records.',
            },
            payloadJson: {
              type: Type.STRING,
              description: 'JSON string containing {"actions": [...]} array of workspace actions.',
            },
          },
          required: ['reply', 'payloadJson'],
        },
      },
    })

    const rawText = (result.text ?? '').trim()
    let parsed: { reply?: string; payloadJson?: string; actions?: unknown[] } = {}
    try {
      parsed = JSON.parse(rawText) as typeof parsed
    } catch {
      parsed = { reply: rawText || 'Done.', payloadJson: '{"actions":[]}' }
    }

    let actions: unknown[] = Array.isArray(parsed.actions) ? parsed.actions : []
    if (typeof parsed.payloadJson === 'string' && parsed.payloadJson.trim()) {
      try {
        const inner = JSON.parse(parsed.payloadJson) as { actions?: unknown[] }
        if (Array.isArray(inner?.actions)) {
          actions = inner.actions
        }
      } catch {
        // ignore malformed optional payloadJson string
      }
    }

    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : 'I reviewed your workspace.'

    return NextResponse.json({
      reply,
      response: reply,
      actions,
      provider: 'Gemini',
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Assistant request failed.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
