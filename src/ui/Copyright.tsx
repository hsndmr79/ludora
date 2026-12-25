import { useTranslation } from 'react-i18next';

const YEAR = Math.max(2026, new Date().getFullYear());

/** Telif satiri: Koza Ajans simgesi ve sitesine baglanti.
 *  Kendi sitemiz oldugu icin nofollow yok; noreferrer da yok ki ziyaretin Ludora'dan geldigi gorulsun. */
export function Copyright() {
  const { t } = useTranslation();
  return (
    <p className="copyright">
      <a className="copyright__link" href="https://kozaajans.com/" target="_blank" rel="noopener">
        <img src="/koza-ajans-simge.svg" alt="" width={24} height={24} />
        <span>
          © Copyright {YEAR} <strong>Koza Ajans</strong> {t('home.rights')}
        </span>
      </a>
    </p>
  );
}
