// Sezon Karti: her ay (sezon) yenilenir. Oyuncu sezon puani topladikca kademeler acilir.
// Ucretsiz yol herkese cip verir; Altin yol elmasla bir kez acilir, elmas ve sezon kozmetikleri verir.
// Gercek para/Pi kazanilmaz; oduller yalnizca oyun ici cip, elmas ve kozmetiktir.

import { PAID_CHIPS } from './economy';

export const PASS_PRICE_GEMS = 300;

export interface PassReward {
  chips?: number;
  gems?: number;
  item?: string;
}
export interface PassTier {
  need: number;
  free: PassReward;
  gold: PassReward;
}

/** Altin yolun cip odulleri: PAID_CHIPS kapaliyken kademe bos kalir. */
const goldChips = (chips: number): PassReward => (PAID_CHIPS ? { chips } : {});

export const PASS_TIERS: PassTier[] = [
  { need: 1, free: { chips: 500 }, gold: { gems: 20 } },
  { need: 3, free: { chips: 750 }, gold: goldChips(2_000) },
  { need: 6, free: { chips: 1_000 }, gold: { gems: 30 } },
  { need: 10, free: { chips: 1_500 }, gold: { item: 'frame:pass' } },
  { need: 15, free: { chips: 2_000 }, gold: { gems: 40 } },
  { need: 21, free: { chips: 2_500 }, gold: goldChips(5_000) },
  { need: 28, free: { chips: 3_000 }, gold: { item: 'back:pass' } },
  { need: 36, free: { chips: 4_000 }, gold: { gems: 60 } },
  { need: 45, free: { chips: 5_000 }, gold: goldChips(10_000) },
  { need: 55, free: { chips: 7_500 }, gold: { item: 'table:pass', gems: 100 } },
];

export interface PassState {
  season: string;
  gold: boolean;
  free: number[];
  goldClaimed: number[];
  rev: number;
}

export const emptyPass = (season: string): PassState => ({ season, gold: false, free: [], goldClaimed: [], rev: 0 });

/** Kayitli kart bu sezona ait degilse sifirdan baslar. */
export const passFor = (raw: any, season: string): PassState =>
  raw && raw.season === season ? { ...emptyPass(season), ...raw } : emptyPass(season);

export type PassTrack = 'free' | 'gold';

/** Bu kademede odul var mi? */
export const hasReward = (r: PassReward) => !!(r.chips || r.gems || r.item);

/** Odul alinabilir mi? Hata kodu ya da null. */
export function canClaim(p: PassState, points: number, tier: number, track: PassTrack): string | null {
  const t = PASS_TIERS[tier];
  if (!t) return 'tier';
  if (!hasReward(t[track])) return 'empty';
  if (points < t.need) return 'locked';
  if (track === 'gold' && !p.gold) return 'noGold';
  if ((track === 'free' ? p.free : p.goldClaimed).includes(tier)) return 'claimed';
  return null;
}
