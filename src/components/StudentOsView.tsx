import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { GpaScale, StudentCourse, TaskItem } from '../types/os';
import {
  calculateGPA,
  computeCourseRingSegments,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { FocusPomodoroWidget } from './FocusPomodoroWidget';

interface StudentOsViewProps {
  courses: StudentCourse[];
  tasks: TaskItem[];
  gpaScale: GpaScale;
  studyStreak: number;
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

  const studentTasks = tasks.filter((t) => t.domain === 'student');
  const exams = studentTasks.filter((t) => t.isExam);
  const assignments = studentTasks.filter((t) => !t.isExam);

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
      semester: 'Spring 2027',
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

  return (
    <div className="border border-zinc-200 dark:border-[#141416] bg-white dark:bg-[#000000]">
      {/* Top 3-Column Academic Telemetry Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-zinc-200 dark:border-[#141416] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#141416]">
        {/* Concentric Credit & GPA Ring */}
        <section className="lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
                Credit &amp; GPA Ring
              </h2>
              <p className="font-mono text-[10px] text-zinc-500 dark:text-[#71717A] mt-0.5">
                {gpa.standingLabel} · {gpa.totalCredits} CR
              </p>
            </div>
            <select
              aria-label="GPA Scale"
              value={gpaScale}
              onChange={(e) => onChangeGpaScale(e.target.value as GpaScale)}
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-2 py-1 font-mono text-[10px] text-zinc-800 dark:text-[#FAFAFA]"
            >
              <option value="4.0">4.0 SCALE</option>
              <option value="5.0_ph">1.0–5.0 SCALE</option>
            </select>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="h-32 w-32" aria-label="Interactive concentric credit weight and GPA ring">
                {/* Inner Track */}
                <circle
                  cx="60"
                  cy="60"
                  r="36"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  className="text-zinc-200 dark:text-[#141416]"
                />
                {/* Inner GPA Standing Arc */}
                <circle
                  cx="60"
                  cy="60"
                  r="36"
                  fill="none"
                  stroke="#EF4444"
                  strokeWidth="3"
                  strokeDasharray={`${(normalizedGpaPercent / 100) * 2 * Math.PI * 36} ${2 * Math.PI * 36}`}
                  transform="rotate(-90 60 60)"
                  style={{ filter: 'drop-shadow(0 0 4px rgba(239,68,68,0.3))' }}
                />

                {/* Outer Segmented Credit Weight Ring */}
                {ringSegments.length === 0 ? (
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    className="text-zinc-200 dark:text-[#141416]"
                  />
                ) : (
                  ringSegments.map((seg, idx) => {
                    const gap = ringSegments.length > 1 ? 2.5 : 0;
                    const path = describeArc(
                      60,
                      60,
                      50,
                      seg.startAngleDeg + gap / 2,
                      Math.max(seg.startAngleDeg + gap, seg.endAngleDeg - gap / 2),
                    );
                    const isHovered = hoveredCourseId === seg.course.id;
                    return (
                      <path
                        key={seg.course.id}
                        d={path}
                        fill="none"
                        stroke={isHovered ? '#EF4444' : 'currentColor'}
                        strokeWidth={isHovered ? 8 : 6}
                        onMouseEnter={() => setHoveredCourseId(seg.course.id)}
                        onMouseLeave={() => setHoveredCourseId(null)}
                        className={`cursor-pointer transition-all ${
                          isHovered
                            ? ''
                            : idx % 2 === 0
                              ? 'text-zinc-900 dark:text-[#FAFAFA]'
                              : 'text-zinc-400 dark:text-[#52525B]'
                        }`}
                      />
                    );
                  })
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span
                  data-testid="student-gpa-value"
                  className="font-mono text-2xl font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]"
                >
                  {gpa.gpa.toFixed(2)}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                  {normalizedGpaPercent}%
                </span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              {activeSegment ? (
                <div className="space-y-1 border-l-2 border-[#EF4444] pl-2.5">
                  <p className="font-mono text-[11px] font-semibold text-[#EF4444]">
                    {activeSegment.course.code}
                  </p>
                  <p className="text-xs text-zinc-900 dark:text-[#FAFAFA] truncate">
                    {activeSegment.course.name}
                  </p>
                  <p className="font-mono text-[10px] tabular-nums text-zinc-500 dark:text-[#71717A]">
                    {activeSegment.course.credits} CR ({activeSegment.creditSharePct}%) · +{activeSegment.gpaContribution} PTS
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {ringSegments.slice(0, 4).map((seg) => (
                    <div
                      key={seg.course.id}
                      onMouseEnter={() => setHoveredCourseId(seg.course.id)}
                      onMouseLeave={() => setHoveredCourseId(null)}
                      className="flex items-center justify-between text-[11px] font-mono cursor-pointer hover:text-[#EF4444]"
                    >
                      <span className="truncate text-zinc-700 dark:text-[#A1A1AA]">{seg.course.code}</span>
                      <span className="tabular-nums text-zinc-500 dark:text-[#71717A]">
                        {seg.creditSharePct}% · {seg.course.letterGrade}
                      </span>
                    </div>
                  ))}
                  {ringSegments.length === 0 && (
                    <p className="font-mono text-[10px] text-zinc-500 dark:text-[#71717A]">
                      ADD COURSES TO PLOT RING
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-[#141416] flex items-center justify-between">
            <div className="font-mono text-[11px] text-zinc-700 dark:text-[#A1A1AA]">
              <span className="font-semibold tabular-nums text-zinc-950 dark:text-[#FAFAFA]">
                {studyStreak}D
              </span>{' '}
              <span className="text-zinc-500 dark:text-[#71717A] uppercase text-[10px]">Continuity</span>
            </div>
            <button
              type="button"
              onClick={onIncrementStudyStreak}
              className="px-2.5 py-1 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] hover:border-[#EF4444] whitespace-nowrap shrink-0"
            >
              +1 Day
            </button>
          </div>
        </section>

        <div className="lg:col-span-4 p-4 sm:p-5">
          <FocusPomodoroWidget />
        </div>

        <section className="lg:col-span-4 p-4 sm:p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
            Upcoming Exams
          </h2>
          {exams.length === 0 ? (
            <p className="font-mono text-[11px] text-zinc-500 dark:text-[#71717A]">
              NO UPCOMING EXAMS LOGGED
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-[#141416]">
              {exams.map((exam) => {
                const course = courses.find((c) => c.id === exam.courseId);
                return (
                  <li key={exam.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-900 dark:text-[#FAFAFA] truncate">
                        {exam.title}
                      </p>
                      <p className="text-[10.5px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A]">
                        {course ? `${course.code} · ` : ''}
                        {exam.dueDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleTask(exam.id)}
                      className={`px-2 py-1 rounded-[2px] font-mono text-[10px] uppercase tracking-[0.04em] border shrink-0 whitespace-nowrap ${
                        exam.status === 'done'
                          ? 'border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]'
                          : 'border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-zinc-700 dark:text-[#A1A1AA]'
                      }`}
                    >
                      {exam.status === 'done' ? 'Done' : 'Pending'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Semester Courses Table */}
      <section className="p-4 sm:p-5 border-b border-zinc-200 dark:border-[#141416] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
              Enrolled Courses
            </h2>
            <p className="text-[11px] font-mono text-zinc-500 dark:text-[#71717A] mt-0.5">
              Hover or adjust grades to simulate semester GPA ring impact
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCourseForm((v) => !v)}
            aria-expanded={showCourseForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444] whitespace-nowrap"
          >
            <Plus className="h-3 w-3 text-[#EF4444]" />
            <span>{showCourseForm ? 'Close' : 'Add Course'}</span>
          </button>
        </div>

        {showCourseForm && (
          <form
            onSubmit={handleCreateCourse}
            className="p-3 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] grid grid-cols-1 sm:grid-cols-6 gap-2.5"
          >
            <input
              type="text"
              autoFocus
              aria-label="Course code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code (CS 402)"
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
            />
            <input
              type="text"
              aria-label="Course title"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Course Name"
              className="sm:col-span-2 rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
            />
            <input
              type="number"
              step="0.5"
              aria-label="Course credits"
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
              placeholder="Credits"
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs font-mono tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
            />
            <input
              type="number"
              step="0.1"
              aria-label="Course grade points"
              value={gradePoints}
              onChange={(e) => setGradePoints(e.target.value)}
              placeholder="Grade (4.0)"
              className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-white dark:bg-[#000000] px-2.5 py-1.5 text-xs font-mono tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
            />
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-[#EF4444] bg-[#09090B] text-[#FAFAFA]"
            >
              <Plus className="h-3 w-3 text-[#EF4444]" />
              <span>Save</span>
            </button>
            {courseErr && (
              <p role="alert" className="sm:col-span-6 text-xs text-[#EF4444]">
                {courseErr}
              </p>
            )}
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-[#141416] font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
                <th className="py-2 pr-3 font-medium">Code</th>
                <th className="py-2 px-3 font-medium">Course Title</th>
                <th className="py-2 px-3 font-medium">Schedule</th>
                <th className="py-2 px-3 font-medium text-right">Credits</th>
                <th className="py-2 px-3 font-medium text-right">Grade</th>
                <th className="py-2 pl-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-[#141416]">
              {courses.map((c) => {
                const isEditing = editingCourseId === c.id;
                const isHighlighted = hoveredCourseId === c.id;
                return (
                  <tr
                    key={c.id}
                    onMouseEnter={() => setHoveredCourseId(c.id)}
                    onMouseLeave={() => setHoveredCourseId(null)}
                    className={`group transition-colors ${
                      isHighlighted
                        ? 'bg-zinc-50 dark:bg-[#09090B]'
                        : 'hover:bg-zinc-50/70 dark:hover:bg-[#050505]'
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-mono font-semibold text-zinc-900 dark:text-[#FAFAFA] whitespace-nowrap">
                      <span className={isHighlighted ? 'text-[#EF4444]' : ''}>{c.code}</span>
                    </td>
                    <td className="py-2.5 px-3">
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
                            className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                          />
                          <input
                            type="text"
                            aria-label={`Edit instructor for ${c.code}`}
                            value={editCourseInstructor}
                            onChange={(e) => setEditCourseInstructor(e.target.value)}
                            placeholder="Instructor"
                            className="w-full rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-[11px] text-zinc-700 dark:text-[#A1A1AA]"
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => beginEditCourse(c)}
                          title="Click to edit course"
                          className="text-left hover:text-[#EF4444] transition-colors"
                        >
                          <p className="font-medium text-zinc-900 dark:text-[#FAFAFA]">{c.name}</p>
                          <p className="text-[11px] text-zinc-500 dark:text-[#71717A]">{c.instructor}</p>
                        </button>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-500 dark:text-[#71717A] whitespace-nowrap">
                      {isEditing ? (
                        <input
                          type="text"
                          aria-label={`Edit schedule for ${c.code}`}
                          value={editCourseSchedule}
                          onChange={(e) => setEditCourseSchedule(e.target.value)}
                          className="w-36 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                        />
                      ) : (
                        c.schedule
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-700 dark:text-[#A1A1AA]">
                      {isEditing ? (
                        <input
                          type="number"
                          step="0.5"
                          aria-label={`Edit credits for ${c.code}`}
                          value={editCourseCredits}
                          onChange={(e) => setEditCourseCredits(e.target.value)}
                          className="w-16 rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-2 py-1 text-right text-xs font-mono tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
                        />
                      ) : (
                        c.credits
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <select
                        aria-label={`Grade for ${c.code}`}
                        value={c.gradePoints}
                        onChange={(e) => {
                          const pts = Number(e.target.value);
                          const match = GRADE_OPTIONS_4.find((g) => g.points === pts);
                          onUpdateCourseGrade(c.id, pts, match ? match.letter.split(' ')[0] : String(pts));
                        }}
                        className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-2 py-1 text-xs font-mono tabular-nums text-zinc-900 dark:text-[#FAFAFA]"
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
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => saveEditCourse(c.id)}
                            aria-label={`Save course ${c.code}`}
                            className="p-1 text-[#FAFAFA]"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCourseId(null)}
                            aria-label={`Cancel editing ${c.code}`}
                            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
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
                            className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCourse(c.id)}
                            aria-label={`Delete course ${c.code}`}
                            className="p-1 text-zinc-400 hover:text-[#EF4444]"
                          >
                            <Trash2 className="h-3 w-3" />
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
      </section>

      {/* Assignments & Exams Queue */}
      <section className="p-4 sm:p-5 space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-zinc-900 dark:text-[#FAFAFA]">
          Assignments &amp; Deliverables
        </h2>
        <form onSubmit={handleCreateStudentTask} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="Assignment or exam title"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Add an assignment, lab, or exam..."
            className="flex-1 min-w-[200px] rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA]"
          />
          <select
            aria-label="Select course"
            value={taskCourseId}
            onChange={(e) => setTaskCourseId(e.target.value)}
            className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-[#FAFAFA]"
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
            className="rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-[#FAFAFA]"
          />
          <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-700 dark:text-[#A1A1AA]">
            <input type="checkbox" checked={isExam} onChange={(e) => setIsExam(e.target.checked)} />
            <span>Exam</span>
          </label>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-[3px] font-mono text-[10px] uppercase tracking-[0.06em] border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#09090B] dark:text-[#FAFAFA] hover:border-[#EF4444]"
          >
            Add
          </button>
        </form>

        <ul className="divide-y divide-zinc-100 dark:divide-[#141416]">
          {assignments.map((task) => {
            const course = courses.find((c) => c.id === task.courseId);
            const done = task.status === 'done';
            const isEditingTask = editingTaskId === task.id;
            return (
              <li key={task.id} className="group py-2.5 flex items-center justify-between gap-3">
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
                      className="flex-1 min-w-[180px] rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1 text-xs text-zinc-900 dark:text-[#FAFAFA]"
                    />
                    <input
                      type="date"
                      aria-label={`Edit due date for ${task.title}`}
                      value={editTaskDue}
                      onChange={(e) => setEditTaskDue(e.target.value)}
                      className="rounded-[2px] border border-zinc-300 dark:border-[#27272A] bg-zinc-50 dark:bg-[#09090B] px-2 py-1 text-xs font-mono text-zinc-900 dark:text-[#FAFAFA]"
                    />
                    <button
                      type="button"
                      onClick={() => saveEditTask(task.id)}
                      aria-label={`Save assignment ${task.title}`}
                      className="p-1 text-[#FAFAFA]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTaskId(null)}
                      aria-label={`Cancel editing assignment ${task.title}`}
                      className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        aria-label={`Toggle student task ${task.title}`}
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border ${
                          done
                            ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444]'
                            : 'border-zinc-300 dark:border-[#27272A] bg-white dark:bg-[#09090B]'
                        }`}
                      >
                        {done && <Check className="h-2.5 w-2.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => beginEditTask(task)}
                        title="Click to edit assignment"
                        className="min-w-0 text-left"
                      >
                        <p
                          className={`text-[13px] truncate hover:text-[#EF4444] transition-colors ${
                            done ? 'line-through text-zinc-400 dark:text-[#52525B]' : 'text-zinc-900 dark:text-[#FAFAFA]'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-[10.5px] font-mono tabular-nums text-zinc-500 dark:text-[#71717A]">
                          {course ? `${course.code} · ` : ''}
                          DUE {task.dueDate}
                        </p>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => beginEditTask(task)}
                      aria-label={`Edit assignment ${task.title}`}
                      className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};
