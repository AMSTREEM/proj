import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, Bot, Mic, MicOff, X } from 'lucide-react';
import { auth } from '../firebase';
import { WorkspaceData } from '../types/os';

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
  onSignIn: () => void;
}

const readContextPreference = () => {
  try {
    const raw = localStorage.getItem('oryn_preferences_v1');
    return raw ? JSON.parse(raw).shareWorkspaceContext === true : false;
  } catch { return false; }
};

export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  open, onClose, workspaceData, isSignedIn, onSignIn,
}) => {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [provider, setProvider] = useState('');
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const sendMessage = async () => {
    const content = draft.trim();
    if (!content || loading) return;
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setError('Sign in with Google to use your private assistant.');
      return;
    }
    const previous = messages;
    setMessages((current) => [...current, { role: 'user', content }]);
    setDraft('');
    setError('');
    setLoading(true);
    try {
      const token = await currentUser.getIdToken();
      const includeWorkspaceContext = readContextPreference();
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
                <div className="min-w-0"><h2 className="text-sm font-semibold">ORYN Intelligence</h2><p className="text-[11px] text-[var(--text-muted)]">{provider ? `Connected · ${provider}` : 'Private workspace assistant'}</p></div>
              </div>
              <button type="button" onClick={onClose} aria-label="Close assistant panel" className="p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"><X className="h-4 w-4" /></button>
            </header>

            <div className="border-b border-[var(--border-subtle)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
              {readContextPreference()
                ? 'Workspace context sharing is enabled in Settings. Relevant records may be sent with your messages.'
                : 'General chat only. Enable workspace context in Settings if you want the assistant to use your records.'}
              {' '}Messages are processed by the configured cloud AI provider.
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {messages.length === 0 && (
                <div className="mx-auto mt-12 max-w-sm text-center space-y-3">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--accent-primary)]"><Bot className="h-5 w-5" /></span>
                  <h3 className="text-base font-semibold">Think clearly. Act deliberately.</h3>
                  <p className="text-xs leading-5 text-[var(--text-muted)]">Ask for help planning your day, reviewing a project, understanding your progress or thinking through a decision. The assistant cannot make changes to your records yet.</p>
                </div>
              )}
              {messages.map((message, index) => (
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
                <p className="mt-2 text-[10px] text-[var(--text-muted)]">Voice input is dictation only. ORYN does not execute workspace changes in this version.</p>
              </form>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
