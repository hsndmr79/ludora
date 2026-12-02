// Yasal sayfalar (uygulama ici "Yasal" menusu ve herkese acik /#/legal/<sayfa> baglantisi).
import { useTranslation } from 'react-i18next';
import { legalFor, type LegalPage } from '../legal/content';
import { ScreenHeader } from '../ui/ScreenHeader';

export type { LegalPage };
export const LEGAL_PAGES: LegalPage[] = ['terms', 'privacy', 'kvkk', 'community', 'deletion'];

export function LegalScreen({ page, onExit, standalone }: { page: LegalPage; onExit: () => void; standalone?: boolean }) {
  const { t, i18n } = useTranslation();
  const doc = legalFor(i18n.language)[page];
  return (
    <main className="home legal">
      <ScreenHeader title={doc.title} sub={t('legal.updated', { date: doc.updated })} onBack={onExit} />
      {standalone && (
        <nav className="legal__nav">
          {LEGAL_PAGES.map((p) => (
            <a key={p} href={`#/legal/${p}`} className={p === page ? 'is-on' : ''}>
              {legalFor(i18n.language)[p].title}
            </a>
          ))}
        </nav>
      )}
      <p className="legal__draft">{t('legal.draft')}</p>
      <article className="legal__doc">
        {doc.sections.map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {s.p.map((x, i) => (
              <p key={i}>{x}</p>
            ))}
          </section>
        ))}
      </article>
    </main>
  );
}
