import { describe, expect, it } from 'vitest';
import { canEnterSalon, clampStake, levelOf, payouts, salonOf } from './economy';

const xpFor = (level: number) => {
  let xp = 0;
  while (levelOf(xp).level < level) xp += 10;
  return xp;
};

describe('salonlar', () => {
  it('bilinmeyen salon acemi olur, giris araliga oturur', () => {
    expect(salonOf('xx').id).toBe('acemi');
    expect(clampStake(salonOf('orta'), 50)).toBe(1000);
    expect(clampStake(salonOf('orta'), 99999)).toBe(5000);
    expect(clampStake(salonOf('acemi'), 'abc')).toBe(100);
  });
  it('seviye sartlari: Orta 5, Usta 15, VIP 30 (VIP uye seviyesiz girer)', () => {
    const rich = 10_000_000;
    expect(canEnterSalon(salonOf('orta'), { chips: rich, xp: xpFor(4), vip: false })).toBe('level');
    expect(canEnterSalon(salonOf('orta'), { chips: rich, xp: xpFor(5), vip: false })).toBe(null);
    expect(canEnterSalon(salonOf('usta'), { chips: rich, xp: xpFor(14), vip: true })).toBe('level');
    expect(canEnterSalon(salonOf('vip'), { chips: rich, xp: 0, vip: false })).toBe('level');
    expect(canEnterSalon(salonOf('vip'), { chips: rich, xp: 0, vip: true })).toBe(null);
  });
  it('cip yetmezse girilmez', () => {
    expect(canEnterSalon(salonOf('acemi'), { chips: 300, xp: 0, vip: false }, 500)).toBe('chips');
    expect(canEnterSalon(salonOf('acemi'), { chips: 300, xp: 0, vip: false }, 250)).toBe(null);
  });
  it('PDF ornegi: 500 lük 4 kisilik masada kazanan 1.800 alir', () => {
    expect(payouts(500, 4, [2])).toEqual({ pot: 2000, rake: 200, prize: 1800 });
  });
  it('takimda iki kazanan esit paylasir; kazanan yoksa odeme yok', () => {
    expect(payouts(500, 4, [1, 3]).prize).toBe(900);
    expect(payouts(100, 4, []).prize).toBe(0);
  });
});
