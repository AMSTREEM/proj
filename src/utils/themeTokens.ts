import { ThemeMode } from '../types/os';

export type ThemeVariant =
  | 'universal'
  | 'steel-light'
  | 'steel-dark'
  | 'rose-light'
  | 'rose-dark';

export interface ThemeTactileSurface {
  highlightInset: string;
  elevationShadow: string;
  recessShadow: string;
  elevationStep: string;
}

export interface ThemePreset {
  id: ThemeVariant;
  label: string;
  shortLabel: string;
  polarity: ThemeMode;
  description: string;
  swatches: { canvas: string; surface: string; accent: string };
  tactile: ThemeTactileSurface;
}

export const THEME_VARIANT_STORAGE_KEY = 'oryn_theme_variant_v2';
export const LEGACY_THEME_VARIANT_STORAGE_KEY = 'kairos_theme_variant_v1';

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'steel-light',
    label: 'Porcelain · Light',
    shortLabel: 'Porcelain',
    polarity: 'light',
    description:
      'Tactile #FAFAFA canvas, pure #FFFFFF surfaces, 1px #E5E5E5 hairlines, and crisp inner top-edge bevels.',
    swatches: { canvas: '#FAFAFA', surface: '#FFFFFF', accent: '#E11D48' },
    tactile: {
      highlightInset: 'inset 0 1px 0 rgba(255, 255, 255, 0.85)',
      elevationShadow: '0 1px 1px rgba(17, 17, 17, 0.03)',
      recessShadow: 'inset 0 1px 2px rgba(17, 17, 17, 0.04)',
      elevationStep: '#F4F4F5',
    },
  },
  {
    id: 'universal',
    label: 'Universal · Dark',
    shortLabel: 'Universal',
    polarity: 'dark',
    description:
      'Obsidian monochrome dark workspace with crisp 1px structural hairlines and inset top-edge illumination.',
    swatches: { canvas: '#08090B', surface: '#111317', accent: '#B51F32' },
    tactile: {
      highlightInset: 'inset 0 1px 0 rgba(255, 255, 255, 0.06)',
      elevationShadow: '0 1px 2px rgba(0, 0, 0, 0.35)',
      recessShadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.32)',
      elevationStep: '#17191E',
    },
  },
  {
    id: 'steel-dark',
    label: 'Slate · Dark',
    shortLabel: 'Slate',
    polarity: 'dark',
    description:
      'Cool graphite surfaces with Linear hairline dividers and tactile top-edge highlights.',
    swatches: { canvas: '#0D1218', surface: '#141C25', accent: '#8298AE' },
    tactile: {
      highlightInset: 'inset 0 1px 0 rgba(255, 255, 255, 0.06)',
      elevationShadow: '0 1px 2px rgba(0, 0, 0, 0.34)',
      recessShadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.3)',
      elevationStep: '#1C2530',
    },
  },
  {
    id: 'rose-light',
    label: 'Paper · Warm',
    shortLabel: 'Paper',
    polarity: 'light',
    description:
      'Warm ivory paper plates with dusty rose-umber hairlines and crisp specular top edges.',
    swatches: { canvas: '#F7F0F2', surface: '#FFFAFB', accent: '#9B6277' },
    tactile: {
      highlightInset: 'inset 0 1px 0 rgba(255, 255, 255, 0.88)',
      elevationShadow: '0 1px 1px rgba(48, 37, 43, 0.035)',
      recessShadow: 'inset 0 1px 2px rgba(48, 37, 43, 0.04)',
      elevationStep: '#F1E9EA',
    },
  },
  {
    id: 'rose-dark',
    label: 'Nocturne · Dark',
    shortLabel: 'Nocturne',
    polarity: 'dark',
    description:
      'Deep plum charcoal plates with subtle rose hairlines and tactile inset highlights.',
    swatches: { canvas: '#151014', surface: '#211820', accent: '#B87991' },
    tactile: {
      highlightInset: 'inset 0 1px 0 rgba(255, 255, 255, 0.06)',
      elevationShadow: '0 1px 2px rgba(0, 0, 0, 0.36)',
      recessShadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.34)',
      elevationStep: '#281F27',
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
  fallbackPolarity: ThemeMode = 'light',
): ThemeVariant {
  if (rawVariant === 'studio') return fallbackPolarity === 'light' ? 'steel-light' : 'universal';
  if (isThemeVariant(rawVariant)) return rawVariant;
  if (typeof rawVariant === 'string' && LEGACY_THEME_MAP[rawVariant]) {
    return LEGACY_THEME_MAP[rawVariant];
  }
  return fallbackPolarity === 'light' ? 'steel-light' : 'universal';
}
