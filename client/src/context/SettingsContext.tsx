import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import type { Settings } from '../lib/types';

const fallback: Settings = { id: '', gymName: 'PEAKFORM' };

const SettingsContext = createContext<{ settings: Settings; reload: () => Promise<void> }>({ settings: fallback, reload: async () => undefined });

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(fallback);
  const reload = useCallback(async () => {
    try {
      const { data } = await api.get<Settings>('/public/settings');
      setSettings(data);
    } catch {
      /* keep defaults; pages still render */
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return <SettingsContext.Provider value={{ settings, reload }}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
