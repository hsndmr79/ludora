import { describe, expect, it } from 'vitest';
import { payoutOf } from './payout';
import type { HandResult } from './engine';

const result = (pots: HandResult['pots']): HandResult => ({ pots, net: [], shown: [], showdown: true });

describe('payoutOf', () => {
  it('karsilanmayan fazla bahsi pottan cikarir', () => {
    const r = payoutOf({
      committed: [5740, 6260, 0],
      result: result([
        { amount: 11480, winners: [0, 1], hand: 'twoPair' },
        { amount: 520, winners: [1], hand: 'twoPair' },
      ]),
    });
    expect(r.total).toBe(11480);
    expect(r.pots).toHaveLength(1);
  });

  it('fazlasi ana potla birlesmisse tutari duzeltir', () => {
    expect(payoutOf({ committed: [100, 300, 100], result: result([{ amount: 500, winners: [1], hand: 'pair' }]) }).pots[0].amount).toBe(300);
  });

  it('esit bahislerde ve yan potta dokunmaz', () => {
    const r = payoutOf({
      committed: [100, 300, 300],
      result: result([
        { amount: 300, winners: [0], hand: 'full' },
        { amount: 400, winners: [2], hand: 'pair' },
      ]),
    });
    expect(r.pots.map((p) => p.amount)).toEqual([300, 400]);
    expect(r.total).toBe(700);
  });
});
