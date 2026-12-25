import { describe, expect, it } from 'vitest';
import { matchNo, newSeries, recordMatch, seriesLength, type Series } from './series';

const play = (of: 3 | 5, winners: (string | null)[]) => winners.reduce<Series>((s, w) => recordMatch(s, ['a', 'b'], w), newSeries(of));

describe('iki kisilik seri', () => {
  it('sadece 3 ve 5 mac', () => {
    expect([1, 3, 4, 5, '3', null].map(seriesLength)).toEqual([null, 3, null, 5, null, null]);
  });
  it('skor toplanir, sonuc kesinlesince biter', () => {
    expect(play(3, ['a'])).toMatchObject({ score: { a: 1, b: 0 }, played: 1, over: false, winner: null });
    expect(play(3, ['a', 'a'])).toMatchObject({ over: true, winner: 'a', played: 2 });
    expect(play(3, ['a', 'b'])).toMatchObject({ over: false });
    expect(play(3, ['a', 'b', 'b'])).toMatchObject({ over: true, winner: 'b' });
    expect(play(5, ['a', 'a'])).toMatchObject({ over: false });
    expect(play(5, ['a', 'a', 'b', 'a'])).toMatchObject({ over: true, winner: 'a', score: { a: 3, b: 1 } });
  });
  it('berabere maclar puan vermez; esit biten seri berabere', () => {
    expect(play(3, ['a', null])).toMatchObject({ over: false, score: { a: 1, b: 0 } });
    expect(play(3, ['a', null, 'b'])).toMatchObject({ over: true, winner: null });
    expect(play(3, ['a', null, null])).toMatchObject({ over: true, winner: 'a' });
  });
  it('masadan kalkan seriyi kaybeder', () => {
    expect(recordMatch(play(5, ['a', 'a']), ['a', 'b'], 'b', 'a')).toMatchObject({ over: true, winner: 'b', score: { a: 2, b: 1 } });
  });
  it('rakip kalmadiysa seri biter; biten seriye mac yazilmaz', () => {
    expect(recordMatch(play(5, ['a']), ['a'], 'a')).toMatchObject({ over: true, winner: 'a' });
    const done = play(3, ['a', 'a']);
    expect(recordMatch(done, ['a', 'b'], 'b')).toBe(done);
  });
  it('mac numarasi', () => expect([matchNo(newSeries(3)), matchNo(play(3, ['a'])), matchNo(play(3, ['a', 'b', 'a']))]).toEqual([1, 2, 3]));
});
