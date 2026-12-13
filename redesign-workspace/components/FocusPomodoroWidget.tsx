import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { EASE_SETTLE, isReducedMotionActive, SPRING_SNAPPY, SPRINGS } from '../utils/motionConfig';
import {
  AmbientSoundPreset,
  playFocusChime,
  sendBrowserNotification,
  TimeFormatMode,
} from '../utils/preferences';
import { SegmentedControl } from './MotionPrimitives';
import { SemicircleSolarArc } from './VisualCharts';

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
}) => {
  const modeSeconds = useMemo<Record<TimerMode, number>>(
    () => ({
      focus: Math.max(10, focusMinutes) * 60,
      short: Math.max(3, shortBreakMinutes) * 60,
      long: Math.max(10, longBreakMinutes) * 60,
    }),
    [focusMinutes, shortBreakMinutes, longBreakMinutes],
  );

  const [mode, setMode] = useState<TimerMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState<number>(modeSeconds.focus);
  const [running, setRunning] = useState(false);
  const [ambient, setAmbient] = useState<AmbientSoundPreset>(defaultAmbient);
  const [focusIntent, setFocusIntent] = useState('');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const completionHandledRef = useRef(false);
  const progressCircleRef = useRef<SVGCircleElement | null>(null);
  const percentLabelRef = useRef<HTMLSpanElement | null>(null);

  // Sync duration updates from Settings when idle
  useEffect(() => {
    if (!running) {
      setSecondsLeft(modeSeconds[mode]);
    }
  }, [modeSeconds, mode, running]);

  // Sync default ambient preference when changed in Settings
  useEffect(() => {
    setAmbient(defaultAmbient);
  }, [defaultAmbient]);

  useEffect(() => {
    if (!running) return;
    completionHandledRef.current = false;
    const totalMs = modeSeconds[mode] * 1000;
    const startMsRemaining = secondsLeft * 1000;
    const endTime = performance.now() + startMsRemaining;
    const ringCircumference = 2 * Math.PI * 24;
    let lastWholeSec = secondsLeft;
    let rafId = 0;

    const frame = (now: number) => {
      const remainingMs = Math.max(0, endTime - now);
      const ratio = totalMs > 0 ? Math.max(0, Math.min(1, (totalMs - remainingMs) / totalMs)) : 0;

      if (!isReducedMotionActive() && progressCircleRef.current) {
        progressCircleRef.current.style.strokeDashoffset = String(ringCircumference * (1 - ratio));
      }
      if (percentLabelRef.current) {
        percentLabelRef.current.textContent = `${Math.round(ratio * 100)}%`;
      }

      const nextWholeSec = Math.ceil(remainingMs / 1000);
      if (nextWholeSec !== lastWholeSec) {
        lastWholeSec = nextWholeSec;
        if (nextWholeSec <= 0) {
          setSecondsLeft(0);
          setRunning(false);
          return;
        }
        setSecondsLeft(nextWholeSec);
      }

      if (remainingMs > 0) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
    // Intentionally start/stop rAF only when running/mode changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, mode, modeSeconds]);

  useEffect(() => {
    if (secondsLeft !== 0 || running || completionHandledRef.current) return;
    completionHandledRef.current = true;
    if (focusChimeEnabled) {
      playFocusChime();
    }
    if (browserAlertsEnabled) {
      sendBrowserNotification(
        mode === 'focus' ? 'ORYN Focus Sprint Complete' : 'ORYN Break Complete',
        focusIntent.trim()
          ? `Completed: ${focusIntent.trim()}`
          : mode === 'focus'
            ? 'Time for a short recovery break.'
            : 'Ready for the next focus sprint.',
      );
    }
    if (autoAdvanceBreaks && mode === 'focus') {
      setMode('short');
      setSecondsLeft(modeSeconds.short);
      setRunning(true);
    }
  }, [
    secondsLeft,
    running,
    focusChimeEnabled,
    browserAlertsEnabled,
    autoAdvanceBreaks,
    mode,
    focusIntent,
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

  const handleModeChange = (nextMode: TimerMode) => {
    setRunning(false);
    setMode(nextMode);
    setSecondsLeft(modeSeconds[nextMode]);
  };

  const totalSeconds = modeSeconds[mode];
  const progressRatio = Math.max(0, Math.min(1, (totalSeconds - secondsLeft) / totalSeconds));
  const ringRadius = 24;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  return (
    <section aria-label="Focus Timer & Ambient Noise" className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-primary)]">
          Focus timer
        </span>
        <SegmentedControl
          layoutId={`pomodoro-mode-${instanceId}`}
          ariaLabel="Focus timer duration preset"
          value={mode}
          onChange={handleModeChange}
          options={[
            { id: 'focus', label: `${focusMinutes}m` },
            { id: 'short', label: `${shortBreakMinutes}m` },
            { id: 'long', label: `${longBreakMinutes}m` },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative h-12 w-12 shrink-0 flex items-center justify-center">
            <svg className="absolute inset-0 h-12 w-12 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
              <circle
                cx="30"
                cy="30"
                r={ringRadius}
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="3"
              />
              <circle
                ref={progressCircleRef}
                cx="30"
                cy="30"
                r={ringRadius}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                style={{
                  transition: running
                    ? 'none'
                    : `stroke-dashoffset 320ms cubic-bezier(${EASE_SETTLE.join(',')})`,
                }}
              />
            </svg>
            <span
              ref={percentLabelRef}
              className="relative z-10 font-mono text-[11px] font-medium tabular-nums text-[var(--text-muted)]"
            >
              {Math.round(progressRatio * 100)}%
            </span>
          </div>

          <span
            data-testid="pomodoro-clock"
            className="min-w-[5.2ch] font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]"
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
              if (!running && secondsLeft === 0) {
                setSecondsLeft(modeSeconds[mode]);
              }
              setRunning((r) => !r);
            }}
            aria-label={running ? 'Pause focus timer' : 'Start focus timer'}
            className={`flex h-8 min-w-[76px] px-2.5 items-center justify-center gap-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
              running
                ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'border-transparent bg-[var(--accent-primary)] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={running ? 'pause' : 'start'}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={SPRINGS.press}
                className="inline-flex items-center gap-1.5"
              >
                {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{running ? 'Pause' : 'Start'}</span>
              </motion.span>
            </AnimatePresence>
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={() => {
              setRunning(false);
              setSecondsLeft(modeSeconds[mode]);
            }}
            aria-label="Reset focus timer"
            className="flex h-8 w-8 items-center justify-center rounded border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </motion.button>
        </div>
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

      <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          {ambient === 'off' ? (
            <VolumeX className="h-3.5 w-3.5" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-[var(--text-primary)]" />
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
