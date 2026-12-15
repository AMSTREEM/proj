import React, { useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Activity, ArrowUp, ArrowUpRight, Bot, Mic, MicOff, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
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

function readStoredAssistantHistory(userId: string | null): AssistantMessage[] {
  if (typeof window === 'undefined') return [];
  const key = userId ? `oryn_assistant_history:${userId}` : 'oryn_assistant_history:local';
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed
          .filter(
            (item) =>
              item &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.content === 'string',
          )
          .slice(-50)
      : [];
  } catch {
    return [];
  }
}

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
  accent: 'var(--accent-primary)',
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
  const [messages, setMessages] = useState<AssistantMessage[]>(() =>
    readStoredAssistantHistory(userId),
  );
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [provider, setProvider] = useState('');
  const [listening, setListening] = useState(false);
  const [pendingDeleteTask, setPendingDeleteTask] = useState<{ id: string; title: string } | null>(null);
  const [contextShared, setContextShared] = useState<boolean>(
    () => readPreferences(userId).shareWorkspaceContext,
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const handledPromptNonceRef = useRef<number>(0);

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
      localStorage.setItem(key, JSON.stringify(messages.slice(-50)));
    } catch {
      /* storage may be unavailable */
    }
  }, [messages, userId]);

  const visibleMessages = messages;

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
    if (!content || loading) return;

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
        } else if (deleteMatch) {
          setPendingDeleteTask({ id: task.id, title: task.title });
          setMessages((current) => [
            ...current,
            { role: 'user', content },
            { role: 'assistant', content: `Confirm deletion of “${task.title}” below before I remove it.` },
          ]);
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
    const previous = messages;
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
  React.useEffect(() => {
    sendMessageRef.current = sendMessage;
  });

  React.useEffect(() => {
    const clean = initialPrompt?.trim() ?? '';
    if (!open || !clean || initialPromptNonce <= 0) return;
    if (handledPromptNonceRef.current === initialPromptNonce) return;
    handledPromptNonceRef.current = initialPromptNonce;
    void sendMessageRef.current(clean);
  }, [initialPrompt, initialPromptNonce, open]);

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
                <span className="oryn-assistant-orb flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-on-accent)]"><Sparkles className="h-4 w-4" /></span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold leading-tight text-[var(--text-primary)]">ORYN Assistant</h2>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <span className={`h-1.5 w-1.5 rounded-full ${provider || isSignedIn ? 'bg-[var(--semantic-success)]' : 'bg-[var(--accent-primary)]'}`} aria-hidden="true" />
                    {provider ? `Connected · ${provider}` : isSignedIn ? 'Cloud session active' : 'Local mode · commands run offline'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-0.5">
                <button type="button" onClick={clearHistory} aria-label="Clear assistant history" title="Clear assistant history" className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--semantic-danger)]"><Trash2 className="h-4 w-4" /></button>
                <button type="button" onClick={onClose} aria-label="Close assistant panel" className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"><X className="h-4 w-4" /></button>
              </div>
            </header>

            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
              <span className="flex min-w-0 items-center gap-1.5">
                <ShieldCheck className={`h-3.5 w-3.5 shrink-0 ${contextShared ? 'text-[var(--accent-primary)]' : 'text-[var(--text-faint)]'}`} aria-hidden="true" />
                {contextShared
                  ? 'Full workspace access — reads and acts across modules'
                  : 'Workspace context off — general chat only'}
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

            <div className="oryn-chat-scroll flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-5" aria-live="polite">
              {visibleMessages.length === 0 && (
                <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4 pt-6 text-center">
                  <span className="oryn-assistant-orb flex h-14 w-14 items-center justify-center rounded-2xl text-[var(--text-on-accent)]"><Sparkles className="h-6 w-6" /></span>
                  <div className="flex flex-col gap-1.5">
                    <h3 className="text-xl font-semibold text-[var(--text-primary)] text-balance">What should we work on?</h3>
                    <p className="text-[13px] leading-relaxed text-[var(--text-muted)] text-pretty">Ask questions or make changes across tasks, habits, courses, projects, pipeline, gym logs, cashflow and contacts.</p>
                  </div>
                  <div className="flex w-full flex-col gap-2 text-left">
                    {ANALYTICAL_PROMPTS.map((prompt) => (
                      <button key={prompt} type="button" onClick={() => setDraft(prompt)} className="group flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-left text-[12.5px] leading-snug text-[var(--text-secondary)] transition-all hover:-translate-y-px hover:border-[var(--accent-primary-border)] hover:text-[var(--text-primary)]">
                        <Activity className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                        <span className="flex-1">{prompt}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-faint)] transition-colors group-hover:text-[var(--accent-primary)]" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {['add task: …', 'study session: …', 'done: …'].map((cmd) => (
                      <kbd key={cmd} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--text-muted)]">{cmd}</kbd>
                    ))}
                  </div>
                </div>
              )}
              {visibleMessages.map((message, index) => (
                message.role === 'user' ? (
                  <div key={index} className="oryn-msg-in flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-[var(--accent-primary)] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[var(--text-on-accent)]">{message.content}</div>
                  </div>
                ) : (
                  <div key={index} className="oryn-msg-in flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]" aria-hidden="true"><Bot className="h-3.5 w-3.5" /></span>
                    <div className="min-w-0 max-w-[90%] whitespace-pre-wrap rounded-2xl rounded-tl-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[var(--text-primary)]">{renderAssistantContent(message.content)}</div>
                  </div>
                )
              ))}
              {loading && (
                <div className="flex items-start gap-2.5" role="status" aria-label="Generating assistant response">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]" aria-hidden="true"><Bot className="h-3.5 w-3.5" /></span>
                  <div className="flex items-center gap-1 rounded-2xl rounded-tl-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3.5">
                    <span className="oryn-typing-dot" />
                    <span className="oryn-typing-dot" style={{ animationDelay: '150ms' }} />
                    <span className="oryn-typing-dot" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              )}
              {pendingDeleteTask && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--semantic-danger-soft)] bg-[var(--semantic-danger-soft)] px-3 py-2.5 text-xs">
                  <span className="text-[var(--text-primary)]">
                    Delete “{pendingDeleteTask.title}”?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingDeleteTask(null);
                        setMessages((current) => [...current, { role: 'assistant', content: 'Deletion cancelled. The task is unchanged.' }]);
                      }}
                      className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteTask(pendingDeleteTask.id);
                        const deletedTitle = pendingDeleteTask.title;
                        setPendingDeleteTask(null);
                        setMessages((current) => [...current, { role: 'assistant', content: `Deleted “${deletedTitle}”.` }]);
                      }}
                      className="rounded-md bg-[var(--semantic-danger)] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90"
                    >
                      Confirm delete
                    </button>
                  </div>
                </div>
              )}
              {error && <p role="alert" className="rounded-xl border border-[var(--semantic-danger-soft)] bg-[var(--semantic-danger-soft)] px-3 py-2 text-xs text-[var(--semantic-danger)]">{error}</p>}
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
                <div className="flex items-end gap-1.5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-2 shadow-[var(--shadow-sm)] transition-colors focus-within:border-[var(--accent-primary-border)]">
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
                    className="max-h-36 min-h-[44px] flex-1 resize-none bg-transparent px-1.5 py-1 text-[13.5px] leading-relaxed text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
                  />
                  <button type="button" onClick={startDictation} title={listening ? 'Stop dictation' : 'Dictate a message'} aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
                    className={`rounded-xl p-2 transition-colors ${listening ? 'bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)]' : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'}`}>{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>
                  <button type="submit" disabled={!draft.trim() || loading} aria-label="Send message" className="rounded-xl bg-[var(--accent-primary)] p-2 text-[var(--text-on-accent)] transition-all hover:bg-[var(--accent-primary-hover)] active:scale-95 disabled:opacity-35"><ArrowUp className="h-4 w-4" /></button>
                </div>
                <p className="mt-2 px-1 text-[11px] text-[var(--text-faint)]"><kbd className="font-mono">Enter</kbd> to send · <kbd className="font-mono">Shift+Enter</kbd> for a new line</p>
              </form>
            </div>
            </>
          )}
        </SwipeToDismissSheet>
      )}
    </AnimatePresence>
  );
};
