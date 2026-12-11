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
      ? 'bg-[var(--bg-sunken)] rounded-[12px] squircle-surface'
      : variant === 'elevated'
        ? 'bg-[var(--bg-elevated)] rounded-[12px] squircle-surface'
        : 'bg-[var(--bg-surface)] rounded-[12px] squircle-surface'
    : variant === 'elevated'
      ? 'surface-elevated rounded-[12px] squircle-surface'
      : variant === 'floating'
        ? 'surface-floating rounded-[14px] squircle-panel'
        : variant === 'sunken'
          ? 'surface-sunken rounded-[12px] squircle-surface'
          : 'surface-card rounded-[12px] squircle-surface';

  const padCls =
    padding === 'none'
      ? ''
      : padding === 'sm'
        ? 'p-2.5'
        : padding === 'lg'
          ? 'p-4'
          : 'p-3';

  return (
    <div className={`${variantCls} ${padCls} ${className}`} {...rest}>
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
      ? 'px-2 py-1 text-[10px] rounded-[10px] gap-1.5'
      : size === 'md'
        ? 'px-3.5 py-1.5 text-[11px] rounded-[10px] gap-2'
        : 'px-2.5 py-1.5 text-[11px] rounded-[10px] gap-1.5';

  const variantCls =
    variant === 'primary'
      ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)] border border-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] hover:border-[var(--accent-primary-hover)] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_1px_rgba(17,17,17,0.08)] font-medium'
      : variant === 'danger'
        ? 'bg-[var(--bg-surface)] text-[var(--semantic-danger)] border border-[var(--semantic-danger)]/45 hover:bg-[var(--semantic-danger)] hover:text-white shadow-[var(--shadow-surface)] font-medium'
        : variant === 'ghost'
          ? 'bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] shadow-none font-medium'
          : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] shadow-[var(--shadow-surface)] font-medium';

  return (
    <motion.button
      type={type}
      whileTap={{ scale: 0.985 }}
      transition={SPRING_SNAPPY}
      className={`oryn-action-button squircle-control font-mono tabular-nums inline-flex items-center justify-center whitespace-nowrap transition-colors disabled:opacity-45 disabled:pointer-events-none ${sizeCls} ${variantCls} ${className}`}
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
    <div className={`oryn-section-header flex flex-wrap items-center justify-between gap-2 ${className}`}>
      <div className="min-w-0 flex items-center gap-2">
        {icon && (
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[10px] squircle-control border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] shadow-[var(--surface-highlight)]">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="font-display text-[19px] font-normal tracking-[-0.025em] text-[var(--text-primary)] leading-tight [text-wrap:balance]">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {rightSlot && <div className="flex items-center gap-1.5 shrink-0">{rightSlot}</div>}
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
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            className={`pointer-events-none fixed lg:absolute z-50 whitespace-nowrap rounded-[10px] squircle-control border border-[var(--border-default)] bg-[var(--bg-floating)] shadow-[var(--shadow-floating)] px-2.5 py-1 font-mono text-[10px] font-medium tabular-nums text-[var(--text-primary)] ${posCls}`}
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
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] squircle-control border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-surface)] font-mono text-[11px] font-medium tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap"
      >
        <span
          className="h-2.5 w-2.5 rounded-[4px] border border-[var(--border-strong)] shrink-0"
          style={{ backgroundColor: current.swatches.canvas }}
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
            initial={{ opacity: 0, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 2 }}
            transition={SPRING_SNAPPY}
            className="surface-floating absolute right-0 mt-1.5 w-64 rounded-[12px] squircle-surface border border-[var(--border-default)] bg-[var(--bg-floating)] p-1.5 z-50 space-y-1"
          >
            <p className="px-2 py-1 ui-section-label">
              Palette
            </p>
            <div className="space-y-1 border-t border-[var(--border-subtle)] pt-1.5">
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
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[10px] squircle-control border text-left transition-colors ${
                      selected
                        ? 'bg-[var(--bg-elevated)] border-[var(--border-default)] shadow-[var(--surface-highlight)] text-[var(--text-primary)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-default)]"
                        style={{ backgroundColor: preset.swatches.canvas }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-[2px]"
                          style={{ backgroundColor: preset.swatches.accent }}
                        />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-mono text-[11px] font-medium text-[var(--text-primary)]">
                          {preset.label}
                        </span>
                        <span className="block text-[10px] text-[var(--text-muted)] capitalize">
                          {preset.polarity}
                        </span>
                      </span>
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 text-[var(--text-primary)] shrink-0" />}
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
      className={`surface-card flex flex-col items-center justify-center text-center rounded-[12px] squircle-surface border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-5 ${className}`}
    >
      {icon && (
        <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-[10px] squircle-control border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--surface-highlight)] text-[var(--text-muted)]">
          {icon}
        </div>
      )}
      <p className="font-display text-base text-[var(--text-primary)] [text-wrap:balance]">{title}</p>
      {description && (
        <p className="mt-1 max-w-xs text-[11px] text-[var(--text-muted)] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-2.5 flex items-center gap-1.5">{action}</div>}
    </div>
  );
};

interface KeycapProps {
  children: React.ReactNode;
  tone?: 'surface' | 'accent';
  className?: string;
}

export const Keycap: React.FC<KeycapProps> = ({
  children,
  tone = 'surface',
  className = '',
}) => {
  const toneCls =
    tone === 'accent'
      ? 'border-white/30 bg-white/15 text-white shadow-none'
      : 'border-[var(--border-default)] bg-[var(--bg-sunken)] text-[var(--text-muted)] shadow-[inset_0_-1px_0_var(--border-subtle)]';

  return (
    <kbd
      className={`inline-flex items-center justify-center rounded-[5px] border px-1.5 py-[3px] font-mono text-[10px] font-medium leading-none tabular-nums shrink-0 ${toneCls} ${className}`}
    >
      {children}
    </kbd>
  );
};

interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-[8px] border border-[var(--border-subtle)]/60 bg-[var(--bg-sunken)] ${className}`}
  />
);

export const CommandCenterSkeleton: React.FC = () => (
  <div
    role="status"
    aria-label="Loading workspace overview"
    className="oryn-module oryn-module--today space-y-3.5"
  >
    <div className="grid grid-cols-1 lg:grid-cols-[1.28fr_1fr] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
      <div className="p-4 sm:p-5 space-y-3">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-3 w-64" />
        <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center gap-2">
          <Skeleton className="h-2.5 flex-1" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>
      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--border-subtle)]">
        {[0, 1, 2, 3].map((slot) => (
          <div key={slot} className="p-3.5 space-y-2.5">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-2.5 w-24" />
          </div>
        ))}
      </div>
    </div>

    <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
      <div className="lg:col-span-8 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-7 w-64" />
        </div>
        <Skeleton className="h-9 w-full" />
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center justify-between gap-3 py-1.5">
            <div className="flex items-center gap-2.5 flex-1">
              <Skeleton className="h-4 w-4 rounded-[5px]" />
              <Skeleton className="h-3.5 w-3/5" />
            </div>
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
      <div className="lg:col-span-4 p-4 space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    </div>
  </div>
);

export const ModuleWorkspaceSkeleton: React.FC = () => (
  <div
    role="status"
    aria-label="Loading module workspace"
    className="space-y-3.5"
  >
    <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-7 w-52" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-28" />
      </div>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
      {[0, 1, 2].map((col) => (
        <div
          key={col}
          className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5"
        >
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-2.5 w-32" />
        </div>
      ))}
    </div>
    <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex items-center justify-between gap-3">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  </div>
);

