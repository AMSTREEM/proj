import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, Bot, Mic, MicOff, Trash2, X } from 'lucide-react';
import { auth } from '../firebase';
import { TaskItem, WorkspaceData } from '../types/os';
import { makeSafeId } from '../utils/osLogic';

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
  isSignedIn: boolean;
  userId: string | null;
  onSignIn: () => void;
  onAddTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
}

const readContextPreference = (userId: string | null) => {
  try {
    const raw = localStorage.getItem(`oryn_preferences_v1:${userId || 'local'}`);
    return raw ? JSON.parse(raw).shareWorkspaceContext === true : false;
  } catch { return false; }
};

export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  open, onClose, workspaceData, isSignedIn, userId, onSignIn, onAddTask, onToggleTask,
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
      const includeWorkspaceContext = readContextPreference(userId);
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          message: content,
          history: previous.slice(-8),
          includeWorkspaceContext,
          ...(includeWorkspaceContext ? { workspaceContext: workspaceData } : {}),
        }),
      });
      const payload = await response.json() as { response?: string; provider?: string; error?: string };
      if (!response.ok || !payload.response) throw new Error(payload.error || 'The assistant could not respond.');
      setProvider(payload.provider || '');
      setMessages((current) => [...current, { role: 'assistant', content: payload.response! }]);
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
    recognition.lang = 'en-US';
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
            transition={{ duration: 0.2 }} className="relative flex h-full w-full max-w-[520px] flex-col border-l border-[var(--border-default)] bg-[var(--bg-canvas)] shadow-2xl">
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
                  <p className="text-xs leading-5 text-[var(--text-muted)]">Ask for help planning your day or reviewing your progress. You can also use commands: “add task: …”, “study session: …”, or “mark done: …”.</p>
                </div>
              )}
              {visibleMessages.map((message, index) => (
                <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[88%] whitespace-pre-wrap px-3.5 py-3 text-sm leading-6 ${message.role === 'user' ? 'bg-[var(--accent-primary-soft)] border border-[var(--accent-primary)]/25 text-[var(--text-primary)]' : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]'}`}>{message.content}</div>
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
