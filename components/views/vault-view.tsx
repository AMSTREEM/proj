'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, Heart, Inbox, Lightbulb, Link2, NotebookPen, Plus, Search, Star, StickyNote, Trash2, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useWorkspace } from '@/components/oryn/workspace-provider'
import { formatShort } from '@/lib/oryn/dates'
import type { VaultKind } from '@/lib/oryn/types'
import { cn } from '@/lib/utils'
import { EmptyState, PageContainer, PageHeader } from './shared'

const KINDS: { id: VaultKind; label: string; icon: typeof Inbox }[] = [
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'note', label: 'Notes', icon: StickyNote },
  { id: 'idea', label: 'Ideas', icon: Lightbulb },
  { id: 'resource', label: 'Resources', icon: Link2 },
  { id: 'book', label: 'Books', icon: BookOpen },
  { id: 'journal', label: 'Journal', icon: NotebookPen },
  { id: 'health', label: 'Health', icon: Heart },
  { id: 'contact', label: 'Contacts', icon: User },
]

export function VaultView() {
  const { data, addVault, updateVault, removeVault } = useWorkspace()
  const [kind, setKind] = useState<VaultKind | 'all'>('all')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState({ title: '', body: '' })
  const [busy, setBusy] = useState(false)

  const items = data.vault
    .filter((v) => kind === 'all' || v.kind === kind)
    .filter((v) => `${v.title} ${v.body}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.createdDate.localeCompare(a.createdDate))

  const capture = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.title.trim() || busy) return
    setBusy(true)
    try {
      await addVault({
        kind: kind === 'all' ? 'inbox' : kind,
        title: draft.title.trim().slice(0, 200),
        body: draft.body.trim().slice(0, 5000),
        topic: '',
        areaId: 'life',
        favorite: false,
        status: 'to_review',
      })
      setDraft({ title: '', body: '' })
    } catch {
      // toast already shown by provider
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageContainer>
      <PageHeader title="Vault" description="Your second brain. Capture first, organize later." />

      <motion.form
        onSubmit={capture}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="surface flex flex-col gap-2 rounded-2xl p-4"
      >
        <Input
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          placeholder={`Capture to ${kind === 'all' ? 'Inbox' : KINDS.find((k) => k.id === kind)?.label}...`}
          className="border-0 bg-transparent px-1 text-base shadow-none focus-visible:ring-0"
          aria-label="Title"
        />
        <Textarea
          value={draft.body}
          onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          placeholder="Add details (optional)"
          rows={2}
          className="resize-none border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
          aria-label="Details"
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={busy || !draft.title.trim()} className="rounded-lg">
            <Plus className="size-4" /> {busy ? 'Saving...' : 'Capture'}
          </Button>
        </div>
      </motion.form>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setKind('all')}
            className={cn('rounded-md border px-3 py-1.5 text-xs transition-colors', kind === 'all' ? 'border-primary bg-primary/15 text-primary' : 'hover:bg-secondary')}
          >
            All
          </button>
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKind(k.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs transition-colors',
                kind === k.id ? 'border-primary bg-primary/15 text-primary' : 'hover:bg-secondary',
              )}
            >
              <k.icon className="size-3" />
              {k.label}
            </button>
          ))}
        </div>
        <div className="relative lg:ml-auto lg:w-64">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search vault" className="rounded-xl pl-9" aria-label="Search vault" />
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState icon={Inbox} title="Nothing captured" body="Use the box above to drop in a thought, link, or note." />
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
          <AnimatePresence>
            {items.map((v) => {
              const K = KINDS.find((k) => k.id === v.kind) ?? KINDS[0]
              return (
                <motion.article
                  key={v.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="surface group mb-4 flex break-inside-avoid flex-col gap-2 rounded-2xl p-4"
                >
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <K.icon className="size-3.5 text-primary" />
                    {K.label}
                    {formatShort(v.createdDate) && <span>· {formatShort(v.createdDate)}</span>}
                    <div className="ml-auto flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateVault({ ...v, favorite: !v.favorite })}
                        aria-label={v.favorite ? 'Unfavorite' : 'Favorite'}
                        aria-pressed={v.favorite}
                        className="rounded-md p-1 hover:bg-secondary"
                      >
                        <Star className={cn('size-3.5', v.favorite ? 'fill-primary text-primary' : '')} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeVault(v.id)}
                        aria-label={`Delete ${v.title}`}
                        className="rounded-md p-1 opacity-0 hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  <h3 className="font-medium leading-snug">{v.title}</h3>
                  {v.body && <p className="line-clamp-6 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{v.body}</p>}
                  {v.url && /^https?:\/\//i.test(v.url) && (
                    <a href={v.url} target="_blank" rel="noopener noreferrer" className="truncate text-xs text-primary hover:underline">
                      {v.url}
                    </a>
                  )}
                </motion.article>
              )
            })}
          </AnimatePresence>
        </div>
      )}
    </PageContainer>
  )
}
