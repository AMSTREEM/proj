import { NextResponse } from 'next/server'
import firebaseConfig from '@/lib/oryn/firebase-config.json'

export const dynamic = 'force-dynamic'

export async function GET() {
  const configuredProviders = [
    process.env.GEMINI_API_KEY ? 'Gemini' : null,
    process.env.GROQ_API_KEY ? 'Groq' : null,
    process.env.OPENROUTER_API_KEY ? 'OpenRouter' : null,
  ].filter((provider): provider is string => Boolean(provider))

  return NextResponse.json({
    status: 'ok',
    service: 'oryn',
    timestamp: new Date().toISOString(),
    aiProvidersConfigured: configuredProviders,
    firebaseProjectConfigured: Boolean(
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || firebaseConfig.projectId,
    ),
  })
}
