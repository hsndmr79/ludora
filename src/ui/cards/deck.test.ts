import { afterEach, expect, it, vi } from 'vitest';
import { loadDeck } from './deck';

const kayit = (v: string | null) => vi.stubGlobal('localStorage', { getItem: () => v });
afterEach(() => vi.unstubAllGlobals());

it('kaldirilan klasik desteyi secmis oyuncu Osmanli destesine gecer', () => {
  kayit('classic');
  expect(loadDeck()).toBe('osmanli');
});

it('Ludora destesi secimi korunur', () => {
  kayit('ludora');
  expect(loadDeck()).toBe('ludora');
});
