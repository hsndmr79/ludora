import { describe, expect, it } from 'vitest';
import { checkDaily, claimDaily, DAILY_CALENDAR, dailyReward, emptyDaily, hasProfanity, levelOf, localDate, validateNickname, welcomeBack } from './economy';

const TR = -180; // UTC+3
const at = (iso: string) => Date.parse(iso);

describe('aylik giris odulu', () => {
  it('takvim PDF ile ayni: 31 gun, ozel gunler', () => {
    expect(DAILY_CALENDAR).toHaveLength(31);
    expect(DAILY_CALENDAR[0]).toEqual([{ chips: 1000 }, { chips: 3000 }]);
    expect(DAILY_CALENDAR[6][0]).toMatchObject({ chips: 1500, gems: 2, badge: 'chest:bronze' });
    expect(DAILY_CALENDAR[14][1]).toMatchObject({ chips: 4320, items: ['tabletheme:{month}'] });
    expect(DAILY_CALENDAR[27][0]).toMatchObject({ chips: 5000, gems: 10 });
    expect(DAILY_CALENDAR[30]).toEqual([{ chips: 1720 }, { chips: 5160 }]);
  });

  it('VIP ek cip almaz; elmas ve sus farki kalir', () => {
    for (let day = 1; day <= 31; day++) expect(dailyReward(day, true).chips).toBe(dailyReward(day, false).chips);
    expect(dailyReward(7, true)).toMatchObject({ gems: 4, badge: 'chest:bronze-vip' });
    expect(welcomeBack(at('2026-12-01T00:00:00Z'), at('2026-12-09T00:00:00Z'), true)).toBe(1000);
  });

  it('yerel gun: Turkiye saatiyle gece yarisi', () => {
    expect(localDate(at('2026-12-01T21:30:00Z'), TR)).toBe('2026-12-02');
    expect(localDate(at('2026-12-01T20:30:00Z'), TR)).toBe('2026-12-01');
  });

  it('gunde bir kez; kacirilan gun ilerlemeyi sifirlamaz; ay basinda yeniden baslar', () => {
    let d = emptyDaily();
    const r1 = claimDaily(d, at('2026-12-01T08:00:00Z'), TR, false)!;
    expect(r1.day).toBe(1);
    expect(r1.reward.chips).toBe(1000);
    d = r1.daily;
    expect(claimDaily(d, at('2026-12-01T15:00:00Z'), TR, false)).toBeNull(); // ayni gun
    // 3 gun sonra (aradaki gunler kacirildi): 2. giris gunu
    const r2 = claimDaily(d, at('2026-12-04T08:00:00Z'), TR, true)!;
    expect(r2.day).toBe(2);
    expect(r2.reward.chips).toBe(1100); // VIP de herkesle ayni cipi alir
    // Ocak: yeniden 1. gun
    const r3 = claimDaily(r2.daily, at('2027-01-01T08:00:00Z'), TR, false)!;
    expect(r3.day).toBe(1);
  });

  it('saat dilimi degistirerek ayni gun iki odul alinamaz (12 saat kurali)', () => {
    const r1 = claimDaily(emptyDaily(), at('2026-12-01T20:50:00Z'), TR, false)!; // TR: 2 Aralik 23:50
    const c = checkDaily(r1.daily, at('2026-12-01T22:10:00Z'), -840); // farkli dilim -> yeni gun gibi
    expect(c.canClaim).toBe(false);
    expect(c.reason).toBe('tooSoon');
  });

  it('7. gun sandigi: sabit icerik, ay adi yerlesir', () => {
    let d = emptyDaily();
    let r = null;
    for (let i = 0; i < 7; i++) {
      r = claimDaily(d, at(`2026-12-${String(i + 1).padStart(2, '0')}T09:00:00Z`), TR, false)!;
      d = r.daily;
    }
    expect(r!.day).toBe(7);
    expect(r!.reward).toEqual({ chips: 1500, gems: 2, items: ['treat:tea', 'treat:coffee'], badge: 'chest:bronze' });
  });

  it('tekrar hos geldin bonusu 7 gun sonra', () => {
    expect(welcomeBack(at('2026-12-01T00:00:00Z'), at('2026-12-09T00:00:00Z'), false)).toBe(1000);
    expect(welcomeBack(at('2026-12-01T00:00:00Z'), at('2026-12-05T00:00:00Z'), false)).toBe(0);
    expect(welcomeBack(null, at('2026-12-05T00:00:00Z'), true)).toBe(0);
  });
});

describe('profil', () => {
  it('takma ad kurallari', () => {
    expect(validateNickname('  Hasan  ')).toEqual({ ok: true, value: 'Hasan' });
    expect(validateNickname('ab')).toMatchObject({ ok: false, error: 'length' });
    expect(validateNickname('a'.repeat(21))).toMatchObject({ ok: false, error: 'length' });
    expect(validateNickname('<script>')).toMatchObject({ ok: false, error: 'chars' });
    expect(validateNickname('Çağrı_42')).toMatchObject({ ok: true });
  });

  it('kufur filtresi (basit hileler dahil), masum kelimeleri engellemez', () => {
    expect(hasProfanity('or0spu')).toBe(true);
    expect(hasProfanity('fuck you')).toBe(true);
    expect(hasProfanity('amk')).toBe(true);
    expect(hasProfanity('Sıkı Oyuncu')).toBe(false);
    expect(hasProfanity('Gotham')).toBe(false);
    expect(hasProfanity('Aqua')).toBe(false);
  });

  it('seviye hesabi', () => {
    expect(levelOf(0)).toEqual({ level: 1, into: 0, need: 100 });
    expect(levelOf(100).level).toBe(2);
    expect(levelOf(250).level).toBe(3);
  });
});
