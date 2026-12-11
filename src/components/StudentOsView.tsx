import React, { useMemo, useState } from 'react';
import { BookOpen, Check, GraduationCap, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { GpaScale, StudentCourse, TaskItem } from '../types/os';
import {
  calculateGPA,
  computeCourseRingSegments,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { DRAW_TRANSITION } from '../utils/motionConfig';
import { DEFAULT_PREFERENCES, WorkspacePreferences } from '../utils/preferences';
import { FocusPomodoroWidget } from './FocusPomodoroWidget';
import { CollapsiblePanel, TactileCheckbox } from './MotionPrimitives';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

interface StudentOsViewProps {
  courses: StudentCourse[];
  tasks: TaskItem[];
  gpaScale: GpaScale;
  studyStreak: number;
  preferences?: WorkspacePreferences;
  onChangeGpaScale: (scale: GpaScale) => void;
  onAddCourse: (course: StudentCourse) => void;
  onUpdateCourseGrade: (courseId: string, gradePoints: number, letterGrade: string) => void;
  onUpdateCourse: (courseId: string, patch: Partial<StudentCourse>) => void;
  onDeleteCourse: (courseId: string) => void;
  onAddTask: (task: TaskItem) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onToggleTask: (taskId: string) => void;
  onIncrementStudyStreak: () => void;
}

const GRADE_OPTIONS_4: { letter: string; points: number }[] = [
  { letter: 'A / 4.0', points: 4.0 },
  { letter: 'A- / 3.7', points: 3.7 },
  { letter: 'B+ / 3.3', points: 3.3 },
  { letter: 'B / 3.0', points: 3.0 },
  { letter: 'B- / 2.7', points: 2.7 },
  { letter: 'C+ / 2.3', points: 2.3 },
  { letter: 'C / 2.0', points: 2.0 },
];

const SEGMENT_COLORS = [
  'var(--domain-student)',
  'var(--text-primary)',
  'var(--domain-agency)',
  'var(--domain-life)',
  'var(--text-secondary)',
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const safeEnd = endAngle - startAngle >= 359.9 ? startAngle + 359.5 : endAngle;
  const start = polarToCartesian(cx, cy, r, safeEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = safeEnd - startAngle <= 180 ? '0' : '1';
  return ['M', start.x.toFixed(2), start.y.toFixed(2), 'A', r, r, 0, largeArcFlag, 0, end.x.toFixed(2), end.y.toFixed(2)].join(' ');
}

export const StudentOsView: React.FC<StudentOsViewProps> = ({
  courses,
  tasks,
  gpaScale,
  studyStreak,
  preferences = DEFAULT_PREFERENCES,
  onChangeGpaScale,
  onAddCourse,
  onUpdateCourseGrade,
  onUpdateCourse,
  onDeleteCourse,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onIncrementStudyStreak,
}) => {
  const todayIso = toLocalIsoDate();
  const gpa = useMemo(() => calculateGPA(courses, gpaScale), [courses, gpaScale]);
  const ringSegments = useMemo(
    () => computeCourseRingSegments(courses, gpaScale),
    [courses, gpaScale],
  );
  const [hoveredCourseId, setHoveredCourseId] = useState<string | null>(null);
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [assignmentScope, setAssignmentScope] = useState<'open' | 'all' | 'done'>('open');

  const studentTasks = tasks.filter((t) => t.domain === 'student');
  const exams = studentTasks.filter((t) => t.isExam && t.status !== 'done').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const assignments = studentTasks.filter((t) => !t.isExam);
  const openStudentTasks = studentTasks.filter((task) => task.status !== 'done');
  const overdueStudentTasks = openStudentTasks.filter((task) => task.dueDate < todayIso);
  const dueSoonStudentTasks = openStudentTasks.filter((task) => task.dueDate >= todayIso && task.dueDate <= new Date(new Date(`${todayIso}T00:00:00`).getTime() + 7 * 86400000).toISOString().slice(0, 10));
  const inProgressStudentTasks = openStudentTasks.filter((task) => task.status === 'doing');
  const upcomingStudentTasks = [...openStudentTasks].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5);
  const visibleAssignments = assignments.filter((task) => {
    if (assignmentScope === 'open' && task.status === 'done') return false;
    if (assignmentScope === 'done' && task.status !== 'done') return false;
    const q = assignmentSearch.trim().toLowerCase();
    const course = courses.find((item) => item.id === task.courseId);
    return !q || (task.title + ' ' + (course?.code ?? '') + ' ' + (course?.name ?? '')).toLowerCase().includes(q);
  });

  const [showCourseForm, setShowCourseForm] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [instructor, setInstructor] = useState('');
  const [schedule] = useState('Mon / Wed · 11:00 AM');
  const [credits, setCredits] = useState('3');
  const [gradePoints, setGradePoints] = useState('4.0');
  const [courseErr, setCourseErr] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskCourseId, setTaskCourseId] = useState(courses[0]?.id ?? '');
  const [taskDue, setTaskDue] = useState(todayIso);
  const [isExam, setIsExam] = useState(false);

  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editCourseName, setEditCourseName] = useState('');
  const [editCourseInstructor, setEditCourseInstructor] = useState('');
  const [editCourseSchedule, setEditCourseSchedule] = useState('');
  const [editCourseCredits, setEditCourseCredits] = useState('3');

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskDue, setEditTaskDue] = useState(todayIso);

  const beginEditCourse = (c: StudentCourse) => {
    setEditingCourseId(c.id);
    setEditCourseName(c.name);
    setEditCourseInstructor(c.instructor);
    setEditCourseSchedule(c.schedule);
    setEditCourseCredits(String(c.credits));
  };

  const saveEditCourse = (courseId: string) => {
    const cleanName = editCourseName.trim();
    if (!cleanName) {
      setEditingCourseId(null);
      return;
    }
    onUpdateCourse(courseId, {
      name: cleanName,
      instructor: editCourseInstructor.trim() || 'Faculty',
      schedule: editCourseSchedule.trim() || 'TBD',
      credits: Math.max(0.5, Number(editCourseCredits) || 3),
    });
    setEditingCourseId(null);
  };

  const beginEditTask = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setEditTaskTitle(task.title);
    setEditTaskDue(task.dueDate);
  };

  const saveEditTask = (taskId: string) => {
    const clean = editTaskTitle.trim();
    if (!clean) {
      setEditingTaskId(null);
      return;
    }
    onUpdateTask(taskId, {
      title: clean,
      dueDate: editTaskDue || todayIso,
    });
    setEditingTaskId(null);
  };

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      setCourseErr('Enter both course code and course name.');
      return;
    }
    setCourseErr('');
    const pts = Number(gradePoints) || 4.0;
    onAddCourse({
      id: makeSafeId('course'),
      code: code.trim().toUpperCase(),
      name: name.trim(),
      instructor: instructor.trim() || 'Faculty',
      schedule: schedule.trim() || 'TBD',
      credits: Math.max(0.5, Number(credits) || 3),
      gradePoints: pts,
      letterGrade: pts >= 3.9 ? 'A' : pts >= 3.6 ? 'A-' : pts >= 3.2 ? 'B+' : 'B',
      semester: `Spring ${new Date().getFullYear()}`,
    });
    setCode('');
    setName('');
    setInstructor('');
    setShowCourseForm(false);
  };

  const handleCreateStudentTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    onAddTask({
      id: makeSafeId('task'),
      title: taskTitle.trim(),
      domain: 'student',
      status: 'todo',
      priority: isExam ? 'high' : 'normal',
      dueDate: taskDue || todayIso,
      areaId: 'studies',
      courseId: taskCourseId || undefined,
      isExam,
    });
    setTaskTitle('');
    setIsExam(false);
  };

  const normalizedGpaPercent = useMemo(() => {
    if (gpaScale === '4.0') {
      return Math.max(0, Math.min(100, Math.round((gpa.gpa / 4.0) * 100)));
    }
    return Math.max(0, Math.min(100, Math.round(((5.0 - gpa.gpa) / 4.0) * 100)));
  }, [gpa.gpa, gpaScale]);

  const activeSegment =
    ringSegments.find((s) => s.course.id === hoveredCourseId) ?? null;

  const innerCircumference = 2 * Math.PI * 36;
  const targetDashOffset = innerCircumference * (1 - normalizedGpaPercent / 100);

  return (
    <div className="oryn-module oryn-module--academics space-y-3">
      <header className="oryn-module-heading">
        <div><p className="ui-section-label">ACADEMIC SYSTEM / TERM OPERATIONS</p><h1>Academics</h1><p>Course load, GPA standing, assignments and exam cadence.</p></div>
        <span>01 / STUDY</span>
      </header>
      {/* Top 3-Column Academic Suite */}
      <Surface padding="none" className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] overflow-hidden lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Concentric Credit & GPA Ring */}
        <div className="flex flex-col justify-between gap-3 bg-[var(--bg-elevated)]/30 p-3.5 lg:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[var(--domain-student)] shrink-0" />
                <h2 className="font-display text-base font-normal text-[var(--text-primary)]">
                  Credit &amp; GPA Ring
                </h2>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                {gpa.standingLabel} · <span className="font-mono tabular-nums">{gpa.totalCredits} CR</span>
              </p>
            </div>
            <select
              aria-label="GPA Scale"
              value={gpaScale}
              onChange={(e) => onChangeGpaScale(e.target.value as GpaScale)}
              className="ui-input px-2 py-1 font-mono text-[11px]"
            >
              <option value="4.0">4.0 Scale</option>
              <option value="5.0_ph">1.0–5.0 Scale</option>
            </select>
          </div>

          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="h-32 w-32" aria-label="Interactive concentric credit weight and GPA ring">
                <circle
                  cx="60"
                  cy="60"
                  r="36"
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth="3.5"
                />
                <motion.circle
                  cx="60"
                  cy="60"
                  r="36"
                  fill="none"
                  stroke="var(--domain-student)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={innerCircumference}
                  initial={{ strokeDashoffset: innerCircumference }}
                  animate={{ strokeDashoffset: targetDashOffset }}
                  transition={DRAW_TRANSITION}
                  transform="rotate(-90 60 60)"
                />

                {ringSegments.length === 0 ? (
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="6"
                  />
                ) : (
                  ringSegments.map((seg, idx) => {
                    const gap = ringSegments.length > 1 ? 3 : 0;
                    const path = describeArc(
                      60,
                      60,
                      50,
                      seg.startAngleDeg + gap / 2,
                      Math.max(seg.startAngleDeg + gap, seg.endAngleDeg - gap / 2),
                    );
                    const isHovered = hoveredCourseId === seg.course.id;
                    const dimmed = hoveredCourseId !== null && !isHovered;
                    const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
                    return (
                      <path
                        key={seg.course.id}
                        d={path}
                        fill="none"
                        stroke={isHovered ? 'var(--text-primary)' : color}
                        strokeOpacity={dimmed ? 0.3 : 0.9}
                        strokeWidth={isHovered ? 8.5 : 6.5}
                        strokeLinecap="round"
                        onMouseEnter={() => setHoveredCourseId(seg.course.id)}
                        onMouseLeave={() => setHoveredCourseId(null)}
                        className="cursor-pointer transition-all duration-150"
                      />
                    );
                  })
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span
                  data-testid="student-gpa-value"
                  className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]"
                >
                  {gpa.gpa.toFixed(2)}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  {normalizedGpaPercent}%
                </span>
              </div>
            </div>

            <div className="w-full min-w-0 flex-1 space-y-1.5">
              {activeSegment ? (
                <div className="surface-elevated space-y-1 rounded-[10px] border border-[var(--border-strong)] p-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-[2px] bg-[var(--text-primary)]" aria-hidden="true" />
                    <p className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                      {activeSegment.course.code}
                    </p>
                  </div>
                  <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {activeSegment.course.name}
                  </p>
                  <p className="font-mono text-[10.5px] tabular-nums text-[var(--text-secondary)]">
                    {activeSegment.course.credits} CR ({activeSegment.creditSharePct}%) · +{activeSegment.gpaContribution} PTS
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {ringSegments.slice(0, 4).map((seg, idx) => (
                    <div
                      key={seg.course.id}
                      onMouseEnter={() => setHoveredCourseId(seg.course.id)}
                      onMouseLeave={() => setHoveredCourseId(null)}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-[8px] px-1.5 py-1 text-xs transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <span className="flex items-center gap-2 truncate text-[var(--text-secondary)] font-mono text-[11px]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-[2px]"
                          style={{ backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
                        />
                        {seg.course.code}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {seg.creditSharePct}% · {seg.course.letterGrade}
                      </span>
                    </div>
                  ))}
                  {ringSegments.length === 0 && (
                    <p className="text-xs text-[var(--text-muted)]">
                      Add courses below to map credits.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
            <div className="text-xs text-[var(--text-secondary)]">
              <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                {studyStreak}d
              </span>{' '}
              study continuity
            </div>
            <ActionButton variant="secondary" size="xs" onClick={onIncrementStudyStreak}>
              +1 Day
            </ActionButton>
          </div>
        </div>

        <div className="lg:col-span-4 p-3.5">
          <FocusPomodoroWidget
            instanceId="student"
            focusMinutes={preferences.focusMinutes}
            shortBreakMinutes={preferences.shortBreakMinutes}
            longBreakMinutes={preferences.longBreakMinutes}
            autoAdvanceBreaks={preferences.autoAdvanceBreaks}
            defaultAmbient={preferences.defaultAmbient}
            focusChimeEnabled={preferences.focusChimeEnabled}
            browserAlertsEnabled={preferences.browserAlertsEnabled}
            timeFormat={preferences.timeFormat}
          />
        </div>

        <div className="lg:col-span-4 p-3.5 space-y-2.5">
          <SectionHeader
            title="Upcoming Exams"
            subtitle="Assessments requiring targeted prep"
          />
          {exams.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-4 w-4" />}
              title="No upcoming exams logged"
              description="Flag any deliverable as an exam below to track it here."
            />
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {exams.map((exam) => {
                const course = courses.find((c) => c.id === exam.courseId);
                const done = exam.status === 'done';
                return (
                  <li key={exam.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-medium truncate ${
                          done
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {exam.title}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-0.5">
                        {course ? `${course.code} · ` : ''}
                        {exam.dueDate}
                      </p>
                    </div>
                    <ActionButton
                      size="xs"
                      variant="secondary"
                      onClick={() => onToggleTask(exam.id)}
                    >
                      {done ? 'Done' : 'Pending'}
                    </ActionButton>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Surface>

      {/* Evidence-based academic workload */}
      <Surface className="space-y-3" padding="md">
        <SectionHeader
          title="Academic workload"
          subtitle="A live view of recorded coursework and deadlines — no estimated grades or invented study hours."
        />
        <div className="surface-sunken grid grid-cols-2 overflow-hidden rounded-[10px] border border-[var(--border-subtle)] xl:grid-cols-4">
          <div className="border-b border-r border-[var(--border-subtle)] p-3 xl:border-b-0">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Open work</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{openStudentTasks.length}</p>
            <p className="text-[11px] text-[var(--text-muted)]">Across assignments and exams</p>
          </div>
          <div className="border-b border-[var(--border-subtle)] p-3 xl:border-b-0 xl:border-r">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Overdue</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--semantic-danger)]">{overdueStudentTasks.length}</p>
            <p className="text-[11px] text-[var(--text-muted)]">Open items past their due date</p>
          </div>
          <div className="border-r border-[var(--border-subtle)] p-3">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Due in 7 days</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{dueSoonStudentTasks.length}</p>
            <p className="text-[11px] text-[var(--text-muted)]">Including today</p>
          </div>
          <div className="p-3">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">In progress</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{inProgressStudentTasks.length}</p>
            <p className="text-[11px] text-[var(--text-muted)]">Explicitly marked as underway</p>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.8fr)] gap-3">
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Next deadlines</h3>
              <span className="text-[10px] font-mono text-[var(--text-muted)]">EARLIEST FIRST</span>
            </div>
            {upcomingStudentTasks.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-[var(--border-subtle)] p-3.5 text-xs text-[var(--text-muted)]">No open academic deadlines. Add coursework when it is assigned.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {upcomingStudentTasks.map((task) => {
                  const course = courses.find((item) => item.id === task.courseId);
                  const overdue = task.dueDate < todayIso;
                  return (
                    <li key={task.id} className="flex items-center justify-between gap-2.5 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[var(--text-primary)]">{task.title}</p>
                        <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{course?.code ?? 'Unassigned course'} · {task.isExam ? 'Exam' : 'Coursework'} · {task.status === 'doing' ? 'In progress' : 'To do'}</p>
                      </div>
                      <span className={`shrink-0 font-mono text-[10px] tabular-nums ${overdue ? 'text-[var(--semantic-danger)]' : 'text-[var(--text-secondary)]'}`}>
                        {overdue ? 'OVERDUE · ' : ''}{task.dueDate}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="surface-sunken rounded-[10px] border border-[var(--border-subtle)] p-3">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">Attention required</h3>
            {overdueStudentTasks.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">No overdue academic work is recorded. Keep due dates current to make this signal useful.</p>
            ) : (
              <>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--semantic-danger)]">{overdueStudentTasks.length} <span className="text-xs font-sans font-normal text-[var(--text-secondary)]">overdue item{overdueStudentTasks.length === 1 ? '' : 's'}</span></p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">Review these deadlines and either complete the work or update its due date. ORYN does not silently reschedule academic commitments.</p>
              </>
            )}
          </div>
        </div>
      </Surface>

      {/* Semester Courses Table */}
      <Surface className="space-y-3" padding="md">
        <SectionHeader
          title="Enrolled Courses"
          subtitle="Track course details, credit weight and recorded grade impact"
          icon={<BookOpen className="h-4 w-4 text-[var(--domain-student)]" />}
          rightSlot={
            <ActionButton
              variant={showCourseForm ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setShowCourseForm((v) => !v)}
              aria-expanded={showCourseForm}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showCourseForm ? 'Close' : 'Add Course'}</span>
            </ActionButton>
          }
        />

        <CollapsiblePanel open={showCourseForm}>
          <form
            onSubmit={handleCreateCourse}
            className="surface-sunken grid grid-cols-1 gap-2 rounded-[10px] border border-[var(--border-subtle)] p-3 sm:grid-cols-6"
          >
            <input
              type="text"
              autoFocus
              aria-label="Course code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code (CS 402)"
              className="ui-input px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              aria-label="Course title"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Course Name"
              className="ui-input sm:col-span-2 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              step="0.5"
              aria-label="Course credits"
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
              placeholder="Credits"
              className="ui-input px-2.5 py-1.5 text-xs font-mono tabular-nums"
            />
            <input
              type="number"
              step="0.1"
              aria-label="Course grade points"
              value={gradePoints}
              onChange={(e) => setGradePoints(e.target.value)}
              placeholder="Grade (4.0)"
              className="ui-input px-2.5 py-1.5 text-xs font-mono tabular-nums"
            />
            <ActionButton type="submit" variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" />
              <span>Save</span>
            </ActionButton>
            {courseErr && (
              <p role="alert" className="sm:col-span-6 text-xs text-[var(--semantic-danger)]">
                {courseErr}
              </p>
            )}
          </form>
        </CollapsiblePanel>

        {courses.length === 0 ? (
          <EmptyState
            icon={<GraduationCap className="h-4 w-4" />}
            title="No courses enrolled yet"
            description="Add your current semester courses to calculate weighted GPA and credit share."
          />
        ) : (
          <div className="overflow-x-auto rounded-[10px] border border-[var(--border-subtle)]">
            <table className="w-full min-w-[600px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-medium text-[var(--text-muted)]">
                  <th className="sticky left-0 z-20 min-w-[92px] border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-medium">Code</th>
                  <th className="py-2 px-3 font-medium">Course Title</th>
                  <th className="py-2 px-3 font-medium">Schedule</th>
                  <th className="py-2 px-3 font-medium text-right">Credits</th>
                  <th className="py-2 px-3 font-medium text-right">Grade</th>
                  <th className="py-2 px-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {courses.map((c) => {
                  const isEditing = editingCourseId === c.id;
                  const isHighlighted = hoveredCourseId === c.id;
                  return (
                    <tr
                      key={c.id}
                      onMouseEnter={() => setHoveredCourseId(c.id)}
                      onMouseLeave={() => setHoveredCourseId(null)}
                      className={`group transition-colors ${
                        isHighlighted ? 'bg-[var(--bg-hover)]' : 'hover:bg-[var(--bg-hover)]/60'
                      }`}
                    >
                      <td className={`sticky left-0 z-10 min-w-[92px] border-r border-[var(--border-subtle)] px-3 py-2 font-mono font-semibold whitespace-nowrap ${
                        isHighlighted ? 'bg-[var(--bg-hover)]' : 'bg-[var(--bg-surface)] group-hover:bg-[var(--bg-hover)]'
                      }`}>
                        <span
                          className={
                            isHighlighted
                              ? 'text-[var(--text-primary)] underline'
                              : 'text-[var(--text-primary)]'
                          }
                        >
                          {c.code}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              autoFocus
                              aria-label={`Edit course name for ${c.code}`}
                              value={editCourseName}
                              onChange={(e) => setEditCourseName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  saveEditCourse(c.id);
                                } else if (e.key === 'Escape') {
                                  setEditingCourseId(null);
                                }
                              }}
                              className="ui-input w-full px-2 py-1 text-xs"
                            />
                            <input
                              type="text"
                              aria-label={`Edit instructor for ${c.code}`}
                              value={editCourseInstructor}
                              onChange={(e) => setEditCourseInstructor(e.target.value)}
                              placeholder="Instructor"
                              className="ui-input w-full px-2 py-1 text-[11px]"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => beginEditCourse(c)}
                            title="Click to edit course"
                            className="text-left group/btn"
                          >
                            <p className="font-medium text-[var(--text-primary)] group-hover/btn:underline transition-colors">
                              {c.name}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">{c.instructor}</p>
                            <p className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{studentTasks.filter((task) => task.courseId === c.id && task.status !== 'done').length} open · {studentTasks.filter((task) => task.courseId === c.id && task.status === 'done').length} completed</p>
                          </button>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label={`Edit schedule for ${c.code}`}
                            value={editCourseSchedule}
                            onChange={(e) => setEditCourseSchedule(e.target.value)}
                            className="ui-input w-36 px-2 py-1 text-xs"
                          />
                        ) : (
                          c.schedule
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.5"
                            aria-label={`Edit credits for ${c.code}`}
                            value={editCourseCredits}
                            onChange={(e) => setEditCourseCredits(e.target.value)}
                            className="ui-input w-16 px-2 py-1 text-right text-xs font-mono tabular-nums"
                          />
                        ) : (
                          c.credits
                        )}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <select
                          aria-label={`Grade for ${c.code}`}
                          value={c.gradePoints}
                          onChange={(e) => {
                            const pts = Number(e.target.value);
                            const match = GRADE_OPTIONS_4.find((g) => g.points === pts);
                            onUpdateCourseGrade(c.id, pts, match ? match.letter.split(' ')[0] : String(pts));
                          }}
                          className="ui-input px-2 py-1 text-xs font-mono tabular-nums"
                        >
                          {GRADE_OPTIONS_4.map((g) => (
                            <option key={g.points} value={g.points}>
                              {g.letter}
                            </option>
                          ))}
                          {!GRADE_OPTIONS_4.some((g) => g.points === c.gradePoints) && (
                            <option value={c.gradePoints}>{c.gradePoints.toFixed(2)}</option>
                          )}
                        </select>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEditCourse(c.id)}
                              aria-label={`Save course ${c.code}`}
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--semantic-success)] hover:bg-[var(--bg-hover)] transition-colors"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCourseId(null)}
                              aria-label={`Cancel editing ${c.code}`}
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => beginEditCourse(c)}
                              aria-label={`Edit course ${c.code}`}
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:opacity-0 sm:group-hover:opacity-100 transition-all"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCourse(c.id)}
                              aria-label={`Delete course ${c.code}`}
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--semantic-danger-soft)] transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Surface>

      {/* Assignments & Exams Queue */}
      <Surface className="space-y-3" padding="md">
        <SectionHeader
          title="Assignments & Deliverables"
          subtitle="Keep coursework moving with a focused queue of the next academic actions."
        />
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-[180px] flex-1"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" /><input type="search" aria-label="Search assignments" value={assignmentSearch} onChange={(e) => setAssignmentSearch(e.target.value)} placeholder="Search coursework…" className="ui-input w-full pl-8 pr-2.5 py-1.5 text-xs" /></label>
          <select aria-label="Assignment status filter" value={assignmentScope} onChange={(e) => setAssignmentScope(e.target.value as 'open' | 'all' | 'done')} className="ui-input px-2.5 py-1.5 text-xs"><option value="open">Open items</option><option value="all">All items</option><option value="done">Completed</option></select>
        </div>
        <form onSubmit={handleCreateStudentTask} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="Assignment or exam title"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Add an assignment, lab, or exam..."
            className="ui-input flex-1 min-w-[200px] px-2.5 py-1.5 text-xs"
          />
          <select
            aria-label="Select course"
            value={taskCourseId}
            onChange={(e) => setTaskCourseId(e.target.value)}
            className="ui-input px-2.5 py-1.5 font-mono text-xs"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Assignment due date"
            value={taskDue}
            onChange={(e) => setTaskDue(e.target.value)}
            className="ui-input px-2.5 py-1.5 font-mono text-xs"
          />
          <label className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isExam}
              onChange={(e) => setIsExam(e.target.checked)}
              className="accent-[var(--text-primary)]"
            />
            <span>Exam</span>
          </label>
          <ActionButton type="submit" variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </ActionButton>
        </form>

        {assignments.length === 0 ? (
          <EmptyState
            title="No coursework in queue"
            description="Add a lab, paper, or problem set above to track upcoming academic deadlines."
          />
        ) : visibleAssignments.length === 0 ? (
          <EmptyState icon={<Search className="h-4 w-4" />} title="No matching coursework" description="Change the search or status filter to see other assignments." />
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {visibleAssignments.map((task) => {
              const course = courses.find((c) => c.id === task.courseId);
              const done = task.status === 'done';
              const isEditingTask = editingTaskId === task.id;
              return (
                <li key={task.id} className="group py-2 flex items-center justify-between gap-2.5">
                  {isEditingTask ? (
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        autoFocus
                        aria-label={`Edit assignment ${task.title}`}
                        value={editTaskTitle}
                        onChange={(e) => setEditTaskTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            saveEditTask(task.id);
                          } else if (e.key === 'Escape') {
                            setEditingTaskId(null);
                          }
                        }}
                        className="ui-input flex-1 min-w-[180px] px-2.5 py-1 text-xs"
                      />
                      <input
                        type="date"
                        aria-label={`Edit due date for ${task.title}`}
                        value={editTaskDue}
                        onChange={(e) => setEditTaskDue(e.target.value)}
                        className="ui-input px-2 py-1 text-xs font-mono tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => saveEditTask(task.id)}
                        aria-label={`Save assignment ${task.title}`}
                        className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--semantic-success)] hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(null)}
                        aria-label={`Cancel editing assignment ${task.title}`}
                        className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TactileCheckbox
                          checked={done}
                          onToggle={() => onToggleTask(task.id)}
                          ariaLabel={`Toggle student task ${task.title}`}
                        />
                        <button
                          type="button"
                          onClick={() => beginEditTask(task)}
                          title="Click to edit assignment"
                          className="min-w-0 text-left"
                        >
                          <p
                            className={`text-[13px] truncate hover:underline transition-colors ${
                              done
                                ? 'line-through text-[var(--text-muted)]'
                                : 'text-[var(--text-primary)] font-medium'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-0.5">
                            {course ? `${course.code} · ` : ''}
                            Due {task.dueDate}
                          </p>
                        </button>
                      </div>
                      <div className="inline-flex items-center gap-1 shrink-0">
                        {!done && (
                          <button
                            type="button"
                            onClick={() => onUpdateTask(task.id, { status: task.status === 'doing' ? 'todo' : 'doing' })}
                            aria-label={task.status === 'doing' ? `Move ${task.title} back to to-do` : `Start ${task.title}`}
                            title={task.status === 'doing' ? 'Move back to to-do' : 'Start working'}
                            className="inline-flex min-h-[32px] items-center rounded-[8px] border border-[var(--border-subtle)] px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                          >
                            {task.status === 'doing' ? 'Pause' : 'Start'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => beginEditTask(task)}
                          aria-label={`Edit assignment ${task.title}`}
                          className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] sm:opacity-0 sm:group-hover:opacity-100 transition-all"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Surface>
    </div>
  );
};
