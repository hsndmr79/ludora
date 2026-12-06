import { describe, expect, it } from 'vitest';
import { cleanChat, cleanPrivacy, displayName, maskProfanity, mentionsMinorAge, reportPriority, validateRealName } from './social';

describe('sohbet filtresi', () => {
  it('kufru kapatir, normal kelimelere dokunmaz', () => {
    expect(maskProfanity('siktir git').masked).toBe(true);
    expect(maskProfanity('s1kt1r').masked).toBe(true);
    expect(maskProfanity('FUCK you').text.startsWith('F***')).toBe(true);
    expect(maskProfanity('got it, nice pic').masked).toBe(false);
    expect(maskProfanity('music picnic sıkıntı').masked).toBe(false);
    expect(maskProfanity('iyi oyunlar herkese').masked).toBe(false);
  });
  it('mesaji temizler ve sinirlar', () => {
    expect(cleanChat('   ')).toEqual({ ok: false, error: 'empty' });
    expect(cleanChat('a'.repeat(201))).toEqual({ ok: false, error: 'length' });
    const r = cleanChat('  merhaba \n  dunya ');
    expect(r.ok && r.text).toBe('merhaba dunya');
  });
});

describe('yas delili', () => {
  it('kucuk yas beyanini yakalar', () => {
    expect(mentionsMinorAge('ben 15 yaşındayım')).toBe(true);
    expect(mentionsMinorAge("I'm 14 years old")).toBe(true);
    expect(mentionsMinorAge('i am 16')).toBe(true);
  });
  it('yetiskin veya alakasiz sayilari yakalamaz', () => {
    expect(mentionsMinorAge('25 yaşındayım')).toBe(false);
    expect(mentionsMinorAge('15 puan aldım')).toBe(false);
    expect(mentionsMinorAge('101 okey')).toBe(false);
  });
});

describe('sikayet ve gizlilik', () => {
  it('ciddi sikayetler acil', () => {
    expect(reportPriority('threat')).toBe('urgent');
    expect(reportPriority('underage')).toBe('high');
    expect(reportPriority('insult')).toBe('normal');
  });
  it('gizlilik ayarlari dogrulanir', () => {
    expect(cleanPrivacy({ friendReq: 'xx', hideOnline: 1 }).friendReq).toBe('all');
    expect(cleanPrivacy({ friendReq: 'none', hideOnline: 1 }).hideOnline).toBe(true);
    expect(cleanPrivacy({}).invites).toBe('all');
    expect(cleanPrivacy({ invites: 'friends' }).invites).toBe('friends');
    expect(cleanPrivacy({ invites: 'xx' }, { ...cleanPrivacy({}), invites: 'none' }).invites).toBe('none');
  });
  it('gorunen ad onceligi', () => {
    expect(displayName({ real_name: 'Ayşe Yılmaz', nickname: 'ayse', privacy: { nickOnly: true } })).toBe('ayse');
    expect(displayName({ real_name: 'Ayşe Yılmaz', nickname: 'ayse', privacy: { nickOnly: false } })).toBe('Ayşe Yılmaz');
    expect(displayName({ pi_username: 'pioneer1' })).toBe('pioneer1');
    expect(validateRealName('A')).toBeNull();
    expect(validateRealName('Ayşe Yılmaz')).toBe('Ayşe Yılmaz');
  });
});
