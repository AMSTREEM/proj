'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { motion } from 'motion/react'
import { ChevronsUpDown, LogOut, Settings, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { OrynMark } from '@/components/oryn/oryn-mark'
import { useAuth } from '@/components/oryn/auth-provider'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import { moduleNav, primaryNav, type NavItem } from '@/lib/oryn/nav'
import { SUPPORTED_CURRENCIES } from '@/lib/oryn/os-logic'
import type { CurrencyCode } from '@/lib/oryn/types'

function NavGroup({ label, items, badges }: { label: string; items: NavItem[]; badges: Record<string, number> }) {
  const pathname = usePathname()
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          const active = item.href === '/dashboard' ? pathname === item.href : pathname.startsWith(item.href)
          return (
            <SidebarMenuItem key={item.href} className="relative">
              {active && (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 rounded-md bg-sidebar-accent"
                  transition={{ type: 'spring', stiffness: 400, damping: 34 }}
                />
              )}
              <SidebarMenuButton asChild isActive={active} tooltip={item.label} className="relative data-[active=true]:bg-transparent">
                <Link href={item.href}>
                  <item.icon className={active ? 'text-primary' : ''} />
                  <span>{item.label}</span>
                </Link>
              </SidebarMenuButton>
              {badges[item.href] ? <SidebarMenuBadge>{badges[item.href]}</SidebarMenuBadge> : null}
            </SidebarMenuItem>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const { user, signOut } = useAuth()
  const { data, today, updateDisplayName, updateCurrency } = useWorkspace()
  const router = useRouter()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftCurrency, setDraftCurrency] = useState<CurrencyCode>('USD')
  const [savingSettings, setSavingSettings] = useState(false)

  const openTasks = data.tasks.filter((t) => t.status !== 'done' && t.dueDate <= today).length
  const inbox = data.vault.filter((v) => v.kind === 'inbox' && v.status === 'to_review').length
  const badges = { '/dashboard/tasks': openTasks, '/dashboard/vault': inbox }
  const name = data.displayName || user?.displayName || 'You'
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <Sidebar collapsible="icon" variant="inset" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/dashboard">
                <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10">
                  <OrynMark className="size-5" />
                </div>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="font-display font-semibold">ORYN</span>
                  <span className="text-xs text-muted-foreground">Personal OS</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavGroup label="Workspace" items={primaryNav} badges={badges} />
        <NavGroup label="Modules" items={moduleNav} badges={badges} />
        <SidebarGroup className="mt-auto group-data-[collapsible=icon]:hidden">
          <Link
            href="/dashboard/assistant"
            className="surface relative flex flex-col gap-2 rounded-xl p-3 transition-transform hover:-translate-y-0.5"
          >
            <Sparkles className="size-4 text-primary" />
            <p className="text-sm font-medium">Ask your copilot</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{'"Plan my week around the Lumen deadline."'}</p>
          </Link>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                  <Avatar className="size-8 rounded-lg">
                    {user?.photoURL && <AvatarImage src={user.photoURL} alt="" />}
                    <AvatarFallback className="rounded-lg bg-primary/15 text-primary">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{name}</span>
                    <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-56">
                <DropdownMenuLabel className="truncate">{user?.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    setDraftName(data.displayName || user?.displayName || '')
                    setDraftCurrency(data.currencyCode ?? 'USD')
                    setSettingsOpen(true)
                  }}
                >
                  <Settings className="size-4" />
                  Workspace settings
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    await signOut()
                    router.replace('/login')
                  }}
                >
                  <LogOut className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setSavingSettings(true)
              try {
                const trimmed = draftName.trim()
                if (trimmed && trimmed !== data.displayName) {
                  await updateDisplayName(trimmed)
                }
                if (draftCurrency !== (data.currencyCode ?? 'USD')) {
                  await updateCurrency(draftCurrency)
                }
                toast.success('Workspace settings saved')
                setSettingsOpen(false)
              } catch {
                // toast already shown by provider
              } finally {
                setSavingSettings(false)
              }
            }}
            className="flex flex-col gap-4"
          >
            <DialogHeader>
              <DialogTitle className="font-display">Workspace settings</DialogTitle>
              <DialogDescription>Update your profile name and display currency.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor="ws-name">Display name</Label>
              <Input
                id="ws-name"
                maxLength={120}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Alex Rivera"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label>Currency</Label>
              <Select value={draftCurrency} onValueChange={(v) => setDraftCurrency(v as CurrencyCode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.code} ({c.symbol.trim()}) — {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setSettingsOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingSettings || (!draftName.trim() && draftCurrency === (data.currencyCode ?? 'USD'))}
              >
                {savingSettings ? 'Saving...' : 'Save changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Sidebar>
  )
}
