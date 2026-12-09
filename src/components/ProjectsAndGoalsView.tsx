import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { LIFE_AREAS, VISION_BOARD_CARDS } from '../data/seedData';
import {
  DomainType,
  ProjectKind,
  ProjectOrGoal,
  ProjectQuarter,
  ProjectStatus,
  TaskItem,
} from '../types/os';
import { calculateProjectProgress, makeSafeId } from '../utils/osLogic';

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
  const [showCreateForm, setShowCreateForm] = useState(false);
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
      setErrorMsg('Enter a title for the project or 2027 goal.');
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
      dueDate: '2027-06-30',
    });
    setTitle('');
    setFirstStep('');
    setShowCreateForm(false);
  };

  const quarters: ProjectQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
  const visible = projects.filter((p) => (filterKind === 'all' ? true : p.kind === filterKind));

  return (
    <div className="border border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
      {/* 2027 Strategic Pillars */}
      <section aria-label="2027 Strategic Pillars" className="border-b border-zinc-200 dark:border-[#141416]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-[#141416]">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            2027 Strategic Pillars
          </h2>
          <span className="font-mono text-[10.5px] text-zinc-500 dark:text-[#71717A]">
            Core focus across Agency, Academics, and Discipline
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-zinc-200 dark:divide-[#141416]">
          {VISION_BOARD_CARDS.map((card, index) => (
            <div key={card.id} className="p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                <span>{card.subtitle}</span>
                <span className="tabular-nums text-[#EF4444]">0{index + 1}</span>
              </div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-[#FAFAFA]">
                {card.title}
              </h3>
            </div>
          ))}
        </div>
      </section>

      {/* Quarterly 2027 Roadmap */}
      <section className="border-b border-zinc-200 dark:border-[#141416]">
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-[#141416]">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            2027 Quarterly Goals &amp; Milestones
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-[#141416]">
          {quarters.map((q) => {
            const qItems = projects.filter((p) => p.quarter === q);
            return (
              <div key={q} className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
                    {q} 2027
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-[#71717A]">
                    {qItems.length}
                  </span>
                </div>
                {qItems.length === 0 ? (
                  <p className="font-mono text-[10.5px] text-zinc-400 dark:text-[#52525B]">
                    NO GOALS ASSIGNED
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {qItems.map((item) => (
                      <li
                        key={item.id}
                        className="text-xs text-zinc-800 dark:text-[#FAFAFA] border-t border-zinc-100 dark:border-[#141416] pt-2 first:border-t-0 first:pt-0"
                      >
                        <p className="font-medium leading-snug">{item.title}</p>
                        <p className="font-mono text-[10px] uppercase tracking-[0.04em] text-zinc-500 dark:text-[#71717A] mt-0.5">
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
      </section>

      {/* Active Projects & Actionable Steps */}
      <section>
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-[#141416] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Projects &amp; Actionable Steps
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center border border-zinc-200 dark:border-[#1F1F23] rounded-[2px] bg-zinc-50 dark:bg-[#050505] divide-x divide-zinc-200 dark:divide-[#1F1F23]">
              {(['all', 'project', 'goal', 'milestone'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilterKind(k)}
                  className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.05em] transition-colors whitespace-nowrap ${
                    filterKind === k
                      ? 'bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#EF4444] font-semibold'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  {k === 'all' ? 'All' : `${k}s`}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              aria-expanded={showCreateForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
            >
              <Plus className="h-3 w-3 text-[#EF4444]" />
              <span>{showCreateForm ? 'Close' : 'New Goal'}</span>
            </button>
          </div>
        </div>

        {showCreateForm && (
          <div className="p-4 sm:p-5 border-b border-zinc-200 dark:border-[#141416] bg-zinc-50 dark:bg-[#050505]">
            <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                autoFocus
                aria-label="Project or goal title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Launch Agency Portfolio & Outbound System"
                className="md:col-span-4 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
              />
              <select
                aria-label="Project kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as ProjectKind)}
                className="md:col-span-2 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-[#FAFAFA]"
              >
                <option value="project">Project</option>
                <option value="goal">Goal</option>
                <option value="milestone">Milestone</option>
              </select>
              <select
                aria-label="Project quarter"
                value={quarter}
                onChange={(e) => setQuarter(e.target.value as ProjectQuarter)}
                className="md:col-span-2 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-[#FAFAFA]"
              >
                <option value="Q1">Q1 2027</option>
                <option value="Q2">Q2 2027</option>
                <option value="Q3">Q3 2027</option>
                <option value="Q4">Q4 2027</option>
              </select>
              <select
                aria-label="Project life area"
                value={areaId}
                onChange={(e) => {
                  const id = e.target.value;
                  setAreaId(id);
                  setDomain(id === 'studies' ? 'student' : id === 'business_agency' ? 'agency' : 'life');
                }}
                className="md:col-span-2 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
              >
                {LIFE_AREAS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="md:col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA] whitespace-nowrap"
              >
                <Plus className="h-3 w-3 text-[#EF4444]" />
                <span>Create</span>
              </button>
              <input
                type="text"
                aria-label="First actionable step"
                value={firstStep}
                onChange={(e) => setFirstStep(e.target.value)}
                placeholder="First actionable step (optional)"
                className="md:col-span-12 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA] focus:outline-none focus:border-[#EF4444]"
              />
              {errorMsg && (
                <p role="alert" className="md:col-span-12 text-xs text-[#EF4444]">
                  {errorMsg}
                </p>
              )}
            </form>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2">
          {visible.map((proj, idx) => {
            const pct = calculateProjectProgress(proj, tasks);
            const isEditing = editingProjectId === proj.id;
            const cellBorders = `border-b border-zinc-200 dark:border-[#141416] ${
              idx % 2 === 0 ? 'md:border-r md:border-zinc-200 md:dark:border-[#141416]' : ''
            }`;

            if (isEditing) {
              return (
                <article key={proj.id} className={`p-4 sm:p-5 space-y-3 bg-zinc-50 dark:bg-[#050505] ${cellBorders}`}>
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
                        className="flex-1 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs font-medium text-zinc-900 dark:text-[#FAFAFA]"
                      />
                      <button
                        type="button"
                        onClick={() => setEditingProjectId(null)}
                        aria-label="Cancel project edit"
                        className="p-1 rounded-[2px] text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Edit project quarter"
                        value={editQuarter}
                        onChange={(e) => setEditQuarter(e.target.value as ProjectQuarter)}
                        className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#000000] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-[#FAFAFA]"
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
                        className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs font-mono text-zinc-900 dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A] mb-1">
                        Action Steps (one per line)
                      </label>
                      <textarea
                        rows={3}
                        aria-label="Edit action steps"
                        value={editStepsText}
                        onChange={(e) => setEditStepsText(e.target.value)}
                        className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA]"
                      >
                        Save Goal
                      </button>
                    </div>
                  </form>
                </article>
              );
            }

            return (
              <article key={proj.id} className={`p-4 sm:p-5 space-y-3 group ${cellBorders}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                      {proj.kind} · {proj.quarter} ·{' '}
                      {LIFE_AREAS.find((a) => a.id === proj.areaId)?.name ?? proj.areaId}
                    </p>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-[#FAFAFA]">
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
                      className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      aria-label={`Delete project ${proj.title}`}
                      className="p-1 text-zinc-400 hover:text-[#EF4444]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                      Progress
                    </span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-zinc-900 dark:text-[#FAFAFA]">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-1 w-full bg-zinc-100 dark:bg-[#141416] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        proj.kind === 'goal' ? 'bg-[#EF4444]' : 'bg-zinc-900 dark:bg-[#FAFAFA]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {proj.actionSteps.length > 0 && (
                  <ul className="space-y-1 pt-2 border-t border-zinc-100 dark:border-[#141416] text-xs text-zinc-600 dark:text-[#A1A1AA]">
                    {proj.actionSteps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-[10.5px] text-zinc-400 dark:text-[#52525B] mt-0.5">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="pt-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A]">
                    TARGET {proj.dueDate}
                  </span>
                  <select
                    aria-label={`Status for ${proj.title}`}
                    value={proj.status}
                    onChange={(e) => onUpdateProjectStatus(proj.id, e.target.value as ProjectStatus)}
                    className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-2 py-1 font-mono text-[11px] text-zinc-800 dark:text-[#FAFAFA]"
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="on_hold">On Hold</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
