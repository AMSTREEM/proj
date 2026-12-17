import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  ArrowUpRight,
  BookMarked,
  Inbox,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { LIFE_AREAS } from '../data/seedData';
import { ProjectOrGoal, TaskItem, VaultEntry, VaultKind } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { EASE_SETTLE, SPRING_SNAPPY } from '../utils/motionConfig';
import { CollapsiblePanel, SegmentedControl } from './MotionPrimitives';
import {
  ActionButton,
  EmptyState,
  PillSelect,
  ViewHeader,
} from './DesignSystem';
import { KnowledgeConstellationMap } from './VisualCharts';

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
  const [captureUrl, setCaptureUrl] = useState('');
  const [topic, setTopic] = useState('Agency');
  const [areaId, setAreaId] = useState('business_agency');
  const [errorMsg, setErrorMsg] = useState('');
  const [inboxSearch, setInboxSearch] = useState('');

  const inboxItems = entries.filter((e) => e.kind === 'inbox');
  const visibleInboxItems = inboxItems.filter(
    (entry) =>
      !inboxSearch.trim() ||
      (entry.title + ' ' + entry.body + ' ' + entry.topic + ' ' + (entry.url ?? ''))
        .toLowerCase()
        .includes(inboxSearch.trim().toLowerCase()),
  );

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
      url: captureUrl.trim() || undefined,
      topic: topic.trim() || 'General',
      areaId,
      favorite: false,
      status: 'to_review',
      createdDate: toLocalIsoDate(),
    });
    setTitle('');
    setBody('');
    setCaptureUrl('');
  };

  return (
    <div className="oryn-module oryn-module--inbox oryn-doc-wide space-y-8 pb-12">
      <ViewHeader
        entity="vault"
        icon={<Inbox className="h-5 w-5" strokeWidth={1.6} />}
        title="Capture Inbox"
        subtitle="Pre-categorize raw thoughts, product ideas, study notes, and links before routing them."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 lg:sticky lg:top-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-subtle)]">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Quick capture
            </h2>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Drop a raw note, URL, or task candidate for later triage.
            </p>
          </div>
          <form onSubmit={handleCapture} className="p-4 space-y-2.5">
            <input
              type="text"
              aria-label="Capture title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Capture an idea, content hook, or bookmark..."
              className="ui-input h-8 w-full px-2.5 text-[13px]"
            />
            <PillSelect
              aria-label="Capture life area"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              containerClassName="h-8 w-full"
              options={LIFE_AREAS.map((a) => ({ value: a.id, label: a.name }))}
            />
            <textarea
              rows={3}
              aria-label="Capture notes"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Optional context or notes..."
              className="ui-input w-full px-2.5 py-1.5 text-[12px]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
              <input
                type="url"
                aria-label="Capture URL"
                value={captureUrl}
                onChange={(e) => setCaptureUrl(e.target.value)}
                placeholder="https://... (optional)"
                className="ui-input h-8 w-full px-2.5 text-[12px]"
              />
              <input
                type="text"
                aria-label="Capture topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Topic"
                className="ui-input h-8 w-full px-2.5 text-[12px]"
              />
            </div>
            <ActionButton type="submit" variant="primary" size="md" className="w-full justify-center">
              <Plus className="h-3.5 w-3.5" />
              <span>Add to Inbox</span>
            </ActionButton>
            {errorMsg && (
              <p role="alert" className="text-[12px] text-[var(--semantic-danger)]">
                {errorMsg}
              </p>
            )}
          </form>

          <div className="grid grid-cols-2 border-t border-[var(--border-subtle)] divide-x divide-[var(--border-subtle)]">
            <div className="px-4 py-3">
              <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Awaiting triage
              </span>
              <span className="mt-1 block font-mono text-[20px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                {inboxItems.length}
              </span>
            </div>
            <div className="px-4 py-3">
              <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Saved links
              </span>
              <span className="mt-1 block font-mono text-[20px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                {inboxItems.filter((item) => Boolean(item.url)).length}
              </span>
            </div>
          </div>
        </aside>

        <section className="lg:col-span-8 min-w-0 border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Items awaiting triage
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {inboxItems.length}
              </span>
            </div>
            <label className="relative block w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                aria-label="Search inbox items"
                value={inboxSearch}
                onChange={(e) => setInboxSearch(e.target.value)}
                placeholder="Find something to process..."
                className="ui-input h-7 w-full pl-8 pr-2.5 text-[12px]"
              />
            </label>
          </div>

          {inboxItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                artwork="inbox"
                title="Inbox zero achieved"
                description="Capture raw thoughts on the left whenever inspiration strikes."
              />
            </div>
          ) : visibleInboxItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                artwork="inbox"
                title="No matching captures"
                description="Try a different search term."
              />
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              <AnimatePresence initial={false}>
                {visibleInboxItems.map((item) => (
                  <motion.li
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
                    transition={{ duration: 0.16, ease: EASE_SETTLE }}
                    className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 overflow-hidden hover:bg-[var(--bg-hover)]/35 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-[13px] font-medium text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      {item.body && (
                        <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                          {item.body}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                        <span>{item.topic || 'General'}</span>
                        <span>·</span>
                        <span>
                          {LIFE_AREAS.find((a) => a.id === item.areaId)?.name ?? item.areaId}
                        </span>
                        {item.url && (
                          <>
                            <span>·</span>
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 font-medium text-[var(--text-primary)] underline hover:opacity-80"
                            >
                              Open captured link
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap xl:flex-nowrap items-center xl:justify-end gap-1.5 shrink-0">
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
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

interface VaultViewProps {
  entries: VaultEntry[];
  projects?: ProjectOrGoal[];
  onAddVault: (entry: VaultEntry) => void;
  onUpdateVault: (entryId: string, patch: Partial<VaultEntry>) => void;
  onToggleFavorite: (entryId: string) => void;
  onDeleteVault: (entryId: string) => void;
}

type VaultFilter = 'all' | 'note' | 'book' | 'resource' | 'journal' | 'health' | 'idea';
type VaultScope = 'active' | 'favorites' | 'archived' | 'all';
type VaultSort = 'recent' | 'oldest' | 'title';
type VaultViewMode = 'list' | 'graph';

export const VaultView: React.FC<VaultViewProps> = ({
  entries,
  projects = [],
  onAddVault,
  onUpdateVault,
  onToggleFavorite,
  onDeleteVault,
}) => {
  const [vaultMode, setVaultMode] = useState<VaultViewMode>('graph');
  const [filter, setFilter] = useState<VaultFilter>('all');
  const [scope, setScope] = useState<VaultScope>('active');
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [sort, setSort] = useState<VaultSort>('recent');
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [showAddVault, setShowAddVault] = useState(false);
  const vaultTitleInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (showAddVault) {
      vaultTitleInputRef.current?.focus({ preventScroll: true });
    }
  }, [showAddVault]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editVaultTitleInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (editingId) {
      editVaultTitleInputRef.current?.focus({ preventScroll: true });
    }
  }, [editingId]);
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
      .filter((e) => {
        if (scope === 'favorites') return e.favorite && e.status !== 'archived';
        if (scope === 'archived') return e.status === 'archived';
        if (scope === 'active') return e.status !== 'archived';
        return true;
      })
      .filter((e) => (filter === 'all' ? true : e.kind === filter))
      .filter((e) => areaFilter === 'all' || e.areaId === areaFilter)
      .filter((e) => {
        if (!q) return true;
        return (
          e.title.toLowerCase().includes(q) ||
          e.body.toLowerCase().includes(q) ||
          e.topic.toLowerCase().includes(q) ||
          (e.url ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sort === 'title') return a.title.localeCompare(b.title);
        const order = b.createdDate.localeCompare(a.createdDate);
        return sort === 'recent' ? order : -order;
      });
  }, [entries, filter, scope, search, areaFilter, sort]);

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
      areaId: newKind === 'health' ? 'health_fitness' : newAreaId,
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

  const knowledgeEntries = entries.filter((entry) => entry.kind !== 'inbox');
  const activeCount = knowledgeEntries.filter((entry) => entry.status !== 'archived').length;
  const favoriteCount = knowledgeEntries.filter(
    (entry) => entry.favorite && entry.status !== 'archived',
  ).length;
  const archivedCount = knowledgeEntries.filter((entry) => entry.status === 'archived').length;

  return (
    <div className="oryn-module oryn-module--vault oryn-doc-wide space-y-7 pb-12">
      <ViewHeader
        entity="vault"
        icon={<BookMarked className="h-5 w-5" strokeWidth={1.6} />}
        title="Knowledge Vault"
        subtitle="A searchable library for the information worth keeping."
        rightSlot={
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                aria-label="Search knowledge vault"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes, books..."
                className="ui-input h-7 w-44 sm:w-56 pl-8 pr-2.5 text-[12px]"
              />
            </div>
            <ActionButton
              variant="primary"
              size="sm"
              onClick={() => setShowAddVault((v) => !v)}
              aria-expanded={showAddVault}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showAddVault ? 'Close' : 'Add Entry'}</span>
            </ActionButton>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {(
          [
            { id: 'active' as VaultScope, label: 'Active', count: activeCount },
            { id: 'favorites' as VaultScope, label: 'Favorites', count: favoriteCount },
            { id: 'archived' as VaultScope, label: 'Archived', count: archivedCount },
            { id: 'all' as VaultScope, label: 'All entries', count: knowledgeEntries.length },
          ]
        ).map((tab, idx) => {
          const isCurrent = scope === tab.id;
          const borderClass = [
            idx < 2 ? 'border-b lg:border-b-0' : '',
            idx % 2 === 0 ? 'border-r' : '',
            idx < 3 ? 'lg:border-r' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              aria-pressed={isCurrent}
              className={`px-4 py-3.5 text-left transition-colors cursor-pointer relative border-[var(--border-subtle)] ${borderClass} ${
                isCurrent ? 'bg-[var(--bg-hover)]/45' : 'hover:bg-[var(--bg-hover)]/30'
              }`}
            >
              <span className="block font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">
                {tab.label}
              </span>
              <span className="mt-1.5 block font-mono text-[26px] font-semibold leading-none tabular-nums text-[var(--text-primary)]">
                {tab.count}
              </span>
              {isCurrent && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--accent-primary)]"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="overflow-x-auto no-scrollbar">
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
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <PillSelect
            aria-label="Filter by life area"
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Every life area' },
              ...LIFE_AREAS.map((area) => ({ value: area.id, label: area.name })),
            ]}
          />
          <PillSelect
            aria-label="Sort knowledge entries"
            value={sort}
            onChange={(e) => setSort(e.target.value as VaultSort)}
            options={[
              { value: 'recent', label: 'Newest first' },
              { value: 'oldest', label: 'Oldest first' },
              { value: 'title', label: 'Title A–Z' },
            ]}
          />
          <SegmentedControl<VaultViewMode>
            layoutId="vault-view-mode"
            ariaLabel="Knowledge vault view mode"
            controlsPanels
            panelIdPrefix="vault-view"
            value={vaultMode}
            onChange={setVaultMode}
            options={[
              { id: 'graph', label: 'Star-Map' },
              { id: 'list', label: 'List' },
            ]}
          />
          <span className="text-[11px] text-[var(--text-muted)] pl-1">
            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
              {filtered.length}
            </span>{' '}
            /{' '}
            <span className="font-mono tabular-nums">{knowledgeEntries.length}</span>
          </span>
        </div>
      </div>

      <CollapsiblePanel open={showAddVault}>
        <div className="py-4 border-t border-b border-[var(--border-subtle)] space-y-3">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Add to Knowledge Vault
          </h2>
          <form onSubmit={handleCreate} className="space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <PillSelect
                aria-label="Entry kind"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as VaultKind)}
                containerClassName="h-8 w-full"
                options={[
                  { value: 'note', label: 'Note' },
                  { value: 'book', label: 'Book / Reading Log' },
                  { value: 'resource', label: 'Resource / Link' },
                  { value: 'journal', label: 'Daily Journal' },
                  { value: 'health', label: 'Health / Workout Log' },
                  { value: 'idea', label: 'Idea' },
                ]}
              />
              <input
                ref={vaultTitleInputRef}
                type="text"
                aria-label="Entry title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Title..."
                className="ui-input h-8 md:col-span-2 px-2.5 text-[13px]"
              />
              <input
                type="text"
                aria-label="Entry topic"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="Topic (e.g. CS 301, Agency)"
                className="ui-input h-8 px-2.5 text-[12px]"
              />
              <PillSelect
                aria-label="Entry life area"
                value={newAreaId}
                onChange={(e) => setNewAreaId(e.target.value)}
                disabled={newKind === 'health'}
                containerClassName="h-8 w-full"
                options={LIFE_AREAS.map((area) => ({ value: area.id, label: area.name }))}
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                aria-label="Entry body"
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Write your notes, reflection, workout split, or book takeaways..."
                className="ui-input flex-1 px-2.5 py-1.5 text-[12px]"
              />
              <div className="flex flex-col justify-between gap-2 sm:w-56">
                <input
                  type="url"
                  aria-label="Optional URL"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://... (optional)"
                  className="ui-input h-8 px-2.5 text-[12px]"
                />
                <ActionButton type="submit" variant="primary" size="md">
                  Save Entry
                </ActionButton>
              </div>
            </div>
            {errorMsg && (
              <p role="alert" className="text-[12px] text-[var(--semantic-danger)]">
                {errorMsg}
              </p>
            )}
          </form>
        </div>
      </CollapsiblePanel>

      <div
        key={vaultMode}
        role="tabpanel"
        id={`vault-view-panel-${vaultMode}`}
        aria-labelledby={`vault-view-tab-${vaultMode}`}
        className={`oryn-view-enter space-y-6 ${
          vaultMode === 'graph'
            ? 'py-1'
            : 'p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px]'
        }`}
      >
        {vaultMode === 'graph' ? (
          <KnowledgeConstellationMap
            entries={filtered}
            projects={projects}
            onToggleFavorite={onToggleFavorite}
            onUpdateVault={onUpdateVault}
            onStartEdit={(entry) => {
              setVaultMode('list');
              setEditingId(entry.id);
              setEditTitle(entry.title);
              setEditTopic(entry.topic);
              setEditBody(entry.body);
              setEditUrl(entry.url ?? '');
              setEditAreaId(entry.areaId || 'knowledge');
            }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            artwork="vault"
            title="No entries match this filter"
            description="Try clearing your search or adding a new note, book summary, or journal entry."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {filtered.map((entry) => {
            const isEditing = editingId === entry.id;
            const kindLabel = entry.kind === 'book' ? 'Reading log' : entry.kind;
            const areaLabel = LIFE_AREAS.find((a) => a.id === entry.areaId)?.name ?? 'Knowledge';

            if (isEditing) {
              return (
                <div
                  key={entry.id}
                  className="h-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4"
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
                        ref={editVaultTitleInputRef}
                        type="text"
                        aria-label="Edit vault title"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="ui-input h-8 flex-1 px-2.5 text-[13px] font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel vault edit"
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        aria-label="Edit vault topic"
                        value={editTopic}
                        onChange={(e) => setEditTopic(e.target.value)}
                        placeholder="Topic"
                        className="ui-input h-8 px-2.5 text-[12px]"
                      />
                      <PillSelect
                        aria-label="Edit life area"
                        value={editAreaId}
                        onChange={(e) => setEditAreaId(e.target.value)}
                        containerClassName="h-8 w-full"
                        options={LIFE_AREAS.map((area) => ({
                          value: area.id,
                          label: area.name,
                        }))}
                      />
                      <input
                        type="url"
                        aria-label="Edit vault URL"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="https://... (optional)"
                        className="ui-input h-8 px-2.5 text-[12px]"
                      />
                    </div>
                    <textarea
                      rows={3}
                      aria-label="Edit vault body"
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="ui-input w-full px-2.5 py-1.5 text-[12px]"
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
              <article
                key={entry.id}
                className="h-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3 group hover:border-[var(--border-default)] transition-colors"
              >
                <div className="space-y-2.5 flex-1">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <h3 className="text-[14px] font-semibold text-[var(--text-primary)] leading-snug line-clamp-2">
                      {entry.title}
                    </h3>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(entry.id);
                          setEditTitle(entry.title);
                          setEditTopic(entry.topic);
                          setEditBody(entry.body);
                          setEditUrl(entry.url ?? '');
                          setEditAreaId(entry.areaId || 'knowledge');
                        }}
                        aria-label={`Edit ${entry.title}`}
                        className="inline-flex h-6 w-6 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.85 }}
                        transition={SPRING_SNAPPY}
                        onClick={() => onToggleFavorite(entry.id)}
                        aria-label={`Favorite ${entry.title}`}
                        className={`inline-flex h-6 w-6 items-center justify-center transition-colors cursor-pointer ${
                          entry.favorite
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Star
                          className="h-3.5 w-3.5"
                          fill={entry.favorite ? 'currentColor' : 'none'}
                        />
                      </motion.button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateVault(entry.id, {
                            status: entry.status === 'archived' ? 'active' : 'archived',
                          })
                        }
                        aria-label={
                          entry.status === 'archived'
                            ? 'Restore ' + entry.title
                            : 'Archive ' + entry.title
                        }
                        title={entry.status === 'archived' ? 'Restore' : 'Archive'}
                        className="inline-flex h-6 w-6 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteVault(entry.id)}
                        aria-label={`Delete ${entry.title}`}
                        className="inline-flex h-6 w-6 items-center justify-center text-[var(--text-muted)] hover:text-[var(--semantic-danger)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {entry.body ? (
                    <div>
                      <p
                        className={`text-[13px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-line ${
                          expandedIds.includes(entry.id) ? '' : 'line-clamp-3'
                        }`}
                      >
                        {entry.body}
                      </p>
                      {entry.body.length > 260 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((ids) =>
                              ids.includes(entry.id)
                                ? ids.filter((id) => id !== entry.id)
                                : [...ids, entry.id],
                            )
                          }
                          className="mt-1.5 text-[11px] font-medium text-[var(--text-primary)] underline hover:opacity-80 cursor-pointer"
                        >
                          {expandedIds.includes(entry.id) ? 'Collapse note' : 'Read full note'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-[12px] italic text-[var(--text-faint)]">
                      No content yet. Edit this entry to add details.
                    </p>
                  )}
                </div>

                <div className="mt-auto pt-2.5 border-t border-[var(--border-subtle)] grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-[11px] text-[var(--text-muted)]">
                  <span className="truncate capitalize">
                    {kindLabel} · {entry.topic || 'General'} · {areaLabel}
                  </span>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {entry.url && (
                      <a
                        href={entry.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 font-medium text-[var(--text-primary)] underline hover:opacity-80"
                      >
                        <span>Open</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                    <span className="font-mono tabular-nums text-[var(--text-faint)]">
                      {entry.createdDate}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      </div>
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
    dueDate: `${new Date().getFullYear()}-12-31`,
  };
}
