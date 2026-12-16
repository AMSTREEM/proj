'use client';

import { useEffect, useState } from 'react';
import { RedesignWorkspace } from '@/redesign-workspace/WorkspaceEntry';
import { createSeedWorkspaceData } from '@/redesign-workspace/data/seedData';
import { writeCachedWorkspace } from '@/redesign-workspace/services/firestoreSync';
import type { WorkspaceView } from '@/redesign-workspace/types/os';

const ALLOWED_VIEWS = new Set<WorkspaceView>([
  'command',
  'inbox',
  'projects',
  'habits',
  'health',
  'calendar',
  'contacts',
  'student',
  'agency',
  'finance',
  'vault',
  'reset',
  'settings',
]);

export default function VerifyWorkspacePage() {
  const [ready, setReady] = useState(false);
  const [initialView, setInitialView] = useState<WorkspaceView>('command');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('view') as WorkspaceView | null;
    if (requested && ALLOWED_VIEWS.has(requested)) {
      setInitialView(requested);
    }
    writeCachedWorkspace(null, createSeedWorkspaceData());
    setReady(true);
  }, []);

  if (!ready) {
    return <div className="min-h-screen bg-[#08090B]" />;
  }

  return <RedesignWorkspace initialView={initialView} />;
}
