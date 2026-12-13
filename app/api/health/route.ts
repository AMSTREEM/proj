import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const configuredProviders = [
    process.env.GEMINI_API_KEY ? 'Gemini' : null,
    process.env.GROQ_API_KEY ? 'Groq' : null,
    process.env.OPENROUTER_API_KEY ? 'OpenRouter' : null,
  ].filter(Boolean)

  return NextResponse.json({
    status: 'ok',
    service: 'oryn',
    timestamp: new Date().toISOString(),
    aiProvidersConfigured: configuredProviders,
    firebaseProjectConfigured: Boolean(
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_API_KEY,
    ),
  })
}
