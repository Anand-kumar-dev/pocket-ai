import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceElevated: '#F1F5F9',
    backgroundElement: '#F1F5F9',
    backgroundSelected: '#E2E8F0',
    border: '#E2E8F0',
    accent: '#0D9488',
    accentForeground: '#FFFFFF',
    accentSoft: '#CCFBF1',
    fastPath: '#0284C7',
    fastPathSoft: '#E0F2FE',
    warning: '#D97706',
    warningSoft: '#FEF3C7',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    success: '#059669',
    successSoft: '#D1FAE5',
  },
  dark: {
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    background: '#090D12',
    surface: '#111822',
    surfaceElevated: '#1A2330',
    backgroundElement: '#1A2330',
    backgroundSelected: '#253142',
    border: '#1F2A38',
    accent: '#2DD4BF',
    accentForeground: '#062824',
    accentSoft: '#113A36',
    fastPath: '#38BDF8',
    fastPathSoft: '#0F2B3D',
    warning: '#FBBF24',
    warningSoft: '#3B2C0A',
    danger: '#F87171',
    dangerSoft: '#3D1518',
    success: '#34D399',
    successSoft: '#0D3326',
  },
} as const;

export type ThemePalette = (typeof Colors)['light'] | (typeof Colors)['dark'];
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, serif',
    rounded: 'system-ui, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 48,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 72 }) ?? 0;
export const MaxContentWidth = 820;
