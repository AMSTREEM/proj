'use client'

import { usePathname } from 'next/navigation'
import { Cloud, CloudOff, Loader2, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Kbd } from '@/components/ui/kbd'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import { allNav } from '@/lib/oryn/nav'

export function SiteHeader({ onOpenPalette, onQuickAdd }: { onOpenPalette: () => void; onQuickAdd: () => void }) {
  const pathname = usePathname()
  const { status } = useWorkspace()
  const current = [...allNav].sort((a, b) => b.href.length - a.href.length).find((n) => pathname.startsWith(n.href))

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 rounded-t-xl border-b bg-background/80 px-4 backdrop-blur-xl">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mx-1 h-4" />
      <div className="flex min-w-0 flex-col">
        <h1 className="font-display truncate text-sm font-semibold">{current?.label ?? 'Overview'}</h1>
      </div>
      <div className="ml-auto flex items-center gap-2">
        <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex" aria-live="polite">
          {status === 'saving' ? (
            <>
              <Loader2 className="size-3.5 animate-spin" /> Saving
            </>
          ) : status === 'error' ? (
            <>
              <CloudOff className="size-3.5 text-destructive" /> Offline
            </>
          ) : status === 'loading' ? (
            <>
              <Loader2 className="size-3.5 animate-spin" /> Syncing
            </>
          ) : (
            <>
              <Cloud className="size-3.5 text-accent" /> Synced
            </>
          )}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={onOpenPalette}
          className="hidden h-8 w-56 justify-start gap-2 rounded-lg text-muted-foreground md:flex"
        >
          <Search className="size-3.5" />
          <span className="flex-1 text-left">Search or jump to</span>
          <Kbd>⌘K</Kbd>
        </Button>
        <Button variant="secondary" size="icon" onClick={onOpenPalette} className="size-8 md:hidden" aria-label="Search">
          <Search className="size-4" />
        </Button>
        <Button size="sm" onClick={onQuickAdd} className="h-8 rounded-lg">
          <Plus className="size-4" />
          <span className="hidden sm:inline">New task</span>
        </Button>
      </div>
    </header>
  )
}
