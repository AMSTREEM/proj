'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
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

function VerifyWorkspaceContent() {
  const searchParams = useSearchParams();
  const requested = searchParams.get('view') as WorkspaceView | null;
  const initialView =
    requested && ALLOWED_VIEWS.has(requested) ? requested : 'command';

  useEffect(() => {
    writeCachedWorkspace(null, createSeedWorkspaceData());
  }, []);

  return <RedesignWorkspace initialView={initialView} />;
}

export default function VerifyWorkspacePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#08090B]" />}>
      <VerifyWorkspaceContent />
    </Suspense>
  );
}
