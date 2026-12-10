import { ThemeMode } from '../types/os';

export type ThemeVariant =
  | 'universal'
  | 'steel-light'
  | 'steel-dark'
  | 'rose-light'
  | 'rose-dark';

export interface ThemePreset {
  id: ThemeVariant;
  label: string;
  shortLabel: string;
  polarity: ThemeMode;
  description: string;
  swatches: { canvas: string; surface: string; accent: string };
}

export const THEME_VARIANT_STORAGE_KEY = 'oryn_theme_variant_v2';
export const LEGACY_THEME_VARIANT_STORAGE_KEY = 'kairos_theme_variant_v1';

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'universal',
    label: 'Universal',
    shortLabel: 'Universal',
    polarity: 'dark',
    description: 'A quiet obsidian workspace with restrained crimson signals.',
    swatches: { canvas: '#08090B', surface: '#111317', accent: '#B51F32' },
  },
  {
    id: 'steel-light',
    label: 'Steel · Light',
    shortLabel: 'Steel',
    polarity: 'light',
    description: 'Cool stone, soft graphite and muted steel blue.',
    swatches: { canvas: '#F0F3F6', surface: '#FFFFFF', accent: '#536F89' },
  },
  {
    id: 'steel-dark',
    label: 'Steel · Dark',
    shortLabel: 'Steel',
    polarity: 'dark',
    description: 'Deep slate surfaces with calm, desaturated blue accents.',
    swatches: { canvas: '#0D1218', surface: '#141C25', accent: '#8298AE' },
  },
  {
    id: 'rose-light',
    label: 'Rose · Light',
    shortLabel: 'Rose',
    polarity: 'light',
    description: 'Warm ivory, soft blush and a muted rose accent.',
    swatches: { canvas: '#F7F0F2', surface: '#FFFAFB', accent: '#9B6277' },
  },
  {
    id: 'rose-dark',
    label: 'Rose · Dark',
    shortLabel: 'Rose',
    polarity: 'dark',
    description: 'Deep plum-charcoal surfaces with quiet rose highlights.',
    swatches: { canvas: '#151014', surface: '#211820', accent: '#B87991' },
  },
];

const LEGACY_THEME_MAP: Record<string, ThemeVariant> = {
  blackout: 'universal',
  knightfall: 'universal',
  porcelain: 'steel-light',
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
