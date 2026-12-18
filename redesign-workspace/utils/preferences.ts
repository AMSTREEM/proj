import {
  CurrencyCode,
  GpaScale,
  TaskPriority,
  WorkspaceView,
} from '../types/os';
import { ThemeVariant } from './themeTokens';

export type WeekStartDay = 'mon' | 'sun';
export type TimeFormatMode = '12h' | '24h';
export type DensityMode = 'comfortable' | 'compact';
export type CornerStyle = 'crisp' | 'sharp';
export type FontPreset = 'studio' | 'editorial' | 'technical';
export type TextSizePreset = 'compact' | 'normal' | 'large';
export type QuickCaptureDefaultTab = 'task' | 'inbox' | 'habit' | 'client' | 'finance';
export type AmbientSoundPreset = 'off' | 'brown' | 'rain' | 'warm';
export type AiResponseStyle = 'concise' | 'audit' | 'tactical';
export type DictationLang = 'en-US' | 'en-GB' | 'es-ES' | 'fr-FR' | 'de-DE';

export type DarkThemeVariant = 'obsidian-brass' | 'nordic-slate';
export type LightThemeVariant = 'warm-alabaster';

export interface WorkspacePreferences {
  // General
  defaultView: WorkspaceView;
  weekStartsOn: WeekStartDay;
  timeFormat: TimeFormatMode;

  // Appearance & Themes
  followSystemTheme: boolean;
  preferredDarkTheme: DarkThemeVariant;
  preferredLightTheme: LightThemeVariant;
  liveHoverPreview: boolean;
  density: DensityMode;
  cornerStyle: CornerStyle;

  // Typography
  fontPreset: FontPreset;
  textSize: TextSizePreset;

  // Workspace & Productivity
  defaultCaptureTab: QuickCaptureDefaultTab;
  defaultTaskPriority: TaskPriority;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  autoAdvanceBreaks: boolean;
  defaultAmbient: AmbientSoundPreset;
  confirmDeletes: boolean;

  // Notifications
  focusChimeEnabled: boolean;
  browserAlertsEnabled: boolean;
  overdueBannerEnabled: boolean;
  toastFeedbackEnabled: boolean;

  // AI & Dictation
  shareWorkspaceContext: boolean;
  workspaceContextPolicyVersion?: number;
  aiResponseStyle: AiResponseStyle;
  dictationLang: DictationLang;

  // Accessibility
  reducedMotion: boolean;
  highContrast: boolean;
  showShortcutHints: boolean;
}

export const DEFAULT_PREFERENCES: WorkspacePreferences = {
  defaultView: 'command',
  weekStartsOn: 'mon',
  timeFormat: '24h',

  followSystemTheme: false,
  preferredDarkTheme: 'obsidian-brass',
  preferredLightTheme: 'warm-alabaster',
  liveHoverPreview: true,
  density: 'compact',
  cornerStyle: 'sharp',

  fontPreset: 'editorial',
  textSize: 'normal',

  defaultCaptureTab: 'task',
  defaultTaskPriority: 'normal',
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  autoAdvanceBreaks: false,
  defaultAmbient: 'off',
  confirmDeletes: false,

  focusChimeEnabled: true,
  browserAlertsEnabled: false,
  overdueBannerEnabled: true,
  toastFeedbackEnabled: true,

  shareWorkspaceContext: true,
  workspaceContextPolicyVersion: 2,
  aiResponseStyle: 'audit',
  dictationLang: 'en-US',

  reducedMotion: false,
  highContrast: false,
  showShortcutHints: true,
};

const VALID_VIEWS: ReadonlySet<WorkspaceView> = new Set([
  'command',
  'inbox',
  'projects',
  'habits',
  'health',
  'calendar',
  'contacts',
  'student',
  'agency',
  'finance',
  'vault',
  'reset',
  'settings',
]);

const VALID_DARK_THEMES: ReadonlySet<DarkThemeVariant> = new Set([
  'obsidian-brass',
  'nordic-slate',
]);

const VALID_LIGHT_THEMES: ReadonlySet<LightThemeVariant> = new Set([
  'warm-alabaster',
]);

function normalizeDarkThemePref(raw: unknown): DarkThemeVariant {
  if (typeof raw === 'string' && VALID_DARK_THEMES.has(raw as DarkThemeVariant)) {
    return raw as DarkThemeVariant;
  }
  if (raw === 'graphite' || raw === 'steel-dark') return 'nordic-slate';
  return DEFAULT_PREFERENCES.preferredDarkTheme;
}

function normalizeLightThemePref(raw: unknown): LightThemeVariant {
  if (typeof raw === 'string' && VALID_LIGHT_THEMES.has(raw as LightThemeVariant)) {
    return raw as LightThemeVariant;
  }
  return DEFAULT_PREFERENCES.preferredLightTheme;
}

export function preferenceKey(userId: string | null): string {
  return `oryn_preferences_v1:${userId || 'local'}`;
}

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizePreferences(raw: unknown): WorkspacePreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PREFERENCES };
  }
  const src = raw as Record<string, unknown>;

  // Support migrating legacy compactDensity / largerText boolean flags cleanly
  const legacyDensity: DensityMode | undefined =
    src.compactDensity === true ? 'compact' : src.compactDensity === false ? 'comfortable' : undefined;
  const legacyTextSize: TextSizePreset | undefined =
    src.largerText === true ? 'large' : src.largerText === false ? 'normal' : undefined;

  const density: DensityMode =
    src.density === 'compact' || src.density === 'comfortable'
      ? src.density
      : legacyDensity ?? DEFAULT_PREFERENCES.density;

  const textSize: TextSizePreset =
    src.textSize === 'compact' || src.textSize === 'normal' || src.textSize === 'large'
      ? src.textSize
      : legacyTextSize ?? DEFAULT_PREFERENCES.textSize;

  return {
    defaultView:
      typeof src.defaultView === 'string' && VALID_VIEWS.has(src.defaultView as WorkspaceView)
        ? (src.defaultView as WorkspaceView)
        : DEFAULT_PREFERENCES.defaultView,
    weekStartsOn: src.weekStartsOn === 'sun' ? 'sun' : 'mon',
    timeFormat: src.timeFormat === '12h' ? '12h' : '24h',

    followSystemTheme: src.followSystemTheme === true,
    preferredDarkTheme: normalizeDarkThemePref(src.preferredDarkTheme),
    preferredLightTheme: normalizeLightThemePref(src.preferredLightTheme),
    liveHoverPreview: src.liveHoverPreview !== false,
    density,
    cornerStyle: src.cornerStyle === 'sharp' ? 'sharp' : 'crisp',

    fontPreset:
      src.fontPreset === 'editorial' || src.fontPreset === 'technical' || src.fontPreset === 'studio'
        ? src.fontPreset
        : DEFAULT_PREFERENCES.fontPreset,
    textSize,

    defaultCaptureTab:
      src.defaultCaptureTab === 'task' ||
      src.defaultCaptureTab === 'inbox' ||
      src.defaultCaptureTab === 'habit' ||
      src.defaultCaptureTab === 'client' ||
      src.defaultCaptureTab === 'finance'
        ? src.defaultCaptureTab
        : DEFAULT_PREFERENCES.defaultCaptureTab,
    defaultTaskPriority:
      src.defaultTaskPriority === 'now' ||
      src.defaultTaskPriority === 'high' ||
      src.defaultTaskPriority === 'normal' ||
      src.defaultTaskPriority === 'quick'
        ? src.defaultTaskPriority
        : DEFAULT_PREFERENCES.defaultTaskPriority,
    focusMinutes: clampInt(src.focusMinutes, DEFAULT_PREFERENCES.focusMinutes, 10, 90),
    shortBreakMinutes: clampInt(src.shortBreakMinutes, DEFAULT_PREFERENCES.shortBreakMinutes, 3, 20),
    longBreakMinutes: clampInt(src.longBreakMinutes, DEFAULT_PREFERENCES.longBreakMinutes, 10, 45),
    autoAdvanceBreaks: src.autoAdvanceBreaks === true,
    defaultAmbient:
      src.defaultAmbient === 'brown' ||
      src.defaultAmbient === 'rain' ||
      src.defaultAmbient === 'warm' ||
      src.defaultAmbient === 'off'
        ? src.defaultAmbient
        : DEFAULT_PREFERENCES.defaultAmbient,
    confirmDeletes: src.confirmDeletes === true,

    focusChimeEnabled: src.focusChimeEnabled !== false,
    browserAlertsEnabled: src.browserAlertsEnabled === true,
    overdueBannerEnabled: src.overdueBannerEnabled !== false,
    toastFeedbackEnabled: src.toastFeedbackEnabled !== false,

    shareWorkspaceContext:
      src.workspaceContextPolicyVersion === 2
        ? src.shareWorkspaceContext !== false
        : true,
    workspaceContextPolicyVersion: 2,
    aiResponseStyle:
      src.aiResponseStyle === 'concise' ||
      src.aiResponseStyle === 'audit' ||
      src.aiResponseStyle === 'tactical'
        ? src.aiResponseStyle
        : DEFAULT_PREFERENCES.aiResponseStyle,
    dictationLang:
      src.dictationLang === 'en-GB' ||
      src.dictationLang === 'es-ES' ||
      src.dictationLang === 'fr-FR' ||
      src.dictationLang === 'de-DE' ||
      src.dictationLang === 'en-US'
        ? src.dictationLang
        : DEFAULT_PREFERENCES.dictationLang,

    reducedMotion: src.reducedMotion === true,
    highContrast: src.highContrast === true,
    showShortcutHints: src.showShortcutHints !== false,
  };
}

export const PREFERENCES_UPDATED_EVENT = 'oryn-preferences-updated';

export function readPreferences(userId: string | null): WorkspacePreferences {
  try {
    const raw = window.localStorage.getItem(preferenceKey(userId));
    if (!raw) return { ...DEFAULT_PREFERENCES };
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function writePreferences(userId: string | null, prefs: WorkspacePreferences): void {
  const normalized = normalizePreferences({
    ...prefs,
    workspaceContextPolicyVersion: 2,
  });
  try {
    window.localStorage.setItem(preferenceKey(userId), JSON.stringify(normalized));
  } catch {
    // Storage may be unavailable in private browsing modes
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(PREFERENCES_UPDATED_EVENT, {
        detail: { userId, preferences: normalized },
      }),
    );
  }
}

export function updatePreferences(
  userId: string | null,
  patch: Partial<WorkspacePreferences>,
): WorkspacePreferences {
  const next = normalizePreferences({
    ...readPreferences(userId),
    ...patch,
    workspaceContextPolicyVersion: 2,
  });
  writePreferences(userId, next);
  applyPreferencesToDocument(next);
  return next;
}

export function applyPreferencesToDocument(prefs: WorkspacePreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.density = prefs.density;
  root.dataset.textSize = prefs.textSize;
  root.dataset.motion = prefs.reducedMotion ? 'reduced' : 'full';
  root.dataset.fontPreset = prefs.fontPreset;
  root.dataset.radiusMode = prefs.cornerStyle;
  root.dataset.contrast = prefs.highContrast ? 'high' : 'standard';
  root.dataset.kbdHints = prefs.showShortcutHints ? 'visible' : 'hidden';
}

export function playFocusChime(): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 calm interval
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.72);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.75);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
    return true;
  } catch {
    return false;
  }
}

export function sendBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}

export interface SettingsAuditSnapshot {
  themeVariant: ThemeVariant;
  currencyCode: CurrencyCode;
  gpaScale: GpaScale;
  preferences: WorkspacePreferences;
}
