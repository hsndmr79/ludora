import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../ui/Avatar';
import { formatNumber } from '../ui/format';
import { AVATARS } from '../server/economy';
import { useProfile } from '../net/profile';
import { DailyModal } from './DailyModal';

export function ProfileScreen({ onExit }: { onExit: () => void }) {
  const { t, i18n } = useTranslation();
  const ctx = useProfile();
  const profile = ctx?.profile;
  const [nick, setNick] = useState(profile?.nickname ?? '');
  const [group, setGroup] = useState<'m' | 'f'>((profile?.avatar ?? 'm1').startsWith('f') ? 'f' : 'm');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showDaily, setShowDaily] = useState(false);

  useEffect(() => {
    if (profile?.nickname) setNick(profile.nickname);
  }, [profile?.nickname]);

  if (!ctx) return null;
  if (!profile) {
    return (
      <main className="home">
        <p className="field__hint">{ctx.loading ? t('online.loading') : t('online.authFailed')}</p>
        <button className="btn" onClick={onExit}>
          {t('common.backToMenu')}
        </button>
      </main>
    );
  }

  const saveNick = async () => {
    setBusy(true);
    const err = await ctx.save({ nickname: nick });
    setBusy(false);
    if (!err) return setMsg({ ok: true, text: t('profile.saved') });
    const key = err.includes('taken') ? 'taken' : err.includes('profanity') ? 'profanity' : err.includes('chars') ? 'chars' : err.includes('length') ? 'length' : 'failed';
    setMsg({ ok: false, text: t(`profile.err.${key}`) });
  };

  const lv = profile.level;
  return (
    <main className="home profile">
      <header className="home__top">
        <button className="iconbtn" onClick={onExit} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="home__brand">
          <strong>{t('profile.title')}</strong>
          <span>{t('profile.guest')}</span>
        </div>
      </header>

      <section className="pcardx">
        <Avatar id={profile.avatar} size={84} />
        <div className="pcardx__meta">
          <strong className="pcardx__name">
            {profile.name}
            {profile.vip && <em className="vipbadge">VIP</em>}
          </strong>
          <span className="pcardx__lvl">{t('profile.level', { n: lv.level })}</span>
          <div className="lvlbar" aria-label={`${lv.into}/${lv.need}`}>
            <i style={{ width: `${Math.round((lv.into / lv.need) * 100)}%` }} />
          </div>
        </div>
      </section>

      <section className="wallet">
        <div className="wallet__item">
          <span className="chipicon" aria-hidden="true" />
          <strong>{formatNumber(profile.chips, i18n.language)}</strong>
          <span>{t('profile.chips')}</span>
        </div>
        <div className="wallet__item">
          <span aria-hidden="true">💎</span>
          <strong>{formatNumber(profile.gems, i18n.language)}</strong>
          <span>{t('profile.gems')}</span>
        </div>
        <button className="btn btn--gold wallet__daily" onClick={() => setShowDaily(true)}>
          {ctx.daily?.canClaim ? t('profile.claimDaily') : t('profile.calendar')}
        </button>
      </section>
      <p className="field__hint">{t('profile.chipsNote')}</p>

      <section className="lobby__card">
        <label className="field">
          <span className="field__label">{t('profile.nickname')}</span>
          <div className="nickrow">
            <input className="textin" value={nick} maxLength={20} onChange={(e) => setNick(e.target.value)} placeholder={t('profile.nickPh')} />
            <button className="btn" disabled={busy || nick.trim().length < 3 || nick.trim() === profile.nickname} onClick={saveNick}>
              {t('profile.save')}
            </button>
          </div>
        </label>
        {msg && <p className={msg.ok ? 'okmsg' : 'net-error-inline'}>{msg.text}</p>}
        <p className="field__hint">{t('profile.nickRules')}</p>
      </section>

      <section className="lobby__card">
        <span className="field__label">{t('profile.avatar')}</span>
        <div className="seg" style={{ marginBottom: 12 }}>
          <button className={group === 'm' ? 'is-on' : ''} onClick={() => setGroup('m')}>
            {t('profile.male')}
          </button>
          <button className={group === 'f' ? 'is-on' : ''} onClick={() => setGroup('f')}>
            {t('profile.female')}
          </button>
        </div>
        <div className="avatargrid">
          {AVATARS.filter((a) => a.startsWith(group)).map((a) => (
            <button key={a} className={`avatarpick ${profile.avatar === a ? 'is-on' : ''}`} onClick={() => ctx.save({ avatar: a })} aria-pressed={profile.avatar === a}>
              <Avatar id={a} size={64} />
            </button>
          ))}
        </div>
      </section>

      {showDaily && <DailyModal onClose={() => setShowDaily(false)} />}
    </main>
  );
}
