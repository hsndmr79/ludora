import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Modal';
import { formatNumber } from '../ui/format';
import { DAILY_CALENDAR, daysInMonth, type Reward } from '../server/economy';
import { useProfile } from '../net/profile';
import { GIcon } from '../ui/GIcon';

import { EmojiText } from '../ui/Emoji';
const SPECIAL = new Set([7, 14, 15, 21, 28]);

export function DailyModal({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const ctx = useProfile();
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<{ reward: Reward; bonus: number; day: number } | null>(null);
  if (!ctx?.profile || !ctx.daily) return null;
  const { profile, daily } = ctx;
  const month = daily.month || new Date().toISOString().slice(0, 7);
  const n = daysInMonth(month);
  const vip = profile.vip;
  const today = daily.canClaim ? daily.progress + 1 : daily.progress;

  const claim = async () => {
    setBusy(true);
    const r = await ctx.claim();
    setBusy(false);
    if (r) setGot(r);
  };

  const label = (r: Reward) => {
    const parts = [`${formatNumber(r.chips, i18n.language)}`];
    if (r.gems) parts.push(`💎${r.gems}`);
    return parts.join(' ');
  };

  return (
    <Modal title={t('daily.title')} onClose={onClose}>
      <p className="field__hint"><EmojiText text={t('daily.subtitle')} /></p>
      <div className="dailygrid">
        {Array.from({ length: n }, (_, i) => {
          const day = i + 1;
          const r = DAILY_CALENDAR[i][vip ? 1 : 0];
          const done = day <= daily.progress;
          const isToday = day === today && (daily.canClaim || got?.day === day);
          return (
            <div key={day} className={`dailycell ${done ? 'is-done' : ''} ${isToday ? 'is-today' : ''} ${SPECIAL.has(day) && (r.badge || r.gems) ? 'is-special' : ''}`}>
              <span className="dailycell__day">{day}</span>
              {r.badge ? <span className="dailycell__chest" aria-hidden="true"><GIcon name="gift" /></span> : null}
              <span className="dailycell__val"><EmojiText text={label(r)} /></span>
              {done && <span className="dailycell__check">✓</span>}
            </div>
          );
        })}
      </div>
      {got ? (
        <div className="dailygot" role="status">
          <strong>{t('daily.got', { n: formatNumber(got.reward.chips + got.bonus, i18n.language) })}</strong>
          {!!got.reward.gems && <span><GIcon name="gem" /> +{got.reward.gems}</span>}
          {got.bonus > 0 && <span>{t('daily.welcomeBack', { n: formatNumber(got.bonus, i18n.language) })}</span>}
          {got.reward.badge && <span><GIcon name="gift" /> {t('daily.chest')}</span>}
        </div>
      ) : null}
      <div className="modal__actions">
        {daily.canClaim && !got ? (
          <button className="btn btn--gold" disabled={busy} onClick={claim}>
            {t('daily.claim', { day: daily.progress + 1 })}
          </button>
        ) : (
          <button className="btn" onClick={onClose}>
            {got ? t('daily.great') : t('daily.comeBack')}
          </button>
        )}
      </div>
    </Modal>
  );
}
