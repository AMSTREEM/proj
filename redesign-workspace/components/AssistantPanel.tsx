import React, { useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Activity, ArrowUpRight, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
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
import { shouldAnimateCharts } from '../utils/motionConfig';
import { SwipeToDismissSheet } from './MotionPrimitives';
import { AnimatedAIChat } from './ui/animated-ai-chat';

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
            {spec.series.map((item) => <Bar key={item.key} dataKey={item.key} name={item.label} fill={CHART_TONES[item.tone ?? 'accent']} radius={[2, 2, 0, 0]} isAnimationActive={shouldAnimateCharts()} />)}
          </BarChart>
        ) : spec.type === 'area' ? (
          <AreaChart data={spec.data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <XAxis dataKey={spec.xKey} tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <ChartTooltip contentStyle={{ background: 'var(--bg-floating)', border: '1px solid var(--border-default)', borderRadius: 6, fontSize: 11 }} />
            {spec.series.map((item) => <Area key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={CHART_TONES[item.tone ?? 'accent']} fill={CHART_TONES[item.tone ?? 'accent']} fillOpacity={0.12} strokeWidth={1.5} isAnimationActive={shouldAnimateCharts()} />)}
          </AreaChart>
        ) : (
          <LineChart data={spec.data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <XAxis dataKey={spec.xKey} tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }} axisLine={false} tickLine={false} />
            <ChartTooltip contentStyle={{ background: 'var(--bg-floating)', border: '1px solid var(--border-default)', borderRadius: 6, fontSize: 11 }} />
            {spec.series.map((item) => <Line key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={CHART_TONES[item.tone ?? 'accent']} strokeWidth={1.5} dot={{ r: 2 }} activeDot={{ r: 4 }} isAnimationActive={shouldAnimateCharts()} />)}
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
  const [pendingDeleteTask, setPendingDeleteTask] = useState<{ task: TaskItem; commandText: string } | null>(null);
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
        } else if (deleteMatch) {
          setPendingDeleteTask({ task, commandText: content });
          setDraft('');
          setError('');
          return;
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
          wrapperClassName="relative z-10 h-full w-full max-w-none flex justify-end pointer-events-none"
          className="oryn-intelligence-shell !rounded-none !border-0"
        >
          {({ startDrag }) => (
            <section className="oryn-intelligence flex h-full min-h-0 w-full flex-col">
              <header onPointerDown={startDrag} className="oryn-intel-header shrink-0 touch-none select-none sm:touch-auto sm:select-auto">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="oryn-intel-mark"><span className="oryn-mark-core"><Sparkles className="h-4 w-4" /></span><span className="oryn-mark-orbit" /></div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold tracking-[.02em] text-[var(--text-primary)]">ORYN <span className="font-normal text-[var(--text-muted)]">/ intelligence</span></h2>
                    </div>
                    <p className="mt-1 truncate font-mono text-[9px] uppercase tracking-[.16em] text-[var(--text-faint)]">
                      {provider ? `Provider · ${provider}` : isSignedIn ? 'Cloud intelligence connected' : 'Local command layer'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" onClick={clearHistory} aria-label="Clear assistant history" title="Clear history" className="oryn-icon-action"><Trash2 className="h-4 w-4" /></button>
                  <button type="button" onClick={onClose} aria-label="Close assistant panel" className="oryn-icon-action"><X className="h-4 w-4" /></button>
                </div>
              </header>

              <div className="oryn-access-strip shrink-0">
                <div className="flex min-w-0 items-center gap-2">
                  <ShieldCheck className={`h-3.5 w-3.5 shrink-0 ${contextShared ? 'text-[var(--semantic-success)]' : 'text-[var(--text-faint)]'}`} />
                  <span className="truncate">{contextShared ? 'Workspace intelligence · access across connected modules' : 'Workspace context is currently isolated'}</span>
                </div>
                {!contextShared && <button type="button" onClick={() => { const next = updatePreferences(userId, { shareWorkspaceContext: true }); setContextShared(next.shareWorkspaceContext); }} className="oryn-access-enable">Grant access <ArrowUpRight className="h-3 w-3" /></button>}
              </div>

              <div className="oryn-intel-scroll oryn-chat-scroll min-h-0 flex-1 overflow-y-auto" aria-live="polite">
                {visibleMessages.length === 0 && (
                  <div className="oryn-intel-welcome">
                    <div className="oryn-welcome-kicker"><span /> PERSONAL INTELLIGENCE SYSTEM <span /></div>
                    <div className="oryn-orbit-stage" aria-hidden="true">
                      <div className="oryn-orbit-ring oryn-ring-one" /><div className="oryn-orbit-ring oryn-ring-two" />
                      <div className="oryn-orbit-cross oryn-cross-x" /><div className="oryn-orbit-cross oryn-cross-y" />
                      <div className="oryn-orbit-core"><Sparkles className="h-6 w-6" /></div>
                      <span className="oryn-orbit-node node-a">TASKS</span><span className="oryn-orbit-node node-b">STUDY</span><span className="oryn-orbit-node node-c">HEALTH</span><span className="oryn-orbit-node node-d">GOALS</span>
                    </div>
                    <div className="max-w-md text-center">
                      <p className="oryn-section-index">THE INTELLIGENCE LAYER</p>
                      <h3 className="mt-3 font-display text-3xl font-medium tracking-[-.045em] text-[var(--text-primary)] sm:text-4xl">Bring the whole<br /><span className="text-[var(--text-muted)]">system into focus.</span></h3>
                      <p className="mx-auto mt-4 max-w-sm text-[13px] leading-6 text-[var(--text-muted)]">Ask for clarity, inspect patterns, plan your next move, or let ORYN carry out work across your connected workspace.</p>
                    </div>
                    <div className="oryn-prompt-heading"><span>START WITH AN INTENTION</span><span>SELECT / 0{Math.min(ANALYTICAL_PROMPTS.length, 4)}</span></div>
                    <div className="oryn-prompt-grid">
                      {ANALYTICAL_PROMPTS.slice(0, 4).map((prompt, index) => (
                        <button key={prompt} type="button" onClick={() => setDraft(prompt)} className="oryn-prompt-card">
                          <span className="oryn-prompt-number">0{index + 1}</span><span className="min-w-0 flex-1 text-left">{prompt}</span><ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                        </button>
                      ))}
                    </div>
                    <div className="oryn-command-hints"><span>QUICK ACTIONS</span>{['/add task', '/study session', '/mark done'].map((cmd) => <kbd key={cmd}>{cmd}</kbd>)}</div>
                  </div>
                )}

                {visibleMessages.length > 0 && (
                  <div className="oryn-thread">
                    <div className="oryn-thread-label"><span>SESSION LOG</span><span>{String(visibleMessages.length).padStart(2, '0')} ENTRIES</span></div>
                    {visibleMessages.map((message, index) => message.role === 'user' ? (
                      <article key={index} className="oryn-user-entry oryn-msg-in">
                        <div className="oryn-entry-meta"><span>YOU</span><span>{String(index + 1).padStart(2, '0')}</span></div>
                        <div className="oryn-user-content">{message.content}</div>
                      </article>
                    ) : (
                      <article key={index} className="oryn-ai-entry oryn-msg-in">
                        <div className="oryn-ai-signature"><span className="oryn-ai-glyph"><Sparkles className="h-3.5 w-3.5" /></span><span>ORYN INTELLIGENCE</span><i /></div>
                        <div className="oryn-ai-content">{renderAssistantContent(message.content)}</div>
                      </article>
                    ))}
                  </div>
                )}

                {loading && (
                  <div className="oryn-thinking-state" role="status" aria-label="ORYN is thinking">
                    <div className="oryn-thinking-orb"><Sparkles className="h-4 w-4" /></div>
                    <div><p className="font-mono text-[9px] uppercase tracking-[.18em] text-[var(--text-muted)]">Processing workspace context</p><div className="oryn-thinking-bars"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div></div>
                  </div>
                )}
                {error && <p role="alert" className="oryn-intel-error">{error}</p>}
              </div>

              <div className="oryn-composer-dock shrink-0">
                {!isSignedIn && <div className="oryn-signin-strip"><span>Local commands are available. Sign in to unlock cloud intelligence.</span><button type="button" onClick={onSignIn}>Connect account <ArrowUpRight className="h-3 w-3" /></button></div>}
                {pendingDeleteTask && (
                  <div
                    role="alertdialog"
                    aria-label="Confirm task deletion"
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      Delete task “{pendingDeleteTask.task.title}”? This cannot be undone.
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const target = pendingDeleteTask;
                          setPendingDeleteTask(null);
                          setMessages((current) => [
                            ...current,
                            { role: 'user', content: target.commandText },
                            { role: 'assistant', content: 'Deletion cancelled. The task is unchanged.' },
                          ]);
                        }}
                        className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const target = pendingDeleteTask;
                          setPendingDeleteTask(null);
                          onDeleteTask(target.task.id);
                          setMessages((current) => [
                            ...current,
                            { role: 'user', content: target.commandText },
                            { role: 'assistant', content: `Deleted “${target.task.title}”.` },
                          ]);
                        }}
                        className="rounded-md border border-red-400/40 bg-red-500/20 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-500/30"
                      >
                        Delete task
                      </button>
                    </div>
                  </div>
                )}
                <AnimatedAIChat value={draft} onChange={setDraft} onSubmit={() => void sendMessage()} onDictate={startDictation} loading={loading} listening={listening} placeholder="Give ORYN a direction, ask a question, or issue a command…" />
              </div>
              <style jsx global>{`
                .oryn-intelligence-shell{background:var(--bg-canvas)!important;color:var(--text-primary)!important}
                .oryn-intelligence{--oi-bg:var(--bg-canvas);--oi-panel:var(--bg-surface);--oi-raised:var(--bg-elevated);--oi-line:var(--border-subtle);--oi-line-strong:var(--border-default);--oi-ink:var(--text-primary);--oi-muted:var(--text-secondary);--oi-faint:var(--text-muted);background:var(--oi-bg);color:var(--oi-ink);font-family:var(--font-sans,ui-sans-serif,system-ui);position:relative;isolation:isolate}
                .oryn-intel-header{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px;border-bottom:1px solid var(--oi-line);background:var(--bg-surface)}
                .oryn-intel-mark{width:38px;height:38px;display:grid;place-items:center;position:relative;border:1px solid var(--oi-line-strong);border-radius:10px;background:var(--bg-elevated);color:var(--text-primary)}
                .oryn-mark-core{display:grid;place-items:center;z-index:1}.oryn-mark-orbit{position:absolute;inset:-4px;border:1px solid var(--accent-primary-soft);border-radius:13px;transform:rotate(24deg)}
                .oryn-welcome-kicker span{width:5px;height:5px;border-radius:2px;background:var(--accent-primary)}
                .oryn-icon-action{display:grid;place-items:center;width:34px;height:34px;border-radius:6px;border:1px solid transparent;color:var(--text-muted);transition:all .15s}.oryn-icon-action:hover{border-color:var(--oi-line);background:var(--bg-elevated);color:var(--text-primary)}
                .oryn-access-strip{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 20px;border-bottom:1px solid var(--oi-line);background:var(--bg-sunken);font:10px var(--font-mono,ui-monospace,monospace);letter-spacing:.03em;color:var(--text-muted)}
                .oryn-access-enable,.oryn-signin-strip button{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;color:var(--text-primary);border-bottom:1px solid var(--accent-primary);padding:3px 0;font:10px var(--font-mono,ui-monospace,monospace);text-transform:uppercase;letter-spacing:.08em}
                .oryn-intel-scroll{position:relative;z-index:1;scrollbar-width:thin;scrollbar-color:var(--border-default) transparent}
                .oryn-intel-welcome{width:min(100%,650px);margin:0 auto;padding:34px 24px 30px;display:flex;flex-direction:column;align-items:center}
                .oryn-welcome-kicker{display:flex;align-items:center;gap:10px;color:var(--text-muted);font:9px var(--font-mono,ui-monospace,monospace);letter-spacing:.2em;text-align:center}
                .oryn-orbit-stage{width:220px;height:190px;position:relative;display:grid;place-items:center;margin:13px auto 3px}
                .oryn-orbit-ring{position:absolute;border:1px solid var(--border-default);border-radius:50%;transform:rotate(-24deg)}
                .oryn-ring-one{width:172px;height:112px;animation:oryn-orbit-spin 22s linear infinite}
                .oryn-ring-two{width:132px;height:176px;transform:rotate(52deg);border-color:var(--accent-primary-soft);animation:oryn-orbit-spin 28s linear infinite reverse}
                .oryn-orbit-cross{position:absolute;background:var(--border-subtle)}.oryn-cross-x{height:1px;width:190px}.oryn-cross-y{width:1px;height:160px}
                .oryn-orbit-core{width:54px;height:54px;display:grid;place-items:center;border:1px solid var(--border-strong);border-radius:14px;background:var(--bg-elevated);color:var(--accent-primary);z-index:2}
                .oryn-orbit-node{position:absolute;padding:4px 6px;border-radius:4px;background:var(--bg-surface);border:1px solid var(--border-default);color:var(--text-muted);font:8px var(--font-mono,ui-monospace,monospace);letter-spacing:.12em}
                .node-a{top:15px;left:24px}.node-b{top:18px;right:20px}.node-c{bottom:14px;left:25px}.node-d{bottom:13px;right:21px}
                .oryn-section-index{font:9px var(--font-mono,ui-monospace,monospace);letter-spacing:.18em;color:var(--text-muted)}
                .oryn-prompt-heading,.oryn-thread-label{width:100%;display:flex;justify-content:space-between;gap:10px;margin:30px 0 10px;padding-bottom:9px;border-bottom:1px solid var(--oi-line);font:9px var(--font-mono,ui-monospace,monospace);letter-spacing:.14em;color:var(--text-muted)}
                .oryn-prompt-grid{width:100%;display:grid;grid-template-columns:1fr 1fr;gap:8px}
                .oryn-prompt-card{min-height:62px;display:flex;align-items:center;gap:10px;padding:10px;border-radius:8px;border:1px solid var(--oi-line);background:var(--bg-surface);color:var(--text-secondary);font-size:12px;line-height:1.45;text-align:left;transition:border-color .15s,background-color .15s,color .15s}
                .oryn-prompt-card:hover{border-color:var(--accent-primary);background:var(--accent-primary-soft);color:var(--text-primary)}
                .oryn-prompt-number{font:10px var(--font-mono,ui-monospace,monospace);color:var(--accent-primary)}
                .oryn-command-hints{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:7px;margin-top:18px;color:var(--text-muted);font:9px var(--font-mono,ui-monospace,monospace);letter-spacing:.08em}
                .oryn-command-hints kbd{padding:4px 6px;border-radius:4px;border:1px solid var(--oi-line);background:var(--bg-surface);color:var(--text-secondary);letter-spacing:0}
                .oryn-thread{width:min(100%,760px);margin:0 auto;padding:24px 22px 30px}
                .oryn-thread-label{margin:0 0 22px}
                .oryn-user-entry{width:100%;margin:0 0 24px 34px;max-width:calc(100% - 34px);padding-left:14px;border-left:2px solid var(--accent-primary)}
                .oryn-entry-meta{display:flex;gap:10px;margin-bottom:7px;color:var(--accent-primary);font:9px var(--font-mono,ui-monospace,monospace);letter-spacing:.16em}
                .oryn-user-content{color:var(--text-primary);font-size:13px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}
                .oryn-ai-entry{margin:0 0 28px;padding:14px 15px 16px;border-radius:8px;border:1px solid var(--oi-line);background:var(--bg-surface)}
                .oryn-ai-signature{display:flex;align-items:center;gap:8px;margin-bottom:12px;color:var(--text-muted);font:9px var(--font-mono,ui-monospace,monospace);letter-spacing:.15em}
                .oryn-ai-signature i{height:1px;flex:1;background:var(--border-subtle)}
                .oryn-ai-glyph{display:grid;place-items:center;width:23px;height:23px;border-radius:6px;border:1px solid var(--border-default);background:var(--accent-primary-soft);color:var(--accent-primary)}
                .oryn-ai-content{color:var(--text-primary);font-size:13px;line-height:1.75;overflow-wrap:anywhere}.oryn-ai-content p{margin:0 0 9px}.oryn-ai-content p:last-child{margin-bottom:0}
                .oryn-thinking-state{display:flex;align-items:center;gap:12px;width:min(100%,700px);margin:0 auto 22px;padding:14px 18px;border-radius:8px;border:1px solid var(--oi-line);background:var(--bg-surface)}
                .oryn-thinking-orb{width:34px;height:34px;display:grid;place-items:center;border-radius:8px;border:1px solid var(--border-default);background:var(--accent-primary-soft);color:var(--accent-primary)}
                .oryn-thinking-bars{display:flex;gap:3px;height:13px;align-items:center;margin-top:7px}.oryn-thinking-bars i{width:2px;height:5px;background:var(--accent-primary);animation:oryn-thinking 1s ease-in-out infinite}.oryn-thinking-bars i:nth-child(3n){animation-delay:.18s}.oryn-thinking-bars i:nth-child(2n){animation-delay:.32s}
                .oryn-intel-error{width:min(100%,700px);margin:0 auto 18px;padding:10px 12px;border-radius:8px;border:1px solid rgba(239,68,68,.38);background:rgba(239,68,68,.12);color:#fca5a5;font-size:12px}
                .oryn-composer-dock{position:relative;z-index:2;border-top:1px solid var(--oi-line);background:var(--bg-surface)}
                .oryn-signin-strip{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 16px;border-bottom:1px solid var(--oi-line);color:var(--text-muted);font-size:11px}
                @keyframes oryn-orbit-spin{to{rotate:360deg}}@keyframes oryn-thinking{0%,100%{height:4px;opacity:.35}50%{height:13px;opacity:1}}
                @media(max-width:520px){.oryn-intel-header{padding:12px 14px}.oryn-access-strip{padding:8px 13px;font-size:9px}.oryn-intel-welcome{padding:24px 16px}.oryn-prompt-grid{grid-template-columns:1fr}.oryn-thread{padding:18px 14px}.oryn-user-entry{margin-left:12px;max-width:calc(100% - 12px)}.oryn-signin-strip{align-items:flex-start;flex-direction:column}}
                @media(prefers-reduced-motion:reduce){.oryn-ring-one,.oryn-ring-two,.oryn-thinking-bars i{animation:none!important}}
              `}</style>
            </section>
          )}
        </SwipeToDismissSheet>
      )}
    </AnimatePresence>
  );
};
