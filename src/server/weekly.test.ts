import { describe, expect, it } from 'vitest';
import { lastWeek } from './weekly';

describe('haftalik ozet: biten hafta', () => {
  it('hafta ortasinda, pazartesi ilk anda ve pazar son anda', () => {
    const w = { week: '2026-W51', current: '2026-W52', from: '2026-12-14T00:00:00.000Z', to: '2026-12-21T00:00:00.000Z' };
    expect(lastWeek(Date.UTC(2026, 11, 24, 10))).toEqual(w);
    expect(lastWeek(Date.UTC(2026, 11, 21))).toEqual(w);
    expect(lastWeek(Date.UTC(2026, 11, 27, 23, 59))).toEqual(w);
  });
  it('yil degisimi', () => expect(lastWeek(Date.UTC(2027, 0, 5))).toMatchObject({ week: '2026-W53', current: '2027-W01' }));
});
