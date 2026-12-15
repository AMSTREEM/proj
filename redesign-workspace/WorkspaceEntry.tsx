'use client'

import dynamic from 'next/dynamic'
import type { WorkspaceView } from './types/os'

export interface RedesignWorkspaceProps {
  initialView?: WorkspaceView
  initialAssistantOpen?: boolean
}

const WorkspaceApp = dynamic(() => import('./App'), {
  ssr: false,
  loading: () => <div className="min-h-screen bg-[#08090B]" />,
})

export function RedesignWorkspace({
  initialView = 'command',
  initialAssistantOpen = false,
}: RedesignWorkspaceProps) {
  return (
    <WorkspaceApp
      initialView={initialView}
      initialAssistantOpen={initialAssistantOpen}
    />
  )
}
