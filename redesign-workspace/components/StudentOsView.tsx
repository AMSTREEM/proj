'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flame, GraduationCap, Plus, Trash2, X } from 'lucide-react';
import { GpaScale, StudentCourse, TaskItem } from '../types/os';
import {
  calculateGPA,
  computeCourseRingSegments,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { WorkspacePreferences } from '../utils/preferences';
import {
  EnergyFilament,
  FloatingHudDrawer,
  useNBodyPhysics,
  useReducedMotionFlag,
} from './SpatialPhysicsEngine';
import { NBodyNodeInput } from '../utils/spatialPhysics';
import { dispatchCanvasRipple } from './AmbientConstellationCanvas';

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
  { letter: 'A', points: 4.0 },
  { letter: 'A-', points: 3.7 },
  { letter: 'B+', points: 3.3 },
  { letter: 'B', points: 3.0 },
  { letter: 'B-', points: 2.7 },
  { letter: 'C+', points: 2.3 },
  { letter: 'C', points: 2.0 },
];

const GRADE_OPTIONS_PH: { letter: string; points: number }[] = [
  { letter: '1.00', points: 1.0 },
  { letter: '1.25', points: 1.25 },
  { letter: '1.50', points: 1.5 },
  { letter: '1.75', points: 1.75 },
  { letter: '2.00', points: 2.0 },
  { letter: '2.50', points: 2.5 },
  { letter: '3.00', points: 3.0 },
];

const COURSE_COLORS = ['#C89B6E', '#6B9E7E', '#6E85A3', '#B48EAD', '#D08770'];
const STAGE_SIZE = 580;
const CENTER = STAGE_SIZE / 2;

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
  return [
    'M',
    start.x.toFixed(2),
    start.y.toFixed(2),
    'A',
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x.toFixed(2),
    end.y.toFixed(2),
  ].join(' ');
}

function resolveLetterGrade(points: number, scale: GpaScale): string {
  if (scale === '5.0_ph') return points.toFixed(2);
  if (points >= 3.9) return 'A';
  if (points >= 3.6) return 'A-';
  if (points >= 3.2) return 'B+';
  if (points >= 2.9) return 'B';
  if (points >= 2.6) return 'B-';
  if (points >= 2.2) return 'C+';
  return 'C';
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
  const reducedMotion = useReducedMotionFlag();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const todayIso = toLocalIsoDate();

  const gpa = useMemo(() => calculateGPA(courses, gpaScale), [courses, gpaScale]);
  const ringSegments = useMemo(
    () => computeCourseRingSegments(courses, gpaScale),
    [courses, gpaScale],
  );

  const studentTasks = useMemo(() => tasks.filter((t) => t.domain === 'student'), [tasks]);
  const openStudentTasks = useMemo(
    () => studentTasks.filter((t) => t.status !== 'done'),
    [studentTasks],
  );
  const unassignedTasks = useMemo(
    () => studentTasks.filter((t) => !t.courseId || !courses.some((c) => c.id === t.courseId)),
    [studentTasks, courses],
  );
  const upcomingExams = useMemo(
    () =>
      openStudentTasks
        .filter((t) => t.isExam)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [openStudentTasks],
  );

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [showUnassignedDrawer, setShowUnassignedDrawer] = useState(false);
  const [hoveredCourseId, setHoveredCourseId] = useState<string | null>(null);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [streakBurst, setStreakBurst] = useState(false);

  // New course state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [instructor, setInstructor] = useState('');
  const [schedule] = useState('Mon / Wed · 11:00 AM');
  const [credits, setCredits] = useState('3');
  const [gradePoints, setGradePoints] = useState(() => (gpaScale === '5.0_ph' ? '1.25' : '4.0'));
  const [courseErr, setCourseErr] = useState('');

  // Quick task draft inside drawer
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState(todayIso);
  const [isExam, setIsExam] = useState(false);

  // Edit task inline
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskDue, setEditTaskDue] = useState(todayIso);

  useEffect(() => {
    if (!showCourseForm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCourseForm(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCourseForm]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId],
  );

  const selectedCourseTasks = useMemo(() => {
    if (!selectedCourse) return [];
    return studentTasks
      .filter((t) => t.courseId === selectedCourse.id)
      .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.dueDate.localeCompare(b.dueDate));
  }, [studentTasks, selectedCourse]);

  const courseNodes = useMemo(() => {
    return courses.map((course, idx) => {
      const count = Math.max(1, courses.length);
      const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      const openCount = openStudentTasks.filter((t) => t.courseId === course.id).length;
      const hasExam = upcomingExams.some((t) => t.courseId === course.id);
      const radius = idx % 2 === 0 ? 196 : 228;
      const color = COURSE_COLORS[idx % COURSE_COLORS.length];
      return {
        course,
        color,
        openCount,
        hasExam,
        x: CENTER + Math.cos(angle) * radius,
        y: CENTER + Math.sin(angle) * radius,
      };
    });
  }, [courses, openStudentTasks, upcomingExams]);

  const physicsTargets = useMemo<NBodyNodeInput[]>(
    () =>
      courseNodes.map((n, idx) => ({
        id: n.course.id,
        homeX: n.x,
        homeY: n.y,
        radius: 42,
        mass: 1.1,
        charge: 1,
        phase: (idx * 1.45) % (Math.PI * 2),
        driftAmp: 8,
      })),
    [courseNodes],
  );

  const coursePhysics = useNBodyPhysics(physicsTargets, {
    width: STAGE_SIZE,
    height: STAGE_SIZE,
    springK: 0.03,
    damping: 0.88,
    repelStrength: 0.65,
    magnetStrength: 0.34,
    magnetRadius: 165,
  });

  const normalizedGpaPercent = useMemo(() => {
    if (courses.length === 0) return 0;
    if (gpaScale === '4.0') {
      return Math.max(0, Math.min(100, Math.round((gpa.gpa / 4.0) * 100)));
    }
    return Math.max(0, Math.min(100, Math.round(((5.0 - gpa.gpa) / 4.0) * 100)));
  }, [courses.length, gpa.gpa, gpaScale]);

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      setCourseErr('Enter both course code and course name.');
      return;
    }
    setCourseErr('');
    const pts = Number(gradePoints) || (gpaScale === '5.0_ph' ? 1.5 : 4.0);
    onAddCourse({
      id: makeSafeId('course'),
      code: code.trim().toUpperCase(),
      name: name.trim(),
      instructor: instructor.trim() || 'Faculty',
      schedule: schedule.trim() || 'TBD',
      credits: Math.max(0.5, Number(credits) || 3),
      gradePoints: pts,
      letterGrade: resolveLetterGrade(pts, gpaScale),
      semester: `Spring ${new Date().getFullYear()}`,
    });
    setCode('');
    setName('');
    setInstructor('');
    setShowCourseForm(false);
    const rect = stageRef.current?.getBoundingClientRect();
    if (rect) {
      dispatchCanvasRipple({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        tone: 'amber',
      });
    }
  };

  const handleAddCourseTask = (e: React.FormEvent, courseId?: string) => {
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
      courseId: courseId || undefined,
      isExam,
    });
    setTaskTitle('');
    setIsExam(false);
  };

  const handlePulseStreak = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    dispatchCanvasRipple({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      tone: 'sage',
    });
    setStreakBurst(true);
    window.setTimeout(() => setStreakBurst(false), 650);
    onIncrementStudyStreak();
  };

  const gradeOptions = gpaScale === '5.0_ph' ? GRADE_OPTIONS_PH : GRADE_OPTIONS_4;
  const activeSegment = ringSegments.find((s) => s.course.id === hoveredCourseId) ?? null;

  return (
    <div className="oryn-view-enter relative min-h-[calc(100vh-48px)] w-full flex flex-col justify-between pb-24">
      {/* Top Spatial HUD */}
      <header className="flex flex-wrap items-start justify-between gap-4 px-2 pt-2 pr-36 sm:pr-44">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--accent-primary)]">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>Academic Constellation</span>
          </div>
          <h1 className="mt-1 text-[26px] font-light tracking-[-0.02em] text-[var(--text-primary)]">
            Academics
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
            {courses.length} active courses · {openStudentTasks.length} open tasks ·{' '}
            {upcomingExams.length} upcoming exams
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Scale Switcher */}
          <div className="oryn-dock-glass inline-flex items-center rounded-full p-1 text-[11px]">
            {(['4.0', '5.0_ph'] as GpaScale[]).map((scale) => (
              <button
                key={scale}
                type="button"
                onClick={() => onChangeGpaScale(scale)}
                className={`rounded-full px-3 py-1 transition-colors cursor-pointer ${
                  gpaScale === scale
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {scale === '4.0' ? '4.0 Scale' : '1.0–5.0 Scale'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePulseStreak}
            className={`oryn-dock-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-[var(--accent-primary)] hover:text-[var(--text-primary)] cursor-pointer transition-transform ${
              streakBurst ? 'scale-105' : ''
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span className="font-mono tabular-nums">{studyStreak}d streak</span>
          </button>

          {unassignedTasks.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedCourseId(null);
                setShowUnassignedDrawer(true);
              }}
              className="oryn-dock-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <span>General tasks</span>
              <span className="font-mono text-[var(--text-primary)] tabular-nums">{unassignedTasks.length}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowCourseForm((v) => !v)}
            className="oryn-dock-glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            {showCourseForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{showCourseForm ? 'Close' : 'Add Course'}</span>
          </button>
        </div>
      </header>

      {/* Quick Spawn Course Orb Form */}
      {showCourseForm && (
        <form
          onSubmit={handleCreateCourse}
          className="oryn-dock-glass oryn-view-enter mx-auto mt-4 w-full max-w-[740px] rounded-[14px] p-5 grid grid-cols-1 sm:grid-cols-6 gap-2.5"
        >
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code (CS 402)"
            autoFocus
            className="ui-input rounded-[8px] px-3 py-2 text-[12.5px]"
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Course title"
            className="ui-input sm:col-span-2 rounded-[8px] px-3 py-2 text-[12.5px]"
          />
          <input
            type="number"
            step="0.5"
            min="0.5"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            placeholder="Credits"
            className="ui-input rounded-[8px] px-3 py-2 font-mono text-[12.5px] tabular-nums"
          />
          <input
            type="number"
            step="0.05"
            value={gradePoints}
            onChange={(e) => setGradePoints(e.target.value)}
            placeholder={gpaScale === '5.0_ph' ? 'Grade (1.25)' : 'Grade (4.0)'}
            className="ui-input rounded-[8px] px-3 py-2 font-mono text-[12.5px] tabular-nums"
          />
          <button
            type="submit"
            className="rounded-[8px] bg-[var(--accent-primary)] px-3 py-2 text-[12px] font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
          >
            Add Course
          </button>
          {courseErr && (
            <p className="sm:col-span-6 text-[11.5px] text-[var(--semantic-danger)]">{courseErr}</p>
          )}
        </form>
      )}

      {/* Main Orbital GPA & Course Constellation Stage */}
      <div className="relative flex-1 flex flex-col items-center justify-center my-4">
        <div
          ref={stageRef}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width > 0) {
              coursePhysics.setCursor(
                ((e.clientX - rect.left) / rect.width) * STAGE_SIZE,
                ((e.clientY - rect.top) / rect.height) * STAGE_SIZE,
                true,
              );
            }
          }}
          onPointerLeave={() => coursePhysics.clearCursor()}
          className="relative w-full max-w-[580px] aspect-square flex items-center justify-center"
        >
          {/* Scaled SVG & Orbital Layer */}
          <svg
            viewBox={`0 0 ${STAGE_SIZE} ${STAGE_SIZE}`}
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <defs>
              <radialGradient id="gpa-core-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(200, 155, 110, 0.16)" />
                <stop offset="70%" stopColor="rgba(110, 133, 163, 0.05)" />
                <stop offset="100%" stopColor="rgba(110, 133, 163, 0)" stopOpacity={0} />
              </radialGradient>
            </defs>

            <circle cx={CENTER} cy={CENTER} r={140} fill="url(#gpa-core-glow)" />

            {/* Subtle Orbital Rings */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={196}
              fill="none"
              stroke="var(--border-subtle)"
            />
            <circle
              cx={CENTER}
              cy={CENTER}
              r={228}
              fill="none"
              stroke="var(--border-subtle)"
            />

            {/* Segmented Credit & Standing Ring around GPA Sun */}
            {ringSegments.length === 0 ? (
              <circle
                cx={CENTER}
                cy={CENTER}
                r={104}
                fill="none"
                stroke="var(--border-default)"
                strokeWidth={5}
              />
            ) : (
              ringSegments.map((seg, idx) => {
                const gap = ringSegments.length > 1 ? 3 : 0;
                const start = seg.startAngleDeg + gap / 2;
                const end = Math.max(start + 2, seg.endAngleDeg - gap / 2);
                const isActive =
                  hoveredCourseId === seg.course.id || selectedCourseId === seg.course.id;
                const strokeColor = COURSE_COLORS[idx % COURSE_COLORS.length];
                return (
                  <path
                    key={seg.course.id}
                    d={describeArc(CENTER, CENTER, 104, start, end)}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isActive ? 7 : 4.5}
                    strokeLinecap="round"
                    strokeOpacity={hoveredCourseId && !isActive ? 0.32 : 0.92}
                    className="transition-all duration-300 cursor-pointer"
                    onMouseEnter={() => setHoveredCourseId(seg.course.id)}
                    onMouseLeave={() => setHoveredCourseId(null)}
                    onClick={() => {
                      setShowUnassignedDrawer(false);
                      setSelectedCourseId(seg.course.id);
                    }}
                  />
                );
              })
            )}

            {/* Filaments & Motion Trails from GPA Core to each Course Orb */}
            {courseNodes.map((node) => {
              const pState = coursePhysics.stateMap.get(node.course.id);
              const x = pState?.x ?? node.x;
              const y = pState?.y ?? node.y;
              const trailPts =
                pState && pState.trail.length > 1
                  ? pState.trail.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
                  : '';
              return (
                <React.Fragment key={`fil-${node.course.id}`}>
                  {trailPts && (
                    <polyline
                      points={trailPts}
                      fill="none"
                      stroke={node.color}
                      strokeOpacity={0.25}
                      strokeWidth={1.6}
                      strokeLinecap="round"
                    />
                  )}
                  <EnergyFilament
                    x1={CENTER}
                    y1={CENTER}
                    x2={x}
                    y2={y}
                    color={node.color}
                    opacity={
                      hoveredCourseId === node.course.id || selectedCourseId === node.course.id
                        ? 0.72
                        : 0.26
                    }
                    strokeWidth={selectedCourseId === node.course.id ? 1.75 : 1.15}
                    curveOffset={12}
                    animated={!reducedMotion}
                  />
                </React.Fragment>
              );
            })}
          </svg>

          {/* Central GPA Sun */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center pointer-events-none px-4">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
              {activeSegment ? activeSegment.course.code : 'Cumulative GPA'}
            </span>
            <span className="mt-1 font-mono text-[38px] font-light tracking-[-0.03em] text-[var(--text-primary)] tabular-nums">
              {activeSegment
                ? activeSegment.course.gradePoints.toFixed(2)
                : courses.length > 0
                  ? gpa.gpa.toFixed(2)
                  : '—'}
            </span>
            <span className="mt-0.5 text-[11.5px] text-[var(--accent-primary)] max-w-[140px] truncate">
              {activeSegment
                ? `${activeSegment.course.credits} cr · ${activeSegment.creditSharePct}% load`
                : gpa.standingLabel}
            </span>
            {courses.length > 0 && !activeSegment && (
              <span className="mt-1 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                {gpa.totalCredits} credits · {normalizedGpaPercent}% index
              </span>
            )}
          </div>

          {/* Orbiting Course Orbs */}
          {courseNodes.map((node) => {
            const pState = coursePhysics.stateMap.get(node.course.id);
            const x = pState?.x ?? node.x;
            const y = pState?.y ?? node.y;
            const isSelected = selectedCourseId === node.course.id;
            const leftPct = (x / STAGE_SIZE) * 100;
            const topPct = (y / STAGE_SIZE) * 100;
            return (
              <button
                key={node.course.id}
                type="button"
                onMouseEnter={() => setHoveredCourseId(node.course.id)}
                onMouseLeave={() => setHoveredCourseId(null)}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  dispatchCanvasRipple({
                    x: rect.left + rect.width / 2,
                    y: rect.top + rect.height / 2,
                    tone: 'amber',
                  });
                  setShowUnassignedDrawer(false);
                  setSelectedCourseId(node.course.id);
                }}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  transform: 'translate(-50%, -50%)',
                  borderColor: isSelected ? 'var(--text-primary)' : `${node.color}B3`,
                  boxShadow: isSelected
                    ? `0 0 28px ${node.color}66`
                    : `0 0 16px ${node.color}28`,
                }}
                className="group absolute z-20 flex flex-col items-center justify-center rounded-full border bg-[var(--bg-floating)]/95 px-3 py-2.5 min-w-[82px] min-h-[82px] transition-[transform,border-color,box-shadow] duration-200 hover:scale-110 cursor-pointer"
              >
                <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-[var(--text-primary)]">
                  {node.course.code}
                </span>
                <span
                  style={{ color: node.color }}
                  className="mt-0.5 font-mono text-[12px] font-semibold tabular-nums"
                >
                  {node.course.letterGrade || node.course.gradePoints.toFixed(2)}
                </span>
                <span className="mt-0.5 font-mono text-[9.5px] text-[var(--text-muted)] tabular-nums">
                  {node.course.credits} cr
                </span>
                {node.openCount > 0 && (
                  <span
                    className={`mt-1 rounded-full px-1.5 py-0.2 font-mono text-[9px] tabular-nums ${
                      node.hasExam
                        ? 'bg-[var(--semantic-danger)]/20 text-[var(--semantic-danger)]'
                        : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {node.openCount} {node.hasExam ? 'exam+' : 'due'}
                  </span>
                )}
              </button>
            );
          })}

          {courses.length === 0 && (
            <div className="absolute bottom-8 z-20 text-center">
              <p className="text-[13px] text-[var(--text-muted)]">
                No courses in orbit yet. Add a course above to start your GPA constellation.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Floating Upcoming Exams & Quick Task Stream */}
      {upcomingExams.length > 0 && (
        <div className="oryn-dock-glass mx-auto flex flex-wrap items-center justify-center gap-2 rounded-full px-4 py-2 text-[11.5px]">
          <span className="font-mono uppercase tracking-[0.12em] text-[var(--semantic-danger)]">
            Upcoming Exams
          </span>
          {upcomingExams.slice(0, 4).map((exam) => {
            const c = courses.find((item) => item.id === exam.courseId);
            return (
              <button
                key={exam.id}
                type="button"
                onClick={() => {
                  if (c) {
                    setShowUnassignedDrawer(false);
                    setSelectedCourseId(c.id);
                  } else {
                    setSelectedCourseId(null);
                    setShowUnassignedDrawer(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-hover)] px-2.5 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-active)] cursor-pointer"
              >
                {c && <span className="font-mono text-[var(--accent-primary)]">{c.code}</span>}
                <span className="truncate max-w-[140px]">{exam.title}</span>
                <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">{exam.dueDate}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Course Inspector FloatingHudDrawer */}
      <FloatingHudDrawer
        open={Boolean(selectedCourse)}
        eyebrow={selectedCourse ? `${selectedCourse.code} · ${selectedCourse.semester}` : undefined}
        title={selectedCourse?.name ?? ''}
        onClose={() => setSelectedCourseId(null)}
        ariaLabel="Course Inspector"
      >
        {selectedCourse && (
          <div className="space-y-4">
            {/* Grade Selector */}
            <div>
              <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] mb-2">
                Standing &amp; Grade ({gpaScale === '5.0_ph' ? '1.0–5.0' : '4.0'})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {gradeOptions.map((opt) => {
                  const active = Math.abs(selectedCourse.gradePoints - opt.points) < 0.05;
                  return (
                    <button
                      key={opt.letter}
                      type="button"
                      onClick={() =>
                        onUpdateCourseGrade(selectedCourse.id, opt.points, opt.letter)
                      }
                      className={`rounded-[6px] px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer tabular-nums ${
                        active
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] font-semibold'
                          : 'bg-[var(--bg-hover)] text-[var(--text-primary)] hover:bg-[var(--bg-active)]'
                      }`}
                    >
                      {opt.letter}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Course Metadata */}
            <div className="grid grid-cols-2 gap-2 text-[12px]">
              <label className="text-[var(--text-muted)]">
                Course Code
                <input
                  type="text"
                  value={selectedCourse.code}
                  onChange={(e) =>
                    onUpdateCourse(selectedCourse.id, { code: e.target.value })
                  }
                  className="ui-input mt-1 w-full rounded-[6px] px-2.5 py-1.5 font-mono text-[var(--text-primary)]"
                />
              </label>
              <label className="text-[var(--text-muted)]">
                Credits
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={selectedCourse.credits}
                  onChange={(e) =>
                    onUpdateCourse(selectedCourse.id, {
                      credits: Math.max(0.5, Number(e.target.value) || 3),
                    })
                  }
                  className="ui-input mt-1 w-full rounded-[6px] px-2.5 py-1.5 font-mono text-[var(--text-primary)] tabular-nums"
                />
              </label>
              <label className="col-span-2 text-[var(--text-muted)]">
                Course Name
                <input
                  type="text"
                  value={selectedCourse.name}
                  onChange={(e) =>
                    onUpdateCourse(selectedCourse.id, { name: e.target.value })
                  }
                  className="ui-input mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-[var(--text-primary)]"
                />
              </label>
              <label className="text-[var(--text-muted)]">
                Instructor
                <input
                  type="text"
                  value={selectedCourse.instructor}
                  onChange={(e) =>
                    onUpdateCourse(selectedCourse.id, { instructor: e.target.value })
                  }
                  className="ui-input mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-[var(--text-primary)]"
                />
              </label>
              <label className="text-[var(--text-muted)]">
                Schedule
                <input
                  type="text"
                  value={selectedCourse.schedule}
                  onChange={(e) =>
                    onUpdateCourse(selectedCourse.id, { schedule: e.target.value })
                  }
                  className="ui-input mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-[var(--text-primary)]"
                />
              </label>
            </div>

            {/* Course Tasks & Exams */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
              <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Deliverables &amp; Exams ({selectedCourseTasks.length})
              </span>

              <form
                onSubmit={(e) => handleAddCourseTask(e, selectedCourse.id)}
                className="space-y-2"
              >
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Add assignment or exam..."
                  className="ui-input w-full rounded-[8px] px-3 py-1.5 text-[12px]"
                />
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="ui-input rounded-[6px] px-2 py-1 font-mono text-[11px] tabular-nums"
                  />
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isExam}
                      onChange={(e) => setIsExam(e.target.checked)}
                      className="accent-[var(--semantic-danger)]"
                    />
                    Exam
                  </label>
                  <button
                    type="submit"
                    className="rounded-[6px] bg-[var(--bg-hover)] border border-[var(--border-default)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-active)] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </form>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {selectedCourseTasks.map((task) => {
                  const done = task.status === 'done';
                  const isEditing = editingTaskId === task.id;
                  return (
                    <div
                      key={task.id}
                      className="rounded-[8px] bg-[var(--bg-sunken)] border border-[var(--border-subtle)] px-2.5 py-2 text-[12px]"
                    >
                      {isEditing ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={editTaskTitle}
                            onChange={(e) => setEditTaskTitle(e.target.value)}
                            className="ui-input w-full rounded-[6px] px-2 py-1 text-[12px]"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="date"
                              value={editTaskDue}
                              onChange={(e) => setEditTaskDue(e.target.value)}
                              className="ui-input rounded-[6px] px-2 py-0.5 font-mono text-[11px] tabular-nums"
                            />
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (editTaskTitle.trim()) {
                                    onUpdateTask(task.id, {
                                      title: editTaskTitle.trim(),
                                      dueDate: editTaskDue || todayIso,
                                    });
                                  }
                                  setEditingTaskId(null);
                                }}
                                className="rounded px-2 py-0.5 text-[11px] bg-[var(--semantic-success)] text-[var(--accent-contrast)] font-medium cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTaskId(null)}
                                className="rounded px-2 py-0.5 text-[11px] text-[var(--text-muted)] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onToggleTask(task.id)}
                            className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <span
                              className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                                done
                                  ? 'border-[var(--semantic-success)] bg-[var(--semantic-success)]/20 text-[var(--semantic-success)]'
                                  : 'border-[var(--border-strong)]'
                              }`}
                            >
                              {done && <Check className="h-2.5 w-2.5" />}
                            </span>
                            <span
                              className={`truncate ${
                                done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {task.title}
                            </span>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {task.isExam && (
                              <span className="rounded px-1.5 py-0.5 font-mono text-[9px] bg-[var(--semantic-danger)]/15 text-[var(--semantic-danger)]">
                                EXAM
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTaskId(task.id);
                                setEditTaskTitle(task.title);
                                setEditTaskDue(task.dueDate);
                              }}
                              className="font-mono text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer tabular-nums"
                            >
                              {task.dueDate.slice(5)}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                {selectedCourseTasks.length === 0 && (
                  <p className="text-[11.5px] text-[var(--text-muted)]">
                    No assignments or exams linked to this course yet.
                  </p>
                )}
              </div>
            </div>

            {/* Delete Course */}
            <div className="pt-2 border-t border-[var(--border-subtle)] flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onDeleteCourse(selectedCourse.id);
                  setSelectedCourseId(null);
                }}
                className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--semantic-danger)] hover:opacity-80 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove course
              </button>
            </div>
          </div>
        )}
      </FloatingHudDrawer>

      {/* General Unassigned Academic Tasks Drawer */}
      <FloatingHudDrawer
        open={showUnassignedDrawer && !selectedCourse}
        eyebrow="General Studies"
        title="Unassigned Academic Tasks"
        onClose={() => setShowUnassignedDrawer(false)}
        ariaLabel="General Academic Tasks"
      >
        <div className="space-y-3">
          <form onSubmit={(e) => handleAddCourseTask(e)} className="space-y-2">
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="New study task..."
              className="ui-input w-full rounded-[8px] px-3 py-1.5 text-[12px]"
            />
            <div className="flex items-center justify-between gap-2">
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="ui-input rounded-[6px] px-2 py-1 font-mono text-[11px] tabular-nums"
              />
              <button
                type="submit"
                className="rounded-[6px] bg-[var(--accent-primary)] px-3 py-1 text-[11px] font-medium text-[var(--accent-contrast)] cursor-pointer"
              >
                Add
              </button>
            </div>
          </form>
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {unassignedTasks.map((task) => {
              const done = task.status === 'done';
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  className="w-full flex items-center justify-between gap-2 rounded-[8px] bg-[var(--bg-sunken)] border border-[var(--border-subtle)] px-2.5 py-2 text-[12px] text-left cursor-pointer hover:bg-[var(--bg-hover)]"
                >
                  <span className={done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}>
                    {task.title}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">{task.dueDate}</span>
                </button>
              );
            })}
          </div>
        </div>
      </FloatingHudDrawer>
    </div>
  );
};
