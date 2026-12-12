'use client'

import dynamic from 'next/dynamic'

const WorkspaceApp = dynamic(() => import('./App'), {
  ssr: false,
  loading: () => <div className="min-h-screen bg-[#0D0E11]" />,
})

export function RedesignWorkspace() {
  return <WorkspaceApp />
}
