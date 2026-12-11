import React, { useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Activity, ArrowUp, Bot, Mic, MicOff, Trash2, X } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { auth } from '../firebase';
import {
  CurrencyCode,
  OptionalModuleId,
  TaskItem,
  WorkspaceData,
  WorkspaceView,
} from '../types/os';
import { LIFE_AREAS } from '../data/seedData';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  AssistantActionInput,
  AssistantExecutionResult,
  findMatchingCourse,
  inferTaskDomainAndArea,
  normalizeAssistantActionsPayload,
} from '../utils/assistantActions';
import {
  PREFERENCES_UPDATED_EVENT,
  readPreferences,
  updatePreferences,
} from '../utils/preferences';
import { SwipeToDismissSheet } from './MotionPrimitives';
import { Skeleton } from './DesignSystem';

type AssistantMessage = { role: 'user' | 'assistant'; content: string };
type SpeechResult = { transcript: string };
type SpeechEvent = { results: ArrayLike<ArrayLike<SpeechResult>> };
type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

interface AssistantPanelProps {
  open: boolean;
  onClose: () => void;
  workspaceData: WorkspaceData;
  activeView: WorkspaceView;
  enabledModules: OptionalModuleId[];
  currencyCode: CurrencyCode;
  isSignedIn: boolean;
  userId: string | null;
  onSignIn: () => void;
  onAddTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onExecuteActions: (actions: AssistantActionInput[]) => AssistantExecutionResult;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onDeleteTask: (taskId: string) => void;
  initialPrompt?: string | null;
  initialPromptNonce?: number;
}


type AssistantChartSpec = {
  type: 'line' | 'bar' | 'area';
  title: string;
  subtitle?: string;
  xKey: string;
  series: { key: string; label: string; tone?: 'accent' | 'student' | 'agency' | 'success' }[];
  data: Record<string, string | number>[];
};
const CHART_TONES = {
  accent: 'var(--text-primary)',
  student: 'var(--domain-student)',
  agency: 'var(--domain-agency)',
  success: 'var(--semantic-success)',
} as const;

function parseAssistantChart(content: string): { text: string; chart: AssistantChartSpec | null } {
  const fence = String.fromCharCode(96).repeat(3);
  const opening = fence + 'oryn-chart';
  const start = content.indexOf(opening);
  const end = start >= 0 ? content.indexOf(fence, start + opening.length) : -1;
  if (start < 0 || end < 0) return { text: content, chart: null };
  const jsonText = content.slice(start + opening.length, end).trim();
  try {
    const value = JSON.parse(jsonText) as Partial<AssistantChartSpec>;
    const type = value.type;
    const xKey = value.xKey;
    if ((type !== 'line' && type !== 'bar' && type !== 'area') ||
        typeof value.title !== 'string' ||
        typeof xKey !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(xKey) ||
        !Array.isArray(value.series) || !Array.isArray(value.data)) {
      return { text: content, chart: null };
    }
    const series = value.series.slice(0, 3).filter((item) =>
      item && typeof item.key === 'string' &&
      /^[a-zA-Z0-9_-]{1,40}$/.test(item.key) &&
      typeof item.label === 'string',
    );
    const data = value.data.slice(0, 20).filter((item) =>
      item && typeof item === 'object' && typeof item[xKey] !== 'undefined',
    );
    if (series.length === 0 || data.length === 0 ||
        data.some((row) => series.some((item) =>
          typeof row[item.key] !== 'number' || !Number.isFinite(row[item.key] as number),
        ))) {
      return { text: content, chart: null };
    }
    return {
      text: (content.slice(0, start) + content.slice(end + fence.length)).trim(),
      chart: {
        type,
        title: value.title.slice(0, 100),
        subtitle: typeof value.subtitle === 'string' ? value.subtitle.slice(0, 180) : undefined,
        xKey,
        series: series.map((item) => ({
          key: item.key,
          label: item.label.slice(0, 50),
          tone: item.tone && item.tone in CHART_TONES ? item.tone : 'accent',
        })),
        data,
      },
    };
  } catch {
    return { text: content, chart: null };
  }
}

const AssistantChart: React.FC<{ spec: AssistantChartSpec }> = ({ spec }) => (
  <div className="mt-3 border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3">
    <div className="mb-2 flex items-start gap-2"><Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-primary)]" /><div><h4 className="text-xs font-semibold text-[var(--text-primary)]">{spec.title}</h4>{spec.subtitle && <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{spec.subtitle}</p>}</div></div>
    <div className="h-[190px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        {spec.type === 'bar' ? (
          <BarChart data={spec.data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <XAxis dataKey={spec.xKey} tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <ChartTooltip contentStyle={{ background: 'var(--bg-floating)', border: '1px solid var(--border-default)', borderRadius: 6, fontSize: 11 }} />
            {spec.series.map((item) => <Bar key={item.key} dataKey={item.key} name={item.label} fill={CHART_TONES[item.tone ?? 'accent']} radius={[2, 2, 0, 0]} isAnimationActive={false} />)}
          </BarChart>
        ) : spec.type === 'area' ? (
          <AreaChart data={spec.data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <XAxis dataKey={spec.xKey} tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <ChartTooltip contentStyle={{ background: 'var(--bg-floating)', border: '1px solid var(--border-default)', borderRadius: 6, fontSize: 11 }} />
            {spec.series.map((item) => <Area key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={CHART_TONES[item.tone ?? 'accent']} fill={CHART_TONES[item.tone ?? 'accent']} fillOpacity={0.12} strokeWidth={1.5} isAnimationActive={false} />)}
          </AreaChart>
        ) : (
          <LineChart data={spec.data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <XAxis dataKey={spec.xKey} tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <ChartTooltip contentStyle={{ background: 'var(--bg-floating)', border: '1px solid var(--border-default)', borderRadius: 6, fontSize: 11 }} />
            {spec.series.map((item) => <Line key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={CHART_TONES[item.tone ?? 'accent']} strokeWidth={1.5} dot={{ r: 2 }} activeDot={{ r: 4 }} isAnimationActive={false} />)}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
    <div className="mt-2 flex flex-wrap gap-3">{spec.series.map((item) => <span key={item.key} className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]"><i className="h-2 w-2" style={{ backgroundColor: CHART_TONES[item.tone ?? 'accent'] }} />{item.label}</span>)}</div>
  </div>
);

const ANALYTICAL_PROMPTS = [
  'Audit my last 30 days. Separate recorded facts from unknowns.',
  'Which tasks have I repeatedly postponed, and what patterns are visible?',
  'Compare my activity across personal, academic and agency work.',
  'What has improved, declined or remained unchanged in my records?',
];

function renderAssistantContent(content: string) {
  const parsed = parseAssistantChart(content);
  return (
    <>
      {parsed.text && <div className="whitespace-pre-wrap break-words">{parsed.text}</div>}
      {parsed.chart && <AssistantChart spec={parsed.chart} />}
    </>
  );
}

export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  open,
  onClose,
  workspaceData,
  activeView,
  enabledModules,
  currencyCode,
  isSignedIn,
  userId,
  onSignIn,
  onAddTask,
  onToggleTask,
  onExecuteActions,
  onUpdateTask,
  onDeleteTask,
  initialPrompt = null,
  initialPromptNonce = 0,
}) => {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [historyUserId, setHistoryUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [provider, setProvider] = useState('');
  const [listening, setListening] = useState(false);
  const [contextShared, setContextShared] = useState<boolean>(
    () => readPreferences(userId).shareWorkspaceContext,
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const handledPromptNonceRef = useRef<number>(0);

  React.useEffect(() => {
    setContextShared(readPreferences(userId).shareWorkspaceContext);
  }, [userId, open]);

  React.useEffect(() => {
    const syncPref = () => setContextShared(readPreferences(userId).shareWorkspaceContext);
    window.addEventListener(PREFERENCES_UPDATED_EVENT, syncPref);
    window.addEventListener('storage', syncPref);
    return () => {
      window.removeEventListener(PREFERENCES_UPDATED_EVENT, syncPref);
      window.removeEventListener('storage', syncPref);
    };
  }, [userId]);

  React.useEffect(() => {
    if (!open && recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
      setListening(false);
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  React.useEffect(() => {
    const key = userId ? `oryn_assistant_history:${userId}` : 'oryn_assistant_history:local';
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      setMessages(
        Array.isArray(parsed)
          ? parsed
              .filter(
                (item) =>
                  item &&
                  (item.role === 'user' || item.role === 'assistant') &&
                  typeof item.content === 'string',
              )
              .slice(-50)
          : [],
      );
    } catch {
      setMessages([]);
    }
    setHistoryUserId(userId);
    setProvider('');
    setError('');
  }, [userId]);

  React.useEffect(() => {
    if (historyUserId !== userId) return;
    const key = userId ? `oryn_assistant_history:${userId}` : 'oryn_assistant_history:local';
    try {
      localStorage.setItem(key, JSON.stringify(messages.slice(-50)));
    } catch {
      /* storage may be unavailable */
    }
  }, [messages, userId, historyUserId]);

  const visibleMessages = historyUserId === userId ? messages : [];

  const clearHistory = () => {
    setMessages([]);
    setError('');
    const key = userId ? `oryn_assistant_history:${userId}` : 'oryn_assistant_history:local';
    try {
      localStorage.removeItem(key);
    } catch {
      /* storage may be unavailable */
    }
  };

  const sendMessage = async (overrideContent?: string) => {
    const content = (overrideContent ?? draft).trim();
    if (!content || loading || historyUserId !== userId) return;

    const localDate = (offset: number) => {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    };
    const addMatch = content.match(/^(?:\/)?(?:add task|create task|remind me to)\s*[:\-]?\s*(.+)$/i);
    const studyMatch = content.match(/^(?:\/)?study session\s*[:\-]?\s*(.+)$/i);
    const doneMatch = content.match(/^(?:\/)?(?:mark done|complete task|finish task)\s*[:\-]?\s*(.+)$/i);
    const renameMatch = content.match(/^(?:\/)?(?:rename|retitle) task\s*[:\-]?\s*(.+?)\s+(?:to|->)\s+(.+)$/i);
    const rescheduleMatch = content.match(/^(?:\/)?reschedule task\s*[:\-]?\s*(.+?)\s+(?:to|->)\s+(\d{4}-\d{2}-\d{2})$/i);
    const priorityMatch = content.match(/^(?:\/)?set task priority\s*[:\-]?\s*(.+?)\s+(?:to|->)\s+(now|urgent|high|normal|standard|quick)$/i);
    const deleteMatch = content.match(/^(?:\/)?delete task\s*[:\-]?\s*(.+)$/i);


    if (addMatch || studyMatch) {
      const match = addMatch || studyMatch;
      let title = match?.[1]?.trim() || '';
      let dueOffset = 0;
      if (/\s+tomorrow$/i.test(title)) { title = title.replace(/\s+tomorrow$/i, '').trim(); dueOffset = 1; }
      else if (/\s+today$/i.test(title)) title = title.replace(/\s+today$/i, '').trim();
      if (!title) { setError('Add a task title after the command.'); return; }
      const isStudy = Boolean(studyMatch);
      const matchedCourse = findMatchingCourse(workspaceData.courses, { title });
      const inferred = inferTaskDomainAndArea({
        title,
        explicitDomain: isStudy ? 'student' : undefined,
        explicitAreaId: isStudy ? 'studies' : undefined,
        matchedCourse,
      });
      const task: TaskItem = {
        id: makeSafeId('task'),
        title: title.slice(0, 180),
        domain: inferred.domain,
        status: 'todo',
        priority: 'normal',
        dueDate: localDate(dueOffset),
        areaId: inferred.areaId,
        ...(matchedCourse ? { courseId: matchedCourse.id } : {}),
        isExam: inferred.domain === 'student' && /\b(exam|midterm|final test|finals)\b/i.test(title),
      };
      onAddTask(task);
      setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: `Added task: “${task.title}” (${task.domain}${matchedCourse ? ` · ${matchedCourse.code}` : ''} · due ${task.dueDate}).` }]);
      setDraft('');
      setError('');
      return;
    }

    const taskMatches = (query: string) => workspaceData.tasks.filter((task) => task.title.toLowerCase().includes(query.trim().toLowerCase()));
    const actionMatch = renameMatch || rescheduleMatch || priorityMatch || deleteMatch;
    if (actionMatch) {
      const matches = taskMatches(actionMatch[1]);
      if (matches.length !== 1) {
        const reply = matches.length > 1
          ? `I found multiple matching tasks: ${matches.slice(0, 5).map((task) => task.title).join('; ')}. Use a more specific title.`
          : 'I could not find a task with that title.';
        setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: reply }]);
      } else {
        const task = matches[0];
        if (renameMatch) {
          const title = renameMatch[2].trim().slice(0, 160);
          if (!title) { setError('Provide a new task title.'); return; }
          onUpdateTask(task.id, { title });
          setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: `Renamed “${task.title}” to “${title}”.` }]);
        } else if (rescheduleMatch) {
          const dueDate = rescheduleMatch[2];
          const parsedDate = new Date(`${dueDate}T12:00:00`);
          if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== dueDate) {
            setError('Use a valid date in YYYY-MM-DD format.'); return;
          }
          onUpdateTask(task.id, { dueDate });
          setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: `Moved “${task.title}” to ${dueDate}.` }]);
        } else if (priorityMatch) {
          const raw = priorityMatch[2].toLowerCase();
          const priority = raw === 'urgent' ? 'now' : raw === 'standard' ? 'normal' : raw as TaskItem['priority'];
          onUpdateTask(task.id, { priority });
          setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: `Set “${task.title}” priority to ${priority}.` }]);
        } else if (deleteMatch && window.confirm(`Delete the task “${task.title}”? This cannot be undone from ORYN.`)) {
          onDeleteTask(task.id);
          setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: `Deleted “${task.title}”.` }]);
        } else if (deleteMatch) {
          setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: 'Deletion cancelled. The task is unchanged.' }]);
        }
      }
      setDraft('');
      setError('');
      return;
    }

    if (doneMatch) {
      const query = doneMatch[1].trim().toLowerCase();
      const matches = workspaceData.tasks.filter((task) => task.status !== 'done' && task.title.toLowerCase().includes(query));
      if (matches.length === 1) {
        onToggleTask(matches[0].id);
        setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: `Marked “${matches[0].title}” as complete.` }]);
      } else {
        const reply = matches.length > 1
          ? `I found multiple matching tasks: ${matches.slice(0, 5).map((task) => task.title).join('; ')}. Use a more specific title.`
          : 'I could not find an unfinished task with that title.';
        setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: reply }]);
      }
      setDraft('');
      setError('');
      return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setError('Sign in with Google to use the cloud assistant. Task commands still work locally.');
      return;
    }
    const previous = messages.filter((item) => historyUserId === userId);
    setMessages((current) => [...current, { role: 'user', content }]);
    setDraft('');
    setError('');
    setLoading(true);
    try {
      const token = await currentUser.getIdToken();
      const prefs = readPreferences(userId);
      const includeWorkspaceContext = prefs.shareWorkspaceContext;
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': makeSafeId('req'),
        },
        body: JSON.stringify({
          message: content,
          history: previous.slice(-8),
          includeWorkspaceContext,
          responseStyle: prefs.aiResponseStyle,
          runtimeContext: {
            todayIso: toLocalIsoDate(),
            currentTimeIso: new Date().toISOString(),
            activeView,
            enabledModules,
            currencyCode,
            lifeAreas: LIFE_AREAS.map((area) => ({
              id: area.id,
              name: area.name,
              domain: area.domain,
            })),
          },
          ...(includeWorkspaceContext ? { workspaceContext: workspaceData } : {}),
        }),
      });
      const responseBody = await response.text();
      let payload: {
        response?: string;
        actions?: unknown;
        action?: unknown;
        provider?: string;
        error?: string;
      };
      try {
        payload = JSON.parse(responseBody) as typeof payload;
      } catch {
        if (responseBody.toLowerCase().includes('starting server')) {
          throw new Error("ORYN's server is still starting. Wait a moment, then try again.");
        }
        throw new Error('ORYN returned an unexpected response. Refresh the workspace and try again.');
      }
      if (!response.ok || !payload.response) throw new Error(payload.error || 'The assistant could not respond.');
      setProvider(payload.provider || '');
      let assistantText = payload.response!;
      const normalizedActions = normalizeAssistantActionsPayload(payload);
      if (normalizedActions.length > 0) {
        const requiresExistingRecords = normalizedActions.some((item) =>
          /^(update|complete|delete|log|promote|file)_/.test(item.type),
        );
        if (requiresExistingRecords && !includeWorkspaceContext) {
          assistantText =
            'Workspace context sharing is currently turned off. Click "Enable full access" above so the assistant can locate and modify existing records.';
        } else {
          const actionResult = onExecuteActions(normalizedActions);
          assistantText = [assistantText, actionResult.message].filter(Boolean).join('\n\n');
        }
      }
      setMessages((current) => [...current, { role: 'assistant', content: assistantText }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The assistant is temporarily unavailable.');
      setMessages((current) => current.filter((item, index) => !(index === current.length - 1 && item.role === 'user' && item.content === content)));
      setDraft(content);
    } finally {
      setLoading(false);
    }
  };

  const startDictation = () => {
    const speech = window as SpeechWindow;
    const Recognition = speech.SpeechRecognition || speech.webkitSpeechRecognition;
    if (!Recognition) {
      setError('Voice dictation is not supported by this browser. You can still type your message.');
      return;
    }
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }
    const recognition = new Recognition();
    recognition.lang = readPreferences(userId).dictationLang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      if (transcript) setDraft((current) => [current, transcript].filter(Boolean).join(' ').trim());
    };
    recognition.onerror = () => setError('Voice dictation stopped. Please try again or type your message.');
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };
    recognitionRef.current = recognition;
    setListening(true);
    setError('');
    recognition.start();
  };

  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;

  React.useEffect(() => {
    const clean = initialPrompt?.trim() ?? '';
    if (!open || !clean || initialPromptNonce <= 0) return;
    if (handledPromptNonceRef.current === initialPromptNonce) return;
    if (historyUserId !== userId) return;
    handledPromptNonceRef.current = initialPromptNonce;
    setDraft(clean);
    void sendMessageRef.current(clean);
  }, [historyUserId, initialPrompt, initialPromptNonce, open, userId]);

  return (
    <AnimatePresence>
      {open && (
        <SwipeToDismissSheet
          variant="drawer"
          onDismiss={onClose}
          ariaLabel="ORYN assistant"
        >
          {({ startDrag }) => (
            <>
              <header
                onPointerDown={startDrag}
                className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 touch-none sm:touch-auto select-none sm:select-auto shrink-0"
              >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 items-center justify-center border border-[var(--border-default)] bg-[var(--bg-sunken)] text-[var(--text-primary)]"><Bot className="h-4 w-4" /></span>
                <div className="min-w-0"><h2 className="font-semibold text-lg font-normal text-[var(--text-primary)]">Workspace Assistant</h2><p className="font-mono text-[11px] text-[var(--text-muted)]">{provider ? `Connected · ${provider}` : isSignedIn ? 'Authenticated workspace session' : 'Local full-access mode'}</p></div>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" onClick={clearHistory} aria-label="Clear assistant history" title="Clear assistant history" className="p-2 text-[var(--text-muted)] hover:text-[var(--semantic-danger)]"><Trash2 className="h-4 w-4" /></button>
                <button type="button" onClick={onClose} aria-label="Close assistant panel" className="p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"><X className="h-4 w-4" /></button>
              </div>
            </header>

            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-[11px] text-[var(--text-muted)] flex items-center justify-between gap-2">
              <span className="min-w-0">
                {contextShared
                  ? 'Full workspace access enabled — reading and executing across all modules.'
                  : 'Workspace context disabled — general chat only.'}
              </span>
              {!contextShared && (
                <button
                  type="button"
                  onClick={() => {
                    const next = updatePreferences(userId, { shareWorkspaceContext: true });
                    setContextShared(next.shareWorkspaceContext);
                  }}
                  className="shrink-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                >
                  Enable full access
                </button>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {visibleMessages.length === 0 && (
                <div className="mx-auto mt-10 max-w-sm text-center space-y-3">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)]"><Bot className="h-5 w-5" /></span>
                  <h3 className="font-semibold text-2xl font-normal text-[var(--text-primary)]">Full-access workspace assistant</h3>
                  <p className="text-xs leading-5 text-[var(--text-muted)]">Query or update tasks, habits, courses, projects, pipeline, gym logs, cashflow, contacts, and settings directly.</p>
                  <div className="grid gap-1.5 text-left">
                    {ANALYTICAL_PROMPTS.map((prompt) => (
                      <button key={prompt} type="button" onClick={() => setDraft(prompt)} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]">
                        {prompt}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-[var(--text-muted)]">Commands: “add task: …”, “study session: …”, or ask naturally.</p>
                </div>
              )}
              {visibleMessages.map((message, index) => (
                <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[88%] whitespace-pre-wrap px-3.5 py-3 text-sm leading-6 ${message.role === 'user' ? 'bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)]' : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]'}`}>{renderAssistantContent(message.content)}</div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start" role="status" aria-label="Generating assistant response">
                  <div className="w-4/5 max-w-[340px] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 space-y-2">
                    <Skeleton className="h-3 w-3/4 rounded" />
                    <Skeleton className="h-3 w-full rounded" />
                    <Skeleton className="h-3 w-1/2 rounded" />
                  </div>
                </div>
              )}
              {error && <p role="alert" className="text-xs text-[var(--semantic-danger)]">{error}</p>}
            </div>

            <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {!isSignedIn && (
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3 py-2">
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Local commands work offline. Sign in for cloud AI chat.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="shrink-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  >
                    Sign in with Google
                  </button>
                </div>
              )}
              <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="p-3">
                <div className="flex items-end gap-2 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2 focus-within:border-[var(--border-strong)]">
                  <textarea
                    aria-label="Ask about workspace records or enter a command"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        void sendMessage();
                      }
                    }}
                    rows={2}
                    maxLength={4000}
                    placeholder="Ask about workspace records or enter a command"
                    className="max-h-36 min-h-[44px] flex-1 resize-y bg-transparent px-1 py-1 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
                  />
                  <button type="button" onClick={startDictation} title={listening ? 'Stop dictation' : 'Dictate a message'} aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
                    className={`mb-1 rounded-md p-2 ${listening ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>
                  <button type="submit" disabled={!draft.trim() || loading} aria-label="Send message" className="mb-1 rounded-md bg-[var(--accent-primary)] p-2 text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-40"><ArrowUp className="h-4 w-4" /></button>
                </div>
                <p className="mt-2 text-[11px] text-[var(--text-muted)]">Enter sends · Shift+Enter for new line. Voice dictation converts speech into commands or chat.</p>
              </form>
            </div>
            </>
          )}
        </SwipeToDismissSheet>
      )}
    </AnimatePresence>
  );
};
