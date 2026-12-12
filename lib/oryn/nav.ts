import { Bot, Briefcase, Inbox, LayoutDashboard, ListTodo, Repeat, Target, Wallet, type LucideIcon } from 'lucide-react'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  description: string
}

export const primaryNav: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, description: 'Your day at a glance' },
  { href: '/dashboard/assistant', label: 'Copilot', icon: Bot, description: 'Voice and chat AI agent' },
  { href: '/dashboard/tasks', label: 'Tasks', icon: ListTodo, description: 'Board of everything to do' },
  { href: '/dashboard/habits', label: 'Habits', icon: Repeat, description: 'Streaks and check-ins' },
  { href: '/dashboard/goals', label: 'Goals', icon: Target, description: 'Projects and milestones' },
]

export const moduleNav: NavItem[] = [
  { href: '/dashboard/clients', label: 'Clients', icon: Briefcase, description: 'Agency pipeline' },
  { href: '/dashboard/finance', label: 'Finance', icon: Wallet, description: 'Accounts and cash flow' },
  { href: '/dashboard/vault', label: 'Vault', icon: Inbox, description: 'Notes, ideas, and inbox' },
]

export const allNav = [...primaryNav, ...moduleNav]
