// Yonetici ayarlarini (fiyatlar, salon sinirlari...) okur; varsayilanlarla birlestirir.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { DEFAULT_CONFIG, mergeConfig, type AppConfig } from '../server/config';

let cache: AppConfig | null = null;
let pending: Promise<AppConfig> | null = null;

export function loadConfig(): Promise<AppConfig> {
  if (cache) return Promise.resolve(cache);
  if (!supabase) return Promise.resolve(DEFAULT_CONFIG);
  if (!pending)
    pending = Promise.resolve(supabase.from('app_config').select('key,value')).then(({ data }) => {
      cache = mergeConfig((data ?? []) as { key: string; value: unknown }[]);
      return cache;
    }, () => DEFAULT_CONFIG);
  return pending;
}

export function useConfig(): AppConfig {
  const [cfg, setCfg] = useState<AppConfig>(cache ?? DEFAULT_CONFIG);
  useEffect(() => {
    loadConfig().then(setCfg);
  }, []);
  return cfg;
}
