import { describe, expect, it } from 'vitest';
import { tasksFor } from './progress';
import { cosmeticOf, vipItemFor } from './catalog';

describe('gunluk gorevler', () => {
  it('cikarilan gorev kimseye verilmez, sayi degismez', () => {
    for (let i = 0; i < 300; i++) {
      const d = tasksFor('2026-12-24', `oyuncu-${i}`, false, ['gift1']);
      expect(d.ids).not.toContain('gift1');
      expect(new Set(d.ids).size).toBe(3);
    }
  });
  it('ayni gun ayni oyuncuya ayni gorevler', () => {
    expect(tasksFor('2026-12-24', 'a', true).ids).toHaveLength(3); // VIP'e cip veren dorduncu gorev yok
    expect(tasksFor('2026-12-24', 'a', true).ids).toEqual(tasksFor('2026-12-24', 'a', true).ids);
  });
});

describe('aylik VIP kozmetigi', () => {
  it('her ay gecerli ve bir oncekinden farkli bir urun', () => {
    const got = Array.from({ length: 12 }, (_, i) => vipItemFor(`2026-${String(i + 1).padStart(2, '0')}`, [])!);
    for (const id of got) expect(cosmeticOf(id)).not.toBeNull();
    for (let i = 1; i < got.length; i++) expect(got[i]).not.toBe(got[i - 1]);
  });
  it('oyuncuda olani vermez, hepsi varsa bos doner', () => {
    const owned: string[] = [];
    for (let id = vipItemFor('2026-12', owned); id; id = vipItemFor('2026-12', owned)) {
      expect(owned).not.toContain(id);
      owned.push(id);
    }
    expect(owned).toHaveLength(10);
  });
});
