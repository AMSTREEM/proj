'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { AppSidebar } from '@/components/app-sidebar'
import { SiteHeader } from '@/components/site-header'
import { OrynMark } from './oryn-mark'
import { useAuth } from './auth-provider'
import { WorkspaceProvider, useWorkspace } from './workspace-provider'
import { TaskDialog } from './task-dialog'
import { allNav } from '@/lib/oryn/nav'

function Palette({ open, onOpenChange, onQuickAdd }: { open: boolean; onOpenChange: (o: boolean) => void; onQuickAdd: () => void }) {
  const router = useRouter()
  const { data } = useWorkspace()
  const go = (href: string) => {
    onOpenChange(false)
    router.push(href)
  }
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search pages, tasks, notes..." />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Actions">
          <CommandItem
            onSelect={() => {
              onOpenChange(false)
              onQuickAdd()
            }}
          >
            <Plus />
            New task
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Navigate">
          {allNav.map((n) => (
            <CommandItem key={n.href} onSelect={() => go(n.href)}>
              <n.icon />
              {n.label}
              <span className="ml-auto text-xs text-muted-foreground">{n.description}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        {data.tasks.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Tasks">
              {data.tasks.slice(0, 30).map((t) => (
                <CommandItem key={t.id} value={`task ${t.title}`} onSelect={() => go('/dashboard/tasks')}>
                  {t.title}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
        {data.vault.length > 0 && (
          <CommandGroup heading="Vault">
            {data.vault.slice(0, 30).map((v) => (
              <CommandItem key={v.id} value={`vault ${v.title}`} onSelect={() => go('/dashboard/vault')}>
                {v.title}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  )
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [taskOpen, setTaskOpen] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <SidebarProvider style={{ '--sidebar-width': '15.5rem' } as React.CSSProperties}>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <SiteHeader onOpenPalette={() => setPaletteOpen(true)} onQuickAdd={() => setTaskOpen(true)} />
        <div className="flex flex-1 flex-col">{children}</div>
      </SidebarInset>
      <Palette open={paletteOpen} onOpenChange={setPaletteOpen} onQuickAdd={() => setTaskOpen(true)} />
      <TaskDialog open={taskOpen} onOpenChange={setTaskOpen} />
    </SidebarProvider>
  )
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (loading) return
    if (!user || !user.emailVerified) router.replace('/login')
  }, [loading, user, router])

  if (loading || !user || !user.emailVerified) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4">
        <OrynMark className="size-10 animate-pulse" />
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
        <span className="sr-only">Loading workspace</span>
      </div>
    )
  }

  return (
    <WorkspaceProvider>
      <ShellInner>{children}</ShellInner>
    </WorkspaceProvider>
  )
}
