import React, { useState } from 'react';
import { CheckCircle2, FolderKanban, Pencil, Plus, ScrollText, Trash2, X } from 'lucide-react';
import { LIFE_AREAS } from '../data/seedData';
import {
  DomainType,
  ProjectKind,
  ProjectOrGoal,
  ProjectQuarter,
  ProjectStatus,
  HabitItem,
  LifeArea,
  TaskItem,
  VaultEntry,
} from '../types/os';
import { calculateProjectProgress, makeSafeId } from '../utils/osLogic';
import { CollapsiblePanel, MotionProgressBar, SegmentedControl } from './MotionPrimitives';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

interface ProjectsAndGoalsViewProps {
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  habits: HabitItem[];
  vault: VaultEntry[];
  customAreas: LifeArea[];
  onAddArea: (area: LifeArea) => void;
  onUpdateArea: (areaId: string, patch: Partial<LifeArea>) => void;
  onDeleteArea: (areaId: string, reassignToAreaId: string) => void;
  onAddProject: (project: ProjectOrGoal) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onUpdateProject: (projectId: string, patch: Partial<ProjectOrGoal>) => void;
  onDeleteProject: (projectId: string) => void;
}

export const ProjectsAndGoalsView: React.FC<ProjectsAndGoalsViewProps> = ({
  projects,
  tasks,
  habits,
  vault,
  customAreas,
  onAddArea,
  onUpdateArea,
  onDeleteArea,
  onAddProject,
  onUpdateProjectStatus,
  onUpdateProject,
  onDeleteProject,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | ProjectKind>('all');
  const [selectedAreaId, setSelectedAreaId] = useState<string>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showAreaForm, setShowAreaForm] = useState(false);
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);
  const [areaName, setAreaName] = useState('');
  const [areaDescription, setAreaDescription] = useState('');
  const [areaDomain, setAreaDomain] = useState<DomainType>('life');
  const [deletingAreaId, setDeletingAreaId] = useState<string | null>(null);
  const [reassignAreaId, setReassignAreaId] = useState('personal_dev');
  const currentYear = new Date().getFullYear();
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editQuarter, setEditQuarter] = useState<ProjectQuarter>('Q1');
  const [editDueDate, setEditDueDate] = useState('');
  const [editStepsText, setEditStepsText] = useState('');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ProjectKind>('project');
  const [domain, setDomain] = useState<DomainType>('agency');
  const [quarter, setQuarter] = useState<ProjectQuarter>('Q1');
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
    onAddProject({
      id: makeSafeId('proj'),
      kind,
      title: title.trim(),
      domain,
      areaId,
      quarter,
      status: 'in_progress',
      actionSteps: firstStep.trim() ? [firstStep.trim()] : ['Define initial actionable milestone'],
      dueDate: `${currentYear}-06-30`,
    });
    setTitle('');
    setFirstStep('');
    setShowCreateForm(false);
  };

  const areas = [...LIFE_AREAS, ...customAreas];
  const handleSaveArea = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = areaName.trim().slice(0, 64);
    const cleanDescription = areaDescription.trim().slice(0, 240);
    if (!cleanName) return;
    if (areas.some((area) => area.id !== editingAreaId && area.name.toLowerCase() === cleanName.toLowerCase())) return;
    if (editingAreaId) {
      onUpdateArea(editingAreaId, { name: cleanName, description: cleanDescription, domain: areaDomain });
    } else {
      onAddArea({ id: `custom_${makeSafeId('area')}`, name: cleanName, domain: areaDomain, description: cleanDescription, subfolders: [] });
    }
    setAreaName(''); setAreaDescription(''); setAreaDomain('life'); setEditingAreaId(null); setShowAreaForm(false);
  };

  const handleConfirmDeleteArea = () => {
    if (!deletingAreaId || !areas.some((area) => area.id === reassignAreaId && area.id !== deletingAreaId)) return;
    onDeleteArea(deletingAreaId, reassignAreaId);
    if (selectedAreaId === deletingAreaId) setSelectedAreaId('all');
    setDeletingAreaId(null);
  };
  const deletingArea = areas.find((area) => area.id === deletingAreaId);
  const linkedRecordCount = deletingAreaId ? tasks.filter((item) => item.areaId === deletingAreaId).length
    + projects.filter((item) => item.areaId === deletingAreaId).length
    + habits.filter((item) => item.areaId === deletingAreaId).length
    + vault.filter((item) => item.areaId === deletingAreaId).length : 0;

  const quarters: ProjectQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
  const visible = projects.filter((p) => (filterKind === 'all' ? true : p.kind === filterKind) && (selectedAreaId === 'all' || p.areaId === selectedAreaId));

  return (
    <div className="space-y-4">
      {/* Areas are persistent responsibilities; counts come from linked workspace records. */}
      <Surface aria-label="Areas of responsibility" padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
          <SectionHeader title="Areas of Responsibility" subtitle="Ongoing parts of life to maintain — not projects with an end date." />
          <div className="flex items-center gap-2"><button type="button" onClick={() => { setEditingAreaId(null); setAreaName(''); setAreaDescription(''); setAreaDomain('life'); setShowAreaForm((value) => !value); }} className="inline-flex items-center gap-1.5 border border-[var(--border-default)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><Plus className="h-3 w-3" />New area</button>
          <button type="button" onClick={() => setSelectedAreaId('all')} className={`text-xs px-2.5 py-1.5 border transition-colors ${selectedAreaId === 'all' ? 'border-[var(--accent-primary)] text-[var(--text-primary)] bg-[var(--bg-hover)]' : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>All areas</button></div></div>
        {showAreaForm && <form onSubmit={handleSaveArea} className="grid grid-cols-1 gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3 sm:grid-cols-[1fr_1.4fr_140px_auto]"><input autoFocus value={areaName} onChange={(event) => setAreaName(event.target.value)} maxLength={64} placeholder="Area name" aria-label="Area name" className="ui-input px-2.5 py-2 text-xs" required /><input value={areaDescription} onChange={(event) => setAreaDescription(event.target.value)} maxLength={240} placeholder="What does this area cover?" aria-label="Area description" className="ui-input px-2.5 py-2 text-xs" /><select value={areaDomain} onChange={(event) => setAreaDomain(event.target.value as DomainType)} aria-label="Area domain" className="ui-input px-2.5 py-2 text-xs"><option value="life">Life</option><option value="student">Student</option><option value="agency">Agency</option></select><div className="flex gap-1"><button type="submit" disabled={!editingAreaId && customAreas.length >= 20} className="border border-[var(--accent-primary)] px-3 py-2 text-xs text-[var(--text-primary)] disabled:opacity-40">{editingAreaId ? 'Save' : customAreas.length >= 20 ? 'Limit reached' : 'Create'}</button><button type="button" onClick={() => { setShowAreaForm(false); setEditingAreaId(null); }} className="border border-[var(--border-default)] px-2 py-2 text-xs text-[var(--text-muted)]">Cancel</button></div></form>}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          {areas.map((area) => {
            const areaProjects = projects.filter((item) => item.areaId === area.id);
            const openTasks = tasks.filter((item) => item.areaId === area.id && item.status !== 'done');
            const areaHabits = habits.filter((item) => item.areaId === area.id);
            const areaResources = vault.filter((item) => item.areaId === area.id && item.status !== 'archived');
            const activeProjects = areaProjects.filter((item) => item.kind === 'project' && item.status !== 'completed').length;
            const isSelected = selectedAreaId === area.id;
            return (
              <button key={area.id} type="button" aria-pressed={isSelected} onClick={() => setSelectedAreaId(isSelected ? 'all' : area.id)} className={`min-w-0 p-3.5 text-left transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${isSelected ? 'bg-[var(--bg-hover)] ring-1 ring-inset ring-[var(--accent-primary)]' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--text-primary)]">{area.name}</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">{area.domain.toUpperCase()}</span>
                </div>
                <p className="mt-1.5 min-h-9 text-[11px] leading-relaxed text-[var(--text-muted)]">{area.description}</p>
                <div className="mt-3 grid grid-cols-4 gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                  <span className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]"><FolderKanban className="h-3 w-3" />{activeProjects}</span>
                  <span className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]"><CheckCircle2 className="h-3 w-3" />{openTasks.length}</span>
                  <span className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]"><ScrollText className="h-3 w-3" />{areaResources.length}</span>
                  <span className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]"><CheckCircle2 className="h-3 w-3" />{areaHabits.length}</span>
                </div>
                <span className="mt-2 block text-[10px] text-[var(--text-muted)]">Projects · Tasks · Resources · Habits</span>
              </button>
            );
          })}
        </div>
        {customAreas.length > 0 && <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] px-3 py-2">{customAreas.map((area) => <div key={area.id} className="inline-flex items-center gap-1"><button type="button" onClick={() => { setEditingAreaId(area.id); setAreaName(area.name); setAreaDescription(area.description); setAreaDomain(area.domain); setShowAreaForm(true); }} className="inline-flex items-center gap-1 border border-[var(--border-subtle)] px-2 py-1 text-[10px] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]"><Pencil className="h-2.5 w-2.5" />Edit {area.name}</button><button type="button" onClick={() => { setDeletingAreaId(area.id); setReassignAreaId(areas.find((candidate) => candidate.id !== area.id)?.id ?? 'personal_dev'); }} aria-label={`Delete Area ${area.name}`} className="inline-flex items-center border border-[var(--border-subtle)] px-1.5 py-1 text-[var(--text-muted)] hover:border-[var(--semantic-danger)] hover:text-[var(--semantic-danger)]"><Trash2 className="h-2.5 w-2.5" /></button></div>)}</div>}
        {deletingArea && <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-xs font-medium text-[var(--text-primary)]">Delete {deletingArea.name}?</p><p className="text-[10px] text-[var(--text-muted)]">{linkedRecordCount} linked records will be reassigned. Nothing will be deleted.</p></div><div className="flex flex-wrap items-center gap-2"><select value={reassignAreaId} onChange={(event) => setReassignAreaId(event.target.value)} aria-label="Move linked records to Area" className="ui-input max-w-[190px] px-2 py-1.5 text-xs">{areas.filter((area) => area.id !== deletingArea.id).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</select><button type="button" onClick={handleConfirmDeleteArea} className="border border-[var(--semantic-danger)] px-2.5 py-1.5 text-xs text-[var(--semantic-danger)]">Move & delete</button><button type="button" onClick={() => setDeletingAreaId(null)} className="border border-[var(--border-default)] px-2.5 py-1.5 text-xs text-[var(--text-muted)]">Cancel</button></div></div>}
        {selectedAreaId !== 'all' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-4 py-2.5">
            <p className="text-xs text-[var(--text-secondary)]">Showing projects and goals for <strong>{areas.find((area) => area.id === selectedAreaId)?.name}</strong>.</p>
            <button type="button" onClick={() => setSelectedAreaId('all')} className="text-xs text-[var(--accent-primary)] hover:underline">Clear area filter</button>
          </div>
        )}
      </Surface>

      {/* Quarterly Roadmap */}
      <Surface padding="none" className="overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <SectionHeader title={`${currentYear} Quarterly Roadmap`} subtitle="Milestone pacing from Q1 through Q4" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          {quarters.map((q) => {
            const qItems = projects.filter((p) => p.quarter === q);
            return (
              <div key={q} className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                    {q} {currentYear}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-sunken)] border border-[var(--border-subtle)] font-mono text-[10.5px] tabular-nums text-[var(--text-secondary)]">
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
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2.5">
          <SectionHeader title={selectedAreaId === 'all' ? 'Projects & Actionable Steps' : `${areas.find((area) => area.id === selectedAreaId)?.name ?? 'Area'} · Projects`} />
          <div className="flex flex-wrap items-center gap-2">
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
            className="p-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] grid grid-cols-1 md:grid-cols-12 gap-2.5"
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
            <select
              aria-label="Project life area"
              value={areaId}
              onChange={(e) => {
                const id = e.target.value;
                setAreaId(id);
                setDomain(areas.find((area) => area.id === id)?.domain ?? 'life');
              }}
              className="ui-input md:col-span-2 px-2.5 py-1.5 text-xs"
            >
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <ActionButton type="submit" variant="primary" size="md" className="md:col-span-2">
              <Plus className="h-3.5 w-3.5" />
              <span>Create</span>
            </ActionButton>
            <input
              type="text"
              aria-label="First actionable step"
              value={firstStep}
              onChange={(e) => setFirstStep(e.target.value)}
              placeholder="First actionable step (optional)"
              className="ui-input md:col-span-12 px-2.5 py-1.5 text-xs"
            />
            {errorMsg && (
              <p role="alert" className="md:col-span-12 text-xs text-[var(--semantic-danger)]">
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
          <div className="grid grid-cols-1 md:grid-cols-2 -mb-px -mr-px">
            {visible.map((proj) => {
              const pct = calculateProjectProgress(proj, tasks);
              const isEditing = editingProjectId === proj.id;

              if (isEditing) {
                return (
                  <div
                    key={proj.id}
                    className="p-4 border-r border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40"
                  >
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!editTitle.trim()) return;
                        onUpdateProject(proj.id, {
                          title: editTitle.trim(),
                          quarter: editQuarter,
                          dueDate: editDueDate || proj.dueDate,
                          actionSteps: editStepsText
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .slice(0, 15),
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
                          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="Edit project quarter"
                          value={editQuarter}
                          onChange={(e) => setEditQuarter(e.target.value as ProjectQuarter)}
                          className="ui-input px-2.5 py-1.5 text-xs"
                        >
                          <option value="Q1">Q1 2027</option>
                          <option value="Q2">Q2 2027</option>
                          <option value="Q3">Q3 2027</option>
                          <option value="Q4">Q4 2027</option>
                        </select>
                        <input
                          type="date"
                          aria-label="Edit target due date"
                          value={editDueDate}
                          onChange={(e) => setEditDueDate(e.target.value)}
                          className="ui-input px-2.5 py-1.5 text-xs font-mono"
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
                  className="p-4 border-r border-b border-[var(--border-subtle)] space-y-3 group hover:bg-[var(--bg-hover)]/40 transition-colors flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-[11px] font-medium text-[var(--text-muted)] capitalize">
                          {proj.kind} · {proj.quarter} ·{' '}
                          {areas.find((a) => a.id === proj.areaId)?.name ?? proj.areaId}
                        </p>
                        <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                          {proj.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProjectId(proj.id);
                            setEditTitle(proj.title);
                            setEditQuarter(proj.quarter);
                            setEditDueDate(proj.dueDate);
                            setEditStepsText(proj.actionSteps.join('\n'));
                          }}
                          aria-label={`Edit project ${proj.title}`}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          aria-label={`Delete project ${proj.title}`}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--semantic-danger)] transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--text-muted)]">Progress</span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                          {pct}%
                        </span>
                      </div>
                      <MotionProgressBar
                        percent={pct}
                        accent={proj.kind === 'goal' ? 'crimson' : 'neutral'}
                      />
                    </div>

                    {proj.actionSteps.length > 0 && (
                      <ul className="space-y-1.5 pt-2.5 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                        {proj.actionSteps.map((step, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="font-mono text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                              {String(i + 1).padStart(2, '0')}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      Target {proj.dueDate}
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
