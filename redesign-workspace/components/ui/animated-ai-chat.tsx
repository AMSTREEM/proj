"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, AudioLines, Check, Command, Mic, MicOff, Sparkles } from "lucide-react";

type CommandSuggestion = {
  label: string;
  description: string;
  prefix: string;
};

const COMMANDS: CommandSuggestion[] = [
  { label: "Add task", description: "Create a task in the right area", prefix: "/add task " },
  { label: "Study session", description: "Create an academic study task", prefix: "/study session " },
  { label: "Complete task", description: "Mark an existing task as done", prefix: "/mark done " },
  { label: "Rename task", description: "Change an existing task title", prefix: "/rename task " },
  { label: "Reschedule task", description: "Move a task to YYYY-MM-DD", prefix: "/reschedule task " },
  { label: "Set task priority", description: "Set priority to urgent, high, normal or quick", prefix: "/set task priority " },
  { label: "Delete task", description: "Delete a task after confirmation", prefix: "/delete task " },
];

export interface AnimatedAIChatProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onDictate: () => void;
  loading?: boolean;
  listening?: boolean;
  placeholder?: string;
}

export function AnimatedAIChat({
  value,
  onChange,
  onSubmit,
  onDictate,
  loading = false,
  listening = false,
  placeholder = "Ask ORYN anything, or tell it what to do…",
}: AnimatedAIChatProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const paletteRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const [activeCommand, setActiveCommand] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const resizeTextarea = useCallback(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = `${Math.min(Math.max(node.scrollHeight, 48), 160)}px`;
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [value, resizeTextarea]);

  useEffect(() => {
    const isCommand = value === "/" || (value.startsWith("/") && !value.slice(1).includes(" ") && !value.includes("\n"));
    setPaletteOpen(isCommand);
    if (isCommand) {
      const query = value.slice(1).toLowerCase();
      const match = COMMANDS.findIndex((command) =>
        command.prefix.slice(1).trimEnd().toLowerCase().startsWith(query.trimEnd()),
      );
      setActiveCommand(match >= 0 ? match : 0);
    }
  }, [value]);

  useEffect(() => {
    if (!paletteOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!paletteRef.current?.contains(event.target as Node)) setPaletteOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [paletteOpen]);

  const chooseCommand = (command: CommandSuggestion) => {
    onChange(command.prefix);
    setPaletteOpen(false);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (paletteOpen) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveCommand((current) => (current + 1) % COMMANDS.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveCommand((current) => (current - 1 + COMMANDS.length) % COMMANDS.length);
      } else if ((event.key === "Tab" || event.key === "Enter") && !event.shiftKey) {
        event.preventDefault();
        chooseCommand(COMMANDS[activeCommand]);
      } else if (event.key === "Escape") {
        setPaletteOpen(false);
      }
      return;
    }

    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (value.trim() && !loading) onSubmit();
    }
  };

  return (
    <div className="relative border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <AnimatePresence>
        {paletteOpen && (
          <motion.div
            ref={paletteRef}
            role="listbox"
            aria-label="ORYN commands"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute bottom-[calc(100%-4px)] left-3 right-3 z-30 overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-floating)] shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
              <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                <Command className="h-3 w-3" /> Workspace commands
              </span>
              <span className="text-[10px] text-[var(--text-faint)]">↑ ↓ navigate · ↵ select</span>
            </div>
            <div className="max-h-64 overflow-y-auto p-1">
              {COMMANDS.map((command, index) => (
                <button
                  key={command.prefix}
                  type="button"
                  role="option"
                  aria-selected={activeCommand === index}
                  onMouseEnter={() => setActiveCommand(index)}
                  onClick={() => chooseCommand(command)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${activeCommand === index ? "bg-[var(--accent-primary-soft)] text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"}`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium">{command.label}</span>
                    <span className="mt-0.5 block truncate text-[10px] text-[var(--text-muted)]">{command.description}</span>
                  </span>
                  {activeCommand === index && <Check className="h-3.5 w-3.5 text-[var(--accent-primary)]" />}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim() && !loading) onSubmit();
        }}
        className={`relative overflow-hidden rounded-2xl border bg-[var(--bg-elevated)] shadow-[var(--shadow-sm)] transition-all duration-200 ${focused ? "border-[var(--accent-primary-border)] shadow-[0_0_0_3px_var(--accent-primary-soft)]" : "border-[var(--border-default)] hover:border-[var(--border-strong)]"}`}
      >
        <div className="flex items-center gap-2 px-3 pt-3">
          <motion.span
            animate={{ rotate: focused ? [0, -8, 0] : 0, scale: focused ? 1.06 : 1 }}
            transition={{ duration: 0.35 }}
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </motion.span>
          <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-faint)]">Message ORYN</span>
          <span className="ml-auto flex items-center gap-1 text-[10px] text-[var(--text-faint)]">
            <AudioLines className="h-3 w-3" /> AI workspace
          </span>
        </div>

        <textarea
          ref={textareaRef}
          aria-label="Ask ORYN about workspace records or enter a command"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          rows={2}
          maxLength={4000}
          placeholder={placeholder}
          className="block max-h-40 min-h-[52px] w-full resize-none bg-transparent px-3 pb-2 pt-2.5 text-[13px] leading-relaxed text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-2.5 py-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveCommand(0);
                setPaletteOpen(true);
                textareaRef.current?.focus();
              }}
              title="Browse workspace commands"
              aria-label="Browse workspace commands"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Command className="h-3.5 w-3.5" /> Commands
            </button>
            <button
              type="button"
              onClick={onDictate}
              title={listening ? "Stop voice dictation" : "Dictate a message"}
              aria-label={listening ? "Stop voice dictation" : "Start voice dictation"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${listening ? "bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)]" : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"}`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-[10px] text-[var(--text-faint)] sm:inline">Shift + Enter for newline</span>
            <motion.button
              type="submit"
              whileHover={value.trim() && !loading ? { scale: 1.04, y: -1 } : undefined}
              whileTap={{ scale: 0.94 }}
              disabled={!value.trim() || loading}
              aria-label="Send message"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 text-[11px] font-semibold text-[var(--text-on-accent)] transition-opacity disabled:cursor-not-allowed disabled:opacity-35"
            >
              {loading ? <motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}><Sparkles className="h-3.5 w-3.5" /></motion.span> : <ArrowUp className="h-3.5 w-3.5" />}
              <span>{loading ? "Thinking" : "Send"}</span>
            </motion.button>
          </div>
        </div>
      </form>
      <p className="mt-2 px-1 text-[10px] text-[var(--text-faint)]">Enter to send · Start with <span className="font-mono text-[var(--text-muted)]">/</span> for actions ORYN can perform.</p>
    </div>
  );
}
