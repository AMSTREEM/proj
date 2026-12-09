import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BAR_TRANSITION, EASE_SETTLE, SPRING_SNAPPY } from '../utils/motionConfig';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  ariaLabel?: string;
  className?: string;
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  className = '',
  fullWidth = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5 ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`relative px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 ${
              fullWidth ? 'flex-1 text-center' : ''
            } ${
              active
                ? 'text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_SNAPPY}
                aria-hidden="true"
                className="absolute inset-0 rounded bg-[var(--bg-surface)] border border-[var(--border-default)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center">
              <span>{opt.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface TactileCheckboxProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

export const TactileCheckbox: React.FC<TactileCheckboxProps> = ({
  checked,
  onToggle,
  ariaLabel,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 'h-4 w-4' : 'h-[17px] w-[17px]';
  return (
    <motion.button
      type="button"
      onClick={onToggle}
      aria-label={ariaLabel}
      aria-pressed={checked}
      whileTap={{ scale: 0.9 }}
      transition={SPRING_SNAPPY}
      className={`relative flex ${dim} shrink-0 items-center justify-center rounded border transition-colors ${
        checked
          ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-on-accent)]'
          : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)]'
      }`}
    >
      <AnimatePresence initial={false}>
        {checked && (
          <motion.svg
            key="check"
            viewBox="0 0 12 12"
            className="h-2.5 w-2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.14, ease: EASE_SETTLE }}
          >
            <motion.path
              d="M2.5 6.2L4.9 8.6L9.6 3.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.18, ease: EASE_SETTLE }}
            />
          </motion.svg>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

interface CollapsiblePanelProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}

export const CollapsiblePanel: React.FC<CollapsiblePanelProps> = ({
  open,
  children,
  className = '',
}) => {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.18, ease: EASE_SETTLE }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface MotionProgressBarProps {
  percent: number;
  accent?: 'crimson' | 'neutral' | 'success' | 'student' | 'agency' | 'warning';
  heightClass?: string;
  title?: string;
}

export const MotionProgressBar: React.FC<MotionProgressBarProps> = ({
  percent,
  accent = 'crimson',
  heightClass = 'h-1',
  title,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const fillColor =
    accent === 'neutral'
      ? 'bg-[var(--text-primary)]'
      : accent === 'success'
        ? 'bg-[var(--semantic-success)]'
        : accent === 'student'
          ? 'bg-[var(--domain-student)]'
          : accent === 'agency'
            ? 'bg-[var(--domain-agency)]'
            : accent === 'warning'
              ? 'bg-[var(--semantic-warning)]'
              : 'bg-[var(--accent-primary)]';

  return (
    <div
      title={title}
      className={`${heightClass} w-full rounded-xs bg-[var(--bg-sunken)] overflow-hidden`}
    >
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={BAR_TRANSITION}
        style={{ transformOrigin: 'left center' }}
        className={`h-full w-full rounded-xs ${fillColor}`}
      />
    </div>
  );
};
