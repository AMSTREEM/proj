import { cn } from '@/lib/utils'

export function OrynMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('text-primary', className)} aria-hidden="true">
      <circle cx="16" cy="16" r="14.5" fill="none" stroke="currentColor" strokeOpacity="0.35" />
      <path d="M9 9 L14 15 L18 17 L23 23 M14 15 L12 22 M18 17 L21 10" stroke="hsl(var(--accent))" strokeWidth="1" fill="none" strokeOpacity="0.8" />
      <circle cx="9" cy="9" r="1.6" fill="currentColor" />
      <circle cx="14" cy="15" r="1.4" fill="currentColor" />
      <circle cx="18" cy="17" r="1.4" fill="currentColor" />
      <circle cx="23" cy="23" r="1.6" fill="currentColor" />
      <circle cx="12" cy="22" r="1.1" fill="hsl(var(--accent))" />
      <circle cx="21" cy="10" r="1.1" fill="hsl(var(--accent))" />
    </svg>
  )
}
