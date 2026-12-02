// Edge Function icin paketlenen giris noktasi (npm run build:server -> supabase/functions/_shared/games.js)
import type { GameAdapter, GameId } from './adapter';
import { pistiAdapter } from './pistiAdapter';
import { tavlaAdapter } from './tavlaAdapter';
import { okeyAdapter } from './okeyAdapter';
import { okey101Adapter } from './okey101Adapter';

export { GameRuleError } from './adapter';
export type { GameAdapter, GameId } from './adapter';
export { cryptoRng } from '../games/cards';
export { START_CHIPS, checkDaily, claimDaily, emptyDaily, clampTz, localDate, welcomeBack, validateNickname, isAvatar, levelOf, hasProfanity } from './economy';

export const ADAPTERS: Partial<Record<GameId, GameAdapter<any, any, any>>> = {
  pisti: pistiAdapter,
  tavla: tavlaAdapter,
  okey: okeyAdapter,
  okey101: okey101Adapter,
};

/** Insan oyuncunun hamle suresi (saniye). Sure dolunca sunucu otomatik oynar. */
export const TURN_SECONDS = 25;
/** El arasi bekleme (saniye). */
export const BETWEEN_HANDS_SECONDS = 8;
/** Bot hamleleri arasi bekleme (milisaniye). */
export const BOT_DELAY_MS = 800;

/** Masa adi/oyuncu adi temizligi (basit kufur filtresi ileride genisletilecek). */
export function cleanName(raw: unknown): string {
  const s = String(raw ?? '')
    .replace(/[<>\u0000-\u001f]/g, '')
    .trim()
    .slice(0, 20);
  return s.length >= 2 ? s : 'Misafir';
}
