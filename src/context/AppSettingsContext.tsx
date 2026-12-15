import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AppSettings, OverlayState } from '../types';
import { I18nProvider } from '../i18n';

interface AppSettingsContextValue {
  settings: AppSettings | null;
  resolvedTheme: 'light' | 'dark';
  overlayState: OverlayState;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings | null>;
}

const AppSettingsContext = createContext<AppSettingsContextValue>({
  settings: null,
  resolvedTheme: 'light',
  overlayState: { visible: false, expanded: false },
  updateSettings: async () => null,
});

export const AppSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>('light');
  const [overlayState, setOverlayState] = useState<OverlayState>({ visible: false, expanded: false });

  useEffect(() => {
    let active = true;
    void Promise.all([
      window.meetingApi.getSettings(),
      window.meetingApi.getSystemTheme(),
      window.meetingApi.getOverlayState(),
    ]).then(([s, sys, ov]) => {
      if (!active) return;
      setSettings(s);
      setSystemTheme(sys);
      setOverlayState(ov);
    });

    const unsubs = [
      window.meetingApi.onSettingsChanged((next) => setSettings(next)),
      window.meetingApi.onSystemThemeChanged((t) => setSystemTheme(t)),
      window.meetingApi.onOverlayState((ov) => setOverlayState(ov)),
    ];
    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    settings?.theme === 'dark'
      ? 'dark'
      : settings?.theme === 'system'
        ? systemTheme
        : 'light';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = await window.meetingApi.updateSettings(patch);
    setSettings(next);
    return next;
  }, []);

  const uiLanguage = settings?.uiLanguage ?? 'zh';

  return (
    <AppSettingsContext.Provider value={{ settings, resolvedTheme, overlayState, updateSettings }}>
      <I18nProvider lang={uiLanguage}>{children}</I18nProvider>
    </AppSettingsContext.Provider>
  );
};

export function useAppSettings(): AppSettingsContextValue {
  return useContext(AppSettingsContext);
}
