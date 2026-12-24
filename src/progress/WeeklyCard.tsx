// Mesaj kutusunda acilan haftalik ozet: mac, galibiyet, en iyi oyun ve siralamadaki degisim.
import { useTranslation } from 'react-i18next';
import type { WeeklyData } from '../server/weekly';
import { GIcon } from '../ui/GIcon';

export function WeeklyCard({ d }: { d: WeeklyData }) {
  const { t } = useTranslation();
  const move = d.rank && d.prevRank ? d.prevRank - d.rank : null;
  return (
    <div className="weekly">
      <div className="weekly__item">
        <b>{d.played}</b>
        <small>{t('weekly.played')}</small>
      </div>
      <div className="weekly__item">
        <b>{d.won}</b>
        <small>{t('weekly.won')}</small>
      </div>
      <div className="weekly__item weekly__item--wide">
        <GIcon name={`game-${d.best}`} className="gicon--lg" />
        <span>
          <small>{t('weekly.best')}</small>
          <b>{t(`games.${d.best}.name`)}</b>
          <small>{t('weekly.bestLine', { won: d.bestWon, played: d.bestPlayed })}</small>
        </span>
      </div>
      {!!d.rank && (
        <div className="weekly__item weekly__item--wide">
          <b className="weekly__rank">{d.rank}.</b>
          <span>
            <small>{t('weekly.rank')}</small>
            <b className={move === null || move > 0 ? 'is-up' : move < 0 ? 'is-down' : ''}>
              {move === null ? t('weekly.entered') : move > 0 ? `▲ ${t('weekly.up', { n: move })}` : move < 0 ? `▼ ${t('weekly.down', { n: -move })}` : t('weekly.same')}
            </b>
          </span>
        </div>
      )}
    </div>
  );
}
