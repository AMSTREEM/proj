import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MoreHorizontal,
  Palette,
  Star,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DomainType, TaskPriority, TaskStatus } from '../types/os';
import { SPRINGS } from '../utils/motionConfig';
import { getThemePreset, THEME_PRESETS, ThemeVariant } from '../utils/themeTokens';
import {
  DOMAIN_ENTITY_TONE,
  EntityTone,
  formatPlatformShortcut,
  getAvatarTone,
  getInitials,
} from '../utils/workspaceUiHelpers';

type SurfaceVariant = 'default' | 'elevated' | 'floating' | 'sunken' | 'recessed';

const SURFACE_VARIANT_CLASS: Record<SurfaceVariant, string> = {
  default: 'oryn-surface bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[6px]',
  elevated: 'oryn-surface oryn-lift bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-[6px]',
  floating: 'oryn-surface bg-[var(--bg-floating)] border border-[var(--border-default)] rounded-[8px] shadow-[var(--shadow-lg)]',
  sunken: 'bg-[var(--bg-sunken)] border border-[var(--border-subtle)] rounded-[6px]',
  recessed: 'bg-[var(--bg-sunken)] border border-[var(--border-subtle)] rounded-[6px]',
};

const SURFACE_FLUSH_CLASS: Record<SurfaceVariant, string> = {
  default: 'bg-[var(--bg-surface)] rounded-[6px]',
  elevated: 'bg-[var(--bg-surface)] rounded-[6px]',
  floating: 'bg-[var(--bg-floating)] rounded-[8px]',
  sunken: 'bg-[var(--bg-sunken)] rounded-[6px]',
  recessed: 'bg-[var(--bg-sunken)] rounded-[6px]',
};

const SURFACE_PAD_CLASS = {
  none: '',
  sm: 'p-3',
  md: 'p-5',
  lg: 'p-6',
} as const;

interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: SurfaceVariant;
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
  const variantCls = flush ? SURFACE_FLUSH_CLASS[variant] : SURFACE_VARIANT_CLASS[variant];
  const padCls = SURFACE_PAD_CLASS[padding];

  return (
    <div className={`${variantCls} ${padCls} ${className}`} {...rest}>
      {children}
    </div>
  );
};

interface ActionButtonProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'
  > {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md';
  icon?: React.ReactNode;
  shortcut?: string;
  loading?: boolean;
  pill?: boolean;
}

const BUTTON_SIZE_CLASS = {
  xs: 'h-6 px-2 text-[12px] gap-1',
  sm: 'h-7 px-2.5 text-[13px] gap-1.5',
  md: 'h-8 px-3 text-[13px] gap-1.5',
} as const;

const BUTTON_VARIANT_CLASS = {
  primary: 'oryn-btn-primary border font-semibold',
  secondary:
    'bg-transparent text-[var(--text-primary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] active:bg-[var(--bg-active)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)]',
  danger:
    'bg-transparent text-[var(--semantic-danger)] border border-[var(--semantic-danger)]/35 hover:bg-[var(--semantic-danger-soft)] active:bg-[var(--semantic-danger-soft)]',
} as const;

export const ActionButton = React.forwardRef<HTMLButtonElement, ActionButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'sm',
      icon,
      shortcut,
      loading = false,
      pill = false,
      disabled,
      className = '',
      children,
      type = 'button',
      ...rest
    },
    ref,
  ) => {
    const radiusCls = pill ? 'rounded-full' : 'rounded-[4px] squircle-control';
    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        whileHover={disabled || loading ? undefined : { y: -1 }}
        whileTap={{ scale: 0.97, y: 0 }}
        transition={SPRINGS.press}
        className={`oryn-action-button oryn-touch-target font-sans font-medium inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${radiusCls} ${BUTTON_SIZE_CLASS[size]} ${BUTTON_VARIANT_CLASS[variant]} ${className}`}
        {...rest}
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          icon && <span className="inline-flex shrink-0 items-center">{icon}</span>
        )}
        {children}
        {shortcut && (
          <span className="hidden sm:inline-flex">
            <Keycap tone={variant === 'primary' ? 'accent' : 'surface'}>{shortcut}</Keycap>
          </span>
        )}
      </motion.button>
    );
  },
);
ActionButton.displayName = 'ActionButton';

interface IconButtonProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'
  > {
  'aria-label': string;
  size?: 'xs' | 'sm' | 'md';
  active?: boolean;
  pill?: boolean;
}

const ICON_BTN_SIZE = {
  xs: 'h-6 w-6',
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
} as const;

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    { size = 'sm', active = false, pill = false, className = '', type = 'button', children, ...rest },
    ref,
  ) => (
    <motion.button
      ref={ref}
      type={type}
      whileTap={{ scale: 0.96 }}
      transition={SPRINGS.press}
      className={`oryn-touch-target inline-flex shrink-0 items-center justify-center border border-transparent transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        pill ? 'rounded-full' : 'rounded-[4px] squircle-control'
      } ${ICON_BTN_SIZE[size]} ${
        active
          ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
          : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:bg-[var(--bg-active)]'
      } ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  ),
);
IconButton.displayName = 'IconButton';

interface PillProps {
  icon?: React.ReactNode;
  label: React.ReactNode;
  value?: React.ReactNode;
  active?: boolean;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  shape?: 'chip' | 'pill';
  onClick?: () => void;
  title?: string;
  ariaLabel?: string;
  className?: string;
  testId?: string;
}

const PILL_TONE_CLASS = {
  default: 'text-[var(--text-secondary)] border-[var(--border-default)] bg-transparent',
  accent: 'text-[var(--accent-primary)] border-[var(--accent-primary)]/30 bg-[var(--accent-primary-soft)]',
  success: 'text-[var(--semantic-success)] border-[var(--semantic-success)]/30 bg-[var(--semantic-success-soft)]',
  warning: 'text-[var(--semantic-warning)] border-[var(--semantic-warning)]/30 bg-[var(--semantic-warning-soft)]',
  danger: 'text-[var(--semantic-danger)] border-[var(--semantic-danger)]/30 bg-[var(--semantic-danger-soft)]',
} as const;

export const Chip: React.FC<PillProps> = ({
  icon,
  label,
  value,
  active = false,
  tone = 'default',
  shape = 'chip',
  onClick,
  title,
  ariaLabel,
  className = '',
  testId,
}) => {
  const radiusCls = shape === 'pill' ? 'rounded-full' : 'rounded-[4px] squircle-control';
  const toneCls = active
    ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
    : PILL_TONE_CLASS[tone];
  const baseCls = `inline-flex h-6 items-center gap-1.5 border px-2 text-[12px] font-medium whitespace-nowrap transition-colors ${radiusCls} ${toneCls} ${
    onClick ? 'cursor-pointer hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]' : ''
  } ${className}`;

  const content = (
    <>
      {icon && <span className="inline-flex shrink-0 items-center text-current opacity-85">{icon}</span>}
      <span>{label}</span>
      {value !== undefined && (
        <span data-num="" className="font-mono text-[12px] tabular-nums text-[var(--text-primary)]">
          {value}
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={ariaLabel}
        data-testid={testId}
        className={baseCls}
      >
        {content}
      </button>
    );
  }

  return (
    <span title={title} aria-label={ariaLabel} data-testid={testId} className={baseCls}>
      {content}
    </span>
  );
};

export const Pill: React.FC<Omit<PillProps, 'shape'>> = (props) => (
  <Chip {...props} shape="pill" />
);

interface PillSelectOption {
  value: string;
  label: string;
}

interface PillSelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  options: PillSelectOption[];
  leadingIcon?: React.ReactNode;
  shape?: 'chip' | 'pill';
  containerClassName?: string;
}

export const PillSelect: React.FC<PillSelectProps> = ({
  options,
  leadingIcon,
  shape = 'chip',
  containerClassName = '',
  className = '',
  ...rest
}) => (
  <span
    className={`relative inline-flex h-7 items-center border border-[var(--border-default)] bg-transparent text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors ${
      shape === 'pill' ? 'rounded-full' : 'rounded-[4px] squircle-control'
    } ${containerClassName}`}
  >
    {leadingIcon && (
      <span className="pointer-events-none pl-2 inline-flex items-center text-[var(--text-muted)]">
        {leadingIcon}
      </span>
    )}
    <select
      {...rest}
      className={`appearance-none bg-transparent h-full w-full text-[12px] font-medium text-inherit focus:outline-none cursor-pointer pr-6 ${
        leadingIcon ? 'pl-1' : 'pl-2'
      } ${className}`}
    >
      {options.map((opt) => (
        <option
          key={opt.value}
          value={opt.value}
          className="bg-[var(--bg-floating)] text-[var(--text-primary)]"
        >
          {opt.label}
        </option>
      ))}
    </select>
    <ChevronDown
      className="pointer-events-none absolute right-1.5 h-3 w-3 text-[var(--text-muted)]"
      aria-hidden="true"
    />
  </span>
);

interface PageHeaderProps {
  rootLabel?: string;
  onRootClick?: () => void;
  title: string;
  leadingSlot?: React.ReactNode;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onOverflowClick?: () => void;
  overflowAriaLabel?: string;
  rightSlot?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  rootLabel = 'Workspace',
  onRootClick,
  title,
  leadingSlot,
  isFavorite,
  onToggleFavorite,
  onOverflowClick,
  overflowAriaLabel = 'Workspace actions and backups',
  rightSlot,
  className = '',
}) => (
  <header
    className={`sticky top-0 z-30 flex min-h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/88 px-5 sm:px-7 lg:px-9 lg:rounded-t-[8px] safe-area-top ${className}`}
  >
    <div className="flex min-w-0 items-center gap-1">
      {leadingSlot}
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[13px]">
        {onRootClick ? (
          <button
            type="button"
            onClick={onRootClick}
            className="hidden sm:inline text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap rounded px-1 py-0.5 cursor-pointer"
          >
            {rootLabel}
          </button>
        ) : (
          <span className="hidden sm:inline text-[var(--text-muted)] whitespace-nowrap px-1">
            {rootLabel}
          </span>
        )}
        <ChevronRight
          className="hidden sm:inline h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]"
          aria-hidden="true"
        />
        <span className="truncate font-medium text-[var(--text-primary)] px-0.5">{title}</span>
      </nav>
      {onToggleFavorite && (
        <IconButton
          size="xs"
          onClick={onToggleFavorite}
          aria-label={isFavorite ? `Remove ${title} from favorites` : `Add ${title} to favorites`}
          aria-pressed={Boolean(isFavorite)}
          title={isFavorite ? 'Remove from favorites' : 'Pin to favorites'}
        >
          <Star
            className={`h-3.5 w-3.5 ${
              isFavorite ? 'fill-[var(--accent-primary)] text-[var(--accent-primary)]' : ''
            }`}
          />
        </IconButton>
      )}
      {onOverflowClick && (
        <IconButton
          size="xs"
          onClick={onOverflowClick}
          aria-label={overflowAriaLabel}
          title={overflowAriaLabel}
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </IconButton>
      )}
    </div>
    {rightSlot && <div className="flex shrink-0 items-center gap-1.5">{rightSlot}</div>}
  </header>
);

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
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border-subtle)] text-[var(--text-muted)]">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] leading-snug">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[12px] text-[var(--text-muted)] mt-0.5 leading-snug">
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
  children: React.ReactElement<Record<string, unknown>> | React.ReactNode;
  side?: 'right' | 'top' | 'bottom';
  disabled?: boolean;
  delayMs?: number;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  side = 'right',
  disabled = false,
  delayMs = 400,
}) => {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const scheduleShow = () => {
    clearTimer();
    timerRef.current = window.setTimeout(() => setVisible(true), delayMs);
  };

  const hideNow = () => {
    clearTimer();
    setVisible(false);
  };

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        setVisible(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  useEffect(() => () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  if (disabled) return <>{children}</>;

  const posCls =
    side === 'right'
      ? 'left-full ml-2 top-1/2 -translate-y-1/2'
      : side === 'top'
        ? 'bottom-full mb-1.5 left-1/2 -translate-x-1/2'
        : 'top-full mt-1.5 left-1/2 -translate-x-1/2';

  const annotatedChild = React.isValidElement<Record<string, unknown>>(children)
    ? React.cloneElement(children, {
        'aria-describedby': visible ? tooltipId : undefined,
      })
    : children;

  return (
    <div
      className="relative flex items-center"
      onMouseEnter={scheduleShow}
      onMouseLeave={hideNow}
      onFocus={() => setVisible(true)}
      onBlur={hideNow}
    >
      {annotatedChild}
      <AnimatePresence>
        {visible && (
          <motion.span
            id={tooltipId}
            role="tooltip"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.1 }}
            className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-[4px] squircle-control border border-[var(--border-default)] bg-[var(--bg-floating)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] ${posCls}`}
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
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, THEME_PRESETS.findIndex((p) => p.id === value)),
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = getThemePreset(value);

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  useEffect(() => {
    if (!open) return;
    const selectedIdx = Math.max(0, THEME_PRESETS.findIndex((p) => p.id === value));
    const frame = window.requestAnimationFrame(() => {
      optionRefs.current[selectedIdx]?.focus();
    });
    const handleOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        closeMenu(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('mousedown', handleOutside);
    };
  }, [open, value]);

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const count = THEME_PRESETS.length;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (activeIndex + 1) % count;
      setActiveIndex(next);
      optionRefs.current[next]?.focus();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (activeIndex - 1 + count) % count;
      setActiveIndex(next);
      optionRefs.current[next]?.focus();
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
      optionRefs.current[0]?.focus();
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(count - 1);
      optionRefs.current[count - 1]?.focus();
      return;
    }
    if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (!open) {
            setActiveIndex(Math.max(0, THEME_PRESETS.findIndex((p) => p.id === value)));
          }
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex(Math.max(0, THEME_PRESETS.findIndex((p) => p.id === value)));
            setOpen(true);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Appearance theme: ${current.label}`}
        title={`Theme: ${current.label}`}
        className="oryn-touch-target inline-flex h-7 items-center gap-1.5 px-2.5 rounded-[4px] squircle-control border border-[var(--border-default)] bg-transparent text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
      >
        <span
          data-theme={current.id}
          className="h-3 w-3 rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] inline-flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
        </span>
        {!compact && <span className="hidden md:inline">{current.label}</span>}
        <Palette className="h-3.5 w-3.5 text-[var(--text-muted)] md:hidden" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label="Select workspace theme"
            onKeyDown={handleListKeyDown}
            initial={{ opacity: 0, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 2 }}
            transition={{ duration: 0.12 }}
            className="absolute right-0 mt-1.5 w-60 rounded-[8px] squircle-panel border border-[var(--border-default)] bg-[var(--bg-floating)] p-1.5 z-50 space-y-0.5"
          >
            <p className="px-2 py-1 ui-section-label">Theme</p>
            {THEME_PRESETS.map((preset, idx) => {
              const selected = preset.id === value;
              return (
                <button
                  key={preset.id}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={idx === activeIndex ? 0 : -1}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onChange(preset.id);
                    closeMenu(true);
                  }}
                  className={`w-full flex h-8 items-center justify-between gap-2 px-2 rounded-[4px] squircle-control text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      data-theme={preset.id}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)]"
                      aria-hidden="true"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
                    </span>
                    <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                      {preset.label}
                    </span>
                  </span>
                  {selected && (
                    <Check className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
                  )}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export type EmptyArtworkKind =
  | 'tasks'
  | 'habits'
  | 'calendar'
  | 'finance'
  | 'agency'
  | 'academics'
  | 'projects'
  | 'contacts'
  | 'vault'
  | 'inbox'
  | 'health'
  | 'review';

export const EmptyArtwork: React.FC<{ kind: EmptyArtworkKind; className?: string }> = ({
  kind,
  className = '',
}) => {
  const common = {
    viewBox: '0 0 64 64',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: `h-16 w-16 text-[var(--text-faint)] ${className}`,
  };
  switch (kind) {
    case 'tasks':
      return (
        <svg {...common}>
          <rect x="10" y="14" width="44" height="36" rx="4" />
          <circle cx="20" cy="26" r="3" />
          <path d="M28 26h18" />
          <circle cx="20" cy="38" r="3" />
          <path d="M18.6 38l1.1 1.1 2-2.2" />
          <path d="M28 38h14" />
        </svg>
      );
    case 'habits':
      return (
        <svg {...common}>
          {[0, 1, 2, 3].map((col) =>
            [0, 1, 2].map((row) => (
              <rect
                key={`${col}-${row}`}
                x={12 + col * 11}
                y={16 + row * 11}
                width="7"
                height="7"
                rx="1.5"
                fill={(col + row) % 3 === 0 ? 'currentColor' : 'none'}
                fillOpacity={(col + row) % 3 === 0 ? 0.18 : 0}
              />
            )),
          )}
        </svg>
      );
    case 'calendar':
      return (
        <svg {...common}>
          <rect x="10" y="16" width="44" height="36" rx="4" />
          <path d="M10 26h44M22 11v8M42 11v8" />
          <rect x="18" y="33" width="8" height="6" rx="1" />
          <rect x="30" y="33" width="8" height="6" rx="1" />
        </svg>
      );
    case 'finance':
      return (
        <svg {...common}>
          <path d="M10 46h44" />
          <path d="M16 40l10-10 9 6 13-16" />
          <circle cx="48" cy="20" r="2.5" />
          <path d="M14 52h12M30 52h18" />
        </svg>
      );
    case 'agency':
      return (
        <svg {...common}>
          <rect x="10" y="20" width="44" height="30" rx="4" />
          <path d="M24 20v-4a3 3 0 013-3h10a3 3 0 013 3v4" />
          <path d="M10 33h44M29 33v4h6v-4" />
        </svg>
      );
    case 'academics':
      return (
        <svg {...common}>
          <path d="M32 16L10 27l22 11 22-11-22-11z" />
          <path d="M18 31v12c0 3 6.3 6 14 6s14-3 14-6V31" />
          <path d="M54 27v13" />
        </svg>
      );
    case 'projects':
      return (
        <svg {...common}>
          <rect x="10" y="14" width="12" height="36" rx="2" />
          <rect x="26" y="14" width="12" height="26" rx="2" />
          <rect x="42" y="14" width="12" height="18" rx="2" />
        </svg>
      );
    case 'contacts':
      return (
        <svg {...common}>
          <circle cx="26" cy="25" r="7" />
          <path d="M14 48c0-6.6 5.4-11 12-11s12 4.4 12 11" />
          <circle cx="44" cy="27" r="5" />
          <path d="M40 48h12c0-4.8-3.2-8.2-8-8.8" />
        </svg>
      );
    case 'vault':
      return (
        <svg {...common}>
          <path d="M14 14h24l12 12v24a2 2 0 01-2 2H14a2 2 0 01-2-2V16a2 2 0 012-2z" />
          <path d="M38 14v12h12M20 34h22M20 42h15" />
        </svg>
      );
    case 'inbox':
      return (
        <svg {...common}>
          <path d="M12 36l6-20h28l6 20v12a2 2 0 01-2 2H14a2 2 0 01-2-2V36z" />
          <path d="M12 36h12l3 5h10l3-5h12" />
        </svg>
      );
    case 'health':
      return (
        <svg {...common}>
          <path d="M8 34h12l5-14 7 26 5-16 4 4h15" />
        </svg>
      );
    case 'review':
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="19" />
          <path d="M32 20v12l8 5" />
        </svg>
      );
  }
};

interface EmptyStateProps {
  icon?: React.ReactNode;
  artwork?: EmptyArtworkKind;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  artwork,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-start justify-center border-t border-[var(--border-subtle)] py-6 text-left ${className}`}
    >
      {artwork ? (
        <div className="mb-2">
          <EmptyArtwork kind={artwork} />
        </div>
      ) : (
        icon && (
          <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-[4px] border border-[var(--border-subtle)] text-[var(--text-muted)]">
            {icon}
          </div>
        )
      )}
      <p className="text-[14px] font-medium text-[var(--text-primary)]">{title}</p>
      {description && (
        <p className="mt-0.5 max-w-md text-[13px] text-[var(--text-muted)] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-3 flex items-center gap-2">{action}</div>}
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
      ? 'border-[var(--bg-canvas)]/25 text-[var(--bg-canvas)]/85'
      : 'border-[var(--border-default)] text-[var(--text-muted)]';

  const rendered =
    typeof children === 'string' ? formatPlatformShortcut(children) : children;

  return (
    <kbd
      data-shortcut=""
      className={`inline-flex items-center justify-center rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-normal leading-none tracking-[0.04em] tabular-nums shrink-0 ${toneCls} ${className}`}
    >
      {rendered}
    </kbd>
  );
};

interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => (
  <div aria-hidden="true" className={`oryn-skeleton ${className}`} />
);

export const CommandCenterSkeleton: React.FC = () => (
  <div
    role="status"
    aria-label="Loading workspace overview"
    className="w-full space-y-5 py-2"
  >
    <div className="flex items-center gap-1.5">
      {[0, 1, 2, 3].map((tab) => (
        <Skeleton key={tab} className="h-7 w-18 rounded-full" />
      ))}
    </div>
    <div className="space-y-2">
      <Skeleton className="h-6 w-56" />
      <Skeleton className="h-4 w-72" />
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {[0, 1, 2, 3].map((chip) => (
        <Skeleton key={chip} className="h-6 w-24 rounded-md" />
      ))}
    </div>
    <Skeleton className="h-0.5 w-full" />
    <Skeleton className="h-9 w-full" />
    <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex h-8 items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1">
            <Skeleton className="h-4 w-4 rounded" />
            <Skeleton className="h-3.5 w-2/5" />
          </div>
          <Skeleton className="h-3.5 w-20" />
        </div>
      ))}
    </div>
  </div>
);

export const ModuleWorkspaceSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading module workspace" className="space-y-4 py-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="space-y-1.5">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-3.5 w-64" />
      </div>
      <div className="flex items-center gap-1.5">
        <Skeleton className="h-7 w-20" />
        <Skeleton className="h-7 w-24" />
      </div>
    </div>
    <div className="flex flex-wrap gap-2">
      {[0, 1, 2].map((chip) => (
        <Skeleton key={chip} className="h-6 w-28" />
      ))}
    </div>
    <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex h-9 items-center justify-between gap-2">
          <Skeleton className="h-3.5 w-1/2" />
          <Skeleton className="h-3.5 w-20" />
        </div>
      ))}
    </div>
  </div>
);

export const CalendarWorkspaceSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading calendar workspace" className="space-y-4 py-2">
    <div className="flex items-center justify-between gap-2">
      <Skeleton className="h-6 w-44" />
      <div className="flex items-center gap-1.5">
        <Skeleton className="h-7 w-16 rounded-full" />
        <Skeleton className="h-7 w-16 rounded-full" />
      </div>
    </div>
    <div className="grid grid-cols-7 gap-1.5 border-t border-[var(--border-subtle)] pt-3">
      {Array.from({ length: 21 }).map((_, idx) => (
        <Skeleton key={idx} className="h-16 w-full" />
      ))}
    </div>
  </div>
);

export const AsyncPanelSkeleton: React.FC<{ rows?: number; label?: string }> = ({
  rows = 5,
  label = 'Loading panel',
}) => (
  <div role="status" aria-label={label} className="p-4 space-y-2.5">
    <Skeleton className="h-4 w-36" />
    {Array.from({ length: rows }).map((_, idx) => (
      <Skeleton key={idx} className="h-8 w-full" />
    ))}
  </div>
);

/* ==========================================================================
   Identity & Data Primitives (Flat Hairline Language)
   ========================================================================== */

const ENTITY_STYLE_MAP: Record<EntityTone, React.CSSProperties> = {
  life: {
    color: 'var(--entity-life)',
    backgroundColor: 'var(--entity-life-soft)',
    borderColor: 'var(--entity-life-border)',
  },
  student: {
    color: 'var(--entity-student)',
    backgroundColor: 'var(--entity-student-soft)',
    borderColor: 'var(--entity-student-border)',
  },
  agency: {
    color: 'var(--entity-agency)',
    backgroundColor: 'var(--entity-agency-soft)',
    borderColor: 'var(--entity-agency-border)',
  },
  finance: {
    color: 'var(--entity-finance)',
    backgroundColor: 'var(--entity-finance-soft)',
    borderColor: 'var(--entity-finance-border)',
  },
  health: {
    color: 'var(--entity-health)',
    backgroundColor: 'var(--entity-health-soft)',
    borderColor: 'var(--entity-health-border)',
  },
  vault: {
    color: 'var(--entity-vault)',
    backgroundColor: 'var(--entity-vault-soft)',
    borderColor: 'var(--entity-vault-border)',
  },
  accent: {
    color: 'var(--entity-accent)',
    backgroundColor: 'var(--entity-accent-soft)',
    borderColor: 'var(--entity-accent-border)',
  },
};

const ICON_TILE_SIZE = {
  xs: 'h-5 w-5',
  sm: 'h-6 w-6',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
} as const;

interface IconTileProps {
  entity: EntityTone;
  icon: React.ReactNode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  muted?: boolean;
  className?: string;
}

export const IconTile: React.FC<IconTileProps> = ({
  entity,
  icon,
  size = 'sm',
  muted = false,
  className = '',
}) => (
  <span
    aria-hidden="true"
    style={ENTITY_STYLE_MAP[entity]}
    className={`inline-flex shrink-0 items-center justify-center rounded-[4px] border ${ICON_TILE_SIZE[size]} ${
      muted ? 'opacity-70' : 'opacity-100'
    } transition-opacity ${className}`}
  >
    {icon}
  </span>
);

interface ViewHeaderProps {
  entity: EntityTone;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  className?: string;
}

export const ViewHeader: React.FC<ViewHeaderProps> = ({
  entity,
  icon,
  title,
  subtitle,
  rightSlot,
  className = '',
}) => (
  <div
    className={`relative flex flex-wrap items-end justify-between gap-4 pb-6 ${className}`}
  >
    <div className="flex min-w-0 items-center gap-4">
      <motion.span
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 24 }}
        className="inline-flex rounded-[6px]"
      >
        <IconTile
          entity={entity}
          icon={icon}
          size="lg"
          className="!h-11 !w-11 !rounded-[6px] [&_svg]:!h-5 [&_svg]:!w-5"
        />
      </motion.span>
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-[var(--text-primary)] text-balance">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-[14px] leading-relaxed text-[var(--text-muted)] text-pretty">
            {subtitle}
          </p>
        )}
      </div>
    </div>
    {rightSlot && <div className="flex flex-wrap items-center gap-2 shrink-0">{rightSlot}</div>}
    <span
      aria-hidden="true"
      className="oryn-metric-rule absolute inset-x-0 bottom-0 h-px"
      style={{
        background: `linear-gradient(90deg, ${ENTITY_STYLE_MAP[entity].color as string}, var(--border-subtle) 35%, transparent)`,
      }}
    />
  </div>
);

const trackSpotlight = (event: React.MouseEvent<HTMLElement>) => {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
};

export interface HeroMetricItem {
  label: string;
  value: React.ReactNode;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  testId?: string;
  subtext?: React.ReactNode;
}

export const HeroMetricsRow: React.FC<{
  items: HeroMetricItem[];
  className?: string;
}> = ({ items, className = '' }) => {
  const isThree = items.length === 3;
  const gridColsCls = isThree
    ? 'grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]'
    : items.length === 2
      ? 'grid-cols-2 divide-x divide-[var(--border-subtle)]'
      : 'grid-cols-2 lg:grid-cols-4';

  return (
    <div
      className={`oryn-stagger oryn-surface grid overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${gridColsCls} ${className}`}
    >
      {items.map((item, idx) => {
        const fourColDividerCls =
          !isThree && items.length > 2
            ? [
                idx % 2 === 0 ? 'border-r border-[var(--border-subtle)]' : '',
                idx === 1 && items.length > 2 ? 'lg:border-r lg:border-[var(--border-subtle)]' : '',
                idx >= 2 ? 'border-t border-[var(--border-subtle)] lg:border-t-0' : '',
              ]
                .filter(Boolean)
                .join(' ')
            : '';

        return (
          <div
            key={item.label}
            onMouseMove={trackSpotlight}
            className={`oryn-spotlight group flex min-w-0 flex-col justify-between px-5 py-4.5 transition-colors hover:bg-[var(--bg-hover)]/45 ${fourColDividerCls}`}
          >
            <div>
              <p className="truncate font-mono text-[10px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)] leading-none">
                {item.label}
              </p>
              <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
                <span
                  data-num=""
                  data-testid={item.testId}
                  className="font-mono text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]"
                >
                  {item.value}
                </span>
                {item.delta && (
                  <span
                    data-num=""
                    className={`font-mono text-[11px] font-medium tabular-nums ${
                      item.deltaTone === 'positive'
                        ? 'text-[var(--chart-income)]'
                        : item.deltaTone === 'negative'
                          ? 'text-[var(--chart-expense)]'
                          : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {item.delta}
                  </span>
                )}
              </div>
            </div>
            {item.subtext && (
              <div className="mt-2 text-[11.5px] leading-snug text-[var(--text-muted)] truncate">
                {item.subtext}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

interface CollapsibleSectionProps {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: () => void;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  count,
  defaultOpen = true,
  open: controlledOpen,
  onToggle,
  action,
  children,
  className = '',
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const handleToggle = () => {
    if (onToggle) onToggle();
    else setUncontrolledOpen((prev) => !prev);
  };

  return (
    <section className={`group space-y-2 ${className}`}>
      <div className="flex h-7 items-center justify-between gap-2 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {isOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.6} />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.6} />
          )}
          <span>{title}</span>
          {count !== undefined && (
            <span data-num="" className="font-mono text-[12px] font-normal tabular-nums text-[var(--text-muted)]">
              {count}
            </span>
          )}
        </button>
        {action && (
          <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
            {action}
          </div>
        )}
      </div>
      {isOpen && <div>{children}</div>}
    </section>
  );
};

const PRIORITY_META: Record<TaskPriority, { label: string; bars: number; color: string }> = {
  now: { label: 'Urgent (Now)', bars: 3, color: 'var(--entity-health)' },
  high: { label: 'High priority', bars: 3, color: 'var(--entity-finance)' },
  normal: { label: 'Normal priority', bars: 2, color: 'var(--text-muted)' },
  quick: { label: 'Quick win', bars: 1, color: 'var(--accent-primary)' },
};

export const PriorityGlyph: React.FC<{ priority: TaskPriority; className?: string }> = ({
  priority,
  className = '',
}) => {
  const meta = PRIORITY_META[priority] ?? PRIORITY_META.normal;
  return (
    <span
      title={meta.label}
      aria-label={meta.label}
      className={`inline-flex h-4 w-4 shrink-0 items-end justify-center gap-0.5 pb-0.5 ${className}`}
    >
      {[1, 2, 3].map((bar) => (
        <span
          key={bar}
          aria-hidden="true"
          style={{
            height: bar === 1 ? '4px' : bar === 2 ? '7px' : '10px',
            backgroundColor: bar <= meta.bars ? meta.color : 'var(--border-strong)',
          }}
          className="w-0.5 rounded-full"
        />
      ))}
    </span>
  );
};

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'To do',
  doing: 'In progress',
  done: 'Done',
};

export const StatusGlyph: React.FC<{ status: TaskStatus; className?: string }> = ({
  status,
  className = '',
}) => {
  const label = STATUS_LABEL[status] ?? 'To do';
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-label={label}
      className={`h-4 w-4 shrink-0 ${className}`}
    >
      <title>{label}</title>
      {status === 'done' ? (
        <>
          <circle cx="8" cy="8" r="6.5" fill="var(--accent-primary)" />
          <path
            d="M5.2 8.2L7.1 10.1L10.9 6.1"
            fill="none"
            stroke="var(--text-on-accent)"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : status === 'doing' ? (
        <>
          <circle cx="8" cy="8" r="6" fill="none" stroke="var(--accent-primary)" strokeWidth="1.4" />
          <path d="M8 2a6 6 0 010 12V2z" fill="var(--accent-primary)" />
        </>
      ) : (
        <circle cx="8" cy="8" r="6" fill="none" stroke="var(--border-strong)" strokeWidth="1.4" />
      )}
    </svg>
  );
};

const DOMAIN_LABEL: Record<DomainType, string> = {
  life: 'Personal',
  student: 'Academics',
  agency: 'Agency',
};

export const DomainDot: React.FC<{
  domain: DomainType;
  showLabel?: boolean;
  className?: string;
}> = ({ domain, showLabel = false, className = '' }) => {
  const tone = DOMAIN_ENTITY_TONE[domain] ?? 'life';
  const label = DOMAIN_LABEL[domain] ?? domain;
  return (
    <span
      title={label}
      className={`inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)] whitespace-nowrap ${className}`}
    >
      <span
        aria-hidden="true"
        style={{ backgroundColor: `var(--entity-${tone})` }}
        className="h-1.5 w-1.5 shrink-0 rounded-full"
      />
      {showLabel && <span>{label}</span>}
    </span>
  );
};

export const Avatar: React.FC<{
  name: string;
  size?: 'sm' | 'md';
  className?: string;
}> = ({ name, size = 'sm', className = '' }) => {
  const tone = getAvatarTone(name);
  const initials = getInitials(name);
  return (
    <span
      aria-hidden="true"
      title={name}
      style={ENTITY_STYLE_MAP[tone]}
      className={`inline-flex shrink-0 items-center justify-center rounded-[4px] border font-medium leading-none select-none ${
        size === 'md' ? 'h-7 w-7 text-[11px]' : 'h-5 w-5 text-[11px]'
      } ${className}`}
    >
      {initials}
    </span>
  );
};

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  ariaLabel,
  id,
  disabled = false,
  className = '',
}) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
      checked
        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
        : 'bg-transparent border-[var(--border-strong)] hover:border-[var(--text-muted)]'
    } ${className}`}
  >
    <span
      aria-hidden="true"
      className={`block h-3.5 w-3.5 rounded-full transition-transform duration-150 ${
        checked
          ? 'translate-x-4 bg-[var(--text-on-accent)]'
          : 'translate-x-0.5 bg-[var(--text-muted)]'
      }`}
    />
  </button>
);

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoLocal(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseIsoDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function addDaysIso(base: Date, days: number): string {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return toIsoLocal(next);
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

interface DatePillProps {
  value: string;
  onChange: (iso: string) => void;
  ariaLabel?: string;
  id?: string;
  placeholder?: string;
  required?: boolean;
  allowClear?: boolean;
  className?: string;
  align?: 'left' | 'right';
}

export const DatePill: React.FC<DatePillProps> = ({
  value,
  onChange,
  ariaLabel = 'Select date',
  id,
  placeholder = 'Pick date',
  allowClear = false,
  className = '',
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const today = new Date();
  const todayIso = toIsoLocal(today);
  const tomorrowIso = addDaysIso(today, 1);

  const displayLabel = (() => {
    if (!value) return placeholder;
    if (value === todayIso) return 'Today';
    if (value === tomorrowIso) return 'Tomorrow';
    const parsed = parseIsoDate(value);
    if (!parsed) return value;
    return `${MONTH_NAMES[parsed.getMonth()]} ${parsed.getDate()}${
      parsed.getFullYear() !== today.getFullYear() ? `, ${parsed.getFullYear()}` : ''
    }`;
  })();

  return (
    <div ref={rootRef} className={`relative inline-flex ${className}`}>
      <button
        id={id}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex h-7 w-full items-center justify-between gap-1.5 rounded-[4px] border border-[var(--border-default)] bg-transparent px-2 text-[12px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
          <span data-num="" className={value ? 'font-mono text-[12px] tabular-nums text-[var(--text-primary)] truncate' : 'text-[var(--text-muted)] truncate'}>
            {displayLabel}
          </span>
        </span>
      </button>

      {open && (
        <DatePillPopover
          key={value || '__empty__'}
          value={value}
          onChange={onChange}
          onClose={() => setOpen(false)}
          ariaLabel={ariaLabel}
          allowClear={allowClear}
          align={align}
        />
      )}
    </div>
  );
};

const DatePillPopover: React.FC<{
  value: string;
  onChange: (iso: string) => void;
  onClose: () => void;
  ariaLabel: string;
  allowClear: boolean;
  align: 'left' | 'right';
}> = ({ value, onChange, onClose, ariaLabel, allowClear, align }) => {
  const [draft, setDraft] = useState(value);
  const initialDate = parseIsoDate(value) ?? new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  const today = new Date();
  const todayIso = toIsoLocal(today);
  const tomorrowIso = addDaysIso(today, 1);
  const nextWeekIso = addDaysIso(today, 7);

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const startOffset = firstOfMonth.getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i += 1) {
    const dayNum = i - startOffset + 1;
    const cellDate = new Date(viewYear, viewMonth, dayNum);
    cells.push({
      iso: toIsoLocal(cellDate),
      day: cellDate.getDate(),
      inMonth: dayNum >= 1 && dayNum <= daysInMonth,
    });
  }

  const pick = (iso: string) => {
    onChange(iso);
    setDraft(iso);
    onClose();
  };

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <div
      role="dialog"
      aria-label={ariaLabel}
      className={`absolute top-full mt-1.5 z-50 w-60 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-floating)] p-2.5 space-y-2 ${
        align === 'right' ? 'right-0' : 'left-0'
      }`}
    >
      <div className="flex items-center gap-1">
        {[
          { label: 'Today', iso: todayIso },
          { label: 'Tomorrow', iso: tomorrowIso },
          { label: '+7d', iso: nextWeekIso },
        ].map((quick) => (
          <button
            key={quick.label}
            type="button"
            onClick={() => pick(quick.iso)}
            className={`flex-1 h-6 rounded-[4px] border text-[11px] font-medium transition-colors cursor-pointer ${
              value === quick.iso
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            {quick.label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          aria-label="Previous month"
          className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span data-num="" className="text-[12px] font-medium text-[var(--text-primary)] tabular-nums">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={() => stepMonth(1)}
          aria-label="Next month"
          className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAY_SHORT.map((wd) => (
          <span key={wd} className="text-[11px] text-[var(--text-faint)] py-0.5">
            {wd}
          </span>
        ))}
        {cells.map((cell) => {
          const selected = cell.iso === value;
          const isToday = cell.iso === todayIso;
          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => pick(cell.iso)}
              data-num=""
              className={`h-7 w-full rounded-[4px] font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                selected
                  ? 'bg-[var(--accent-primary)] text-[var(--text-on-accent)] font-semibold'
                  : isToday
                    ? 'border border-[var(--accent-primary)] text-[var(--accent-primary)]'
                    : cell.inMonth
                      ? 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      : 'text-[var(--text-faint)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
        <input
          type="text"
          inputMode="numeric"
          aria-label={`${ariaLabel} (YYYY-MM-DD)`}
          placeholder="YYYY-MM-DD"
          value={draft}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            if (parseIsoDate(next)) onChange(next);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && parseIsoDate(draft)) {
              e.preventDefault();
              pick(draft);
            }
          }}
          className="ui-input h-7 min-w-0 flex-1 px-2 font-mono text-[12px] tabular-nums"
        />
        {allowClear && value && (
          <button
            type="button"
            onClick={() => pick('')}
            className="h-7 px-2 rounded-[4px] border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
};

export const CompletionRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
}> = ({ percent, size = 32, strokeWidth = 2, className = '' }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className={`shrink-0 -rotate-90 ${className}`}
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--accent-primary)"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      />
    </svg>
  );
};

export const Sparkline: React.FC<{
  values: number[];
  width?: number;
  height?: number;
  ariaLabel?: string;
  className?: string;
}> = ({ values, width = 120, height = 24, ariaLabel = '7-day trend', className = '' }) => {
  const safe = values.length >= 2 ? values : [0, ...(values.length ? values : [0])];
  const max = Math.max(100, ...safe);
  const padY = 2;
  const stepX = width / (safe.length - 1);
  const pts = safe.map((v, idx) => {
    const x = idx * stepX;
    const y = height - padY - (Math.max(0, v) / max) * (height - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const linePath = `M ${pts.join(' L ')}`;
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel}
      className={`shrink-0 overflow-visible ${className}`}
    >
      <path d={areaPath} fill="var(--accent-primary)" fillOpacity={0.12} />
      <path
        d={linePath}
        fill="none"
        stroke="var(--accent-primary)"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const HabitStreakDots: React.FC<{
  days: Array<{ iso: string; done: boolean; isToday: boolean }>;
  className?: string;
}> = ({ days, className = '' }) => (
  <span className={`inline-flex items-center gap-1 ${className}`} aria-hidden="true">
    {days.map((day) => (
      <span
        key={day.iso}
        title={`${day.iso}: ${day.done ? 'Done' : 'Open'}`}
        className={`h-2 w-2 rounded-full border transition-colors ${
          day.done
            ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
            : day.isToday
              ? 'bg-transparent border-[var(--accent-primary)]'
              : 'bg-transparent border-[var(--border-strong)]'
        }`}
      />
    ))}
  </span>
);

export interface InspectorDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  entity?: DomainType | string;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  open,
  onClose,
  title,
  subtitle,
  entity,
  icon,
  headerActions,
  footer,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const tone =
    entity && entity in DOMAIN_ENTITY_TONE
      ? DOMAIN_ENTITY_TONE[entity as DomainType]
      : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[var(--bg-backdrop)]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex h-full w-full max-w-lg flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-lg)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-5">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <span
                style={tone ? { color: `var(--entity-${tone})` } : undefined}
                className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] text-[var(--text-muted)]"
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {headerActions}
            <IconButton size="xs" onClick={onClose} aria-label="Close inspector">
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer && (
          <footer className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-sunken)]/60 px-6 py-3.5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
};

