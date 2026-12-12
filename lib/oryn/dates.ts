export function parseIso(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date(NaN)
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function toIso(date: Date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(iso: string, n: number) {
  const d = parseIso(iso)
  if (Number.isNaN(d.getTime())) return iso
  d.setDate(d.getDate() + n)
  return toIso(d)
}

export function lastNDays(today: string, n: number) {
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1))
}

export function formatShort(iso: string) {
  if (!iso) return ''
  const d = parseIso(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function relativeDue(iso: string, today: string) {
  if (!iso) return ''
  const due = parseIso(iso)
  const base = parseIso(today)
  if (Number.isNaN(due.getTime()) || Number.isNaN(base.getTime())) return ''
  const diff = Math.round((due.getTime() - base.getTime()) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff < 0) return `${-diff}d overdue`
  if (diff < 7) return `In ${diff}d`
  return formatShort(iso)
}

export function formatMoney(n: number, currency = 'USD') {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
}
