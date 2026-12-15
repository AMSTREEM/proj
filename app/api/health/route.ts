import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({
    ok: true,
    status: 'ok',
    service: 'oryn',
    timestamp: new Date().toISOString(),
  })
}
