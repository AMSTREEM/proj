import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Archive, ArrowUpRight, BookMarked, Inbox, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { LifeArea } from '../types/os';
import { ProjectOrGoal, TaskItem, VaultEntry, VaultKind } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { EASE_SETTLE, SPRING_SNAPPY } from '../utils/motionConfig';
import { CollapsiblePanel, SegmentedControl } from './MotionPrimitives';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

interface InboxViewProps {
  entries: VaultEntry[];
  areas: LifeArea[];
  onAddVault: (entry: VaultEntry) => void;
  onPromoteToTask: (entry: VaultEntry) => void;
  onPromoteToProject: (entry: VaultEntry) => void;
  onMoveToVault: (entryId: string, nextKind: VaultKind) => void;
  onDeleteVault: (entryId: string) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  entries,
  areas,
  onAddVault,
  onPromoteToTask,
  onPromoteToProject,
  onMoveToVault,
  onDeleteVault,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [topic, setTopic] = useState('General');
  const [areaId, setAreaId] = useState('personal_dev');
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
    <Surface padding="none" className="overflow-hidden divide-y divide-[var(--border-subtle)]">
      <div className="p-4 space-y-3.5 bg-[var(--bg-elevated)]/40">
        <SectionHeader
          title="Capture Inbox"
          subtitle="Pre-categorize raw thoughts, product ideas, study notes, and links before routing them."
        />

        <form onSubmit={handleCapture} className="space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <input
              type="text"
              aria-label="Capture title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Capture an idea, content hook, or bookmark..."
              className="ui-input md:col-span-2 px-2.5 py-1.5 text-xs"
            />
            <select
              aria-label="Capture life area"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              className="ui-input px-2.5 py-1.5 text-xs"
            >
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              aria-label="Capture notes"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Optional context or URL..."
              className="ui-input flex-1 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              aria-label="Capture topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Topic"
              className="ui-input w-full sm:w-40 px-2.5 py-1.5 text-xs"
            />
            <ActionButton type="submit" variant="primary" size="md">
              <Plus className="h-3.5 w-3.5" />
              <span>Add to Inbox</span>
            </ActionButton>
          </div>
          {errorMsg && (
            <p role="alert" className="text-xs text-[var(--semantic-danger)]">
              {errorMsg}
            </p>
          )}
        </form>
      </div>

      <div className="p-4 space-y-3.5">
        <SectionHeader
          title={`Items Awaiting Triage (${inboxItems.length})`}
          subtitle="Promote entries into active tasks, quarterly projects, or your Knowledge Vault"
        />

        {inboxItems.length === 0 ? (
          <EmptyState
            icon={<Inbox className="h-4 w-4" />}
            title="Inbox Zero Achieved"
            description="Capture raw thoughts above whenever inspiration strikes."
          />
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            <AnimatePresence initial={false}>
              {inboxItems.map((item) => (
                <motion.li
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
                  transition={{ duration: 0.16, ease: EASE_SETTLE }}
                  className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 overflow-hidden"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-[13px] font-medium text-[var(--text-primary)]">{item.title}</p>
                    {item.body && (
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {item.body}
                      </p>
                    )}
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {item.topic || 'General'} ·{' '}
                      {LIFE_AREAS.find((a) => a.id === item.areaId)?.name ?? item.areaId}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <ActionButton size="xs" onClick={() => onPromoteToTask(item)}>
                      Promote to Task
                    </ActionButton>
                    <ActionButton size="xs" onClick={() => onPromoteToProject(item)}>
                      Promote to Project
                    </ActionButton>
                    <ActionButton size="xs" onClick={() => onMoveToVault(item.id, 'resource')}>
                      Save to Vault
                    </ActionButton>
                    <button
                      type="button"
                      onClick={() => onDeleteVault(item.id)}
                      aria-label={`Delete inbox item ${item.title}`}
                      className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--bg-hover)] transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </Surface>
  );
};

interface VaultViewProps {
  entries: VaultEntry[];
  areas: LifeArea[];
  onAddVault: (entry: VaultEntry) => void;
  onUpdateVault: (entryId: string, patch: Partial<VaultEntry>) => void;
  onToggleFavorite: (entryId: string) => void;
  onDeleteVault: (entryId: string) => void;
}

type VaultFilter = 'all' | 'note' | 'book' | 'resource' | 'journal' | 'health' | 'idea';
type VaultStatusFilter = 'active' | 'archived' | 'all';

export const VaultView: React.FC<VaultViewProps> = ({
  entries,
  areas,
  onAddVault,
  onUpdateVault,
  onToggleFavorite,
  onDeleteVault,
}) => {
  const [filter, setFilter] = useState<VaultFilter>('all');
  const [statusFilter, setStatusFilter] = useState<VaultStatusFilter>('active');
  const [search, setSearch] = useState('');
  const [showAddVault, setShowAddVault] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editAreaId, setEditAreaId] = useState('knowledge');
  const [newKind, setNewKind] = useState<VaultKind>('note');
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newAreaId, setNewAreaId] = useState('knowledge');
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .filter((e) => e.kind !== 'inbox')
      .filter((e) => (filter === 'all' ? true : e.kind === filter))
      .filter((e) => statusFilter === 'all' || (statusFilter === 'archived' ? e.status === 'archived' : e.status !== 'archived'))
      .filter((e) => {
        if (!q) return true;
        return (
          e.title.toLowerCase().includes(q) ||
          e.body.toLowerCase().includes(q) ||
          e.topic.toLowerCase().includes(q)
        );
      });
  }, [entries, filter, statusFilter, search]);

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
      areaId: newAreaId,
      favorite: false,
      status: 'active',
      createdDate: toLocalIsoDate(),
    });
    setNewTitle('');
    setNewTopic('');
    setNewBody('');
    setNewUrl('');
    setNewAreaId('knowledge');
    setShowAddVault(false);
  };

  return (
    <Surface padding="none" className="overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <SegmentedControl<VaultFilter>
          layoutId="vault-kind-filter"
          ariaLabel="Filter vault entries by kind"
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'All' },
            { id: 'note', label: 'Notes' },
            { id: 'book', label: 'Books' },
            { id: 'resource', label: 'Resources' },
            { id: 'journal', label: 'Journals' },
            { id: 'health', label: 'Health' },
            { id: 'idea', label: 'Ideas' },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as VaultStatusFilter)}
            aria-label="Filter active or archived knowledge" className="ui-input min-w-0 px-2 py-1.5 text-xs">
            <option value="active">Active</option>
            <option value="archived">Archive</option>
            <option value="all">All records</option>
          </select>
          <input
            type="search"
            aria-label="Search knowledge vault"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes, books, journals..."
            className="ui-input flex-1 lg:w-60 px-2.5 py-1.5 text-xs"
          />
          <ActionButton
            variant="primary"
            size="sm"
            onClick={() => setShowAddVault((v) => !v)}
            aria-expanded={showAddVault}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showAddVault ? 'Close' : 'Add Note'}</span>
          </ActionButton>
        </div>
      </div>

      <CollapsiblePanel open={showAddVault}>
        <div className="p-4 border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] space-y-3">
          <SectionHeader title="Add to Knowledge Vault" />
          <form onSubmit={handleCreate} className="space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <select
                aria-label="Entry kind"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as VaultKind)}
                className="ui-input px-2.5 py-1.5 text-xs"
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
                className="ui-input md:col-span-2 px-2.5 py-1.5 text-xs"
              />
              <select aria-label="Knowledge entry life area" value={newAreaId} onChange={(e) => setNewAreaId(e.target.value)} className="ui-input px-2.5 py-1.5 text-xs">{LIFE_AREAS.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</select>
              <input
                type="text"
                aria-label="Entry topic"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="Topic (e.g. CS 301, Agency)"
                className="ui-input px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                aria-label="Entry body"
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Write your notes, reflection, workout split, or book takeaways..."
                className="ui-input flex-1 px-2.5 py-1.5 text-xs"
              />
              <div className="flex flex-col justify-between gap-2 sm:w-56">
                <input
                  type="url"
                  aria-label="Optional URL"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://... (optional)"
                  className="ui-input px-2.5 py-1.5 text-xs"
                />
                <ActionButton type="submit" variant="primary" size="md">
                  Save Entry
                </ActionButton>
              </div>
            </div>
            {errorMsg && (
              <p role="alert" className="text-xs text-[var(--semantic-danger)]">
                {errorMsg}
              </p>
            )}
          </form>
        </div>
      </CollapsiblePanel>

      {filtered.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={<BookMarked className="h-4 w-4" />}
            title="No entries match this filter"
            description="Try clearing your search or adding a new note, book summary, or journal entry."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 -mb-px -mr-px">
          {filtered.map((entry) => {
            const isEditing = editingId === entry.id;

            if (isEditing) {
              return (
                <div
                  key={entry.id}
                  className="p-4 border-r border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40"
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!editTitle.trim()) return;
                      onUpdateVault(entry.id, {
                        title: editTitle.trim(),
                        topic: editTopic.trim() || 'General',
                        body: editBody.trim(),
                        url: editUrl.trim() || undefined,
                        areaId: editAreaId,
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
                        className="ui-input flex-1 px-2.5 py-1.5 text-xs font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel vault edit"
                        className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select aria-label="Edit knowledge life area" value={editAreaId} onChange={(e) => setEditAreaId(e.target.value)} className="ui-input px-2.5 py-1.5 text-xs">{LIFE_AREAS.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</select>
                      <input
                        type="text"
                        aria-label="Edit vault topic"
                        value={editTopic}
                        onChange={(e) => setEditTopic(e.target.value)}
                        placeholder="Topic"
                        className="ui-input px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="url"
                        aria-label="Edit vault URL"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="https://... (optional)"
                        className="ui-input px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <textarea
                      rows={3}
                      aria-label="Edit vault body"
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="ui-input w-full px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex justify-end">
                      <ActionButton type="submit" variant="primary" size="sm">
                        Save Note
                      </ActionButton>
                    </div>
                  </form>
                </div>
              );
            }

            return (
              <div
                key={entry.id}
                className="p-4 border-r border-b border-[var(--border-subtle)] flex flex-col justify-between gap-3 group hover:bg-[var(--bg-hover)]/40 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-[var(--text-muted)] capitalize">
                        {entry.kind === 'book' ? 'Reading Log' : entry.kind} · {LIFE_AREAS.find((area) => area.id === entry.areaId)?.name ?? 'Unassigned'} · {entry.topic || 'General'}{entry.status === 'archived' ? ' · Archived' : ''}
                      </p>
                      <h3 className="font-display text-sm font-semibold text-[var(--text-primary)] mt-0.5">
                        {entry.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateVault(entry.id, { status: entry.status === 'archived' ? 'active' : 'archived' })}
                        aria-label={entry.status === 'archived' ? `Restore ${entry.title}` : `Archive ${entry.title}`}
                        title={entry.status === 'archived' ? 'Restore to active library' : 'Move to archive'}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors">
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(entry.id);
                          setEditTitle(entry.title);
                          setEditTopic(entry.topic);
                          setEditBody(entry.body);
                          setEditUrl(entry.url ?? '');
                          setEditAreaId(entry.areaId ?? 'knowledge');
                        }}
                        aria-label={`Edit ${entry.title}`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.85 }}
                        transition={SPRING_SNAPPY}
                        onClick={() => onToggleFavorite(entry.id)}
                        aria-label={`Favorite ${entry.title}`}
                        className={`p-1 transition-colors ${
                          entry.favorite
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Star className="h-3.5 w-3.5" fill={entry.favorite ? 'currentColor' : 'none'} />
                      </motion.button>
                      <button
                        type="button"
                        onClick={() => onDeleteVault(entry.id)}
                        aria-label={`Delete ${entry.title}`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--semantic-danger)] transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                    {entry.body}
                  </p>
                </div>
                <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span className="flex items-center gap-1.5">
                    <BookMarked className="h-3.5 w-3.5" />
                    <span>{LIFE_AREAS.find((a) => a.id === entry.areaId)?.name ?? 'Knowledge'}</span>
                  </span>
                  {entry.url && (
                    <a
                      href={entry.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
                    >
                      <span>Open Link</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Surface>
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
