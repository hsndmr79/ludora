import { describe, expect, it } from 'vitest';
import { createPiAppUrl } from './piAppLink';

describe('Pi app links', () => {
  it('creates invite links on Ludora’s Pi ecosystem address', () => {
    const url = new URL(createPiAppUrl('ABC123'));

    expect(url.origin).toBe('https://ludoraaagp9782.pinet.com');
    expect(url.searchParams.get('invite')).toBe('ABC123');
  });
});
