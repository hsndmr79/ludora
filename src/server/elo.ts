// Beceri puani (ELO): esit seviyedeki oyunculari eslestirmek icin. Her oyunda ayri tutulur, 1200'den baslar.
// Cok oyunculu masada her oyuncu rakiplerinin ortalamasina karsi hesaplanir; esli oyunda takim arkadasi rakip sayilmaz.

export const ELO_START = 1200;

export interface EloPlayer {
  rating: number;
  games: number;
  win: boolean;
  /** Berabere: iki tarafa da yarim puan */
  draw?: boolean;
  /** Esli oyunda takim numarasi (ayni takimdakiler birbirine rakip sayilmaz) */
  team?: number;
}

/** Yeni oyuncu hizli yerine otursun diye ilk 20 oyunda K buyuk. */
export const kFactor = (games: number) => (games < 20 ? 40 : 24);

export function expected(r: number, opp: number) {
  return 1 / (1 + Math.pow(10, (opp - r) / 400));
}

/** Her oyuncu icin puan degisimi (tam sayi). */
export function eloDeltas(players: EloPlayer[]): number[] {
  return players.map((p, i) => {
    const opps = players.filter((q, j) => j !== i && (p.team === undefined || q.team !== p.team));
    if (!opps.length) return 0;
    const oppAvg = opps.reduce((a, q) => a + q.rating, 0) / opps.length;
    return Math.round(kFactor(p.games) * ((p.draw ? 0.5 : p.win ? 1 : 0) - expected(p.rating, oppAvg)));
  });
}

/** Beceri rutbesi (gosterim icin). */
export const SKILL_TIERS = [
  { id: 'cirak', min: 0 },
  { id: 'kalfa', min: 1150 },
  { id: 'usta', min: 1300 },
  { id: 'ustabasi', min: 1450 },
  { id: 'efsane', min: 1600 },
] as const;

export const skillTier = (rating: number) => [...SKILL_TIERS].reverse().find((t) => rating >= t.min)!.id;
