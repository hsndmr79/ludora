// Rozet seti onizleme sayfasi (/#rozetler): tum unvan rozetleri, her oyun icin, kazanilmis ve kilitli halleriyle.
import { useTranslation } from 'react-i18next';
import { TitleIcon } from './TitleBadge';
import { TITLES } from '../server/progress';

const GAMES = ['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'all'] as const;

export default function BadgePreview() {
  const { t } = useTranslation();
  return (
    <main className="home badgeprev">
      <h1 className="home__title">{t('badges.preview')}</h1>
      {GAMES.map((g) => (
        <section key={g} className="lobby__card">
          <span className="field__label">{g === 'all' ? t('badges.general') : t(`games.${g}.name`)}</span>
          <div className="badgeprev__row">
            {TITLES.map((ti) => (
              <figure key={ti.id}>
                <TitleIcon title={ti.id} game={g} size={76} />
                <figcaption>
                  {t(`title.${ti.id}`)}
                  <small>{ti.wins}+</small>
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="badgeprev__row">
            {TITLES.slice(1, 4).map((ti) => (
              <figure key={ti.id}>
                <TitleIcon title={ti.id} game={g} size={52} locked />
                <figcaption>
                  <small>{t('badges.locked')}</small>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
