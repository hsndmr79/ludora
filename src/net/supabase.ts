import { createClient, type FunctionRegion, type SupabaseClient } from '@supabase/supabase-js';
import { captureError, crumb } from '../debug/trail';

// Sunucu adresi: LUDORA_* (depodaki .env.production) once gelir; boylece Vercel ayarlarina dokunmadan tasinabilir.
const url = (import.meta.env.VITE_LUDORA_API_URL ?? import.meta.env.VITE_SUPABASE_URL) as string | undefined;
const key = (import.meta.env.VITE_LUDORA_API_KEY ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;
/** Veritabaninin bolgesi (Supabase projesi). 'none' = kapali. */
const FN_REGION = ((import.meta.env.VITE_SUPABASE_REGION as string | undefined) ?? 'ap-southeast-2').replace('none', '');

/** Cevrimici mod acik (sunucu kuruldu). Kapatmak icin VITE_ONLINE_ENABLED=0. */
export const onlineAvailable = !!(url && key) && import.meta.env.VITE_ONLINE_ENABLED !== '0';

/** Onceki sunucular (bolge tasimasi): oradaki misafir oturumu yeni sunucuya aktarilir, oyuncu kendi hesabiyla devam eder. */
const OLD_REFS = ['iiftflbkqgnwejtmztei'];
function carrySession() {
  try {
    const ref = new URL(url!).hostname.split('.')[0];
    const target = `sb-${ref}-auth-token`;
    if (localStorage.getItem(target)) return;
    for (const old of OLD_REFS) {
      if (old === ref) continue;
      const raw = localStorage.getItem(`sb-${old}-auth-token`);
      if (!raw) continue;
      const s = JSON.parse(raw);
      if (!s?.refresh_token) continue;
      // erisim anahtari eski sunucunun; hemen yenilensin diye suresi dolmus say (yenileme anahtari tasindi)
      localStorage.setItem(target, JSON.stringify({ ...s, expires_at: 0, expires_in: 0 }));
      return;
    }
  } catch {
    /* yok say */
  }
}
if (onlineAvailable) carrySession();

export const supabase: SupabaseClient | null = onlineAvailable
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

const NAME_KEY = 'ludora.name';

export function savedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}
export function saveName(n: string) {
  try {
    localStorage.setItem(NAME_KEY, n);
  } catch {
    /* yok say */
  }
}

/**
 * Misafir oturumu: Pi entegrasyonundan once test icin anonim giris.
 * (Pi Browser'a gecince yerini Pi ile giris alacak.)
 */
let signingIn: Promise<string> | null = null;
export async function ensureSession(): Promise<string> {
  if (!supabase) throw new Error('online disabled');
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  // Ilk acilista birkac istek ayni anda gelir: hepsi tek misafir hesabini beklesin (yoksa her biri ayri hesap acar)
  signingIn ??= supabase.auth
    .signInAnonymously()
    .then(({ data: d2, error }) => {
      if (error || !d2.user) throw error ?? new Error('auth failed');
      return d2.user.id;
    })
    .finally(() => (signingIn = null));
  return signingIn;
}

export class GameApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Hamle ('act') yaniti: sunucunun kaydettigi yeni durum. */
export interface ActResult {
  room: string;
  version: number;
  pub: unknown;
  deadline: string | null;
  hand: unknown;
  over: boolean;
}
export const actListeners = new Set<(r: ActResult) => void>();

/** Sunucudaki "game" fonksiyonunu cagirir. */
export async function callGame<T = any>(op: string, payload: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new GameApiError(0, 'online disabled');
  await ensureSession();
  const started = performance.now();
  // Oyun fonksiyonu veritabaniyla ayni bolgede calissin (her istekte onlarca DB sorgusu var; uzak bolgede her biri ~300 ms)
  const invoke = () => supabase!.functions.invoke('game', { body: { op, ...payload }, ...(FN_REGION ? { region: FN_REGION as FunctionRegion } : {}) });
  let { data, error } = await invoke();
  // Telefonda anlik baglanti kopmasi: istek hic gidemediyse (sunucu yaniti yok) kisa bir beklemeyle tekrar dene
  for (let i = 0; i < 2 && error && !(error as { context?: Response }).context; i++) {
    await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    ({ data, error } = await invoke());
  }
  const ms = Math.round(performance.now() - started);
  if (!error && op !== 'bugReport' && op !== 'tick') crumb('api', `${op} ✓ ${ms}ms`);
  // Hamle yaniti yeni masa durumunu da getirir: masa ekrani hemen guncellensin
  if (!error && op === 'act' && data && typeof data === 'object' && 'room' in data) for (const l of actListeners) l(data as ActResult);
  if (error) {
    let msg = error.message;
    let status = 500;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) {
        status = ctx.status;
        const body = await ctx.json();
        msg = body?.error ?? msg;
      }
    } catch {
      /* yok say */
    }
    if (op !== 'bugReport') {
      crumb('api', `${op} ✗ ${status} ${msg} ${ms}ms`);
      if (status >= 500) captureError(`sunucu ${op}: ${msg}`, undefined, 'api');
    }
    throw new GameApiError(status, msg);
  }
  return data as T;
}
