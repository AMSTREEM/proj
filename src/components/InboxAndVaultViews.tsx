import React, { useMemo, useState } from 'react';
import { ArrowUpRight, BookMarked, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { LIFE_AREAS } from '../data/seedData';
import { ProjectOrGoal, TaskItem, VaultEntry, VaultKind } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';

interface InboxViewProps {
  entries: VaultEntry[];
  onAddVault: (entry: VaultEntry) => void;
  onPromoteToTask: (entry: VaultEntry) => void;
  onPromoteToProject: (entry: VaultEntry) => void;
  onMoveToVault: (entryId: string, nextKind: VaultKind) => void;
  onDeleteVault: (entryId: string) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  entries,
  onAddVault,
  onPromoteToTask,
  onPromoteToProject,
  onMoveToVault,
  onDeleteVault,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [topic, setTopic] = useState('Agency');
  const [areaId, setAreaId] = useState('business_agency');
  const [errorMsg, setErrorMsg] = useState('');

  const inboxItems = entries.filter((e) => e.kind === 'inbox');

  const handleCapture = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Enter an idea, link, or thought to capture.');
      return;
    }
    setErrorMsg('');
    onAddVault({
      id: makeSafeId('vault'),
      kind: 'inbox',
      title: title.trim(),
      body: body.trim(),
      topic: topic.trim() || 'General',
      areaId,
      favorite: false,
      status: 'to_review',
      createdDate: toLocalIsoDate(),
    });
    setTitle('');
    setBody('');
  };

  return (
    <div className="border border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
      <section className="border-b border-zinc-200 dark:border-[#141416] p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Capture Inbox
          </h2>
          <p className="font-mono text-[11px] text-zinc-500 dark:text-[#71717A] mt-0.5">
            Pre-categorize raw thoughts, product ideas, study notes, and links before routing them.
          </p>
        </div>

        <form onSubmit={handleCapture} className="space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <input
              type="text"
              aria-label="Capture title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Capture an idea, content hook, or bookmark..."
              className="md:col-span-2 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
            />
            <select
              aria-label="Capture life area"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 font-mono text-xs text-zinc-900 dark:text-[#FAFAFA]"
            >
              {LIFE_AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              aria-label="Capture notes"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Optional context or URL..."
              className="flex-1 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
            />
            <input
              type="text"
              aria-label="Capture topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Topic"
              className="w-full sm:w-40 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
            >
              <Plus className="h-3 w-3 text-[#EF4444]" />
              <span>Add to Inbox</span>
            </button>
          </div>
          {errorMsg && (
            <p role="alert" className="text-xs text-[#EF4444]">
              {errorMsg}
            </p>
          )}
        </form>
      </section>

      <section className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Items Awaiting Triage ({inboxItems.length})
          </h3>
        </div>

        {inboxItems.length === 0 ? (
          <div className="py-10 text-center font-mono text-xs text-zinc-500 dark:text-[#71717A]">
            INBOX ZERO ACHIEVED · CAPTURE ITEMS ABOVE TO ROUTE
          </div>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-[#141416]">
            {inboxItems.map((item) => (
              <li key={item.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <p className="text-[13px] font-medium text-zinc-900 dark:text-[#FAFAFA]">{item.title}</p>
                  {item.body && (
                    <p className="text-xs text-zinc-600 dark:text-[#A1A1AA] leading-relaxed">{item.body}</p>
                  )}
                  <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                    {item.topic || 'General'} ·{' '}
                    {LIFE_AREAS.find((a) => a.id === item.areaId)?.name ?? item.areaId}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPromoteToTask(item)}
                    className="px-2.5 py-1 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.05em] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-zinc-800 dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
                  >
                    Promote to Task
                  </button>
                  <button
                    type="button"
                    onClick={() => onPromoteToProject(item)}
                    className="px-2.5 py-1 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.05em] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-zinc-800 dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
                  >
                    Promote to Project
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveToVault(item.id, 'resource')}
                    className="px-2.5 py-1 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.05em] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-zinc-800 dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
                  >
                    Save to Vault
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteVault(item.id)}
                    aria-label={`Delete inbox item ${item.title}`}
                    className="p-1.5 text-zinc-400 hover:text-[#EF4444]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

interface VaultViewProps {
  entries: VaultEntry[];
  onAddVault: (entry: VaultEntry) => void;
  onUpdateVault: (entryId: string, patch: Partial<VaultEntry>) => void;
  onToggleFavorite: (entryId: string) => void;
  onDeleteVault: (entryId: string) => void;
}

type VaultFilter = 'all' | 'note' | 'book' | 'resource' | 'journal' | 'health' | 'idea';

export const VaultView: React.FC<VaultViewProps> = ({
  entries,
  onAddVault,
  onUpdateVault,
  onToggleFavorite,
  onDeleteVault,
}) => {
  const [filter, setFilter] = useState<VaultFilter>('all');
  const [search, setSearch] = useState('');
  const [showAddVault, setShowAddVault] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [newKind, setNewKind] = useState<VaultKind>('note');
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .filter((e) => e.kind !== 'inbox')
      .filter((e) => (filter === 'all' ? true : e.kind === filter))
      .filter((e) => {
        if (!q) return true;
        return (
          e.title.toLowerCase().includes(q) ||
          e.body.toLowerCase().includes(q) ||
          e.topic.toLowerCase().includes(q)
        );
      });
  }, [entries, filter, search]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setErrorMsg('Enter a title for this vault entry.');
      return;
    }
    setErrorMsg('');
    onAddVault({
      id: makeSafeId('vault'),
      kind: newKind,
      title: newTitle.trim(),
      body: newBody.trim(),
      topic: newTopic.trim() || 'General',
      url: newUrl.trim() || undefined,
      areaId: newKind === 'health' ? 'health_fitness' : 'knowledge',
      favorite: false,
      status: 'active',
      createdDate: toLocalIsoDate(),
    });
    setNewTitle('');
    setNewTopic('');
    setNewBody('');
    setNewUrl('');
    setShowAddVault(false);
  };

  return (
    <div className="border border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
      {/* Search, Filter & Add Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-[#141416] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center border border-zinc-200 dark:border-[#1F1F23] rounded-[2px] bg-zinc-50 dark:bg-[#050505] divide-x divide-zinc-200 dark:divide-[#1F1F23]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'note', label: 'Notes' },
              { id: 'book', label: 'Books' },
              { id: 'resource', label: 'Resources' },
              { id: 'journal', label: 'Journals' },
              { id: 'health', label: 'Health' },
              { id: 'idea', label: 'Ideas' },
            ] as { id: VaultFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.05em] transition-colors whitespace-nowrap ${
                filter === f.id
                  ? 'bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#EF4444] font-semibold'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="search"
            aria-label="Search knowledge vault"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes, books, journals..."
            className="flex-1 lg:w-60 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
          />
          <button
            type="button"
            onClick={() => setShowAddVault((v) => !v)}
            aria-expanded={showAddVault}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3 w-3 text-[#EF4444]" />
            <span>{showAddVault ? 'Close' : 'Add Note'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Add Entry Form */}
      {showAddVault && (
        <section className="p-4 sm:p-5 border-b border-zinc-200 dark:border-[#141416] bg-zinc-50 dark:bg-[#050505] space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Add to Knowledge Vault
          </h2>
          <form onSubmit={handleCreate} className="space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <select
                aria-label="Entry kind"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as VaultKind)}
                className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-[#FAFAFA]"
              >
                <option value="note">Note</option>
                <option value="book">Book / Reading Log</option>
                <option value="resource">Resource / Link</option>
                <option value="journal">Daily Journal</option>
                <option value="health">Health / Workout Log</option>
                <option value="idea">Idea</option>
              </select>
              <input
                type="text"
                autoFocus
                aria-label="Entry title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Title..."
                className="md:col-span-2 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
              />
              <input
                type="text"
                aria-label="Entry topic"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="Topic (e.g. CS 301, Agency)"
                className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <textarea
                rows={2}
                aria-label="Entry body"
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Write your notes, reflection, workout split, or book takeaways..."
                className="flex-1 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
              />
              <div className="flex flex-col justify-between gap-2 sm:w-56">
                <input
                  type="url"
                  aria-label="Optional URL"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://... (optional)"
                  className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA]"
                >
                  Save Entry
                </button>
              </div>
            </div>
            {errorMsg && (
              <p role="alert" className="text-xs text-[#EF4444]">
                {errorMsg}
              </p>
            )}
          </form>
        </section>
      )}

      {/* Vault Entries Grid */}
      {filtered.length === 0 ? (
        <div className="p-10 text-center font-mono text-xs text-zinc-500 dark:text-[#71717A]">
          NO ENTRIES MATCH THIS FILTER
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2">
          {filtered.map((entry, idx) => {
            const isEditing = editingId === entry.id;
            const cellBorders = `border-b border-zinc-200 dark:border-[#141416] ${
              idx % 2 === 0 ? 'md:border-r md:border-zinc-200 md:dark:border-[#141416]' : ''
            }`;

            if (isEditing) {
              return (
                <article key={entry.id} className={`p-4 sm:p-5 space-y-3 bg-zinc-50 dark:bg-[#050505] ${cellBorders}`}>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!editTitle.trim()) return;
                      onUpdateVault(entry.id, {
                        title: editTitle.trim(),
                        topic: editTopic.trim() || 'General',
                        body: editBody.trim(),
                        url: editUrl.trim() || undefined,
                      });
                      setEditingId(null);
                    }}
                    className="space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        autoFocus
                        aria-label="Edit vault title"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="flex-1 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA]"
                      />
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel vault edit"
                        className="p-1 rounded-[2px] text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        aria-label="Edit vault topic"
                        value={editTopic}
                        onChange={(e) => setEditTopic(e.target.value)}
                        placeholder="Topic"
                        className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                      />
                      <input
                        type="url"
                        aria-label="Edit vault URL"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="https://... (optional)"
                        className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                      />
                    </div>
                    <textarea
                      rows={3}
                      aria-label="Edit vault body"
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA]"
                      >
                        Save Note
                      </button>
                    </div>
                  </form>
                </article>
              );
            }

            return (
              <article key={entry.id} className={`p-4 sm:p-5 flex flex-col justify-between gap-3 group ${cellBorders}`}>
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                        {entry.kind === 'book' ? 'Reading Log' : entry.kind} · {entry.topic || 'General'}
                      </p>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-[#FAFAFA] mt-0.5">
                        {entry.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(entry.id);
                          setEditTitle(entry.title);
                          setEditTopic(entry.topic);
                          setEditBody(entry.body);
                          setEditUrl(entry.url ?? '');
                        }}
                        aria-label={`Edit ${entry.title}`}
                        className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(entry.id)}
                        aria-label={`Favorite ${entry.title}`}
                        className={`p-1 ${
                          entry.favorite
                            ? 'text-[#EF4444]'
                            : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-[#FAFAFA]'
                        }`}
                      >
                        <Star className="h-3.5 w-3.5" fill={entry.favorite ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteVault(entry.id)}
                        aria-label={`Delete ${entry.title}`}
                        className="p-1 text-zinc-400 hover:text-[#EF4444]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-[#A1A1AA] leading-relaxed whitespace-pre-line">
                    {entry.body}
                  </p>
                </div>
                <div className="pt-2 border-t border-zinc-100 dark:border-[#141416] flex items-center justify-between font-mono text-[10.5px] text-zinc-500 dark:text-[#71717A]">
                  <span className="flex items-center gap-1.5">
                    <BookMarked className="h-3 w-3" />
                    <span>{LIFE_AREAS.find((a) => a.id === entry.areaId)?.name ?? 'Knowledge'}</span>
                  </span>
                  {entry.url && (
                    <a
                      href={entry.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 font-medium text-[#EF4444] hover:underline"
                    >
                      <span>OPEN LINK</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export function createPromotedTaskFromInbox(entry: VaultEntry): TaskItem {
  const domain =
    entry.areaId === 'studies'
      ? 'student'
      : entry.areaId === 'business_agency'
        ? 'agency'
        : 'life';
  return {
    id: makeSafeId('task'),
    title: entry.title,
    domain,
    status: 'todo',
    priority: 'normal',
    dueDate: toLocalIsoDate(),
    areaId: entry.areaId || 'personal_dev',
    isExam: false,
  };
}

export function createPromotedProjectFromInbox(entry: VaultEntry): ProjectOrGoal {
  const domain =
    entry.areaId === 'studies'
      ? 'student'
      : entry.areaId === 'business_agency'
        ? 'agency'
        : 'life';
  return {
    id: makeSafeId('proj'),
    kind: 'project',
    title: entry.title,
    domain,
    areaId: entry.areaId || 'personal_dev',
    quarter: 'Q1',
    status: 'in_progress',
    actionSteps: entry.body ? [entry.body.slice(0, 140)] : ['Define first milestone'],
    dueDate: '2027-06-30',
  };
}
