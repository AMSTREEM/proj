import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { SemicircleSolarArc } from './VisualCharts';

type TimerMode = 'focus' | 'short' | 'long';
type AmbientPreset = 'off' | 'brown' | 'rain' | 'warm';

const MODE_SECONDS: Record<TimerMode, number> = {
  focus: 25 * 60,
  short: 5 * 60,
  long: 15 * 60,
};

interface FocusPomodoroWidgetProps {
  solarHour?: number;
  onChangeSolarHour?: (nextHour: number) => void;
  onResetSolarHour?: () => void;
  showSolarArc?: boolean;
}

export const FocusPomodoroWidget: React.FC<FocusPomodoroWidgetProps> = ({
  solarHour,
  onChangeSolarHour,
  onResetSolarHour,
  showSolarArc = false,
}) => {
  const [mode, setMode] = useState<TimerMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState<number>(MODE_SECONDS.focus);
  const [running, setRunning] = useState(false);
  const [ambient, setAmbient] = useState<AmbientPreset>('off');
  const [focusIntent, setFocusIntent] = useState('');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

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
    setSecondsLeft(MODE_SECONDS[nextMode]);
  };

  const totalSeconds = MODE_SECONDS[mode];
  const progressRatio = Math.max(0, Math.min(1, (totalSeconds - secondsLeft) / totalSeconds));
  const ringRadius = 24;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  return (
    <section
      aria-label="Focus Timer & Ambient Noise"
      className="space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-zinc-500 dark:text-[#71717A]">
          Focus Engine
        </span>
        <div className="flex items-center gap-0.5 border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] rounded-[2px] p-0.5">
          {(['focus', 'short', 'long'] as TimerMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => handleModeChange(m)}
              className={`px-2 py-0.5 font-mono text-[10px] font-medium rounded-[2px] transition-colors whitespace-nowrap ${
                mode === m
                  ? 'bg-zinc-900 text-white dark:bg-[#1C1C1F] dark:text-[#FAFAFA]'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA]'
              }`}
            >
              {m === 'focus' ? '25M' : m === 'short' ? '05M' : '15M'}
            </button>
          ))}
        </div>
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
                stroke="currentColor"
                strokeWidth="2"
                className="text-zinc-200 dark:text-[#18181B]"
              />
              <circle
                cx="30"
                cy="30"
                r={ringRadius}
                fill="none"
                stroke="#EF4444"
                strokeWidth="2"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500"
              />
            </svg>
            <span className="relative z-10 font-mono text-[9.5px] font-medium tabular-nums text-zinc-500 dark:text-[#71717A]">
              {Math.round(progressRatio * 100)}%
            </span>
          </div>

          <span
            data-testid="pomodoro-clock"
            className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-[#FAFAFA]"
          >
            {minutes}:{seconds}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            aria-label={running ? 'Pause focus timer' : 'Start focus timer'}
            className={`flex h-8 px-3 items-center gap-1.5 rounded-[3px] font-mono text-[11px] uppercase tracking-[0.06em] border transition-all ${
              running
                ? 'border-[#EF4444] bg-[#EF4444]/10 text-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.25)]'
                : 'border-[#EF4444] bg-[#09090B] text-[#FAFAFA] hover:shadow-[0_0_8px_rgba(239,68,68,0.25)]'
            }`}
          >
            {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 text-[#EF4444]" />}
            <span>{running ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(MODE_SECONDS[mode]);
            }}
            aria-label="Reset focus timer"
            className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-zinc-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] text-zinc-600 dark:text-[#A1A1AA] hover:text-zinc-950 dark:hover:text-[#FAFAFA] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <input
        type="text"
        aria-label="Current focus session target"
        value={focusIntent}
        onChange={(e) => setFocusIntent(e.target.value)}
        placeholder="Single target for this sprint..."
        className="w-full rounded-[2px] border border-zinc-200 dark:border-[#1F1F23] bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-900 dark:text-[#FAFAFA] placeholder:text-zinc-400 dark:placeholder:text-[#52525B] focus:outline-none focus:border-[#EF4444]"
      />

      {showSolarArc &&
        typeof solarHour === 'number' &&
        onChangeSolarHour &&
        onResetSolarHour && (
          <SemicircleSolarArc
            hourValue={solarHour}
            onChangeHour={onChangeSolarHour}
            onResetToNow={onResetSolarHour}
          />
        )}

      <div className="pt-2 border-t border-zinc-200 dark:border-[#141416] flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-zinc-500 dark:text-[#71717A]">
          {ambient === 'off' ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3 text-[#EF4444]" />}
          Audio
        </span>
        <div className="flex items-center gap-1">
          {(['off', 'brown', 'rain', 'warm'] as AmbientPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setAmbient(preset)}
              className={`px-1.5 py-0.5 font-mono text-[10px] rounded-[2px] uppercase tracking-[0.04em] transition-colors ${
                ambient === preset
                  ? 'border border-zinc-300 dark:border-[#27272A] bg-zinc-900 text-white dark:bg-[#141416] dark:text-[#FAFAFA]'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-[#71717A] dark:hover:text-[#FAFAFA]'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
