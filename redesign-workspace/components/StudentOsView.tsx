import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { CollapsiblePanel, SegmentedControl } from './MotionPrimitives';
import { AcademicTrajectoryChart } from './VisualCharts';
import {
  ActionButton,
  DatePill,
  EmptyState,
  HeroMetricsRow,
  PillSelect,
  PriorityGlyph,
  SectionHeader,
  StatusGlyph,
  ViewHeader,
} from './DesignSystem';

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

const GPA_SCALE_OPTIONS: { value: GpaScale; label: string }[] = [
  { value: '4.0', label: '4.0 scale' },
  { value: '5.0_ph', label: '1.0–5.0 scale' },
];

const SEGMENT_COLORS = [
  'var(--entity-student)',
  'var(--text-primary)',
  'var(--entity-agency)',
  'var(--entity-life)',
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
  const [activeSubView, setActiveSubView] = useState<'courses' | 'trajectory'>('courses');
  const [hoveredCourseId, setHoveredCourseId] = useState<string | null>(null);
  const [targetGradeByCourse, setTargetGradeByCourse] = useState<Record<string, number>>({});
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [assignmentScope, setAssignmentScope] = useState<'open' | 'all' | 'done'>('open');

  const studentTasks = tasks.filter((t) => t.domain === 'student');
  const exams = studentTasks
    .filter((t) => t.isExam && t.status !== 'done')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const assignments = studentTasks.filter((t) => !t.isExam);
  const openStudentTasks = studentTasks.filter((task) => task.status !== 'done');
  const overdueStudentTasks = openStudentTasks.filter((task) => task.dueDate < todayIso);
  const sevenDayIso = new Date(new Date(`${todayIso}T00:00:00`).getTime() + 7 * 86400000)
    .toISOString()
    .slice(0, 10);
  const dueSoonStudentTasks = openStudentTasks.filter(
    (task) => task.dueDate >= todayIso && task.dueDate <= sevenDayIso,
  );
  const inProgressStudentTasks = openStudentTasks.filter((task) => task.status === 'doing');
  const upcomingStudentTasks = [...openStudentTasks]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);
  const visibleAssignments = assignments.filter((task) => {
    if (assignmentScope === 'open' && task.status === 'done') return false;
    if (assignmentScope === 'done' && task.status !== 'done') return false;
    const q = assignmentSearch.trim().toLowerCase();
    const course = courses.find((item) => item.id === task.courseId);
    return !q || (task.title + ' ' + (course?.code ?? '') + ' ' + (course?.name ?? '')).toLowerCase().includes(q);
  });

  const [showCourseForm, setShowCourseForm] = useState(false);
  const newCourseInputRef = useRef<HTMLInputElement | null>(null);
  const editCourseInputRef = useRef<HTMLInputElement | null>(null);
  const editStudentTaskInputRef = useRef<HTMLInputElement | null>(null);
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

  useEffect(() => {
    if (showCourseForm) newCourseInputRef.current?.focus({ preventScroll: true });
  }, [showCourseForm]);
  useEffect(() => {
    if (editingCourseId) editCourseInputRef.current?.focus({ preventScroll: true });
  }, [editingCourseId]);
  useEffect(() => {
    if (editingTaskId) editStudentTaskInputRef.current?.focus({ preventScroll: true });
  }, [editingTaskId]);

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

  const activeSegment = ringSegments.find((s) => s.course.id === hoveredCourseId) ?? null;

  const innerCircumference = 2 * Math.PI * 36;
  const targetDashOffset = innerCircumference * (1 - normalizedGpaPercent / 100);

  const courseOptions = useMemo(
    () => courses.map((c) => ({ value: c.id, label: c.code })),
    [courses],
  );

  return (
    <div className="oryn-module oryn-module--academics oryn-doc-wide space-y-8 pb-12">
      <ViewHeader
        entity="student"
        icon={<GraduationCap className="h-5 w-5" strokeWidth={1.6} />}
        title="Academics"
        subtitle="Course load, GPA standing, assignments and exam cadence."
        rightSlot={
          <div className="flex items-center gap-2">
            <PillSelect
              aria-label="GPA Scale"
              value={gpaScale}
              onChange={(e) => onChangeGpaScale(e.target.value as GpaScale)}
              options={GPA_SCALE_OPTIONS}
            />
            <ActionButton
              variant={showCourseForm ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => setShowCourseForm((v) => !v)}
              aria-expanded={showCourseForm}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showCourseForm ? 'Close' : 'Add course'}</span>
            </ActionButton>
          </div>
        }
      />

      <CollapsiblePanel open={showCourseForm}>
        <form
          onSubmit={handleCreateCourse}
          className="grid grid-cols-1 gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:grid-cols-6"
        >
          <input
            ref={newCourseInputRef}
            type="text"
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
            placeholder="Course name"
            className="ui-input px-2.5 py-1.5 text-xs sm:col-span-2"
          />
          <input
            type="number"
            step="0.5"
            aria-label="Course credits"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            placeholder="Credits"
            className="ui-input px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
          <input
            type="number"
            step="0.1"
            aria-label="Course grade points"
            value={gradePoints}
            onChange={(e) => setGradePoints(e.target.value)}
            placeholder="Grade (4.0)"
            className="ui-input px-2.5 py-1.5 font-mono text-xs tabular-nums"
          />
          <ActionButton type="submit" variant="primary" size="sm">
            <Plus className="h-3.5 w-3.5" />
            <span>Save</span>
          </ActionButton>
          {courseErr && (
            <p role="alert" className="text-xs text-[var(--semantic-danger)] sm:col-span-6">
              {courseErr}
            </p>
          )}
        </form>
      </CollapsiblePanel>

      <HeroMetricsRow
        items={[
          {
            label: 'Open work',
            value: String(openStudentTasks.length),
            subtext: 'Assignments and exams',
          },
          {
            label: 'Overdue',
            value: String(overdueStudentTasks.length),
            deltaTone: overdueStudentTasks.length > 0 ? 'negative' : 'neutral',
            subtext: 'Past due date',
          },
          {
            label: 'Due in 7 days',
            value: String(dueSoonStudentTasks.length),
            subtext: 'Including today',
          },
          {
            label: 'In progress',
            value: String(inProgressStudentTasks.length),
            subtext: 'Marked underway',
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Academic workspace</h2>
        <SegmentedControl<'courses' | 'trajectory'>
          layoutId="academics-subview-switch"
          ariaLabel="Academics view mode"
          controlsPanels
          panelIdPrefix="academics-view"
          value={activeSubView}
          onChange={setActiveSubView}
          options={[
            { id: 'courses', label: 'Courses & Tasks' },
            { id: 'trajectory', label: 'GPA Trajectory' },
          ]}
        />
      </div>

      <div
        key={activeSubView}
        id={`academics-view-panel-${activeSubView}`}
        role="tabpanel"
        aria-labelledby={`academics-view-tab-${activeSubView}`}
        className="oryn-view-enter p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px] space-y-7"
      >
        {activeSubView === 'trajectory' ? (
          <div className="space-y-6">
            <AcademicTrajectoryChart
              courses={courses}
              tasks={tasks}
              gpaScale={gpaScale}
              hoveredCourseId={hoveredCourseId}
              onHoverCourse={setHoveredCourseId}
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Concentric Credit & GPA Ring */}
              <section className="flex flex-col justify-between gap-4 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 lg:col-span-5">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Credit &amp; GPA ring</h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {gpa.standingLabel} · <span className="font-mono tabular-nums">{gpa.totalCredits}</span> credits
                  </p>
                </div>

                <div className="flex flex-col items-center gap-4 sm:flex-row">
                  <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
                    <svg
                      viewBox="0 0 120 120"
                      className="h-32 w-32"
                      aria-label="Interactive concentric credit weight and GPA ring"
                    >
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
                        stroke="var(--entity-student)"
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
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span
                        data-testid="student-gpa-value"
                        className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]"
                      >
                        {gpa.gpa.toFixed(2)}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {normalizedGpaPercent}%
                      </span>
                    </div>
                  </div>

                  <div className="w-full min-w-0 flex-1 space-y-1.5">
                    {activeSegment ? (
                      <div className="space-y-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-[2px] bg-[var(--entity-student)]" aria-hidden="true" />
                          <p className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                            {activeSegment.course.code}
                          </p>
                        </div>
                        <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {activeSegment.course.name}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          <span className="font-mono tabular-nums">{activeSegment.course.credits}</span> cr (
                          <span className="font-mono tabular-nums">{activeSegment.creditSharePct}%</span>) · +
                          <span className="font-mono tabular-nums">{activeSegment.gpaContribution}</span> pts
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {ringSegments.slice(0, 4).map((seg, idx) => (
                          <div
                            key={seg.course.id}
                            onMouseEnter={() => setHoveredCourseId(seg.course.id)}
                            onMouseLeave={() => setHoveredCourseId(null)}
                            className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 py-1 text-xs transition-colors hover:bg-[var(--bg-hover)]"
                          >
                            <span className="flex items-center gap-2 truncate font-mono text-[11px] text-[var(--text-secondary)]">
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
                          <p className="text-xs text-[var(--text-muted)]">Add courses to map credits.</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                  <div className="text-xs text-[var(--text-secondary)]">
                    <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                      {studyStreak}d
                    </span>{' '}
                    study continuity
                  </div>
                  <ActionButton variant="secondary" size="xs" onClick={onIncrementStudyStreak}>
                    +1 day
                  </ActionButton>
                </div>
              </section>

              {/* Course Grade Simulator */}
              <section className="space-y-3 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Course grade simulator</h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Credit-weighted projection using recorded course credits and grades. Assignment-level weights are not stored in the current coursework model.
                    </p>
                  </div>
                  <span className="font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                    Projected GPA{' '}
                    {courses.length
                      ? (
                          courses.reduce(
                            (sum, course) =>
                              sum + (targetGradeByCourse[course.id] ?? course.gradePoints) * course.credits,
                            0,
                          ) / Math.max(1, courses.reduce((sum, course) => sum + course.credits, 0))
                        ).toFixed(2)
                      : '—'}
                  </span>
                </div>
                {courses.length ? (
                  <div className="space-y-2">
                    {courses.map((course) => {
                      const target = targetGradeByCourse[course.id] ?? course.gradePoints;
                      const maxGrade = gpaScale === '4.0' ? 4 : 5;
                      const creditTotal = courses.reduce((sum, item) => sum + item.credits, 0);
                      const creditShare = creditTotal > 0 ? (course.credits / creditTotal) * 100 : 0;
                      const courseAssignments = assignments.filter((task) => task.courseId === course.id);
                      return (
                        <div
                          key={course.id}
                          className="grid grid-cols-1 gap-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:grid-cols-[minmax(0,1fr)_150px_130px] sm:items-center"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                                {course.code} · {course.name}
                              </p>
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                {courseAssignments.length} assignments
                              </span>
                            </div>
                            <div className="mt-2 flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-sunken)]">
                                <div
                                  className="h-full rounded-full bg-[var(--entity-student)] transition-[width] duration-300"
                                  style={{ width: creditShare + '%' }}
                                />
                              </div>
                              <span className="w-16 text-right font-mono text-[10px] text-[var(--text-muted)]">
                                {course.credits} cr · {Math.round(creditShare)}%
                              </span>
                            </div>
                          </div>
                          <label className="space-y-1 text-[10px] text-[var(--text-muted)]">
                            Target grade · {target.toFixed(1)}
                            <input
                              type="range"
                              min="0"
                              max={maxGrade}
                              step="0.1"
                              value={target}
                              onChange={(event) =>
                                setTargetGradeByCourse((current) => ({
                                  ...current,
                                  [course.id]: Number(event.target.value),
                                }))
                              }
                              className="block w-full accent-[var(--accent-primary)]"
                            />
                          </label>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">
                              Current {course.gradePoints.toFixed(1)}
                            </span>
                            <button
                              type="button"
                              disabled={Math.abs(target - course.gradePoints) < 0.001}
                              onClick={() => {
                                const letter =
                                  GRADE_OPTIONS_4.find((grade) => grade.points === target)?.letter.split(' ')[0] ??
                                  target.toFixed(1);
                                onUpdateCourseGrade(course.id, target, letter);
                              }}
                              className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[10px] text-[var(--accent-primary)] transition-colors hover:border-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Apply
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Add courses to model credit-weighted grade scenarios.
                  </p>
                )}
              </section>
            </div>
          </div>
        ) : (
          <div className="space-y-7">
      {/* Enrolled Courses Table */}
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-8">
        <SectionHeader
          title="Enrolled courses"
          subtitle="Track course details, credit weight and recorded grade impact."
        />

        {courses.length === 0 ? (
          <EmptyState
            artwork="academics"
            icon={<GraduationCap className="h-4 w-4" />}
            title="No courses enrolled yet"
            description="Add your current semester courses to calculate weighted GPA and credit share."
          />
        ) : (
          <div className="overflow-x-auto border-y border-[var(--border-subtle)]">
            <table className="oryn-table w-full min-w-[620px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                  <th className="sticky left-0 z-20 min-w-[96px] border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2 pl-2 pr-3 font-medium">
                    Code
                  </th>
                  <th className="px-3 py-2 font-medium">Course title</th>
                  <th className="px-3 py-2 font-medium">Schedule</th>
                  <th className="px-3 py-2 text-right font-medium">Credits</th>
                  <th className="px-3 py-2 text-right font-medium">Grade</th>
                  <th className="py-2 pl-2 pr-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {courses.map((c) => {
                  const isEditing = editingCourseId === c.id;
                  const isHighlighted = hoveredCourseId === c.id;
                  const openCount = studentTasks.filter((task) => task.courseId === c.id && task.status !== 'done').length;
                  const doneCount = studentTasks.filter((task) => task.courseId === c.id && task.status === 'done').length;
                  const gradeOptions = [
                    ...GRADE_OPTIONS_4.map((g) => ({ value: String(g.points), label: g.letter })),
                    ...(!GRADE_OPTIONS_4.some((g) => g.points === c.gradePoints)
                      ? [{ value: String(c.gradePoints), label: c.gradePoints.toFixed(2) }]
                      : []),
                  ];
                  return (
                    <tr
                      key={c.id}
                      onMouseEnter={() => setHoveredCourseId(c.id)}
                      onMouseLeave={() => setHoveredCourseId(null)}
                      className={`group transition-colors ${
                        isHighlighted ? 'bg-[var(--bg-hover)]' : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <td
                        className={`sticky left-0 z-10 min-w-[96px] whitespace-nowrap border-r border-[var(--border-subtle)] py-2.5 pl-2 pr-3 font-mono font-semibold text-[var(--text-primary)] transition-colors ${
                          isHighlighted ? 'bg-[var(--bg-hover)]' : 'bg-[var(--bg-canvas)] group-hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <span className={isHighlighted ? 'underline' : ''}>{c.code}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              ref={editCourseInputRef}
                              type="text"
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
                            className="group/btn text-left"
                          >
                            <p className="font-medium text-[var(--text-primary)] group-hover/btn:underline">
                              {c.name}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {c.instructor} · <span className="font-mono tabular-nums">{openCount}</span> open ·{' '}
                              <span className="font-mono tabular-nums">{doneCount}</span> completed
                            </p>
                          </button>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-[11px] text-[var(--text-secondary)]">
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
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.5"
                            aria-label={`Edit credits for ${c.code}`}
                            value={editCourseCredits}
                            onChange={(e) => setEditCourseCredits(e.target.value)}
                            className="ui-input w-16 px-2 py-1 text-right font-mono text-xs tabular-nums"
                          />
                        ) : (
                          c.credits
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-block">
                          <PillSelect
                            aria-label={`Grade for ${c.code}`}
                            value={String(c.gradePoints)}
                            onChange={(e) => {
                              const pts = Number(e.target.value);
                              const match = GRADE_OPTIONS_4.find((g) => g.points === pts);
                              onUpdateCourseGrade(c.id, pts, match ? match.letter.split(' ')[0] : String(pts));
                            }}
                            options={gradeOptions}
                            className="font-mono tabular-nums"
                          />
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-2 pr-2 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEditCourse(c.id)}
                              aria-label={`Save course ${c.code}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--semantic-success)] transition-colors hover:bg-[var(--bg-hover)]"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCourseId(null)}
                              aria-label={`Cancel editing ${c.code}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-all hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCourse(c.id)}
                              aria-label={`Delete course ${c.code}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--semantic-danger-soft)] hover:text-[var(--semantic-danger)]"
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
      </section>

      {/* Assignments & Exams Queue */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader
            title="Assignments & deliverables"
            subtitle="Keep coursework moving with a focused queue of the next academic actions."
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="relative min-w-[170px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                aria-label="Search assignments"
                value={assignmentSearch}
                onChange={(e) => setAssignmentSearch(e.target.value)}
                placeholder="Search coursework…"
                className="ui-input w-full py-1.5 pl-8 pr-2.5 text-xs"
              />
            </label>
            <SegmentedControl
              layoutId="student-assignment-scope"
              ariaLabel="Assignment status filter"
              value={assignmentScope}
              onChange={setAssignmentScope}
              options={[
                { id: 'open', label: 'Open' },
                { id: 'all', label: 'All' },
                { id: 'done', label: 'Completed' },
              ]}
            />
          </div>
        </div>

        <form onSubmit={handleCreateStudentTask} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="Assignment or exam title"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Add an assignment, lab, or exam…"
            className="ui-input min-w-[200px] flex-1 px-2.5 py-1.5 text-xs"
          />
          {courseOptions.length > 0 && (
            <PillSelect
              aria-label="Select course"
              value={taskCourseId}
              onChange={(e) => setTaskCourseId(e.target.value)}
              options={courseOptions}
              className="font-mono"
            />
          )}
          <DatePill ariaLabel="Assignment due date" value={taskDue} onChange={setTaskDue} />
          <label className="inline-flex h-8 cursor-pointer select-none items-center gap-1.5 rounded-md border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-default)] hover:text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={isExam}
              onChange={(e) => setIsExam(e.target.checked)}
              className="accent-[var(--accent-primary)]"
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
            artwork="academics"
            title="No coursework in queue"
            description="Add a lab, paper, or problem set above to track upcoming academic deadlines."
          />
        ) : visibleAssignments.length === 0 ? (
          <EmptyState
            artwork="academics"
            icon={<Search className="h-4 w-4" />}
            title="No matching coursework"
            description="Change the search or status filter to see other assignments."
          />
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {visibleAssignments.map((task) => {
              const course = courses.find((c) => c.id === task.courseId);
              const done = task.status === 'done';
              const isEditingTask = editingTaskId === task.id;
              return (
                <li key={task.id} className="group flex items-center justify-between gap-3 py-2.5">
                  {isEditingTask ? (
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <input
                        ref={editStudentTaskInputRef}
                        type="text"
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
                        className="ui-input min-w-[180px] flex-1 px-2.5 py-1 text-xs"
                      />
                      <DatePill
                        ariaLabel={`Edit due date for ${task.title}`}
                        value={editTaskDue}
                        onChange={setEditTaskDue}
                        align="right"
                      />
                      <button
                        type="button"
                        onClick={() => saveEditTask(task.id)}
                        aria-label={`Save assignment ${task.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--semantic-success)] transition-colors hover:bg-[var(--bg-hover)]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(null)}
                        aria-label={`Cancel editing assignment ${task.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex min-w-0 items-center gap-2">
                        <PriorityGlyph priority={task.priority} />
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={done}
                          aria-label={`Toggle student task ${task.title}`}
                          onClick={() => onToggleTask(task.id)}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
                        >
                          <StatusGlyph status={task.status} />
                        </button>
                        <button
                          type="button"
                          onClick={() => beginEditTask(task)}
                          title="Click to edit assignment"
                          className="min-w-0 text-left"
                        >
                          <p
                            className={`truncate text-[13px] transition-colors hover:underline ${
                              done
                                ? 'line-through text-[var(--text-muted)]'
                                : 'font-medium text-[var(--text-primary)]'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {course ? <span className="font-mono">{course.code}</span> : null}
                            {course ? ' · ' : ''}
                            Due <span className="font-mono tabular-nums">{task.dueDate}</span>
                          </p>
                        </button>
                      </div>
                      <div className="inline-flex shrink-0 items-center gap-1.5">
                        {!done && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTask(task.id, { status: task.status === 'doing' ? 'todo' : 'doing' })
                            }
                            aria-label={
                              task.status === 'doing'
                                ? `Move ${task.title} back to to-do`
                                : `Start ${task.title}`
                            }
                            title={task.status === 'doing' ? 'Move back to to-do' : 'Start working'}
                            className="inline-flex h-7 items-center rounded-md border border-[var(--border-subtle)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          >
                            {task.status === 'doing' ? 'Pause' : 'Start'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => beginEditTask(task)}
                          aria-label={`Edit assignment ${task.title}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-all hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100"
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
      </section>

      {/* Next Deadlines + Attention Required */}
      <section className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.72fr)] lg:gap-0 lg:divide-x lg:divide-[var(--border-subtle)]">
        <div className="min-w-0 lg:pr-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Next deadlines</h2>
            <span className="text-xs text-[var(--text-muted)]">Earliest first</span>
          </div>
          {upcomingStudentTasks.length === 0 ? (
            <p className="border-t border-[var(--border-subtle)] py-4 text-xs text-[var(--text-muted)]">
              No open academic deadlines. Add coursework when it is assigned.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
              {upcomingStudentTasks.map((task) => {
                const course = courses.find((item) => item.id === task.courseId);
                const overdue = task.dueDate < todayIso;
                return (
                  <li key={task.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">{task.title}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {course ? <span className="font-mono">{course.code}</span> : 'Unassigned course'} ·{' '}
                        {task.isExam ? 'Exam' : 'Coursework'} ·{' '}
                        {task.status === 'doing' ? 'In progress' : 'To do'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] ${
                        overdue ? 'font-medium text-[var(--semantic-danger)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {overdue ? 'Overdue · ' : ''}
                      <span className="font-mono tabular-nums">{task.dueDate}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:pl-6">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Attention required</h2>
          {overdueStudentTasks.length === 0 ? (
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
              No overdue academic work is recorded. Keep due dates current to make this signal useful.
            </p>
          ) : (
            <>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--semantic-danger)]">
                {overdueStudentTasks.length}{' '}
                <span className="font-sans text-xs font-normal text-[var(--text-secondary)]">
                  overdue item{overdueStudentTasks.length === 1 ? '' : 's'}
                </span>
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                Review these deadlines and either complete the work or update its due date. ORYN does not
                silently reschedule academic commitments.
              </p>
            </>
          )}
        </div>
      </section>

      {/* Study Focus Timer & Upcoming Exams */}
      <section className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-6 lg:grid-cols-12">
        <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 lg:col-span-6">
          <FocusPomodoroWidget
            instanceId="student"
            showSolarArc={false}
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

        <div className="space-y-3 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 lg:col-span-6">
          <SectionHeader title="Upcoming exams" subtitle="Assessments requiring targeted prep." />
          {exams.length === 0 ? (
            <EmptyState
              artwork="academics"
              icon={<BookOpen className="h-4 w-4" />}
              title="No upcoming exams logged"
              description="Flag any deliverable as an exam above to track it here."
            />
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {exams.map((exam) => {
                const course = courses.find((c) => c.id === exam.courseId);
                const done = exam.status === 'done';
                return (
                  <li key={exam.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p
                        className={`truncate text-xs font-medium ${
                          done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {exam.title}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {course ? `${course.code} · ` : ''}
                        {exam.dueDate}
                      </p>
                    </div>
                    <ActionButton size="xs" variant="secondary" onClick={() => onToggleTask(exam.id)}>
                      {done ? 'Done' : 'Pending'}
                    </ActionButton>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
          </div>
        )}
      </div>
    </div>
  );
};
