import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  MoreHorizontal,
  Palette,
  Star,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SPRINGS } from '../utils/motionConfig';
import { getThemePreset, THEME_PRESETS, ThemeVariant } from '../utils/themeTokens';
import { formatPlatformShortcut } from '../utils/workspaceUiHelpers';

type SurfaceVariant = 'default' | 'elevated' | 'floating' | 'sunken' | 'recessed';

const SURFACE_VARIANT_CLASS: Record<SurfaceVariant, string> = {
  default: 'bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-md squircle-surface',
  elevated: 'bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-md squircle-surface',
  floating: 'bg-[var(--bg-floating)] border border-[var(--border-default)] rounded-xl squircle-panel',
  sunken: 'bg-[var(--bg-sunken)] border border-[var(--border-subtle)] rounded-md squircle-surface',
  recessed: 'bg-[var(--bg-sunken)] border border-[var(--border-subtle)] rounded-md squircle-surface',
};

const SURFACE_FLUSH_CLASS: Record<SurfaceVariant, string> = {
  default: 'bg-[var(--bg-surface)] rounded-md squircle-surface',
  elevated: 'bg-[var(--bg-surface)] rounded-md squircle-surface',
  floating: 'bg-[var(--bg-floating)] rounded-xl squircle-panel',
  sunken: 'bg-[var(--bg-sunken)] rounded-md squircle-surface',
  recessed: 'bg-[var(--bg-sunken)] rounded-md squircle-surface',
};

const SURFACE_PAD_CLASS = {
  none: '',
  sm: 'p-2',
  md: 'p-3',
  lg: 'p-4',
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
  primary:
    'bg-[var(--text-primary)] text-[var(--bg-canvas)] border border-[var(--text-primary)] hover:opacity-90 active:opacity-85',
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
    const radiusCls = pill ? 'rounded-full' : 'rounded-md squircle-control';
    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        whileTap={{ scale: 0.985 }}
        transition={SPRINGS.press}
        className={`oryn-action-button oryn-touch-target font-sans font-medium inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none ${radiusCls} ${BUTTON_SIZE_CLASS[size]} ${BUTTON_VARIANT_CLASS[variant]} ${className}`}
        {...rest}
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          icon && <span className="inline-flex shrink-0 items-center">{icon}</span>
        )}
        {children}
        {shortcut && (
          <Keycap tone={variant === 'primary' ? 'accent' : 'surface'}>{shortcut}</Keycap>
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
      className={`oryn-touch-target inline-flex shrink-0 items-center justify-center border border-transparent transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none ${
        pill ? 'rounded-full' : 'rounded-md squircle-control'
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
  const radiusCls = shape === 'pill' ? 'rounded-full' : 'rounded-md squircle-control';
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
    className={`relative inline-flex h-6 items-center border border-[var(--border-default)] bg-transparent text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors ${
      shape === 'pill' ? 'rounded-full' : 'rounded-md squircle-control'
    } ${containerClassName}`}
  >
    {leadingIcon && (
      <span className="pointer-events-none pl-2 inline-flex items-center text-[var(--text-muted)]">
        {leadingIcon}
      </span>
    )}
    <select
      {...rest}
      className={`appearance-none bg-transparent h-full text-[12px] font-medium text-inherit focus:outline-none cursor-pointer pr-6 ${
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
    className={`sticky top-0 z-30 flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 sm:px-5 ${className}`}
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
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-muted)]">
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
      if (event.key === 'Escape') hideNow();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  useEffect(() => () => clearTimer(), []);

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
            className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-md squircle-control border border-[var(--border-default)] bg-[var(--bg-floating)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] ${posCls}`}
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
    setActiveIndex(selectedIdx);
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
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Appearance theme: ${current.label}`}
        title={`Theme: ${current.label}`}
        className="oryn-touch-target inline-flex h-7 items-center gap-1.5 px-2.5 rounded-md squircle-control border border-[var(--border-default)] bg-transparent text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
      >
        <span
          data-theme={current.id}
          className="h-3 w-3 rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] inline-flex items-center justify-center shrink-0"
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
            className="absolute right-0 mt-1.5 w-60 rounded-xl squircle-panel border border-[var(--border-default)] bg-[var(--bg-floating)] p-1.5 z-50 space-y-0.5"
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
                  className={`w-full flex h-8 items-center justify-between gap-2 px-2 rounded-md squircle-control text-left transition-colors cursor-pointer ${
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
      className={`flex flex-col items-start justify-center border-t border-[var(--border-subtle)] py-6 text-left ${className}`}
    >
      {icon && (
        <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-muted)]">
          {icon}
        </div>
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
      className={`inline-flex items-center justify-center rounded border px-1 py-0.5 font-mono text-[11px] font-normal leading-none tabular-nums shrink-0 ${toneCls} ${className}`}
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
    className="mx-auto w-full max-w-4xl space-y-5 py-2"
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
