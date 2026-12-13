import { ThemeMode } from '../types/os';

export type ThemeVariant =
  | 'universal'
  | 'steel-light'
  | 'steel-dark'
  | 'rose-light'
  | 'rose-dark';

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
  control: 6,
  surface: 6,
  panel: 12,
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
    id: 'universal',
    label: 'Universal · Dark',
    shortLabel: 'Universal',
    polarity: 'dark',
    description: 'Cobalt Obsidian workspace with hairline dividers and crisp electric cobalt accents.',
    swatches: { canvas: '#0D0E11', surface: '#16181D', accent: '#4C8DFF' },
    surfaces: {
      shell: '#08090B',
      canvas: '#0D0E11',
      recessed: '#0A0B0E',
      surface: '#111317',
      elevated: '#16181D',
      floating: '#16181D',
      borderSubtle: 'rgba(255, 255, 255, 0.06)',
      borderDefault: 'rgba(255, 255, 255, 0.08)',
    },
  },
  {
    id: 'steel-light',
    label: 'Porcelain · Light',
    shortLabel: 'Porcelain',
    polarity: 'light',
    description: 'Flat neutral light canvas with quiet shell contrast and 1px hairlines.',
    swatches: { canvas: '#FBFBFC', surface: '#FFFFFF', accent: '#0F948C' },
    surfaces: {
      shell: '#F3F3F4',
      canvas: '#FBFBFC',
      recessed: '#F3F3F4',
      surface: '#FBFBFC',
      elevated: '#FFFFFF',
      floating: '#FFFFFF',
      borderSubtle: 'rgba(0, 0, 0, 0.08)',
      borderDefault: 'rgba(0, 0, 0, 0.08)',
    },
  },
  {
    id: 'steel-dark',
    label: 'Slate · Dark',
    shortLabel: 'Slate',
    polarity: 'dark',
    description: 'Cool slate-tinted matte dark workspace with muted cyan accents.',
    swatches: { canvas: '#101419', surface: '#161C24', accent: '#4DA6B8' },
    surfaces: {
      shell: '#0B0E12',
      canvas: '#101419',
      recessed: '#0B0E12',
      surface: '#101419',
      elevated: '#161C24',
      floating: '#161C24',
      borderSubtle: 'rgba(215, 230, 248, 0.08)',
      borderDefault: 'rgba(215, 230, 248, 0.08)',
    },
  },
  {
    id: 'rose-light',
    label: 'Rosé · Light',
    shortLabel: 'Rosé',
    polarity: 'light',
    description: 'Warm neutral paper canvas with quiet rose-tinted accents.',
    swatches: { canvas: '#FAF8F9', surface: '#FFFFFF', accent: '#9E5269' },
    surfaces: {
      shell: '#F2EFF0',
      canvas: '#FAF8F9',
      recessed: '#F2EFF0',
      surface: '#FAF8F9',
      elevated: '#FFFFFF',
      floating: '#FFFFFF',
      borderSubtle: 'rgba(32, 20, 26, 0.08)',
      borderDefault: 'rgba(32, 20, 26, 0.08)',
    },
  },
  {
    id: 'rose-dark',
    label: 'Nocturne · Dark',
    shortLabel: 'Nocturne',
    polarity: 'dark',
    description: 'Warm plum charcoal matte workspace with dusty rose accents.',
    swatches: { canvas: '#141013', surface: '#1C161B', accent: '#BD7B92' },
    surfaces: {
      shell: '#0F0C0E',
      canvas: '#141013',
      recessed: '#0F0C0E',
      surface: '#141013',
      elevated: '#1C161B',
      floating: '#1C161B',
      borderSubtle: 'rgba(246, 224, 234, 0.08)',
      borderDefault: 'rgba(246, 224, 234, 0.08)',
    },
  },
];

const LEGACY_THEME_MAP: Record<string, ThemeVariant> = {
  blackout: 'universal',
  knightfall: 'universal',
  porcelain: 'steel-light',
  swiss: 'steel-light',
  graphite: 'steel-dark',
  nocturne: 'rose-dark',
  rose: 'rose-light',
};

export function isThemeVariant(value: unknown): value is ThemeVariant {
  return (
    value === 'universal' ||
    value === 'steel-light' ||
    value === 'steel-dark' ||
    value === 'rose-light' ||
    value === 'rose-dark'
  );
}

export function resolveThemePolarity(variant: ThemeVariant): ThemeMode {
  return variant === 'steel-light' || variant === 'rose-light' ? 'light' : 'dark';
}

export function getThemePreset(variant: ThemeVariant): ThemePreset {
  return THEME_PRESETS.find((preset) => preset.id === variant) ?? THEME_PRESETS[0];
}

export function normalizeThemeVariant(
  rawVariant: unknown,
  fallbackPolarity: ThemeMode = 'dark',
): ThemeVariant {
  if (rawVariant === 'studio') return fallbackPolarity === 'light' ? 'steel-light' : 'universal';
  if (isThemeVariant(rawVariant)) return rawVariant;
  if (typeof rawVariant === 'string' && LEGACY_THEME_MAP[rawVariant]) {
    return LEGACY_THEME_MAP[rawVariant];
  }
  return fallbackPolarity === 'light' ? 'steel-light' : 'universal';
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
