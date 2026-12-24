// Ilk giris: Kullanim Sartlari ve Gizlilik Politikasi onaylanmadan oynanamaz. 18+ bilgisi.
import { BrandLogo } from '../ui/BrandLogo';
import { lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../net/supabase';
import { useProfile } from '../net/profile';
import type { LegalPage } from '../legal/titles';
import type { Route } from '../App';

const LegalScreen = lazy(() => import('./LegalScreen'));

export function TermsGate({ onOpen, legalRoute, onBack }: { onOpen: (p: LegalPage) => void; legalRoute: Extract<Route, { name: 'legal' }> | null; onBack: () => void }) {
  const { t } = useTranslation();
  const prof = useProfile();
  const [a, setA] = useState(false);
  const [b, setB] = useState(false);
  const [busy, setBusy] = useState(false);
  if (legalRoute) return <LegalScreen page={legalRoute.page} onExit={onBack} />;
  const accept = async () => {
    setBusy(true);
    try {
      const r = await callGame<{ profile: any }>('setSettings', { acceptTerms: true });
      prof?.setProfile(r.profile);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="home gate gate--terms">
      <div className="gate__intro">
        <BrandLogo className="gate__brand" width="min(62vw, 240px)" />
        <h1 className="gate__title">{t('gate.welcome')}</h1>
        <p className="gate__text">{t('gate.intro')}</p>
      </div>
      <div className="gate__form">
        <ul className="gate__list">
          <li>{t('gate.adult')}</li>
          <li>{t('gate.noGambling')}</li>
          <li>{t('gate.chips')}</li>
        </ul>
        <label className="checkrow">
          <input type="checkbox" checked={a} onChange={(e) => setA(e.target.checked)} />
          <span>
            {t('gate.acceptTerms')}{' '}
            <button className="linkbtn" onClick={() => onOpen('terms')}>
              {t('legal.terms')}
            </button>
          </span>
        </label>
        <label className="checkrow">
          <input type="checkbox" checked={b} onChange={(e) => setB(e.target.checked)} />
          <span>
            {t('gate.acceptPrivacy')}{' '}
            <button className="linkbtn" onClick={() => onOpen('privacy')}>
              {t('legal.privacy')}
            </button>
          </span>
        </label>
        <button className="btn btn--gold gate__btn" disabled={!a || !b || busy} onClick={accept}>
          {t('gate.continue')}
        </button>
      </div>
    </main>
  );
}
