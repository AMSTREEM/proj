import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, ArrowUp, Bot, Mic, MicOff, Trash2, X } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { auth } from '../firebase';
import { TaskItem, WorkspaceData } from '../types/os';
import { makeSafeId } from '../utils/osLogic';
import { readPreferences } from '../utils/preferences';

type AssistantMessage = { role: 'user' | 'assistant'; content: string };
type AssistantActionProposal = { type: string; payload: Record<string, unknown> };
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
  isSignedIn: boolean;
  userId: string | null;
  onSignIn: () => void;
  onAddTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onExecuteAction: (action: AssistantActionProposal) => { ok: boolean; message: string };
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onDeleteTask: (taskId: string) => void;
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
    <div className="mb-2 flex items-start gap-2"><Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" /><div><h4 className="text-xs font-semibold text-[var(--text-primary)]">{spec.title}</h4>{spec.subtitle && <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{spec.subtitle}</p>}</div></div>
    <div className="h-[190px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        {spec.type === 'bar' ? (
          <BarChart data={spec.data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <XAxis dataKey={spec.xKey} tick={{ fill: 'var(--text-muted)', fontSize: 9 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 9 }} axisLine={false} tickLine={false} />
            <ChartTooltip contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-default)', borderRadius: 2, fontSize: 11 }} />
            {spec.series.map((item) => <Bar key={item.key} dataKey={item.key} name={item.label} fill={CHART_TONES[item.tone ?? 'accent']} radius={[2, 2, 0, 0]} isAnimationActive={false} />)}
          </BarChart>
        ) : spec.type === 'area' ? (
          <AreaChart data={spec.data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <XAxis dataKey={spec.xKey} tick={{ fill: 'var(--text-muted)', fontSize: 9 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 9 }} axisLine={false} tickLine={false} />
            <ChartTooltip contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-default)', borderRadius: 2, fontSize: 11 }} />
            {spec.series.map((item) => <Area key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={CHART_TONES[item.tone ?? 'accent']} fill={CHART_TONES[item.tone ?? 'accent']} fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} />)}
          </AreaChart>
        ) : (
          <LineChart data={spec.data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <XAxis dataKey={spec.xKey} tick={{ fill: 'var(--text-muted)', fontSize: 9 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 9 }} axisLine={false} tickLine={false} />
            <ChartTooltip contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-default)', borderRadius: 2, fontSize: 11 }} />
            {spec.series.map((item) => <Line key={item.key} type="monotone" dataKey={item.key} name={item.label} stroke={CHART_TONES[item.tone ?? 'accent']} strokeWidth={2} dot={{ r: 2 }} activeDot={{ r: 4 }} isAnimationActive={false} />)}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
    <div className="mt-2 flex flex-wrap gap-3">{spec.series.map((item) => <span key={item.key} className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]"><i className="h-2 w-2" style={{ backgroundColor: CHART_TONES[item.tone ?? 'accent'] }} />{item.label}</span>)}</div>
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

const readContextPreference = (userId: string | null) => readPreferences(userId).shareWorkspaceContext;

export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  open, onClose, workspaceData, isSignedIn, userId, onSignIn, onAddTask, onToggleTask, onExecuteAction, onUpdateTask, onDeleteTask,
}) => {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [historyUserId, setHistoryUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [provider, setProvider] = useState('');
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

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
    if (!userId) {
      setMessages([]);
      setHistoryUserId(null);
      return;
    }
    try {
      const raw = localStorage.getItem(`oryn_assistant_history:${userId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      setMessages(Array.isArray(parsed) ? parsed.filter((item) => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string').slice(-50) : []);
    } catch { setMessages([]); }
    setHistoryUserId(userId);
    setProvider('');
    setError('');
  }, [userId]);

  React.useEffect(() => {
    if (!userId || historyUserId !== userId) return;
    try { localStorage.setItem(`oryn_assistant_history:${userId}`, JSON.stringify(messages.slice(-50))); } catch { /* storage may be unavailable */ }
  }, [messages, userId, historyUserId]);

  const visibleMessages = historyUserId === userId ? messages : [];

  const clearHistory = () => {
    setMessages([]);
    setError('');
    if (userId) {
      try { localStorage.removeItem(`oryn_assistant_history:${userId}`); } catch { /* storage may be unavailable */ }
    }
  };

  const sendMessage = async () => {
    const content = draft.trim();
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
      const matchedCourse = isStudy ? workspaceData.courses.find((course) => title.toLowerCase().includes(course.code.toLowerCase()) || title.toLowerCase().includes(course.name.toLowerCase())) : undefined;
      const task: TaskItem = {
        id: makeSafeId('task'),
        title: title.slice(0, 160),
        domain: isStudy ? 'student' : 'life',
        status: 'todo',
        priority: 'normal',
        dueDate: localDate(dueOffset),
        areaId: isStudy ? 'studies' : 'personal_dev',
        ...(matchedCourse ? { courseId: matchedCourse.id } : {}),
        isExam: false,
      };
      onAddTask(task);
      setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: `Added task: “${task.title}” · due ${task.dueDate}.` }]);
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
          ...(includeWorkspaceContext ? { workspaceContext: workspaceData } : {}),
        }),
      });
      const responseBody = await response.text();
      let payload: { response?: string; action?: AssistantActionProposal | null; provider?: string; error?: string };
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
      if (payload.action && typeof payload.action.type === 'string' && payload.action.payload && typeof payload.action.payload === 'object' && !Array.isArray(payload.action.payload)) {
        const existingRecordAction = /^(update|complete|delete|log)_/.test(payload.action.type);
        if (existingRecordAction && !includeWorkspaceContext) {
          assistantText = 'To safely identify an existing record, enable workspace context in ORYN Settings → Intelligence & integrations → Allow workspace context. No change was made.';
        } else {
          const actionResult = onExecuteAction(payload.action);
          assistantText = actionResult.ok ? [assistantText, actionResult.message].filter(Boolean).join('\n\n') : actionResult.message;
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close assistant" onClick={onClose} className="absolute inset-0 bg-[var(--bg-backdrop)] backdrop-blur-sm" />
          <motion.aside role="dialog" aria-modal="true" aria-label="ORYN assistant"
            initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 36, opacity: 0 }}
            transition={{ duration: 0.2 }} style={{ boxShadow: 'var(--shadow-popover)' }} className="relative flex h-full w-full max-w-[520px] flex-col border-l border-[var(--border-default)] bg-[var(--bg-canvas)]">
            <header className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 items-center justify-center border border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"><Bot className="h-4 w-4" /></span>
                <div className="min-w-0"><h2 className="text-sm font-semibold">ORYN Intelligence</h2><p className="text-[11px] text-[var(--text-muted)]">{provider ? `Connected · ${provider}` : 'Authenticated workspace assistant'}</p></div>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" onClick={clearHistory} aria-label="Clear assistant history" title="Clear assistant history" className="p-2 text-[var(--text-muted)] hover:text-[var(--semantic-danger)]"><Trash2 className="h-4 w-4" /></button>
                <button type="button" onClick={onClose} aria-label="Close assistant panel" className="p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"><X className="h-4 w-4" /></button>
              </div>
            </header>

            <div className="border-b border-[var(--border-subtle)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
              {readContextPreference(userId)
                ? 'Workspace context sharing is enabled in Settings. Relevant records may be sent with your messages.'
                : 'General chat only. Enable workspace context in Settings if you want the assistant to use your records.'}
              {' '}Messages are processed by the configured cloud AI provider.
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {visibleMessages.length === 0 && (
                <div className="mx-auto mt-12 max-w-sm text-center space-y-3">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--accent-primary)]"><Bot className="h-5 w-5" /></span>
                  <h3 className="text-base font-semibold">Think clearly. Act deliberately.</h3>
                  <p className="text-xs leading-5 text-[var(--text-muted)]">Ask ORYN to audit your records, find patterns, compare domains and decide what deserves attention. When shared records support it, answers can include interactive charts. Use one of these starting points:</p>
                  <div className="grid gap-1.5 text-left">
                    {ANALYTICAL_PROMPTS.map((prompt) => (
                      <button key={prompt} type="button" onClick={() => setDraft(prompt)} className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]">
                        {prompt}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[10px] text-[var(--text-muted)]">Task commands: “add task: …”, “study session: …”, or “mark done: …”.</p>
                </div>
              )}
              {visibleMessages.map((message, index) => (
                <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[88%] whitespace-pre-wrap px-3.5 py-3 text-sm leading-6 ${message.role === 'user' ? 'bg-[var(--accent-primary-soft)] border border-[var(--accent-primary)]/25 text-[var(--text-primary)]' : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]'}`}>{renderAssistantContent(message.content)}</div>
                </div>
              ))}
              {loading && <div className="text-xs text-[var(--text-muted)] animate-pulse">ORYN is thinking…</div>}
              {error && <p role="alert" className="text-xs text-[var(--semantic-danger)]">{error}</p>}
            </div>

            {!isSignedIn ? (
              <div className="border-t border-[var(--border-subtle)] p-4 space-y-2">
                <p className="text-xs text-[var(--text-muted)]">Sign in to authenticate your assistant session.</p>
                <button type="button" onClick={onSignIn} className="w-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm font-medium hover:border-[var(--accent-primary)]">Sign in with Google</button>
              </div>
            ) : (
              <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="border-t border-[var(--border-subtle)] p-3">
                <div className="flex items-end gap-2 border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 focus-within:border-[var(--accent-primary)]">
                  <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={2} maxLength={4000}
                    placeholder="Ask ORYN…" className="max-h-36 min-h-[44px] flex-1 resize-y bg-transparent px-1 py-1 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]" />
                  <button type="button" onClick={startDictation} title={listening ? 'Stop dictation' : 'Dictate a message'} aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
                    className={`mb-1 p-2 ${listening ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'}`}>{listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>
                  <button type="submit" disabled={!draft.trim() || loading} aria-label="Send message" className="mb-1 bg-[var(--accent-primary)] p-2 text-[var(--text-on-accent)] disabled:opacity-40"><ArrowUp className="h-4 w-4" /></button>
                </div>
                <p className="mt-2 text-[10px] text-[var(--text-muted)]">Dictated task commands can create or complete tasks after you submit them. Other voice requests are sent as chat.</p>
              </form>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
