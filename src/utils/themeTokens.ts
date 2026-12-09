import { ThemeMode } from '../types/os';

export type ThemeVariant = 'blackout' | 'knightfall' | 'porcelain' | 'graphite' | 'nocturne' | 'rose';

export interface ThemePreset {
  id: ThemeVariant;
  label: string;
  shortLabel: string;
  polarity: ThemeMode;
  description: string;
  swatches: {
    canvas: string;
    surface: string;
    accent: string;
  };
}

export const THEME_VARIANT_STORAGE_KEY = 'kairos_theme_variant_v1';
export const LEGACY_THEME_VARIANT_STORAGE_KEY = 'arcos_2027_theme_variant_v1';

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'blackout',
    label: 'Blackout',
    shortLabel: 'Blackout',
    polarity: 'dark',
    description: 'Absolute #000000 void canvas with 1px graphite hairlines and razor crimson signals.',
    swatches: {
      canvas: '#000000',
      surface: '#070709',
      accent: '#DC2626',
    },
  },
  {
    id: 'knightfall',
    label: 'Knightfall',
    shortLabel: 'Knightfall',
    polarity: 'dark',
    description: 'Matte obsidian #0A0A0B workspace with #0E0E10 rail and disciplined crimson focus.',
    swatches: {
      canvas: '#0A0A0B',
      surface: '#0E0E10',
      accent: '#E11D48',
    },
  },
  {
    id: 'porcelain',
    label: 'Porcelain',
    shortLabel: 'Porcelain',
    polarity: 'light',
    description: 'Warm neutral paper canvas with crisp 1px stone borders and refined burgundy ink.',
    swatches: {
      canvas: '#F6F5F1',
      surface: '#FFFFFF',
      accent: '#BE123C',
    },
  },
  {
    id: 'graphite',
    label: 'Graphite',
    shortLabel: 'Graphite',
    polarity: 'dark',
    description: 'Cool slate workspace engineered for long analytical sessions and cobalt clarity.',
    swatches: {
      canvas: '#0D1017',
      surface: '#131822',
      accent: '#3B82F6',
    },
  },
  {
    id: 'nocturne',
    label: 'Nocturne',
    shortLabel: 'Nocturne',
    polarity: 'dark',
    description: 'Deep plum, muted berry, charcoal and restrained rose accents.',
    swatches: { canvas: '#100D13', surface: '#19131D', accent: '#A45B78' },
  },
  {
    id: 'rose',
    label: 'Rosé',
    shortLabel: 'Rosé',
    polarity: 'light',
    description: 'Blush, warm ivory, dusty rose and muted mauve with a quiet editorial finish.',
    swatches: { canvas: '#F7F0EF', surface: '#FFFAF8', accent: '#A65F79' },
  },
];

export function isThemeVariant(value: unknown): value is ThemeVariant {
  return (
    value === 'blackout' ||
    value === 'knightfall' ||
    value === 'porcelain' ||
    value === 'graphite' ||
    value === 'nocturne' ||
    value === 'rose'
  );
}

export function resolveThemePolarity(variant: ThemeVariant): ThemeMode {
  return variant === 'porcelain' || variant === 'rose' ? 'light' : 'dark';
}

export function getThemePreset(variant: ThemeVariant): ThemePreset {
  return THEME_PRESETS.find((preset) => preset.id === variant) ?? THEME_PRESETS[1];
}

export function normalizeThemeVariant(
  rawVariant: unknown,
  fallbackPolarity: ThemeMode = 'dark',
): ThemeVariant {
  if (rawVariant === 'studio') {
    return fallbackPolarity === 'light' ? 'porcelain' : 'knightfall';
  }
  if (isThemeVariant(rawVariant)) {
    const presetPolarity = resolveThemePolarity(rawVariant);
    if (presetPolarity === fallbackPolarity) {
      return rawVariant;
    }
  }
  return fallbackPolarity === 'light' ? 'porcelain' : 'knightfall';
}
