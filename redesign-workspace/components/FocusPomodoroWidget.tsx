import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { EASE_SETTLE, SPRING_SNAPPY } from '../utils/motionConfig';
import {
  AmbientSoundPreset,
  playFocusChime,
  sendBrowserNotification,
  TimeFormatMode,
} from '../utils/preferences';
import { LivePulseDot, SegmentedControl } from './MotionPrimitives';
import { SemicircleSolarArc } from './VisualCharts';
import { TaskItem } from '../types/os';

type TimerMode = 'focus' | 'short' | 'long';

interface FocusPomodoroWidgetProps {
  solarHour?: number;
  onChangeSolarHour?: (nextHour: number) => void;
  onResetSolarHour?: () => void;
  showSolarArc?: boolean;
  instanceId?: string;
  focusMinutes?: number;
  shortBreakMinutes?: number;
  longBreakMinutes?: number;
  autoAdvanceBreaks?: boolean;
  defaultAmbient?: AmbientSoundPreset;
  focusChimeEnabled?: boolean;
  browserAlertsEnabled?: boolean;
  timeFormat?: TimeFormatMode;
  tasks?: TaskItem[];
}

export const FocusPomodoroWidget: React.FC<FocusPomodoroWidgetProps> = ({
  solarHour,
  onChangeSolarHour,
  onResetSolarHour,
  showSolarArc = false,
  instanceId = 'overview',
  focusMinutes = 25,
  shortBreakMinutes = 5,
  longBreakMinutes = 15,
  autoAdvanceBreaks = false,
  defaultAmbient = 'off',
  focusChimeEnabled = true,
  browserAlertsEnabled = false,
  timeFormat = '24h',
  tasks = [],
}) => {
  const [focusPresetMinutes, setFocusPresetMinutes] = useState(focusMinutes);
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const modeSeconds = useMemo<Record<TimerMode, number>>(
    () => ({
      focus: Math.max(10, focusPresetMinutes) * 60,
      short: Math.max(3, shortBreakMinutes) * 60,
      long: Math.max(10, longBreakMinutes) * 60,
    }),
    [focusPresetMinutes, shortBreakMinutes, longBreakMinutes],
  );

  const durationSignature = `${modeSeconds.focus}:${modeSeconds.short}:${modeSeconds.long}`;
  const [timerState, setTimerState] = useState<{
    signature: string;
    mode: TimerMode;
    secondsLeft: number;
    running: boolean;
    hasStarted: boolean;
  }>(() => ({
    signature: durationSignature,
    mode: 'focus',
    secondsLeft: modeSeconds.focus,
    running: false,
    hasStarted: false,
  }));

  const [ambientChoice, setAmbientChoice] = useState<{
    base: AmbientSoundPreset;
    selected: AmbientSoundPreset;
  }>(() => ({
    base: defaultAmbient,
    selected: defaultAmbient,
  }));
  const [completedSprints, setCompletedSprints] = useState(0);
  const [focusIntent, setFocusIntent] = useState('');

  const ambient = ambientChoice.base === defaultAmbient ? ambientChoice.selected : defaultAmbient;
  const setAmbient = (next: AmbientSoundPreset) =>
    setAmbientChoice({ base: defaultAmbient, selected: next });

  // Derive synced idle duration when Settings updates minutes before a sprint starts
  const activeMode = timerState.mode;
  const running = timerState.running;
  const secondsLeft =
    !running && !timerState.hasStarted && timerState.signature !== durationSignature
      ? modeSeconds[activeMode]
      : timerState.secondsLeft;

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setTimerState((prev) => {
        if (!prev.running) return prev;
        if (prev.secondsLeft <= 1) {
          if (focusChimeEnabled) {
            playFocusChime();
          }
          if (browserAlertsEnabled) {
            sendBrowserNotification(
              prev.mode === 'focus' ? 'ORYN Focus Sprint Complete' : 'ORYN Break Complete',
              focusIntent.trim()
                ? `Completed: ${focusIntent.trim()}`
                : prev.mode === 'focus'
                  ? 'Time for a short recovery break.'
                  : 'Ready for the next focus sprint.',
            );
          }
          if (prev.mode === 'focus') {
            setCompletedSprints((count) => count + 1);
          }
          if (autoAdvanceBreaks && prev.mode === 'focus') {
            return {
              signature: durationSignature,
              mode: 'short',
              secondsLeft: modeSeconds.short,
              running: true,
              hasStarted: true,
            };
          }
          return {
            ...prev,
            signature: durationSignature,
            secondsLeft: 0,
            running: false,
            hasStarted: true,
          };
        }
        return {
          ...prev,
          secondsLeft: prev.secondsLeft - 1,
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    running,
    focusChimeEnabled,
    browserAlertsEnabled,
    autoAdvanceBreaks,
    focusIntent,
    durationSignature,
    modeSeconds.short,
  ]);

  const stopAudio = () => {
    try {
      sourceRef.current?.stop();
    } catch {
      // Ignore already stopped source
    }
    sourceRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    gainRef.current = null;
  };

  useEffect(() => {
    stopAudio();
    if (ambient === 'off') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);

      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        if (ambient === 'brown') {
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
          output[i] *= 2.5;
        } else if (ambient === 'rain') {
          output[i] = white * 0.25;
        } else {
          output[i] = Math.sin((i / ctx.sampleRate) * 2 * Math.PI * 110) * 0.08 + white * 0.05;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = ambient === 'rain' ? 1400 : ambient === 'brown' ? 420 : 620;

      const gain = ctx.createGain();
      gain.gain.value = 0.14;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(0);

      sourceRef.current = source;
      gainRef.current = gain;
    } catch {
      // Browser blocked autoplay or lacks Web Audio
    }

    return () => {
      stopAudio();
    };
  }, [ambient]);

  const handleFocusPreset = (minutes: number) => {
    setFocusPresetMinutes(minutes);
    setTimerState({ signature: `${minutes * 60}:${modeSeconds.short}:${modeSeconds.long}`, mode: 'focus', secondsLeft: minutes * 60, running: false, hasStarted: false });
  };

  const handleModeChange = (nextMode: TimerMode) => {
    setTimerState({
      signature: durationSignature,
      mode: nextMode,
      secondsLeft: modeSeconds[nextMode],
      running: false,
      hasStarted: false,
    });
  };

  const totalSeconds = modeSeconds[activeMode];
  const progressRatio = Math.max(0, Math.min(1, (totalSeconds - secondsLeft) / totalSeconds));
  const ringRadius = 25;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  return (
    <section aria-label="Focus Timer & Ambient Noise" className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-primary)]">
            Focus timer
          </span>
          {running && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--accent-primary)]">
              <LivePulseDot size="xs" />
              <span>Running</span>
            </span>
          )}
          {!running && completedSprints > 0 && (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--semantic-success)]">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {completedSprints} done
            </span>
          )}
        </div>
        <SegmentedControl
          layoutId={`pomodoro-mode-${instanceId}`}
          ariaLabel="Focus timer duration preset"
          value={activeMode}
          onChange={handleModeChange}
          options={[
            { id: 'focus', label: `${focusPresetMinutes}m` },
            { id: 'short', label: `${shortBreakMinutes}m` },
            { id: 'long', label: `${longBreakMinutes}m` },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative h-[68px] w-[68px] shrink-0 flex items-center justify-center">
            <svg
              className="absolute inset-0 h-[68px] w-[68px] -rotate-90"
              viewBox="0 0 60 60"
              aria-hidden="true"
              style={
                running
                  ? { filter: 'drop-shadow(0 0 6px var(--accent-primary-soft))' }
                  : undefined
              }
            >
              <circle
                cx="30"
                cy="30"
                r={ringRadius}
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="3.5"
              />
              <circle
                cx="30"
                cy="30"
                r={ringRadius}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                style={{
                  transition: `stroke-dashoffset 400ms cubic-bezier(${EASE_SETTLE.join(',')})`,
                }}
              />
            </svg>
            <span className="relative z-10 font-mono text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
              {Math.round(progressRatio * 100)}%
            </span>
          </div>

          <span
            data-testid="pomodoro-clock"
            className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]"
          >
            {minutes}:{seconds}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={() => {
              setTimerState((prev) => {
                const startSeconds =
                  !prev.running && prev.secondsLeft === 0
                    ? modeSeconds[prev.mode]
                    : !prev.running && !prev.hasStarted && prev.signature !== durationSignature
                      ? modeSeconds[prev.mode]
                      : prev.secondsLeft;
                return {
                  ...prev,
                  signature: durationSignature,
                  secondsLeft: startSeconds,
                  running: !prev.running,
                  hasStarted: true,
                };
              });
            }}
            aria-label={running ? 'Pause focus timer' : 'Start focus timer'}
            className={`flex h-8 cursor-pointer items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors ${
              running
                ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]'
            }`}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? 'Pause' : 'Start'}</span>
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={() =>
              setTimerState({
                signature: durationSignature,
                mode: activeMode,
                secondsLeft: modeSeconds[activeMode],
                running: false,
                hasStarted: false,
              })
            }
            aria-label="Reset focus timer"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </motion.button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">Focus</span>
          {[25, 50, 90].map((minutes) => (
            <button key={minutes} type="button" onClick={() => handleFocusPreset(minutes)} aria-pressed={focusPresetMinutes === minutes} className={`rounded border px-2 py-1 font-mono text-[11px] tabular-nums transition-colors ${focusPresetMinutes === minutes ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'}`}>
              {minutes}m
            </button>
          ))}
        </div>
        {tasks.length > 0 && (
          <label className="flex min-w-0 flex-1 items-center gap-2 text-[11px] text-[var(--text-muted)] sm:max-w-[260px]">
            <span className="shrink-0">Link task</span>
            <select aria-label="Link a task to this focus session" value={linkedTaskId} onChange={(event) => { const id = event.target.value; setLinkedTaskId(id); const task = tasks.find((item) => item.id === id); if (task) setFocusIntent(task.title); }} className="ui-input min-w-0 flex-1 px-2 py-1 text-[11px]">
              <option value="">Choose an open task…</option>
              {tasks.filter((task) => task.status !== 'done').map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-[var(--border-subtle)] pt-2">
        <span className="shrink-0 text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">Session timeline</span>
        <div className="flex flex-1 items-center gap-1.5" aria-label={`${completedSprints} completed focus rounds`}>
          {[0, 1, 2, 3].map((round) => <span key={round} title={`Focus round ${round + 1}${round < completedSprints ? ' completed' : round === completedSprints && running ? ' active' : ' pending'}`} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${round < completedSprints ? 'bg-[var(--accent-primary)]' : round === completedSprints && running ? 'animate-pulse bg-[var(--accent-primary)]' : 'bg-[var(--border-subtle)]'}`} />)}
        </div>
        <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{completedSprints}/4</span>
      </div>

      <input
        type="text"
        aria-label="Current focus session target"
        value={focusIntent}
        onChange={(e) => setFocusIntent(e.target.value)}
        placeholder="Target for this focus block"
        className="ui-input w-full px-2.5 py-1.5 text-xs"
      />

      {showSolarArc &&
        typeof solarHour === 'number' &&
        onChangeSolarHour &&
        onResetSolarHour && (
          <SemicircleSolarArc
            hourValue={solarHour}
            timeFormat={timeFormat}
            onChangeHour={onChangeSolarHour}
            onResetToNow={onResetSolarHour}
          />
        )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
        <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          {ambient === 'off' ? (
            <VolumeX className="h-3.5 w-3.5" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          )}
          Ambient
        </span>
        <SegmentedControl
          layoutId={`pomodoro-audio-${instanceId}`}
          ariaLabel="Ambient focus audio preset"
          value={ambient}
          onChange={setAmbient}
          options={[
            { id: 'off', label: 'Off' },
            { id: 'brown', label: 'Brown' },
            { id: 'rain', label: 'Rain' },
            { id: 'warm', label: 'Warm' },
          ]}
        />
      </div>
    </section>
  );
};
