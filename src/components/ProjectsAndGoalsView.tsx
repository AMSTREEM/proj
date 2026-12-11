import React, { useState } from 'react';
import { CalendarClock, CheckCircle2, CircleDashed, Pencil, Plus, Search, Target, Trash2, X } from 'lucide-react';
import { LIFE_AREAS, VISION_BOARD_CARDS } from '../data/seedData';
import {
  DomainType,
  ProjectKind,
  ProjectOrGoal,
  ProjectQuarter,
  ProjectStatus,
  TaskItem,
} from '../types/os';
import { calculateProjectProgress, getProjectActionStepIds, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { CollapsiblePanel, MotionProgressBar, SegmentedControl } from './MotionPrimitives';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

interface ProjectsAndGoalsViewProps {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  onAddProject: (project: ProjectOrGoal) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onUpdateProject: (projectId: string, patch: Partial<ProjectOrGoal>) => void;
  onDeleteProject: (projectId: string) => void;
}

export const ProjectsAndGoalsView: React.FC<ProjectsAndGoalsViewProps> = ({
  projects,
  tasks,
  onAddProject,
  onUpdateProjectStatus,
  onUpdateProject,
  onDeleteProject,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | ProjectKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<'due' | 'recent' | 'title'>('due');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const currentYear = new Date().getFullYear();
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPurpose, setEditPurpose] = useState('');
  const [editSuccessCriteria, setEditSuccessCriteria] = useState('');
  const [editQuarter, setEditQuarter] = useState<ProjectQuarter>('Q1');
  const [editDueDate, setEditDueDate] = useState('');
  const [editStepsText, setEditStepsText] = useState('');
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [successCriteria, setSuccessCriteria] = useState('');
  const [kind, setKind] = useState<ProjectKind>('project');
  const [domain, setDomain] = useState<DomainType>('agency');
  const [quarter, setQuarter] = useState<ProjectQuarter>('Q1');
  const [dueDate, setDueDate] = useState(`${currentYear}-12-31`);
  const [areaId, setAreaId] = useState('business_agency');
  const [firstStep, setFirstStep] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Enter a title for the project or annual goal.');
      return;
    }
    setErrorMsg('');
    const actionSteps = firstStep.trim() ? [firstStep.trim()] : [];
    onAddProject({
      id: makeSafeId('proj'),
      kind,
      title: title.trim(),
      purpose: purpose.trim() || undefined,
      successCriteria: successCriteria.trim() || undefined,
      domain,
      areaId,
      quarter,
      status: 'in_progress',
      actionSteps,
      actionStepIds: actionSteps.map(() => makeSafeId('step')),
      completedActionStepIds: [],
      dueDate,
    });
    setTitle('');
    setPurpose('');
    setSuccessCriteria('');
    setFirstStep('');
    setShowCreateForm(false);
  };

  const quarters: ProjectQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
  const todayIso = toLocalIsoDate();
  const visible = projects.filter((p) => {
    if (filterKind !== 'all' && p.kind !== filterKind) return false;
    if (areaFilter !== 'all' && p.areaId !== areaFilter) return false;
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    const hasNextAction = p.actionSteps.length > 0 || tasks.some((task) => task.projectId === p.id && task.status !== 'done');
    const needsAttention = p.status !== 'completed' && (p.dueDate < todayIso || !hasNextAction);
    if (attentionOnly && !needsAttention) return false;
    if (searchQuery.trim() && !`${p.title} ${p.areaId} ${p.kind} ${p.purpose ?? ''} ${p.successCriteria ?? ''}`.toLowerCase().includes(searchQuery.trim().toLowerCase())) return false;
    return true;
  }).sort((a, b) => {
    if (sortOrder === 'title') return a.title.localeCompare(b.title);
    const comparison = a.dueDate.localeCompare(b.dueDate);
    return sortOrder === 'due' ? comparison : -comparison;
  });
  const activeCount = projects.filter((p) => p.status === 'in_progress').length;
  const completedCount = projects.filter((p) => p.status === 'completed').length;
  const dueSoonDate = new Date(`${todayIso}T12:00:00`);
  dueSoonDate.setDate(dueSoonDate.getDate() + 14);
  const dueSoonIso = `${dueSoonDate.getFullYear()}-${String(dueSoonDate.getMonth() + 1).padStart(2, '0')}-${String(dueSoonDate.getDate()).padStart(2, '0')}`;
  const overdueCount = projects.filter((p) => p.status !== 'completed' && p.dueDate < todayIso).length;
  const dueSoonCount = projects.filter((p) => p.status !== 'completed' && p.dueDate >= todayIso && p.dueDate <= dueSoonIso).length;

  return (
    <div className="oryn-module oryn-module--projects space-y-3">
      <header className="oryn-module-heading">
        <div><p className="ui-section-label">STRATEGY / PERSONAL EXECUTION</p><h1>Projects &amp; goals</h1><p>Longer-horizon outcomes translated into active work.</p></div>
        <span>03 / DIRECTION</span>
      </header>
      {/* Strategic Pillars */}
      <Surface aria-label="Strategic Pillars" padding="none" className="overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <SectionHeader
            title={`${currentYear} Strategic Pillars`}
            subtitle="Core focus across Agency, Academics, and Personal Discipline"
          />
        </div>
        <div className="flex flex-col md:flex-row divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
          {VISION_BOARD_CARDS.map((card, index) => (
            <div key={card.id} className="flex-1 p-3 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>{card.subtitle}</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  0{index + 1}
                </span>
              </div>
              <h3 className="font-display text-base font-normal text-[var(--text-primary)]">
                {card.title}
              </h3>
            </div>
          ))}
        </div>
      </Surface>

      <Surface padding="none" className="overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-4">
          <div className="border-b border-r border-[var(--border-subtle)] p-3 sm:border-b-0"><p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Active</p><p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{activeCount}</p></div>
          <div className="border-b border-[var(--border-subtle)] p-3 sm:border-b-0 sm:border-r"><p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Completed</p><p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--semantic-success)]">{completedCount}</p></div>
          <div className="border-r border-[var(--border-subtle)] p-3"><p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Due in 14 days</p><p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{dueSoonCount}</p></div>
          <div className="p-3"><p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Overdue</p><p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${overdueCount ? 'text-[var(--semantic-danger)]' : 'text-[var(--text-primary)]'}`}>{overdueCount}</p></div>
        </div>
      </Surface>

      {/* Quarterly Roadmap */}
      <Surface padding="none" className="overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <SectionHeader title={`${currentYear} Quarterly Roadmap`} subtitle="Milestone pacing from Q1 through Q4" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          {quarters.map((q) => {
            const qItems = projects.filter((p) => p.quarter === q);
            return (
              <div key={q} className="p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                    {q} {currentYear}
                  </span>
                  <span className="surface-sunken rounded-[6px] border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums text-[var(--text-secondary)]">
                    {qItems.length}
                  </span>
                </div>
                {qItems.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No goals assigned</p>
                ) : (
                  <ul className="space-y-2">
                    {qItems.map((item) => (
                      <li
                        key={item.id}
                        className="text-xs border-t border-[var(--border-subtle)] pt-2 first:border-t-0 first:pt-0"
                      >
                        <p className="font-medium text-[var(--text-primary)] leading-snug">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5 capitalize">
                          {item.status.replace('_', ' ')}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </Surface>

      {/* Active Projects & Actionable Steps */}
      <Surface padding="none" className="overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2">
          <SectionHeader title="Projects & Actionable Steps" />
          <div className="flex flex-wrap items-center gap-1.5">
            <SegmentedControl<'all' | ProjectKind>
              layoutId="proj-kind-filter"
              ariaLabel="Filter projects by kind"
              value={filterKind}
              onChange={setFilterKind}
              options={[
                { id: 'all', label: 'All' },
                { id: 'project', label: 'Projects' },
                { id: 'goal', label: 'Goals' },
                { id: 'milestone', label: 'Milestones' },
              ]}
            />
            <select aria-label="Filter by life area" value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)} className="ui-input px-2 py-1.5 text-xs"><option value="all">All areas</option>{LIFE_AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            <button type="button" aria-pressed={attentionOnly} onClick={() => setAttentionOnly((value) => !value)} className={`inline-flex min-h-[32px] items-center rounded-[8px] border px-2.5 py-1 font-mono text-xs transition-colors ${attentionOnly ? 'border-[var(--text-primary)] bg-[var(--bg-elevated)] font-medium text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`}>Needs attention</button>
            <select aria-label="Sort goals and projects" value={sortOrder} onChange={(e) => setSortOrder(e.target.value as 'due' | 'recent' | 'title')} className="ui-input px-2 py-1.5 text-xs"><option value="due">Nearest due date</option><option value="recent">Furthest due date</option><option value="title">Title A–Z</option></select>
            <ActionButton
              variant="primary"
              size="sm"
              onClick={() => setShowCreateForm((v) => !v)}
              aria-expanded={showCreateForm}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showCreateForm ? 'Close' : 'New Goal'}</span>
            </ActionButton>
          </div>
        </div>

        <CollapsiblePanel open={showCreateForm}>
          <form
            onSubmit={handleCreate}
            className="p-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] grid grid-cols-1 md:grid-cols-[repeat(14,minmax(0,1fr))] gap-2.5"
          >
            <input
              type="text"
              autoFocus
              aria-label="Project or goal title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Launch Agency Portfolio & Outbound System"
              className="ui-input md:col-span-4 px-2.5 py-1.5 text-xs"
            />
            <select
              aria-label="Project kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as ProjectKind)}
              className="ui-input md:col-span-2 px-2.5 py-1.5 text-xs"
            >
              <option value="project">Project</option>
              <option value="goal">Goal</option>
              <option value="milestone">Milestone</option>
            </select>
            <select
              aria-label="Project quarter"
              value={quarter}
              onChange={(e) => setQuarter(e.target.value as ProjectQuarter)}
              className="ui-input md:col-span-2 px-2.5 py-1.5 text-xs"
            >
              <option value="Q1">Q1 {currentYear}</option>
              <option value="Q2">Q2 {currentYear}</option>
              <option value="Q3">Q3 {currentYear}</option>
              <option value="Q4">Q4 {currentYear}</option>
            </select>
            <input
              type="date"
              aria-label="Project due date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="ui-input md:col-span-2 px-2.5 py-1.5 text-xs font-mono"
            />
            <select
              aria-label="Project life area"
              value={areaId}
              onChange={(e) => {
                const id = e.target.value;
                setAreaId(id);
                setDomain(id === 'studies' ? 'student' : id === 'business_agency' ? 'agency' : 'life');
              }}
              className="ui-input md:col-span-2 px-2.5 py-1.5 text-xs"
            >
              {LIFE_AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <ActionButton type="submit" variant="primary" size="md" className="md:col-span-2">
              <Plus className="h-3.5 w-3.5" />
              <span>Create</span>
            </ActionButton>
            <input type="text" aria-label="Why this matters" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Why does this matter? (optional)" className="ui-input md:col-span-7 px-2.5 py-1.5 text-xs" />
            <input type="text" aria-label="Definition of success" value={successCriteria} onChange={(e) => setSuccessCriteria(e.target.value)} placeholder="What will success look like? (optional)" className="ui-input md:col-span-7 px-2.5 py-1.5 text-xs" />
            <input
              type="text"
              aria-label="First actionable step"
              value={firstStep}
              onChange={(e) => setFirstStep(e.target.value)}
              placeholder="First actionable step (optional)"
              className="ui-input md:col-span-full px-2.5 py-1.5 text-xs"
            />
            {errorMsg && (
              <p role="alert" className="md:col-span-full text-xs text-[var(--semantic-danger)]">
                {errorMsg}
              </p>
            )}
          </form>
        </CollapsiblePanel>

        {visible.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No matching goals or projects"
              description="Create a new project or goal above to map out your milestones."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2">
            {visible.map((proj, index) => {
              const pct = calculateProjectProgress(proj, tasks);
              const stepIds = getProjectActionStepIds(proj);
              const completedSteps = stepIds.filter((id) => proj.completedActionStepIds?.includes(id)).length;
              const linkedTasks = tasks.filter((task) => task.projectId === proj.id);
              const isEditing = editingProjectId === proj.id;
              const cellBorderClass = `border-[var(--border-subtle)] ${index < visible.length - 1 ? 'border-b' : ''} ${index % 2 === 0 ? 'md:border-r' : ''} ${index >= visible.length - (visible.length % 2 === 0 ? 2 : 1) ? 'md:border-b-0' : ''}`;

              if (isEditing) {
                return (
                  <div
                    key={proj.id}
                    className={`p-3.5 bg-[var(--bg-elevated)]/40 ${cellBorderClass}`}
                  >
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!editTitle.trim()) return;
                        const nextSteps = editStepsText.split('\n').map((step) => step.trim()).filter(Boolean).slice(0, 15);
                        const remainingSteps = [...proj.actionSteps];
                        const remainingIds = getProjectActionStepIds(proj);
                        const nextStepIds = nextSteps.map((step) => {
                          const existingIndex = remainingSteps.indexOf(step);
                          if (existingIndex < 0) return makeSafeId('step');
                          remainingSteps.splice(existingIndex, 1);
                          return remainingIds.splice(existingIndex, 1)[0];
                        });
                        onUpdateProject(proj.id, {
                          title: editTitle.trim(),
                          purpose: editPurpose.trim() || undefined,
                          successCriteria: editSuccessCriteria.trim() || undefined,
                          quarter: editQuarter,
                          dueDate: editDueDate || proj.dueDate,
                          actionSteps: nextSteps,
                          actionStepIds: nextStepIds,
                          completedActionStepIds: (proj.completedActionStepIds ?? []).filter((id) => nextStepIds.includes(id)),
                        });
                        setEditingProjectId(null);
                      }}
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          autoFocus
                          aria-label="Edit project title"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="ui-input flex-1 px-2.5 py-1.5 text-xs font-medium"
                        />
                        <button
                          type="button"
                          onClick={() => setEditingProjectId(null)}
                          aria-label="Cancel project edit"
                          className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input type="text" aria-label="Edit why this matters" value={editPurpose} onChange={(e) => setEditPurpose(e.target.value)} placeholder="Why this matters" className="ui-input px-2.5 py-1.5 text-xs" />
                        <input type="text" aria-label="Edit definition of success" value={editSuccessCriteria} onChange={(e) => setEditSuccessCriteria(e.target.value)} placeholder="Definition of success" className="ui-input px-2.5 py-1.5 text-xs" />
                        <select
                          aria-label="Edit project quarter"
                          value={editQuarter}
                          onChange={(e) => setEditQuarter(e.target.value as ProjectQuarter)}
                          className="ui-input px-2.5 py-1.5 text-xs"
                        >
                          <option value="Q1">Q1 {currentYear}</option>
                          <option value="Q2">Q2 {currentYear}</option>
                          <option value="Q3">Q3 {currentYear}</option>
                          <option value="Q4">Q4 {currentYear}</option>
                        </select>
                        <input
                          type="date"
                          aria-label="Edit target due date"
                          value={editDueDate}
                          onChange={(e) => setEditDueDate(e.target.value)}
                          className="ui-input px-2.5 py-1.5 text-xs font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                          Action Steps (one per line)
                        </label>
                        <textarea
                          rows={3}
                          aria-label="Edit action steps"
                          value={editStepsText}
                          onChange={(e) => setEditStepsText(e.target.value)}
                          className="ui-input w-full px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="flex justify-end">
                        <ActionButton type="submit" variant="primary" size="sm">
                          Save Goal
                        </ActionButton>
                      </div>
                    </form>
                  </div>
                );
              }

              return (
                <div
                  key={proj.id}
                  className={`p-3.5 space-y-2.5 group hover:bg-[var(--bg-hover)]/40 transition-colors flex flex-col justify-between ${cellBorderClass}`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] capitalize">
                          {proj.status === 'completed' ? <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--semantic-success)]" /> : proj.status === 'on_hold' ? <CircleDashed className="h-3 w-3 shrink-0 text-[var(--semantic-warning)]" /> : <Target className="h-3 w-3 shrink-0 text-[var(--text-primary)]" />}
                          <span className="truncate">{proj.kind} · {proj.quarter} · {LIFE_AREAS.find((a) => a.id === proj.areaId)?.name ?? proj.areaId}</span>
                        </p>
                        <h3 className="font-display text-base font-normal text-[var(--text-primary)]">
                          {proj.title}
                        </h3>
                        {proj.purpose && <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{proj.purpose}</p>}
                        {proj.successCriteria && <p className="text-[11px] text-[var(--text-muted)]"><span className="font-semibold text-[var(--text-secondary)]">Success:</span> {proj.successCriteria}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProjectId(proj.id);
                            setEditTitle(proj.title);
                            setEditPurpose(proj.purpose ?? '');
                            setEditSuccessCriteria(proj.successCriteria ?? '');
                            setEditQuarter(proj.quarter);
                            setEditDueDate(proj.dueDate);
                            setEditStepsText(proj.actionSteps.join('\n'));
                          }}
                          aria-label={`Edit project ${proj.title}`}
                          className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          aria-label={`Delete project ${proj.title}`}
                          className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--semantic-danger)] transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--text-muted)]">Execution progress</span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                          {pct === null ? '—' : pct + '%'}
                        </span>
                      </div>
                      {pct === null ? <p className="text-[10px] text-[var(--text-muted)]">No tracked work yet. Add action steps or link tasks to measure progress.</p> : <MotionProgressBar percent={pct} accent="neutral" />}
                      <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{completedSteps}/{stepIds.length} action steps · {linkedTasks.filter((task) => task.status === 'done').length}/{linkedTasks.length} linked tasks complete</p>
                    </div>

                    {proj.actionSteps.length > 0 && (
                      <ul className="space-y-1 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                        {proj.actionSteps.map((step, i) => {
                          const stepId = stepIds[i];
                          const isDone = proj.completedActionStepIds?.includes(stepId) ?? false;
                          return <li key={stepId} className="flex items-center gap-1.5">
                            <button type="button" onClick={() => onUpdateProject(proj.id, { actionStepIds: stepIds, completedActionStepIds: isDone ? (proj.completedActionStepIds ?? []).filter((id) => id !== stepId) : [...(proj.completedActionStepIds ?? []), stepId] })} aria-pressed={isDone} aria-label={`${isDone ? 'Reopen' : 'Complete'} action step: ${step}`} className={`inline-flex min-h-[28px] min-w-[28px] shrink-0 items-center justify-center rounded-[6px] transition-colors hover:bg-[var(--bg-hover)] ${isDone ? 'text-[var(--semantic-success)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>
                              {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleDashed className="h-3.5 w-3.5" />}
                            </button>
                            <span className={`font-mono text-[11px] tabular-nums ${isDone ? 'text-[var(--semantic-success)]' : 'text-[var(--text-muted)]'}`}>{String(i + 1).padStart(2, '0')}</span>
                            <span className={isDone ? 'text-[var(--text-muted)] line-through' : ''}>{step}</span>
                          </li>;
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      <CalendarClock className="mr-1 inline h-3 w-3" />Due {proj.dueDate}
                    </span>
                    <select
                      aria-label={`Status for ${proj.title}`}
                      value={proj.status}
                      onChange={(e) => onUpdateProjectStatus(proj.id, e.target.value as ProjectStatus)}
                      className="ui-input px-2 py-1 text-xs"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="on_hold">On Hold</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Surface>
    </div>
  );
};
