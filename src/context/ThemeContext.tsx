import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {useColorScheme} from 'react-native';
import {AppTheme, DARK_THEME, LIGHT_THEME} from '../constants/colors';
import {getSetting, setSetting} from '../db/database';

export type ThemeMode = 'system' | 'light' | 'dark';

interface ThemeContextValue {
  theme: AppTheme;
  mode: ThemeMode;
  setDarkMode: (enabled: boolean) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: LIGHT_THEME,
  mode: 'system',
  setDarkMode: async () => {},
});

export const ThemeProvider: React.FC<{children: React.ReactNode}> = ({
  children,
}) => {
  const systemScheme = useColorScheme();
  const [mode, setMode] = useState<ThemeMode>('system');

  useEffect(() => {
    getSetting('theme_mode')
      .then(saved => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setMode(saved);
        }
      })
      .catch(() => {
        // Ignore if DB not initialized yet
      });
  }, []);

  const setDarkMode = useCallback(async (enabled: boolean) => {
    const next: ThemeMode = enabled ? 'dark' : 'light';
    setMode(next);
    await setSetting('theme_mode', next);
  }, []);

  const isDark =
    mode === 'dark' || (mode === 'system' && systemScheme === 'dark');
  const theme = isDark ? DARK_THEME : LIGHT_THEME;

  return (
    <ThemeContext.Provider value={{theme, mode, setDarkMode}}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useAppTheme(): AppTheme {
  return useContext(ThemeContext).theme;
}

export function useThemeControls(): {
  isDark: boolean;
  mode: ThemeMode;
  setDarkMode: (enabled: boolean) => Promise<void>;
} {
  const {theme, mode, setDarkMode} = useContext(ThemeContext);
  return {isDark: theme.isDark, mode, setDarkMode};
}
