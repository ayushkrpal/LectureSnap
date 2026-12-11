export interface AppTheme {
  isDark: boolean;
  background: string;
  secondaryBackground: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  ink: string;
  inkSecondary: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  purple: string;
  purpleSoft: string;
  teal: string;
  tealSoft: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
}

export const SPACING = {
  screen: 20,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  section: 28,
} as const;

export const RADIUS = {
  sm: 8,
  button: 12,
  card: 16,
  sheet: 24,
} as const;

export const LIGHT_THEME: AppTheme = {
  isDark: false,
  background: '#FFFFFF',
  secondaryBackground: '#F7F7F7',
  surface: '#FFFFFF',
  surfaceMuted: '#F7F7F7',
  border: '#EAEAEA',
  ink: '#171717',
  inkSecondary: '#242424',
  textPrimary: '#111111',
  textSecondary: '#777777',
  textMuted: '#A3A3A3',
  primary: '#5278E8',
  primarySoft: '#EEF3FF',
  primaryText: '#FFFFFF',
  purple: '#8B70D6',
  purpleSoft: '#F3EFFF',
  teal: '#48A6A0',
  tealSoft: '#EBF7F6',
  danger: '#DF6262',
  dangerSoft: '#FDEEEE',
  success: '#36A477',
  successSoft: '#EAF7F0',
  warning: '#E6A23C',
  warningSoft: '#FFF5E5',
};

export const DARK_THEME: AppTheme = {
  isDark: true,
  background: '#111111',
  secondaryBackground: '#171717',
  surface: '#171717',
  surfaceMuted: '#242424',
  border: '#2A2A2A',
  ink: '#F5F5F5',
  inkSecondary: '#E5E5E5',
  textPrimary: '#F5F5F5',
  textSecondary: '#9E9E9E',
  textMuted: '#6E6E6E',
  primary: '#6B8EF0',
  primarySoft: '#1B2440',
  primaryText: '#FFFFFF',
  purple: '#9F86E4',
  purpleSoft: '#261E3A',
  teal: '#5CB9B3',
  tealSoft: '#172E2C',
  danger: '#E87474',
  dangerSoft: '#351C1C',
  success: '#48B88A',
  successSoft: '#162F25',
  warning: '#EEA946',
  warningSoft: '#352814',
};

// Restrained, cohesive 8-colour palette for folder icon accents
export const COURSE_PALETTE: string[] = [
  '#5278E8', // Blue
  '#48A6A0', // Teal
  '#8B70D6', // Purple
  '#36A477', // Green
  '#E6A23C', // Amber
  '#DF6262', // Rose / Red
  '#5E6AD2', // Indigo
  '#64748B', // Slate
];

export function pickCourseColor(index: number): string {
  return COURSE_PALETTE[Math.abs(index) % COURSE_PALETTE.length];
}
