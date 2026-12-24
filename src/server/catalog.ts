// Magaza katalogu: elmas paketleri (Pi), VIP, hediye/tepki, dogum gunu hediyeleri, kozmetikler.
// Elmas SADECE Pi ile alinir ve masada bahis olarak KULLANILAMAZ. Cip satilmaz.
// Fiyatlar varsayilandir; yonetici panelinden degistirilebilir (app_config 'catalog').

export interface GemPack {
  id: 'small' | 'medium' | 'large';
  pi: number;
  gems: number;
}
export const GEM_PACKS: GemPack[] = [
  { id: 'small', pi: 0.5, gems: 50 },
  { id: 'medium', pi: 2, gems: 250 },
  { id: 'large', pi: 5, gems: 750 },
];

export interface VipPlan {
  id: 'week' | 'month';
  gems: number;
  days: number;
}
export const VIP_PLANS: VipPlan[] = [
  { id: 'week', gems: 100, days: 7 },
  { id: 'month', gems: 300, days: 30 },
];

export type GiftKind = 'treat' | 'love' | 'show' | 'prank' | 'birthday';
export interface GiftDef {
  id: string;
  kind: GiftKind;
  gems: number;
  emoji: string;
  /** Nerede gorunur: masa, salon, global duyuru, avatarda 24 saat, mesaj kutusu, tum salonlarda gosteri. */
  reach?: ('table' | 'inbox' | 'salon' | 'global' | 'avatar24' | 'allSalons')[];
  /** Alicinin adi animasyona yazilir. */
  named?: boolean;
}

export const GIFTS: GiftDef[] = [
  // Ikramlar (evrensel; alkol/tutun/kulturel urun yok)
  { id: 'tea', kind: 'treat', gems: 1, emoji: '🍵' },
  { id: 'coffee', kind: 'treat', gems: 1, emoji: '☕' },
  { id: 'water', kind: 'treat', gems: 1, emoji: '💧' },
  { id: 'cocoa', kind: 'treat', gems: 2, emoji: '🥛' },
  { id: 'juice', kind: 'treat', gems: 2, emoji: '🧃' },
  { id: 'lemonade', kind: 'treat', gems: 2, emoji: '🍋' },
  { id: 'cookie', kind: 'treat', gems: 2, emoji: '🍪' },
  { id: 'icecream', kind: 'treat', gems: 3, emoji: '🍦' },
  { id: 'chocolate', kind: 'treat', gems: 3, emoji: '🍫' },
  { id: 'cake', kind: 'treat', gems: 4, emoji: '🍰' },
  { id: 'pizza', kind: 'treat', gems: 4, emoji: '🍕' },
  { id: 'fruit', kind: 'treat', gems: 5, emoji: '🍇' },
  { id: 'caketray', kind: 'treat', gems: 5, emoji: '🧁' },
  // Sevgi ve tebrik
  { id: 'rose', kind: 'love', gems: 10, emoji: '🌹' },
  { id: 'heart', kind: 'love', gems: 10, emoji: '❤️' },
  { id: 'applause', kind: 'love', gems: 10, emoji: '👏' },
  { id: 'bravo', kind: 'love', gems: 15, emoji: '🏅' },
  { id: 'bouquet', kind: 'love', gems: 20, emoji: '💐' },
  { id: 'medal', kind: 'love', gems: 25, emoji: '🥇' },
  { id: 'trophy', kind: 'love', gems: 50, emoji: '🏆' },
  // Gosterili
  { id: 'fireworks', kind: 'show', gems: 120, emoji: '🎆' },
  { id: 'crown', kind: 'show', gems: 200, emoji: '👑' },
  { id: 'diamondShow', kind: 'show', gems: 500, emoji: '💎' },
  // Saka tepkileri (cizgi film tarzi, siddet icermez)
  { id: 'punch', kind: 'prank', gems: 2, emoji: '🥊' },
  { id: 'pillow', kind: 'prank', gems: 2, emoji: '🛏️' },
  { id: 'tomato', kind: 'prank', gems: 2, emoji: '🍅' },
  { id: 'splash', kind: 'prank', gems: 2, emoji: '💦' },
  { id: 'zzz', kind: 'prank', gems: 1, emoji: '💤' },
  { id: 'turtle', kind: 'prank', gems: 1, emoji: '🐢' },
  { id: 'clock', kind: 'prank', gems: 1, emoji: '⏰' },
  { id: 'rooster', kind: 'prank', gems: 2, emoji: '🐓' },
  // Dogum gunu (isimli)
  { id: 'bdayCard', kind: 'birthday', gems: 20, emoji: '💌', reach: ['table', 'inbox'], named: true },
  { id: 'bdayBalloons', kind: 'birthday', gems: 40, emoji: '🎈', reach: ['table'], named: true },
  { id: 'bdayCake', kind: 'birthday', gems: 60, emoji: '🎂', reach: ['table'], named: true },
  { id: 'bdayFlowers', kind: 'birthday', gems: 80, emoji: '💐', reach: ['table', 'salon'], named: true },
  { id: 'bdayFireworks', kind: 'birthday', gems: 150, emoji: '🎇', reach: ['table', 'salon'], named: true },
  { id: 'queenCrown', kind: 'birthday', gems: 300, emoji: '👸', reach: ['global', 'avatar24'], named: true },
  { id: 'kingCrown', kind: 'birthday', gems: 300, emoji: '🤴', reach: ['global', 'avatar24'], named: true },
  { id: 'goldThrone', kind: 'birthday', gems: 500, emoji: '🪑', reach: ['global', 'avatar24'], named: true },
  { id: 'starSky', kind: 'birthday', gems: 750, emoji: '🌌', reach: ['allSalons', 'global'], named: true },
];
export const giftOf = (id: unknown) => GIFTS.find((g) => g.id === id) ?? null;
/** Ayni kisiye arka arkaya tepki siniri. */
export const GIFT_COOLDOWN_MS = 10_000;
/** Global duyuru esigi: dogum gununde 300+, diger gunlerde 750+. */
export const GLOBAL_BDAY_MIN = 300;
export const GLOBAL_ANY_MIN = 750;

export type CosmeticSlot = 'frame' | 'back' | 'tile' | 'table' | 'emoji' | 'avatar';
export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  gems: number;
  /** Magazada satilmaz (unvan, sandik, VIP ile gelir). */
  earnOnly?: boolean;
  vipOnly?: boolean;
}
export const COSMETICS: Cosmetic[] = [
  { id: 'frame:neon', slot: 'frame', gems: 80 },
  { id: 'frame:ocean', slot: 'frame', gems: 80 },
  { id: 'frame:leaf', slot: 'frame', gems: 80 },
  { id: 'frame:royal', slot: 'frame', gems: 200 },
  { id: 'frame:bronze', slot: 'frame', gems: 0, earnOnly: true },
  { id: 'frame:silver', slot: 'frame', gems: 0, earnOnly: true },
  { id: 'frame:gold', slot: 'frame', gems: 0, earnOnly: true },
  { id: 'frame:animated', slot: 'frame', gems: 0, earnOnly: true },
  { id: 'frame:birthday', slot: 'frame', gems: 0, earnOnly: true },
  { id: 'back:ocean', slot: 'back', gems: 60 },
  { id: 'back:sunset', slot: 'back', gems: 60 },
  { id: 'back:geo', slot: 'back', gems: 60 },
  { id: 'back:forest', slot: 'back', gems: 60 },
  { id: 'tile:marble', slot: 'tile', gems: 80 },
  { id: 'tile:night', slot: 'tile', gems: 80 },
  { id: 'table:navy', slot: 'table', gems: 100 },
  { id: 'table:burgundy', slot: 'table', gems: 100 },
  { id: 'table:wood', slot: 'table', gems: 120 },
  { id: 'table:master', slot: 'table', gems: 0, earnOnly: true },
  { id: 'table:night', slot: 'table', gems: 100 },
  { id: 'table:sedef', slot: 'table', gems: 180 },
  { id: 'table:gold', slot: 'table', gems: 250, vipOnly: true },
  { id: 'back:gold', slot: 'back', gems: 150 },
  { id: 'tile:pearl', slot: 'tile', gems: 120 },
  { id: 'frame:pass', slot: 'frame', gems: 0, earnOnly: true },
  { id: 'back:pass', slot: 'back', gems: 0, earnOnly: true },
  { id: 'table:pass', slot: 'table', gems: 0, earnOnly: true },
  { id: 'emoji:fun', slot: 'emoji', gems: 40 },
  { id: 'emoji:food', slot: 'emoji', gems: 40 },
  { id: 'emoji:sport', slot: 'emoji', gems: 40 },
];
export const cosmeticOf = (id: unknown) => COSMETICS.find((c) => c.id === id) ?? null;

/** VIP uyelere ayda bir verilen kozmetikler (sirayla doner). */
const VIP_MONTHLY = ['table:gold', 'frame:royal', 'back:gold', 'table:sedef', 'tile:pearl', 'table:burgundy', 'frame:neon', 'back:sunset', 'table:navy', 'tile:marble'];
/** O ayin VIP kozmetigi; oyuncuda zaten varsa siradaki. Hepsi varsa null. */
export function vipItemFor(month: string, owned: string[]): string | null {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const start = (y * 12 + m) % VIP_MONTHLY.length;
  for (let i = 0; i < VIP_MONTHLY.length; i++) {
    const id = VIP_MONTHLY[(start + i) % VIP_MONTHLY.length]!;
    if (!owned.includes(id)) return id;
  }
  return null;
}

/** Kulup kurma bedeli (elmas) ve uye siniri. */
export const CLUB_COST_GEMS = 200;
export const CLUB_MAX_MEMBERS = 30;
