import { describe, expect, it } from 'vitest';
import { isMobileGameUserAgent } from './gameAccess';

describe('isMobileGameUserAgent', () => {
  it('allows Pi Browser and common mobile browsers', () => {
    expect(isMobileGameUserAgent('Mozilla/5.0 PiBrowser')).toBe(true);
    expect(isMobileGameUserAgent('Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile')).toBe(true);
    expect(isMobileGameUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1')).toBe(true);
  });

  it('allows touch-enabled iPads with desktop-style user agents', () => {
    expect(isMobileGameUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Safari/605.1', 5)).toBe(true);
  });

  it('rejects desktop browsers, including touch-enabled Windows PCs', () => {
    expect(isMobileGameUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', 10)).toBe(false);
  });
});
