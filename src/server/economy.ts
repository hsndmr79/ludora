// Cip ekonomisi ve aylik giris odulu (PDF bolum 15). Sunucuda calisir; istemci bakiyeyi degistiremez.
// Cip satin alinamaz, paraya/Pi'ye cevrilemez, transfer edilemez. Elmas sadece Pi ile alinir (ileride).

/**
 * Elmasla acilan ayricaliklar (VIP, Sezon Karti Altin yolu) cip versin mi?
 * Elmas Pi ile satilacagi icin su an KAPALI: bu ayricaliklar yalnizca elmas ve sus verir, VIP oyuncu
 * herkesin aldigi ucretsiz cipi alir. true yapilirsa eski cip oranlari ve dorduncu gorev geri gelir;
 * o zaman shop.vipPitch, faq.vip ve pass.legal metinleri de guncellenmeli.
 */
export const PAID_CHIPS: boolean = false;

export const START_CHIPS = 5000;
export const WELCOME_BACK_DAYS = 7;
export const WELCOME_BACK = { normal: 1000, vip: 3000 };

export interface Reward {
  chips: number;
  gems?: number;
  items?: string[]; // envanter kalemleri (ornek: "treat:tea", "frame:2026-12:30d")
  badge?: string;
}

/** Aylik takvim: [normal, VIP] - PDF'teki tablo. Sandik icerikleri sabittir (sansa bagli degil). */
const N = (chips: number): Reward => ({ chips });
export const DAILY_CALENDAR: [Reward, Reward][] = [
  [N(1000), N(3000)],
  [N(1100), N(3300)],
  [N(1150), N(3450)],
  [N(1200), N(3600)],
  [N(1250), N(3750)],
  [N(1300), N(3900)],
  [
    { chips: 1500, gems: 2, items: ['treat:tea', 'treat:coffee'], badge: 'chest:bronze' },
    { chips: 4500, gems: 4, items: ['treat:tea', 'treat:coffee', 'treat:tea', 'treat:coffee'], badge: 'chest:bronze-vip' },
  ],
  [N(1320), N(3960)],
  [N(1340), N(4020)],
  [N(1360), N(4080)],
  [N(1380), N(4140)],
  [N(1400), N(4200)],
  [N(1420), N(4260)],
  [
    { chips: 2000, gems: 5, items: ['emoji:{month}:30d'], badge: 'chest:silver' },
    { chips: 6000, gems: 10, items: ['emoji:{month}'], badge: 'chest:silver-vip' },
  ],
  [N(1440), { chips: 4320, items: ['tabletheme:{month}'], badge: 'vip:monthly' }],
  [N(1460), N(4380)],
  [N(1480), N(4440)],
  [N(1500), N(4500)],
  [N(1520), N(4560)],
  [N(1540), N(4620)],
  [
    { chips: 2500, gems: 10, items: ['frame:{month}:30d'], badge: 'chest:gold' },
    { chips: 7500, gems: 20, items: ['frame:{month}'], badge: 'chest:gold-vip' },
  ],
  [N(1560), N(4680)],
  [N(1580), N(4740)],
  [N(1600), N(4800)],
  [N(1620), N(4860)],
  [N(1640), N(4920)],
  [N(1660), N(4980)],
  [
    { chips: 5000, gems: 10, badge: 'loyal:{month}' },
    { chips: 15000, gems: 30, items: ['avatarframe:{month}'], badge: 'loyal-vip:{month}' },
  ],
  [N(1680), N(5040)],
  [N(1700), N(5100)],
  [N(1720), N(5160)],
];

/** Takvim gununun (1..31) odulu. VIP elmas ve sus farkini korur; cipi PAID_CHIPS kapaliyken herkesle aynidir. */
export function dailyReward(day: number, vip: boolean): Reward {
  const [normal, forVip] = DAILY_CALENDAR[day - 1];
  if (!vip) return normal;
  return PAID_CHIPS ? forVip : { ...forVip, chips: normal.chips };
}

export interface DailyState {
  /** "YYYY-MM" (oyuncunun yerel saatine gore) */
  month: string;
  /** Bu ay odul alinan gun sayisi (kacirilan gun ilerlemeyi sifirlamaz). */
  progress: number;
  /** Son odulun alindigi yerel gun "YYYY-MM-DD" */
  lastDate: string | null;
  /** Son odulun alindigi an (UTC ms) - saat dilimi oyunlarina karsi */
  lastAt: number | null;
}

export const emptyDaily = (): DailyState => ({ month: '', progress: 0, lastDate: null, lastAt: null });

/** Istemcinin bildirdigi saat dilimi farkini (dakika, getTimezoneOffset) guvenli araliga ceker. */
export function clampTz(tzOffsetMin: unknown): number {
  const n = Math.round(Number(tzOffsetMin));
  if (!Number.isFinite(n)) return 0;
  return Math.max(-840, Math.min(840, n));
}

/** Oyuncunun yerel tarihi "YYYY-MM-DD". tzOffsetMin = Date#getTimezoneOffset() (TR icin -180). */
export function localDate(nowMs: number, tzOffsetMin: number): string {
  return new Date(nowMs - tzOffsetMin * 60_000).toISOString().slice(0, 10);
}

export const daysInMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export interface DailyCheck {
  canClaim: boolean;
  /** Bugun alinacak (ya da alinan) takvim gunu (1..31) */
  day: number;
  daily: DailyState;
  reason?: 'already' | 'tooSoon';
}

/** Bugun odul alinabilir mi? (Gunde bir kez; iki odul arasinda en az 12 saat.) */
export function checkDaily(daily: DailyState, nowMs: number, tzOffsetMin: number): DailyCheck {
  const today = localDate(nowMs, tzOffsetMin);
  const month = today.slice(0, 7);
  const d: DailyState = daily.month === month ? { ...daily } : { month, progress: 0, lastDate: daily.lastDate, lastAt: daily.lastAt };
  if (d.lastDate === today) return { canClaim: false, day: d.progress, daily: d, reason: 'already' };
  if (d.lastAt !== null && nowMs - d.lastAt < 12 * 3600_000) return { canClaim: false, day: d.progress, daily: d, reason: 'tooSoon' };
  const day = Math.min(d.progress + 1, daysInMonth(month));
  return { canClaim: d.progress < daysInMonth(month), day, daily: d };
}

/** Odulu hesaplar ve yeni takvim durumunu dondurur. {month} yer tutuculari ay ile degistirilir. */
export function claimDaily(daily: DailyState, nowMs: number, tzOffsetMin: number, vip: boolean): { reward: Reward; daily: DailyState; day: number } | null {
  const c = checkDaily(daily, nowMs, tzOffsetMin);
  if (!c.canClaim) return null;
  const base = dailyReward(c.day, vip);
  const month = c.daily.month;
  const reward: Reward = {
    chips: base.chips,
    gems: base.gems,
    items: base.items?.map((i) => i.replace('{month}', month)),
    badge: base.badge?.replace('{month}', month),
  };
  return { reward, day: c.day, daily: { month, progress: c.day, lastDate: localDate(nowMs, tzOffsetMin), lastAt: nowMs } };
}

/** 7 gun ya da daha uzun sure sonra donen oyuncuya bir defalik bonus. */
export function welcomeBack(lastAt: number | null, nowMs: number, vip: boolean): number {
  if (lastAt === null) return 0;
  return nowMs - lastAt >= WELCOME_BACK_DAYS * 86400_000 ? (vip && PAID_CHIPS ? WELCOME_BACK.vip : WELCOME_BACK.normal) : 0;
}

// ---------------- Cipi bitene gunluk destek ----------------

/** Hicbir masaya oturamayacak kadar cipi kalan oyuncuya gunde bir kez verilen destek. */
export const RELIEF_CHIPS = 500;
const RELIEF_GAP_MS = 20 * 3600_000;

/** Destek durumu: ihtiyac var mi (en ucuz masaya yetmiyor), simdi alinabilir mi, degilse ne zaman. */
export function reliefStatus(p: { chips: number; reliefAt: number | null }, minStake: number, nowMs: number): { needed: boolean; canClaim: boolean; readyAt: number | null } {
  const needed = p.chips < minStake;
  const readyAt = p.reliefAt === null ? null : p.reliefAt + RELIEF_GAP_MS;
  const waiting = readyAt !== null && nowMs < readyAt;
  return { needed, canClaim: needed && !waiting, readyAt: waiting ? readyAt : null };
}

// ---------------- Profil dogrulama ----------------

/** Basit kufur/hakaret filtresi (TR + EN temel liste; genisletilebilir). */
const BAD = ['amk', 'aq', 'orospu', 'pic', 'piç', 'sik', 'yarrak', 'göt', 'got', 'ibne', 'kahpe', 'siktir', 'fuck', 'shit', 'bitch', 'cunt', 'nigger', 'whore', 'dick', 'pussy'];
const normalize = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/[0@]/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/[^a-zçğıöşü]/g, '');

export function hasProfanity(text: string): boolean {
  const n = normalize(text);
  return BAD.some((w) => (w.length <= 3 ? new RegExp(`(^|[^a-zçğıöşü])${w}([^a-zçğıöşü]|$)`, 'i').test(text.toLocaleLowerCase('tr')) || n === w : n.includes(w)));
}

export type NickError = 'length' | 'chars' | 'profanity';

/** Takma ad: 3-20 karakter, harf/rakam/bosluk/_ . -, kufur yok. */
export function validateNickname(raw: unknown): { ok: true; value: string } | { ok: false; error: NickError } {
  const v = String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (v.length < 3 || v.length > 20) return { ok: false, error: 'length' };
  if (!/^[\p{L}\p{N} _.-]+$/u.test(v)) return { ok: false, error: 'chars' };
  if (hasProfanity(v)) return { ok: false, error: 'profanity' };
  return { ok: true, value: v };
}

export const AVATARS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'] as const;
export const isAvatar = (a: unknown): a is (typeof AVATARS)[number] => AVATARS.includes(a as never);

/** Seviye: deneyim puanindan (her oyun 10 xp, galibiyet +25). Her seviye bir oncekinden biraz daha zor. */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let need = 100;
  let left = Math.max(0, Math.floor(xp));
  while (left >= need) {
    left -= need;
    level++;
    need = Math.round(need * 1.1);
  }
  return { level, into: left, need };
}

// ---------------- Salonlar ve masa giris cipi ----------------

export type SalonId = 'acemi' | 'orta' | 'usta' | 'vip';
export interface Salon {
  id: SalonId;
  /** Masa girisi araligi (masayi acan bu aralikta secer). */
  min: number;
  max: number;
  /** Hazir secenekler (masa acarken dugme olarak). */
  presets: number[];
  minLevel: number;
  /** VIP uyeler seviye sarti olmadan girebilir (yalnizca VIP salonu icin). */
  vipBypass: boolean;
}
export const SALONS: Salon[] = [
  { id: 'acemi', min: 100, max: 500, presets: [100, 250, 500], minLevel: 1, vipBypass: false },
  { id: 'orta', min: 1000, max: 5000, presets: [1000, 2500, 5000], minLevel: 5, vipBypass: false },
  { id: 'usta', min: 10000, max: 50000, presets: [10000, 25000, 50000], minLevel: 15, vipBypass: false },
  { id: 'vip', min: 100000, max: 1000000, presets: [100000, 250000, 500000], minLevel: 30, vipBypass: true },
];
/** Kasa payi: kazanana odenen pottan kesilir (cip ekonomisinde enflasyonu sinirlar). */
export const RAKE = 0.1;
export const XP_PLAY = 10;
export const XP_WIN = 25;

export const salonOf = (id: unknown, list: Salon[] = SALONS): Salon => list.find((s) => s.id === id) ?? list[0];
/** Istenen giris miktarini salon araligina oturtur. */
export const clampStake = (s: Salon, raw: unknown): number => {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.min(s.max, Math.max(s.min, n)) : s.min;
};

export type SalonDenied = 'level' | 'chips' | null;
export function canEnterSalon(s: Salon, p: { chips: number; xp: number; vip: boolean }, stake = s.min): SalonDenied {
  if (levelOf(p.xp).level < s.minLevel && !(s.vipBypass && p.vip)) return 'level';
  if (p.chips < stake) return 'chips';
  return null;
}

/**
 * Pot ve odemeler. Botlarin giris cipini kasa karsilar (pot = giris x koltuk).
 * Kazanan koltuklar potun %90'ini esit paylasir; bot kazanirsa payi kasada kalir.
 */
export function payouts(stake: number, seats: number, winners: number[], rakeRate = RAKE): { pot: number; rake: number; prize: number } {
  const pot = stake * seats;
  const rake = Math.floor(pot * rakeRate);
  const prize = winners.length ? Math.floor((pot - rake) / winners.length) : 0;
  return { pot, rake, prize };
}

/** Oyuncunun actigi turnuvada secilebilen giris cipi (0 = ucretsiz). Turnuvaya elmasla girilmez. */
export const TOURNAMENT_ENTRY_CHIPS = [0, 100, 250, 500];
/** Gunun turnuvasinda sampiyonun kazandigi cip. */
export const DAILY_PRIZE = 5000;
