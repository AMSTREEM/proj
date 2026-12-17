import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { LIFE_AREAS, VISION_BOARD_CARDS } from '../data/seedData';
import {
  DomainType,
  ProjectKind,
  ProjectOrGoal,
  ProjectQuarter,
  ProjectStatus,
  TaskItem,
} from '../types/os';
import {
  calculateProjectProgress,
  getProjectActionStepIds,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import {
  CollapsiblePanel,
  MotionProgressBar,
  SegmentedControl,
  SwipeToDismissSheet,
} from './MotionPrimitives';
import {
  ActionButton,
  DatePill,
  DomainDot,
  EmptyState,
  HeroMetricsRow,
  PillSelect,
  StatusGlyph,
  ViewHeader,
} from './DesignSystem';
import { DependencyGraphNode } from '../utils/visualDiagrams';
import { GoalConstellationCanvas } from './ConstellationVisuals';

interface ProjectsAndGoalsViewProps {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  onAddProject: (project: ProjectOrGoal) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onUpdateProject: (projectId: string, patch: Partial<ProjectOrGoal>) => void;
  onDeleteProject: (projectId: string) => void;
}

const mapProjectStatusToGlyph = (status: ProjectStatus) => {
  if (status === 'completed') return 'done' as const;
  if (status === 'in_progress') return 'doing' as const;
  return 'todo' as const;
};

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
  const [viewMode, setViewMode] = useState<'goals' | 'diagram' | 'board'>('diagram');
  const [selectedConstellationNode, setSelectedConstellationNode] =
    useState<DependencyGraphNode | null>(null);
  const [workflowView, setWorkflowView] = useState<'matrix' | 'kanban'>('kanban');
  const [draggingProjectId, setDraggingProjectId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const projectTitleInputRef = useRef<HTMLInputElement | null>(null);
  const editProjectTitleInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (showCreateForm) {
      projectTitleInputRef.current?.focus({ preventScroll: true });
    }
  }, [showCreateForm]);
  const currentYear = new Date().getFullYear();
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  useEffect(() => {
    if (editingProjectId) {
      editProjectTitleInputRef.current?.focus({ preventScroll: true });
    }
  }, [editingProjectId]);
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
  const visible = projects
    .filter((p) => {
      if (filterKind !== 'all' && p.kind !== filterKind) return false;
      if (areaFilter !== 'all' && p.areaId !== areaFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      const hasNextAction =
        p.actionSteps.length > 0 ||
        tasks.some((task) => task.projectId === p.id && task.status !== 'done');
      const needsAttention =
        p.status !== 'completed' && (p.dueDate < todayIso || !hasNextAction);
      if (attentionOnly && !needsAttention) return false;
      if (
        searchQuery.trim() &&
        `${p.title} ${p.areaId} ${p.kind} ${p.purpose ?? ''} ${p.successCriteria ?? ''}`
          .toLowerCase()
          .indexOf(searchQuery.trim().toLowerCase()) === -1
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortOrder === 'title') return a.title.localeCompare(b.title);
      const comparison = a.dueDate.localeCompare(b.dueDate);
      return sortOrder === 'due' ? comparison : -comparison;
    });

  const activeCount = projects.filter((p) => p.status === 'in_progress').length;
  const completedCount = projects.filter((p) => p.status === 'completed').length;
  const dueSoonDate = new Date(`${todayIso}T12:00:00`);
  dueSoonDate.setDate(dueSoonDate.getDate() + 14);
  const dueSoonIso = `${dueSoonDate.getFullYear()}-${String(dueSoonDate.getMonth() + 1).padStart(2, '0')}-${String(dueSoonDate.getDate()).padStart(2, '0')}`;
  const overdueCount = projects.filter(
    (p) => p.status !== 'completed' && p.dueDate < todayIso,
  ).length;
  const dueSoonCount = projects.filter(
    (p) => p.status !== 'completed' && p.dueDate >= todayIso && p.dueDate <= dueSoonIso,
  ).length;

  return (
    <div className="oryn-module oryn-module--projects oryn-doc-wide space-y-8 pb-12">
      <ViewHeader
        entity="life"
        icon={<FolderKanban className="h-5 w-5" strokeWidth={1.6} />}
        title="Projects & goals"
        subtitle="Longer-horizon outcomes translated into active work."
        rightSlot={
          <ActionButton
            variant="primary"
            size="sm"
            onClick={() => setShowCreateForm((v) => !v)}
            aria-expanded={showCreateForm}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showCreateForm ? 'Close' : 'New Goal'}</span>
          </ActionButton>
        }
      />

      <HeroMetricsRow
        items={[
          { label: 'Active', value: activeCount },
          { label: 'Completed', value: completedCount, deltaTone: 'positive' },
          { label: 'Due in 14 days', value: dueSoonCount },
          {
            label: 'Overdue',
            value: overdueCount,
            deltaTone: overdueCount > 0 ? 'negative' : 'neutral',
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Workspace mode</h2>
        <SegmentedControl<'goals' | 'diagram' | 'board'>
          layoutId="projects-mode-switch"
          ariaLabel="Projects workspace mode"
          controlsPanels
          panelIdPrefix="projects-view"
          value={viewMode}
          onChange={setViewMode}
          options={[
            { id: 'diagram', label: 'Goal Constellation' },
            { id: 'goals', label: 'Goals & Milestones' },
            { id: 'board', label: 'Matrix & Board' },
          ]}
        />
      </div>

      <CollapsiblePanel open={showCreateForm}>
        <form
          onSubmit={handleCreate}
          className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 grid grid-cols-1 md:grid-cols-12 gap-2.5"
        >
          <input
            ref={projectTitleInputRef}
            type="text"
            aria-label="Project or goal title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Launch Agency Portfolio & Outbound System"
            className="ui-input h-8 md:col-span-4 px-2.5 text-[13px]"
          />
          <PillSelect
            aria-label="Project kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as ProjectKind)}
            containerClassName="h-8 md:col-span-2 w-full"
            options={[
              { value: 'project', label: 'Project' },
              { value: 'goal', label: 'Goal' },
              { value: 'milestone', label: 'Milestone' },
            ]}
          />
          <PillSelect
            aria-label="Project quarter"
            value={quarter}
            onChange={(e) => setQuarter(e.target.value as ProjectQuarter)}
            containerClassName="h-8 md:col-span-2 w-full"
            options={[
              { value: 'Q1', label: `Q1 ${currentYear}` },
              { value: 'Q2', label: `Q2 ${currentYear}` },
              { value: 'Q3', label: `Q3 ${currentYear}` },
              { value: 'Q4', label: `Q4 ${currentYear}` },
            ]}
          />
          <div className="md:col-span-2 flex items-center">
            <DatePill
              value={dueDate}
              onChange={setDueDate}
              ariaLabel="Project due date"
              className="w-full"
            />
          </div>
          <PillSelect
            aria-label="Project life area"
            value={areaId}
            onChange={(e) => {
              const id = e.target.value;
              setAreaId(id);
              setDomain(
                id === 'studies' ? 'student' : id === 'business_agency' ? 'agency' : 'life',
              );
            }}
            containerClassName="h-8 md:col-span-2 w-full"
            options={LIFE_AREAS.map((a) => ({ value: a.id, label: a.name }))}
          />
          <input
            type="text"
            aria-label="Why this matters"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="Why does this matter? (optional)"
            className="ui-input h-8 md:col-span-6 px-2.5 text-[12px]"
          />
          <input
            type="text"
            aria-label="Definition of success"
            value={successCriteria}
            onChange={(e) => setSuccessCriteria(e.target.value)}
            placeholder="What will success look like? (optional)"
            className="ui-input h-8 md:col-span-6 px-2.5 text-[12px]"
          />
          <input
            type="text"
            aria-label="First actionable step"
            value={firstStep}
            onChange={(e) => setFirstStep(e.target.value)}
            placeholder="First actionable step (optional)"
            className="ui-input h-8 md:col-span-10 px-2.5 text-[12px]"
          />
          <ActionButton type="submit" variant="primary" size="md" className="md:col-span-2">
            <Plus className="h-3.5 w-3.5" />
            <span>Create</span>
          </ActionButton>
          {errorMsg && (
            <p role="alert" className="md:col-span-12 text-[12px] text-[var(--semantic-danger)]">
              {errorMsg}
            </p>
          )}
        </form>
      </CollapsiblePanel>

      <div
        key={viewMode}
        role="tabpanel"
        id={`projects-view-panel-${viewMode}`}
        aria-labelledby={`projects-view-tab-${viewMode}`}
        className={`oryn-view-enter space-y-7 ${
          viewMode === 'diagram'
            ? 'py-2'
            : 'p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px]'
        }`}
      >
        {viewMode === 'goals' ? (
          <div className="space-y-7">
            {/* Active Projects & Actionable Steps */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Goals, projects &amp; milestones
                  </h2>
                  <span className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
                    {visible.length}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <input
                      type="search"
                      aria-label="Search projects and goals"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search..."
                      className="ui-input h-7 w-36 sm:w-44 pl-8 pr-2.5 text-[12px]"
                    />
                  </div>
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
                  <PillSelect
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | ProjectStatus)}
                    options={[
                      { value: 'all', label: 'All statuses' },
                      { value: 'in_progress', label: 'In progress' },
                      { value: 'not_started', label: 'Not started' },
                      { value: 'on_hold', label: 'On hold' },
                      { value: 'completed', label: 'Completed' },
                    ]}
                  />
                  <PillSelect
                    aria-label="Filter by life area"
                    value={areaFilter}
                    onChange={(e) => setAreaFilter(e.target.value)}
                    options={[
                      { value: 'all', label: 'All areas' },
                      ...LIFE_AREAS.map((a) => ({ value: a.id, label: a.name })),
                    ]}
                  />
                  <button
                    type="button"
                    aria-pressed={attentionOnly}
                    onClick={() => setAttentionOnly((value) => !value)}
                    className={`inline-flex h-7 items-center rounded-md border px-2.5 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      attentionOnly
                        ? 'border-[var(--border-strong)] bg-[var(--bg-active)] text-[var(--text-primary)]'
                        : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Needs attention
                  </button>
                  <PillSelect
                    aria-label="Sort goals and projects"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value as 'due' | 'recent' | 'title')}
                    options={[
                      { value: 'due', label: 'Nearest due date' },
                      { value: 'recent', label: 'Furthest due date' },
                      { value: 'title', label: 'Title A–Z' },
                    ]}
                  />
                </div>
              </div>

              {visible.length === 0 ? (
                <EmptyState
                  artwork="projects"
                  title="No matching goals or projects"
                  description="Create a new project or goal above to map out your milestones."
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                  {visible.map((proj) => {
                    const pct = calculateProjectProgress(proj, tasks);
                    const stepIds = getProjectActionStepIds(proj);
                    const completedSteps = stepIds.filter((id) =>
                      proj.completedActionStepIds?.includes(id),
                    ).length;
                    const linkedTasks = tasks.filter((task) => task.projectId === proj.id);
                    const isEditing = editingProjectId === proj.id;

                    if (isEditing) {
                      return (
                        <div
                          key={proj.id}
                          className="rounded-[var(--radius-surface)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-5"
                        >
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!editTitle.trim()) return;
                              const nextSteps = editStepsText
                                .split('\n')
                                .map((step) => step.trim())
                                .filter(Boolean)
                                .slice(0, 15);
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
                                completedActionStepIds: (proj.completedActionStepIds ?? []).filter((id) =>
                                  nextStepIds.includes(id),
                                ),
                              });
                              setEditingProjectId(null);
                            }}
                            className="space-y-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <input
                                ref={editProjectTitleInputRef}
                                type="text"
                                aria-label="Edit project title"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="ui-input h-8 flex-1 px-2.5 text-[13px] font-medium"
                              />
                              <button
                                type="button"
                                onClick={() => setEditingProjectId(null)}
                                aria-label="Cancel project edit"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                aria-label="Edit why this matters"
                                value={editPurpose}
                                onChange={(e) => setEditPurpose(e.target.value)}
                                placeholder="Why this matters"
                                className="ui-input h-8 px-2.5 text-[12px]"
                              />
                              <input
                                type="text"
                                aria-label="Edit definition of success"
                                value={editSuccessCriteria}
                                onChange={(e) => setEditSuccessCriteria(e.target.value)}
                                placeholder="Definition of success"
                                className="ui-input h-8 px-2.5 text-[12px]"
                              />
                              <PillSelect
                                aria-label="Edit project quarter"
                                value={editQuarter}
                                onChange={(e) => setEditQuarter(e.target.value as ProjectQuarter)}
                                containerClassName="h-8 w-full"
                                options={[
                                  { value: 'Q1', label: `Q1 ${currentYear}` },
                                  { value: 'Q2', label: `Q2 ${currentYear}` },
                                  { value: 'Q3', label: `Q3 ${currentYear}` },
                                  { value: 'Q4', label: `Q4 ${currentYear}` },
                                ]}
                              />
                              <div className="flex items-center">
                                <DatePill
                                  value={editDueDate}
                                  onChange={setEditDueDate}
                                  ariaLabel="Edit target due date"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
                                Action steps (one per line)
                              </label>
                              <textarea
                                rows={3}
                                aria-label="Edit action steps"
                                value={editStepsText}
                                onChange={(e) => setEditStepsText(e.target.value)}
                                className="ui-input w-full px-2.5 py-1.5 text-[12px]"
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
                      <article
                        key={proj.id}
                        className="flex h-full flex-col justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 space-y-3 group hover:border-[var(--border-default)] transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <StatusGlyph status={mapProjectStatusToGlyph(proj.status)} className="mt-0.5" />
                            <div className="min-w-0 space-y-1">
                              <h3 className="text-[14px] font-semibold text-[var(--text-primary)] leading-snug">
                                {proj.title}
                              </h3>
                              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                                <DomainDot domain={proj.domain} />
                                <span className="capitalize">{proj.kind}</span>
                                <span>·</span>
                                <span className="font-mono tabular-nums">{proj.quarter}</span>
                                <span>·</span>
                                <span>
                                  {LIFE_AREAS.find((a) => a.id === proj.areaId)?.name ?? proj.areaId}
                                </span>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                  <CalendarClock className="h-3 w-3" />
                                  {proj.dueDate}
                                </span>
                              </p>
                              {proj.purpose && (
                                <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                                  {proj.purpose}
                                </p>
                              )}
                              {proj.successCriteria && (
                                <p className="text-[12px] text-[var(--text-muted)]">
                                  <span className="font-medium text-[var(--text-secondary)]">
                                    Success:
                                  </span>{' '}
                                  {proj.successCriteria}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 pl-6 sm:pl-0">
                            <PillSelect
                              aria-label={`Status for ${proj.title}`}
                              value={proj.status}
                              onChange={(e) =>
                                onUpdateProjectStatus(proj.id, e.target.value as ProjectStatus)
                              }
                              options={[
                                { value: 'not_started', label: 'Not started' },
                                { value: 'in_progress', label: 'In progress' },
                                { value: 'on_hold', label: 'On hold' },
                                { value: 'completed', label: 'Completed' },
                              ]}
                            />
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
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProject(proj.id)}
                              aria-label={`Delete project ${proj.title}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--semantic-danger)] transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-auto space-y-2 border-t border-[var(--border-subtle)] pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                            <span>
                              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                                {completedSteps}/{stepIds.length}
                              </span>{' '}
                              action steps ·{' '}
                              <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                                {linkedTasks.filter((task) => task.status === 'done').length}/
                                {linkedTasks.length}
                              </span>{' '}
                              linked tasks complete
                            </span>
                            <span className="font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                              {pct === null ? '—' : `${pct}%`}
                            </span>
                          </div>
                          {pct !== null && <MotionProgressBar percent={pct} accent="neutral" />}

                          {proj.actionSteps.length > 0 && (
                            <ul className="space-y-0.5 pt-1 text-[12px] text-[var(--text-secondary)]">
                              {proj.actionSteps.map((step, i) => {
                                const stepId = stepIds[i];
                                const isDone = proj.completedActionStepIds?.includes(stepId) ?? false;
                                return (
                                  <li key={stepId} className="flex items-center gap-2 py-0.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateProject(proj.id, {
                                          actionStepIds: stepIds,
                                          completedActionStepIds: isDone
                                            ? (proj.completedActionStepIds ?? []).filter(
                                                (id) => id !== stepId,
                                              )
                                            : [...(proj.completedActionStepIds ?? []), stepId],
                                        })
                                      }
                                      aria-pressed={isDone}
                                      aria-label={`${isDone ? 'Reopen' : 'Complete'} action step: ${step}`}
                                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)] cursor-pointer ${
                                        isDone
                                          ? 'text-[var(--accent-primary)]'
                                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                      }`}
                                    >
                                      {isDone ? (
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                      ) : (
                                        <CircleDashed className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                    <span
                                      className={`font-mono text-[11px] tabular-nums ${
                                        isDone
                                          ? 'text-[var(--accent-primary)]'
                                          : 'text-[var(--text-faint)]'
                                      }`}
                                    >
                                      {String(i + 1).padStart(2, '0')}
                                    </span>
                                    <span
                                      className={
                                        isDone ? 'text-[var(--text-muted)] line-through' : ''
                                      }
                                    >
                                      {step}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Quarterly Roadmap */}
            <section className="space-y-3 border-t border-[var(--border-subtle)] pt-6">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {currentYear} quarterly roadmap
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">Milestone pacing from Q1 through Q4</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
                {quarters.map((q) => {
                  const qItems = projects.filter((p) => p.quarter === q);
                  return (
                    <div key={q} className="px-4 py-3.5 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] tabular-nums text-[var(--text-primary)]">
                          {q} {currentYear}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {qItems.length}
                        </span>
                      </div>
                      {qItems.length === 0 ? (
                        <p className="text-[12px] text-[var(--text-faint)]">No goals assigned</p>
                      ) : (
                        <ul className="space-y-2">
                          {qItems.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-start gap-2 border-t border-[var(--border-subtle)] pt-2 first:border-t-0 first:pt-0 text-[12px]"
                            >
                              <DomainDot domain={item.domain} className="mt-1.5" />
                              <div className="min-w-0">
                                <p className="font-medium text-[var(--text-primary)] leading-snug">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-[var(--text-muted)] mt-0.5 capitalize">
                                  {item.status.replace('_', ' ')}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Strategic Pillars */}
            <section aria-label="Strategic Pillars" className="space-y-3 border-t border-[var(--border-subtle)] pt-6">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {currentYear} strategic pillars
                </h2>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Core focus across Agency, Academics, and Personal Discipline
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
                {VISION_BOARD_CARDS.map((card, index) => (
                  <div key={card.id} className="px-4 py-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      <span className="truncate">{card.subtitle}</span>
                      <span className="font-mono tabular-nums text-[var(--text-faint)]">
                        0{index + 1}
                      </span>
                    </div>
                    <h3 className="text-[14px] font-medium text-[var(--text-primary)] leading-snug">
                      {card.title}
                    </h3>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : viewMode === 'diagram' ? (
          <GoalConstellationCanvas
            projects={projects}
            tasks={tasks}
            todayIso={todayIso}
            selectedNodeId={selectedConstellationNode?.id ?? null}
            onSelectNode={setSelectedConstellationNode}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Execution workspace</h2>
                <p className="text-[11px] text-[var(--text-muted)]">Priority matrix and milestone swimlanes.</p>
              </div>
              <SegmentedControl
                layoutId="project-execution-view"
                ariaLabel="Project execution view"
                value={workflowView}
                onChange={setWorkflowView}
                options={[{ id: 'matrix', label: 'Priority matrix' }, { id: 'kanban', label: 'Milestone board' }]}
              />
            </div>
            {workflowView === 'matrix' ? (
              <div className="grid grid-cols-1 gap-px overflow-hidden border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-2">
                {[
                  { title: 'Do now', detail: 'Urgent · Important', urgent: true, important: true },
                  { title: 'Schedule', detail: 'Important · Not urgent', urgent: false, important: true },
                  { title: 'Handle quickly', detail: 'Urgent · Supporting', urgent: true, important: false },
                  { title: 'Backlog', detail: 'Neither urgent nor time-critical', urgent: false, important: false },
                ].map((quadrant) => {
                  const items = projects.filter((project) => {
                    const urgent = project.status !== 'completed' && project.dueDate <= dueSoonIso;
                    const important = project.kind !== 'milestone';
                    return urgent === quadrant.urgent && important === quadrant.important;
                  });
                  return (
                    <div key={quadrant.title} className="min-h-[142px] space-y-2 bg-[var(--bg-canvas)] p-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-[12px] font-semibold text-[var(--text-primary)]">{quadrant.title}</h3>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">{quadrant.detail} · {items.length}</span>
                      </div>
                      {items.length ? items.map((project) => (
                        <div key={project.id} className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
                          <div className="min-w-0"><p className="truncate text-[12px] text-[var(--text-primary)]">{project.title}</p><p className="font-mono text-[10px] text-[var(--text-muted)]">{project.dueDate} · {project.status.replace('_', ' ')}</p></div>
                          <button type="button" onClick={() => onUpdateProjectStatus(project.id, project.status === 'completed' ? 'in_progress' : 'completed')} className="shrink-0 text-[10px] text-[var(--accent-primary)] hover:underline cursor-pointer">{project.status === 'completed' ? 'Reopen' : 'Complete'}</button>
                        </div>
                      )) : <p className="pt-2 text-[11px] text-[var(--text-faint)]">No projects in this quadrant.</p>}
                    </div>
                  );
                })}
              </div>
            ) : (
              <LayoutGroup>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                {([
                  { id: 'not_started', label: 'Planned' },
                  { id: 'in_progress', label: 'In progress' },
                  { id: 'on_hold', label: 'On hold' },
                  { id: 'completed', label: 'Completed' },
                ] as const).map((lane) => {
                  const items = projects.filter((project) => project.kind === 'milestone' && project.status === lane.id);
                  return (
                    <div key={lane.id} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (draggingProjectId) onUpdateProjectStatus(draggingProjectId, lane.id); setDraggingProjectId(null); }} className={`min-h-[160px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] transition-colors ${draggingProjectId ? 'border-dashed border-[var(--accent-primary)]/50' : ''}`}>
                      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2.5"><h3 className="text-[11px] font-semibold text-[var(--text-primary)]">{lane.label}</h3><span className="font-mono text-[10px] text-[var(--text-muted)]">{items.length}</span></div>
                      <div className="space-y-2 p-2.5">
                        {items.length ? items.map((project) => {
                          const pct = calculateProjectProgress(project, tasks);
                          const nextStatus: ProjectStatus = lane.id === 'not_started' ? 'in_progress' : lane.id === 'in_progress' ? 'completed' : lane.id === 'on_hold' ? 'in_progress' : 'in_progress';
                          return <motion.article layout key={project.id} draggable onDragStart={() => setDraggingProjectId(project.id)} onDragEnd={() => setDraggingProjectId(null)} whileHover={{ y: -2, borderColor: 'var(--border-strong)' }} whileTap={{ scale: 0.985 }} transition={{ layout: { type: 'spring', stiffness: 420, damping: 34 }, duration: 0.18 }} className="space-y-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                            <p className="text-[12px] font-medium text-[var(--text-primary)]">{project.title}</p>
                            <div className="flex items-center gap-2"><div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--border-subtle)]"><div className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300" style={{ width: pct + '%' }} /></div><span className="font-mono text-[10px] text-[var(--text-muted)]">{pct}%</span></div>
                            <button type="button" onClick={() => onUpdateProjectStatus(project.id, nextStatus)} className="text-[10px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer">{lane.id === 'completed' ? 'Reopen milestone' : lane.id === 'on_hold' ? 'Resume' : 'Advance stage →'}</button>
                          </motion.article>;
                        }) : <p className="py-3 text-[11px] text-[var(--text-faint)]">No milestones here.</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
              </LayoutGroup>
            )}
          </div>
        )}
      </div>

      <AnimatePresence>
        {selectedConstellationNode && (() => {
          const matchedProject =
            selectedConstellationNode.projectId
              ? projects.find((p) => p.id === selectedConstellationNode.projectId) ?? null
              : null;
          const matchedTask =
            selectedConstellationNode.taskId
              ? tasks.find((t) => t.id === selectedConstellationNode.taskId) ?? null
              : null;
          const projStepIds = matchedProject ? getProjectActionStepIds(matchedProject) : [];
          const projLinkedTasks = matchedProject
            ? tasks.filter((t) => t.projectId === matchedProject.id)
            : [];

          return (
            <SwipeToDismissSheet
              key={selectedConstellationNode.id}
              variant="drawer"
              ariaLabel={`Inspect ${selectedConstellationNode.title}`}
              onDismiss={() => setSelectedConstellationNode(null)}
              wrapperClassName="relative z-10 h-full w-full max-w-md flex justify-end pointer-events-none"
            >
              <div className="flex h-full flex-col justify-between overflow-y-auto p-6 space-y-6">
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                        <DomainDot domain={selectedConstellationNode.domain} />
                        <span>{selectedConstellationNode.kind}</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedConstellationNode.statusLabel}</span>
                      </div>
                      <h3 className="text-[18px] font-semibold leading-snug text-[var(--text-primary)]">
                        {selectedConstellationNode.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedConstellationNode(null)}
                      aria-label="Close detail drawer"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {matchedProject && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-2 gap-3 text-[12px]">
                        <div className="space-y-0.5">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            Quarter
                          </span>
                          <span className="font-mono text-[13px] text-[var(--text-primary)]">
                            {matchedProject.quarter} {currentYear}
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            Target date
                          </span>
                          <span className="font-mono text-[13px] text-[var(--text-primary)] tabular-nums">
                            {matchedProject.dueDate}
                          </span>
                        </div>
                      </div>

                      {selectedConstellationNode.progressPct !== null && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11.5px]">
                            <span className="text-[var(--text-muted)]">Completion energy</span>
                            <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                              {selectedConstellationNode.progressPct}%
                            </span>
                          </div>
                          <MotionProgressBar
                            percent={selectedConstellationNode.progressPct}
                            accent={matchedProject.status === 'completed' ? 'success' : 'accent'}
                          />
                        </div>
                      )}

                      {matchedProject.purpose && (
                        <div className="space-y-1">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            Purpose
                          </span>
                          <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                            {matchedProject.purpose}
                          </p>
                        </div>
                      )}

                      {matchedProject.successCriteria && (
                        <div className="space-y-1">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            Success criteria
                          </span>
                          <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                            {matchedProject.successCriteria}
                          </p>
                        </div>
                      )}

                      <div className="space-y-2">
                        <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                          Status
                        </span>
                        <PillSelect
                          aria-label={`Update status for ${matchedProject.title}`}
                          value={matchedProject.status}
                          onChange={(e) =>
                            onUpdateProjectStatus(matchedProject.id, e.target.value as ProjectStatus)
                          }
                          containerClassName="h-8 w-full"
                          options={[
                            { value: 'not_started', label: 'Not started' },
                            { value: 'in_progress', label: 'In progress' },
                            { value: 'on_hold', label: 'On hold' },
                            { value: 'completed', label: 'Completed' },
                          ]}
                        />
                      </div>

                      {matchedProject.actionSteps.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            Action steps ({matchedProject.completedActionStepIds?.length ?? 0}/
                            {projStepIds.length})
                          </span>
                          <ul className="space-y-1.5">
                            {matchedProject.actionSteps.map((step, i) => {
                              const stepId = projStepIds[i];
                              const isDone =
                                matchedProject.completedActionStepIds?.includes(stepId) ?? false;
                              return (
                                <li key={stepId} className="flex items-start gap-2 text-[12.5px]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateProject(matchedProject.id, {
                                        actionStepIds: projStepIds,
                                        completedActionStepIds: isDone
                                          ? (matchedProject.completedActionStepIds ?? []).filter(
                                              (id) => id !== stepId,
                                            )
                                          : [
                                              ...(matchedProject.completedActionStepIds ?? []),
                                              stepId,
                                            ],
                                      })
                                    }
                                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded cursor-pointer ${
                                      isDone
                                        ? 'text-[var(--accent-primary)]'
                                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                    }`}
                                    aria-label={`${isDone ? 'Reopen' : 'Complete'} ${step}`}
                                  >
                                    {isDone ? (
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    ) : (
                                      <CircleDashed className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <span
                                    className={
                                      isDone
                                        ? 'text-[var(--text-muted)] line-through'
                                        : 'text-[var(--text-primary)]'
                                    }
                                  >
                                    {step}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}

                      {projLinkedTasks.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            Linked tasks ({projLinkedTasks.filter((t) => t.status === 'done').length}/
                            {projLinkedTasks.length})
                          </span>
                          <ul className="space-y-1.5 text-[12.5px]">
                            {projLinkedTasks.slice(0, 8).map((task) => (
                              <li key={task.id} className="flex items-center justify-between gap-2">
                                <span
                                  className={`truncate ${
                                    task.status === 'done'
                                      ? 'text-[var(--text-muted)] line-through'
                                      : 'text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {task.title}
                                </span>
                                <span className="font-mono text-[10.5px] text-[var(--text-faint)] shrink-0">
                                  {task.dueDate}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {matchedTask && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-3 text-[12px]">
                        <div className="space-y-0.5">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            Priority
                          </span>
                          <span className="capitalize text-[13px] text-[var(--text-primary)]">
                            {matchedTask.priority}
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            Due date
                          </span>
                          <span className="font-mono text-[13px] text-[var(--text-primary)] tabular-nums">
                            {matchedTask.dueDate}
                          </span>
                        </div>
                      </div>
                      {matchedTask.notes && (
                        <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                          {matchedTask.notes}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                  {matchedProject ? (
                    <ActionButton
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setSelectedConstellationNode(null);
                        setViewMode('goals');
                        setEditingProjectId(matchedProject.id);
                        setEditTitle(matchedProject.title);
                        setEditPurpose(matchedProject.purpose ?? '');
                        setEditSuccessCriteria(matchedProject.successCriteria ?? '');
                        setEditQuarter(matchedProject.quarter);
                        setEditDueDate(matchedProject.dueDate);
                        setEditStepsText(matchedProject.actionSteps.join('\n'));
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit in workspace</span>
                    </ActionButton>
                  ) : (
                    <span />
                  )}
                  <ActionButton
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedConstellationNode(null)}
                  >
                    Close
                  </ActionButton>
                </div>
              </div>
            </SwipeToDismissSheet>
          );
        })()}
      </AnimatePresence>
    </div>
  );
};
