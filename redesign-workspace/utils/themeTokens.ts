import { ThemeMode } from '../types/os';

export type ThemeVariant =
  | 'obsidian-brass'
  | 'nordic-slate'
  | 'warm-alabaster';

export interface ThemeSurfaceScale {
  shell: string;
  canvas: string;
  recessed: string;
  surface: string;
  elevated: string;
  floating: string;
  borderSubtle: string;
  borderDefault: string;
}

export interface ThemePreset {
  id: ThemeVariant;
  label: string;
  shortLabel: string;
  polarity: ThemeMode;
  description: string;
  swatches: { canvas: string; surface: string; accent: string };
  surfaces: ThemeSurfaceScale;
}

export const THEME_SWATCH_CSS_VARS = {
  canvas: '--bg-canvas',
  surface: '--bg-floating',
  accent: '--accent-primary',
} as const;

export const RADIUS_SCALE = {
  control: 4,
  surface: 6,
  panel: 8,
  pill: 999,
} as const;

export const MICRO_SPACE_SCALE = {
  tight: 6,
  base: 8,
} as const;

export const THEME_VARIANT_STORAGE_KEY = 'oryn_theme_variant_v2';
export const LEGACY_THEME_VARIANT_STORAGE_KEY = 'kairos_theme_variant_v1';

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'obsidian-brass',
    label: 'Obsidian & Brass',
    shortLabel: 'Obsidian & Brass',
    polarity: 'dark',
    description:
      'Deep matte carbon canvas with elevated graphite panels, warm bone ink, and brushed brass precision.',
    swatches: { canvas: '#131316', surface: '#1B1B1F', accent: '#C59B6D' },
    surfaces: {
      shell: '#0B0B0C',
      canvas: '#131316',
      recessed: '#0E0E10',
      surface: '#1B1B1F',
      elevated: '#1B1B1F',
      floating: '#1B1B1F',
      borderSubtle: 'rgba(242, 239, 233, 0.07)',
      borderDefault: 'rgba(242, 239, 233, 0.11)',
    },
  },
  {
    id: 'nordic-slate',
    label: 'Nordic Slate',
    shortLabel: 'Nordic Slate',
    polarity: 'dark',
    description:
      'Cool midnight slate ground with architectural steel surfaces, crisp alabaster type, and glacier blue accents.',
    swatches: { canvas: '#0C0F14', surface: '#141922', accent: '#6B8CAE' },
    surfaces: {
      shell: '#080B0F',
      canvas: '#0C0F14',
      recessed: '#0A0D12',
      surface: '#141922',
      elevated: '#141922',
      floating: '#141922',
      borderSubtle: 'rgba(237, 242, 247, 0.07)',
      borderDefault: 'rgba(237, 242, 247, 0.12)',
    },
  },
  {
    id: 'warm-alabaster',
    label: 'Warm Alabaster',
    shortLabel: 'Warm Alabaster',
    polarity: 'light',
    description:
      'Warm archival paper canvas with pure ivory elevation, deep ink typography, and espresso-bronze accents.',
    swatches: { canvas: '#F7F5F0', surface: '#FFFFFF', accent: '#8C583A' },
    surfaces: {
      shell: '#EFECE5',
      canvas: '#F7F5F0',
      recessed: '#ECE9E1',
      surface: '#FFFFFF',
      elevated: '#FFFFFF',
      floating: '#FFFFFF',
      borderSubtle: 'rgba(24, 24, 26, 0.075)',
      borderDefault: 'rgba(24, 24, 26, 0.12)',
    },
  },
];

const LEGACY_THEME_MAP: Record<string, ThemeVariant> = {
  universal: 'obsidian-brass',
  blackout: 'obsidian-brass',
  knightfall: 'obsidian-brass',
  'rose-dark': 'obsidian-brass',
  nocturne: 'obsidian-brass',
  'steel-dark': 'nordic-slate',
  graphite: 'nordic-slate',
  'steel-light': 'warm-alabaster',
  'rose-light': 'warm-alabaster',
  porcelain: 'warm-alabaster',
  swiss: 'warm-alabaster',
  rose: 'warm-alabaster',
  paper: 'warm-alabaster',
};

export function isThemeVariant(value: unknown): value is ThemeVariant {
  return (
    value === 'obsidian-brass' ||
    value === 'nordic-slate' ||
    value === 'warm-alabaster'
  );
}

export function resolveThemePolarity(variant: ThemeVariant): ThemeMode {
  return variant === 'warm-alabaster' ? 'light' : 'dark';
}

export function getThemePreset(variant: ThemeVariant): ThemePreset {
  return THEME_PRESETS.find((preset) => preset.id === variant) ?? THEME_PRESETS[0];
}

export function normalizeThemeVariant(
  rawVariant: unknown,
  fallbackPolarity: ThemeMode = 'dark',
): ThemeVariant {
  if (rawVariant === 'studio') return fallbackPolarity === 'light' ? 'warm-alabaster' : 'obsidian-brass';
  if (isThemeVariant(rawVariant)) return rawVariant;
  if (typeof rawVariant === 'string' && LEGACY_THEME_MAP[rawVariant]) {
    return LEGACY_THEME_MAP[rawVariant];
  }
  return fallbackPolarity === 'light' ? 'warm-alabaster' : 'obsidian-brass';
}

export function readThemeSwatchesFromCss(variant: ThemeVariant): {
  canvas: string;
  surface: string;
  accent: string;
} {
  const fallback = getThemePreset(variant).swatches;
  if (typeof document === 'undefined' || typeof window === 'undefined') return fallback;
  const probe = document.createElement('span');
  probe.setAttribute('data-theme', variant);
  probe.style.display = 'none';
  document.documentElement.appendChild(probe);
  const cs = window.getComputedStyle(probe);
  const canvas = cs.getPropertyValue(THEME_SWATCH_CSS_VARS.canvas).trim() || fallback.canvas;
  const surface = cs.getPropertyValue(THEME_SWATCH_CSS_VARS.surface).trim() || fallback.surface;
  const accent = cs.getPropertyValue(THEME_SWATCH_CSS_VARS.accent).trim() || fallback.accent;
  probe.remove();
  return { canvas, surface, accent };
}
