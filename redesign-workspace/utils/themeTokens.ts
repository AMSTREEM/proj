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
    id: 'universal',
    label: 'Universal · Warm Obsidian',
    shortLabel: 'Obsidian',
    polarity: 'dark',
    description: 'Warm deep obsidian workspace with elevated graphite surfaces and brushed bronze accents.',
    swatches: { canvas: '#151412', surface: '#24211D', accent: '#C89B6E' },
    surfaces: {
      shell: '#0E0D0C',
      canvas: '#151412',
      recessed: '#12110F',
      surface: '#1C1A17',
      elevated: '#24211D',
      floating: '#24211D',
      borderSubtle: 'rgba(255, 248, 238, 0.06)',
      borderDefault: 'rgba(255, 248, 238, 0.09)',
    },
  },
  {
    id: 'steel-light',
    label: 'Porcelain · Light',
    shortLabel: 'Porcelain',
    polarity: 'light',
    description: 'Flat neutral light canvas with quiet shell contrast and 1px hairlines.',
    swatches: { canvas: '#F8F9FA', surface: '#FFFFFF', accent: '#0F948C' },
    surfaces: {
      shell: '#F2F3F5',
      canvas: '#F8F9FA',
      recessed: '#EFF1F4',
      surface: '#FFFFFF',
      elevated: '#FFFFFF',
      floating: '#FFFFFF',
      borderSubtle: 'rgba(15, 23, 42, 0.065)',
      borderDefault: 'rgba(15, 23, 42, 0.10)',
    },
  },
  {
    id: 'steel-dark',
    label: 'Slate · Dark',
    shortLabel: 'Slate',
    polarity: 'dark',
    description: 'Cool slate-tinted matte dark workspace with muted cyan accents.',
    swatches: { canvas: '#0E1217', surface: '#181E27', accent: '#4DA6B8' },
    surfaces: {
      shell: '#0A0D11',
      canvas: '#0E1217',
      recessed: '#0B0E13',
      surface: '#131820',
      elevated: '#181E27',
      floating: '#181E27',
      borderSubtle: 'rgba(215, 230, 248, 0.065)',
      borderDefault: 'rgba(215, 230, 248, 0.11)',
    },
  },
  {
    id: 'rose-light',
    label: 'Rosé · Light',
    shortLabel: 'Rosé',
    polarity: 'light',
    description: 'Warm neutral paper canvas with quiet rose-tinted accents.',
    swatches: { canvas: '#F9F7F8', surface: '#FFFFFF', accent: '#9E5269' },
    surfaces: {
      shell: '#F1EDEE',
      canvas: '#F9F7F8',
      recessed: '#EFEAEC',
      surface: '#FFFFFF',
      elevated: '#FFFFFF',
      floating: '#FFFFFF',
      borderSubtle: 'rgba(32, 20, 26, 0.065)',
      borderDefault: 'rgba(32, 20, 26, 0.10)',
    },
  },
  {
    id: 'rose-dark',
    label: 'Nocturne · Dark',
    shortLabel: 'Nocturne',
    polarity: 'dark',
    description: 'Warm plum charcoal matte workspace with dusty rose accents.',
    swatches: { canvas: '#130F12', surface: '#20191E', accent: '#BD7B92' },
    surfaces: {
      shell: '#0E0B0D',
      canvas: '#130F12',
      recessed: '#100C0F',
      surface: '#191418',
      elevated: '#20191E',
      floating: '#20191E',
      borderSubtle: 'rgba(246, 224, 234, 0.065)',
      borderDefault: 'rgba(246, 224, 234, 0.11)',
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
