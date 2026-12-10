import React, { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SPRING_SNAPPY } from '../utils/motionConfig';
import { getThemePreset, THEME_PRESETS, ThemeVariant } from '../utils/themeTokens';

interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'floating' | 'sunken';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  flush?: boolean;
}

export const Surface: React.FC<SurfaceProps> = ({
  variant = 'default',
  padding = 'md',
  flush = false,
  className = '',
  children,
  ...rest
}) => {
  const variantCls = flush
    ? variant === 'sunken'
      ? 'bg-[var(--bg-sunken)]'
      : variant === 'elevated'
        ? 'bg-[var(--bg-elevated)]'
        : 'bg-[var(--bg-surface)]'
    : variant === 'elevated'
      ? 'surface-elevated'
      : variant === 'floating'
        ? 'surface-floating'
        : variant === 'sunken'
          ? 'bg-[var(--bg-sunken)] border border-[var(--border-subtle)]'
          : 'surface-card';

  const padCls =
    padding === 'none'
      ? ''
      : padding === 'sm'
        ? 'p-3'
        : padding === 'lg'
          ? 'p-5'
          : 'p-4';

  const radiusCls = flush ? 'rounded-none' : 'oryn-surface-frame';

  return (
    <div className={`${radiusCls} ${variantCls} ${padCls} ${className}`} {...rest}>
      {children}
    </div>
  );
};

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md';
}

export const ActionButton: React.FC<ActionButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const sizeCls =
    size === 'xs'
      ? 'px-2 py-1 text-[11px] rounded gap-1.5'
      : size === 'md'
        ? 'px-3.5 py-1.5 text-xs rounded-md gap-1.5'
        : 'px-2.5 py-1.5 text-xs rounded gap-1.5';

  const variantCls =
    variant === 'primary'
      ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)] border border-transparent hover:bg-[var(--accent-primary-hover)] font-medium'
      : variant === 'danger'
        ? 'bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)] border border-[var(--semantic-danger)]/35 hover:bg-[var(--semantic-danger)] hover:text-white font-medium'
        : variant === 'ghost'
          ? 'bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] font-medium'
          : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] font-medium';

  return (
    <motion.button
      type={type}
      whileTap={{ scale: 0.98 }}
      transition={SPRING_SNAPPY}
      className={`oryn-action-button inline-flex items-center justify-center whitespace-nowrap transition-colors disabled:opacity-50 disabled:pointer-events-none ${sizeCls} ${variantCls} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
};

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  accentColor?: string;
  icon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  icon,
  rightSlot,
  className = '',
}) => {
  return (
    <div className={`oryn-section-header flex flex-wrap items-center justify-between gap-2.5 ${className}`}>
      <div className="min-w-0 flex items-center gap-2">
        {icon && <span className="text-[var(--text-muted)] shrink-0">{icon}</span>}
        <div className="min-w-0">
          <h2 className="font-display text-[15px] font-semibold tracking-[-0.025em] text-[var(--text-primary)] leading-snug">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
    </div>
  );
};

interface TooltipProps {
  content: string;
  children: React.ReactNode;
  side?: 'right' | 'top' | 'bottom';
  disabled?: boolean;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  side = 'right',
  disabled = false,
}) => {
  const [visible, setVisible] = useState(false);

  if (disabled) return <>{children}</>;

  const posCls =
    side === 'right'
      ? 'left-full ml-2 top-1/2 -translate-y-1/2'
      : side === 'top'
        ? 'bottom-full mb-1.5 left-1/2 -translate-x-1/2'
        : 'top-full mt-1.5 left-1/2 -translate-x-1/2';

  return (
    <div
      className="relative flex items-center"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      <AnimatePresence>
        {visible && (
          <motion.span
            role="tooltip"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.1 }}
            className={`pointer-events-none fixed lg:absolute z-50 whitespace-nowrap rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] ${posCls}`}
            style={{ boxShadow: 'var(--shadow-floating)' }}
          >
            {content}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
};

interface ThemeSwitcherProps {
  value: ThemeVariant;
  onChange: (next: ThemeVariant) => void;
  compact?: boolean;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const current = getThemePreset(value);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Appearance theme: ${current.label}`}
        title={`Theme: ${current.label}`}
        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
      >
        <span
          className="h-2.5 w-2.5 rounded-xs border border-black/20 shrink-0"
          style={{ backgroundColor: current.swatches.accent }}
          aria-hidden="true"
        />
        {!compact && <span className="hidden md:inline">{current.label}</span>}
        <Palette className="h-3.5 w-3.5 text-[var(--text-muted)] md:hidden" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label="Select workspace theme"
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={SPRING_SNAPPY}
            style={{ boxShadow: 'var(--shadow-popover)' }}
            className="absolute right-0 mt-1.5 w-64 rounded-md border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1 z-50"
          >
            <p className="px-2 py-1 ui-section-label">
              Workspace Theme
            </p>
            <div className="space-y-0.5">
              {THEME_PRESETS.map((preset) => {
                const selected = preset.id === value;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(preset.id);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-2 py-1.5 rounded text-left transition-colors ${
                      selected
                        ? 'bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--border-default)]"
                        style={{ backgroundColor: preset.swatches.canvas }}
                      >
                        <span
                          className="h-2 w-2 rounded-xs"
                          style={{ backgroundColor: preset.swatches.accent }}
                        />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-[var(--text-primary)]">
                          {preset.label}
                        </span>
                        <span className="block text-[10px] text-[var(--text-muted)] capitalize">
                          {preset.polarity} mode
                        </span>
                      </span>
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center rounded-md border border-dashed border-[var(--border-default)] bg-[var(--bg-sunken)]/50 px-5 py-7 ${className}`}
    >
      {icon && (
        <div className="mb-2 flex h-8 w-8 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
          {icon}
        </div>
      )}
      <p className="text-xs font-medium text-[var(--text-primary)]">{title}</p>
      {description && (
        <p className="mt-1 max-w-xs text-[11px] text-[var(--text-muted)] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
};
