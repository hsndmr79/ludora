import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CardDefs } from './ui/cards/PlayingCard';
import { Home } from './screens/Home';
import { CardSheet } from './screens/CardSheet';
import type { PistiConfig } from './games/pisti/engine';

// Her oyun ayri yuklenir (ilk acilis hizli olsun).
const PistiGame = lazy(() => import('./games/pisti/PistiGame'));

type Screen = { name: 'splash' } | { name: 'home' } | { name: 'pisti'; config: PistiConfig };

export default function App() {
  if (location.hash === '#kartlar') {
    return (
      <>
        <CardDefs />
        <CardSheet />
      </>
    );
  }
  return <MainApp />;
}

function MainApp() {
  const [screen, setScreen] = useState<Screen>({ name: 'splash' });

  useEffect(() => {
    if (screen.name !== 'splash') return;
    const id = window.setTimeout(() => setScreen({ name: 'home' }), 1100);
    return () => window.clearTimeout(id);
  }, [screen.name]);

  return (
    <>
      <CardDefs />
      {screen.name === 'splash' && <Splash />}
      {screen.name === 'home' && <Home onStartPisti={(config) => setScreen({ name: 'pisti', config })} />}
      {screen.name === 'pisti' && (
        <Suspense fallback={<Splash />}>
          <PistiGame config={screen.config} onExit={() => setScreen({ name: 'home' })} />
        </Suspense>
      )}
    </>
  );
}

function Splash() {
  const { t } = useTranslation();
  return (
    <main className="splash">
      <img className="splash__icon" src="/ludora-icon.svg" alt="" width={144} height={144} />
      <h1 className="splash__name">Ludora</h1>
      <p className="splash__tagline">{t('app.tagline')}</p>
      <div className="splash__loader" role="progressbar" aria-label={t('app.preparing')}>
        <span />
      </div>
      <p className="splash__status">{t('app.preparing')}</p>
    </main>
  );
}
