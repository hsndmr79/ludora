// Sosyal kurallar: sohbet filtresi, sikayet kategorileri, yas delili tespiti.
// Hem tarayicida (testler/arayuz) hem sunucuda (Deno) calisir.

/** Kufur kokleri. Kisa olanlar sadece tam kelime olarak, uzunlar kelime basinda yakalanir. */
const BAD_EXACT = ['amk', 'aq', 'oç', 'piç', 'sik', 'göt', 'dick', 'cunt', 'fag'];
const BAD_STEMS = ['orospu', 'yarrak', 'ibne', 'kahpe', 'siktir', 'sikerim', 'sikeyim', 'amına', 'amina', 'yavşak', 'yavsak', 'gavat', 'pezevenk', 'fuck', 'shit', 'bitch', 'nigger', 'nigga', 'whore', 'pussy', 'asshole', 'bastard', 'motherfuck', 'puta', 'mierda', 'scheisse', 'merde', 'blyat', 'suka'];

const norm = (w: string) =>
  w
    .toLocaleLowerCase('tr')
    .replace(/[0@]/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/[5$]/g, 's')
    .replace(/(.)\1{2,}/g, '$1')
    .replace(/[^\p{L}]/gu, '');

const isBadWord = (w: string) => {
  const n = norm(w);
  if (!n) return false;
  if (BAD_EXACT.includes(n)) return true;
  return BAD_STEMS.some((s) => n.startsWith(s) || (s.length >= 5 && n.includes(s)));
};

/** Kotu kelimeleri yildizla kapatir. */
export function maskProfanity(text: string): { text: string; masked: boolean } {
  let masked = false;
  const out = text.replace(/[\p{L}\p{N}@$!|]+/gu, (w) => {
    if (!isBadWord(w)) return w;
    masked = true;
    return w[0] + '*'.repeat(Math.max(2, w.length - 1));
  });
  return { text: out, masked };
}

export const CHAT_MAX = 200;
export const DM_MAX = 500;
export const CHAT_COOLDOWN_MS = 1200;

/** Sohbet mesajini temizler: bosluklari toplar, uzunlugu sinirlar, kufru kapatir. */
export function cleanChat(raw: unknown, max = CHAT_MAX): { ok: true; text: string; masked: boolean } | { ok: false; error: 'empty' | 'length' } {
  const t = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return { ok: false, error: 'empty' };
  if (t.length > max) return { ok: false, error: 'length' };
  const m = maskProfanity(t);
  return { ok: true, text: m.text, masked: m.masked };
}

export const REPORT_CATEGORIES = ['sexual_harassment', 'sexual_abuse', 'minor_inappropriate', 'underage', 'threat', 'blackmail', 'fraud', 'hate', 'insult', 'cheating', 'photo', 'other'] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];
/** Ciddi sikayetler yonetici panelinde en ustte "acil" gorunur. */
export const URGENT: ReportCategory[] = ['sexual_abuse', 'minor_inappropriate', 'threat', 'blackmail'];
export const reportPriority = (c: ReportCategory): 'urgent' | 'high' | 'normal' => (URGENT.includes(c) ? 'urgent' : c === 'underage' ? 'high' : 'normal');
export const isReportCategory = (c: unknown): c is ReportCategory => REPORT_CATEGORIES.includes(c as ReportCategory);

/**
 * Kullanicinin kendi mesajinda yasini acikca 18'den kucuk soylemesi (yas sikayeti icin otomatik delil).
 * Sadece isaret eder; karari her zaman yonetici verir.
 */
export function mentionsMinorAge(text: string): boolean {
  const t = text.toLocaleLowerCase('tr');
  const pats = [
    /\b(1[0-7]|[5-9])\s*(yaşındayım|yasindayim|yaşında|yasinda|yaşım|yasim)\b/,
    /\byaşım\s*(1[0-7]|[5-9])\b/,
    /\b(i'?m|i am)\s*(1[0-7]|[5-9])\b(\s*(years?|yrs?|yo))?/,
    /\b(1[0-7]|[5-9])\s*(years? old|yo|y\/o)\b/,
  ];
  return pats.some((p) => p.test(t));
}

/** Gizlilik: arkadaslik istegi kimden gelebilir. */
export type FriendReqPolicy = 'all' | 'fof' | 'none';
/** Masa davetleri kimden gelebilir. */
export type InvitePolicy = 'all' | 'friends' | 'none';
export interface Privacy {
  friendReq: FriendReqPolicy;
  hideOnline: boolean;
  hideChips: boolean;
  /** Arkadaslarim masada elimi izleyebilir. */
  handWatch: boolean;
  /** Ad-soyad girildiyse baskalarina sadece takma adimi goster. */
  nickOnly: boolean;
  /** Dogum gunumde adim global duyuruda gorunebilir. */
  birthdayBanner: boolean;
  /** Masa davetleri: herkesten / sadece arkadaslardan / kapali. */
  invites: InvitePolicy;
}
export const DEFAULT_PRIVACY: Privacy = { friendReq: 'all', hideOnline: false, hideChips: false, handWatch: false, nickOnly: true, birthdayBanner: true, invites: 'all' };
export function cleanPrivacy(raw: any, prev: Privacy = DEFAULT_PRIVACY): Privacy {
  const p = { ...DEFAULT_PRIVACY, ...prev };
  if (raw && typeof raw === 'object') {
    if (['all', 'fof', 'none'].includes(raw.friendReq)) p.friendReq = raw.friendReq;
    if (['all', 'friends', 'none'].includes(raw.invites)) p.invites = raw.invites;
    for (const k of ['hideOnline', 'hideChips', 'handWatch', 'nickOnly', 'birthdayBanner'] as const) if (k in raw) p[k] = !!raw[k];
  }
  return p;
}

/** Gorunen ad: ad-soyad (izin verildiyse) > takma ad > Pi kullanici adi > misafir adi. */
export function displayName(p: { real_name?: string | null; nickname?: string | null; pi_username?: string | null; name?: string | null; privacy?: Partial<Privacy> | null }): string {
  const nickOnly = p.privacy?.nickOnly ?? true;
  if (p.real_name && !nickOnly) return p.real_name;
  return p.nickname || p.pi_username || p.name || 'Oyuncu';
}

/** Ad-soyad: 3-40 karakter, harf ve bosluk. */
export function validateRealName(raw: unknown): string | null {
  const v = String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!v) return '';
  if (v.length < 3 || v.length > 40 || !/^[\p{L} .'-]+$/u.test(v) || maskProfanity(v).masked) return null;
  return v;
}

/** Davet kodu: 7 karakter, karistirilabilecek harfler (0/O, 1/I) yok. */
export function makeInviteCode(rand: () => number = Math.random): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 7; i++) c += A[Math.floor(rand() * A.length)];
  return c;
}
