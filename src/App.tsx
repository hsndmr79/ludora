import { useTranslation } from 'react-i18next';
import { resources, type LangCode } from './i18n';

const LANG_NAMES: Record<LangCode, string> = { tr: 'Türkçe', en: 'English' };

export default function App() {
  const { t, i18n } = useTranslation();

  return (
    <main className="splash">
      <img className="splash__icon" src="/ludora-icon.svg" alt="" width={144} height={144} />
      <h1 className="splash__name">Ludora</h1>
      <p className="splash__tagline">{t('app.tagline')}</p>

      <div className="splash__loader" role="progressbar" aria-label={t('app.preparing')}>
        <span />
      </div>
      <p className="splash__status">{t('app.preparing')}</p>
      <p className="splash__games">{t('app.games')}</p>

      <label className="splash__lang">
        <span>{t('app.language')}</span>
        <select value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
          {(Object.keys(resources) as LangCode[]).map((code) => (
            <option key={code} value={code}>
              {LANG_NAMES[code]}
            </option>
          ))}
        </select>
      </label>
    </main>
  );
}
