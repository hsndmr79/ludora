// Oyun sonu koc notu: bota karsi oyun bitince skor penceresinde kisa bir ozet (istatistikler)
// ve oyuncunun oyununa gore secilmis tek bir ipucu gosterir.
import { useTranslation } from 'react-i18next';
import { GIcon } from './GIcon';

import { Emo } from './Emoji';
export interface CoachStat {
  key: string;
  value: string | number;
}

export function CoachNote({ stats, tip }: { stats: CoachStat[]; tip: string }) {
  const { t } = useTranslation();
  return (
    <div className="coachnote">
      <strong className="coachnote__title"><Emo e="🎓" /> {t('coachNote.title')}</strong>
      <ul className="coachnote__stats">
        {stats.map((s) => (
          <li key={s.key}>
            <b>{s.value}</b>
            <small>{t(`coachNote.stat.${s.key}`)}</small>
          </li>
        ))}
      </ul>
      <p className="coachnote__tip"><GIcon name="bulb" /> {t(`coachNote.tip.${tip}`)}</p>
    </div>
  );
}
