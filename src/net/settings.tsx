// Uygulama ayarlari: ses, animasyonlari azalt, acik tema, ipuclari, global duyurular, saka tepkileri.
// Cihazda saklanir; cevrimici hesapta sunucuya da yazilir.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { callGame, onlineAvailable } from './supabase';
import { useProfile } from './profile';

export interface Settings {
  sound: boolean;
  reduceMotion: boolean;
  lightTheme: boolean;
  tips: boolean;
  globalBanners: boolean;
  pranks: boolean;
  /** Kart ve taslarda kolay secilen renkler. */
  easyColors: boolean;
}
const DEFAULTS: Settings = {
  sound: true,
  reduceMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  lightTheme: false,
  tips: true,
  globalBanners: true,
  pranks: true,
  easyColors: false,
};
const KEY = 'ludora.settings';

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

const Ctx = createContext<{ settings: Settings; set: (p: Partial<Settings>) => void }>({ settings: DEFAULTS, set: () => {} });

export function SettingsProvider({ children }: { children: ReactNode }) {
  const prof = useProfile();
  const [settings, setSettings] = useState<Settings>(load);

  // Sunucudaki ayarlar (baska cihazdan) gelince birlestir
  useEffect(() => {
    const s = prof?.profile?.settings;
    if (s && Object.keys(s).length) setSettings((cur) => ({ ...cur, ...s }));
  }, [prof?.profile?.settings]);

  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle('reduce-motion', settings.reduceMotion);
    el.classList.toggle('theme-light', settings.lightTheme);
    el.classList.toggle('easy-colors', settings.easyColors);
    setSoundEnabled(settings.sound);
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* yok say */
    }
  }, [settings]);

  const set = useCallback(
    (p: Partial<Settings>) => {
      setSettings((cur) => ({ ...cur, ...p }));
      if (onlineAvailable && prof?.profile) callGame('setSettings', { settings: p }).catch(() => {});
    },
    [prof?.profile],
  );

  return <Ctx.Provider value={{ settings, set }}>{children}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);

let soundOn = true;
export const setSoundEnabled = (on: boolean) => {
  soundOn = on;
};
export const isSoundOn = () => soundOn;
