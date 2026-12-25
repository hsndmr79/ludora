// Yonetici panelinden degistirilebilen ayarlar ve varsayilan degerleri.
// Sunucu ve istemci ayni birlestirme kuralini kullanir: app_config satiri varsa varsayilanin ustune yazar.
import { RAKE, RELIEF_CHIPS, SALONS, START_CHIPS, WELCOME_BACK, XP_PLAY, XP_WIN, type Salon } from './economy';
import { GEM_PACKS, VIP_PLANS, type GemPack, type VipPlan } from './catalog';
import { SEASON_PRIZES, TITLES, type TitleDef } from './progress';

export interface AppConfig {
  economy: {
    /** a: eski tek para modeli (b ile ayni calisir), b: iki para birimi (varsayilan), c: masa girisi yok, galibiyete sabit odul. */
    model: 'a' | 'b' | 'c';
    startChips: number;
    rake: number;
    xpPlay: number;
    xpWin: number;
    fixedWinPrize: number;
    welcomeBack: { normal: number; vip: number };
    /** Cipi bitene gunde bir kez verilen destek (0 = kapali). */
    reliefChips: number;
    adReward: number;
    adDailyLimit: number;
    adMakeupPerMonth: number;
    salons: Salon[];
  };
  shop: { gemPacks: GemPack[]; vipPlans: VipPlan[]; giftPrices: Record<string, number>; cosmeticPrices: Record<string, number> };
  titles: TitleDef[];
  season: { prizes: typeof SEASON_PRIZES; weights: Record<string, number> };
  invite: { inviterChips: number; inviterGems: number; inviteeChips: number; gamesNeeded: number; monthlyCap: number };
  birthday: { chips: number; gems: number; vipChips: number; vipGems: number };
  flags: { piLogin: boolean; piPayments: boolean; ads: boolean; push: boolean; translate: boolean; guestLogin: boolean; testMode: boolean; fortune: boolean; dailyCup: boolean; seasonPass: boolean; league: boolean; gamePoker: boolean; gameRulet: boolean };
}

export const DEFAULT_CONFIG: AppConfig = {
  economy: {
    model: 'b',
    startChips: START_CHIPS,
    rake: RAKE,
    xpPlay: XP_PLAY,
    xpWin: XP_WIN,
    fixedWinPrize: 500,
    welcomeBack: { ...WELCOME_BACK },
    reliefChips: RELIEF_CHIPS,
    adReward: 200,
    adDailyLimit: 20,
    adMakeupPerMonth: 3,
    salons: SALONS,
  },
  shop: { gemPacks: GEM_PACKS, vipPlans: VIP_PLANS, giftPrices: {}, cosmeticPrices: {} },
  titles: TITLES,
  season: { prizes: SEASON_PRIZES, weights: { acemi: 1, orta: 2, usta: 3, vip: 4 } },
  invite: { inviterChips: 2000, inviterGems: 5, inviteeChips: 2000, gamesNeeded: 5, monthlyCap: 20 },
  birthday: { chips: 10_000, gems: 20, vipChips: 30_000, vipGems: 50 },
  flags: { piLogin: false, piPayments: false, ads: false, push: true, translate: false, guestLogin: true, testMode: false, fortune: false, dailyCup: false, seasonPass: false, league: false, gamePoker: true, gameRulet: true },
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Derin birlestirme (diziler oldugu gibi degistirilir). */
export function mergeConfig(rows: { key: string; value: unknown }[], base: AppConfig = DEFAULT_CONFIG): AppConfig {
  const out: any = structuredClone(base);
  const deep = (dst: any, src: any) => {
    for (const [k, v] of Object.entries(src)) {
      if (isObj(v) && isObj(dst[k])) deep(dst[k], v);
      else dst[k] = v;
    }
  };
  for (const r of rows) if (r.key in out && r.value !== undefined) isObj(r.value) && isObj(out[r.key]) ? deep(out[r.key], r.value) : (out[r.key] = r.value);
  return out;
}
