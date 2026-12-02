import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CardDefs } from './ui/cards/PlayingCard';
import { Home } from './screens/Home';
import { CardSheet } from './screens/CardSheet';
import { OnlineLobby, type OnlineGameId } from './screens/OnlineLobby';
import { ProfileScreen } from './screens/ProfileScreen';
import { ProfileProvider } from './net/profile';
import type { PistiConfig } from './games/pisti/engine';
import type { TavlaConfig } from './games/tavla/engine';
import type { OkeyConfig } from './games/okey/engine';
import type { Okey101Config } from './games/okey101/engine';
import { DeckContext, loadDeck, saveDeck, type DeckStyle } from './ui/cards/deck';

// Her oyun ayri yuklenir (ilk acilis hizli olsun).
const PistiGame = lazy(() => import('./games/pisti/PistiGame'));
const TavlaGame = lazy(() => import('./games/tavla/TavlaGame'));
const OkeyGame = lazy(() => import('./games/okey/OkeyGame'));
const Okey101Game = lazy(() => import('./games/okey101/Okey101Game'));

type Screen = { name: 'splash' } | { name: 'home' } | { name: 'pisti'; config: PistiConfig } | { name: 'tavla'; config: TavlaConfig } | { name: 'okey'; config: OkeyConfig } | { name: 'okey101'; config: Okey101Config } | { name: 'online'; game: OnlineGameId } | { name: 'profile' };

export default function App() {
  const [deck, setDeck] = useState<DeckStyle>(loadDeck);
  const changeDeck = (d: DeckStyle) => {
    setDeck(d);
    saveDeck(d);
  };

  return (
    <DeckContext.Provider value={deck}>
      <CardDefs />
      {location.hash === '#kartlar' || location.hash === '#kartlar-ludora' ? (
        <DeckContext.Provider value={location.hash === '#kartlar-ludora' ? 'ludora' : 'classic'}>
          <CardSheet />
        </DeckContext.Provider>
      ) : (
        <ProfileProvider>
          <MainApp deck={deck} onDeckChange={changeDeck} />
        </ProfileProvider>
      )}
    </DeckContext.Provider>
  );
}

function MainApp({ deck, onDeckChange }: { deck: DeckStyle; onDeckChange: (d: DeckStyle) => void }) {
  const [screen, setScreen] = useState<Screen>({ name: 'splash' });

  useEffect(() => {
    if (screen.name !== 'splash') return;
    const id = window.setTimeout(() => setScreen({ name: 'home' }), 1100);
    return () => window.clearTimeout(id);
  }, [screen.name]);

  return (
    <>
      {screen.name === 'splash' && <Splash />}
      {screen.name === 'home' && <Home deck={deck} onDeckChange={onDeckChange} onStartPisti={(config) => setScreen({ name: 'pisti', config })} onStartTavla={(config) => setScreen({ name: 'tavla', config })} onStartOkey={(config) => setScreen({ name: 'okey', config })} onStart101={(config) => setScreen({ name: 'okey101', config })} onOnline={(game) => setScreen({ name: 'online', game })} onProfile={() => setScreen({ name: 'profile' })} />}
      {screen.name === 'profile' && <ProfileScreen onExit={() => setScreen({ name: 'home' })} />}
      {screen.name === 'online' && <OnlineLobby game={screen.game} onExit={() => setScreen({ name: 'home' })} />}
      {screen.name === 'okey101' && (
        <Suspense fallback={<Splash />}>
          <Okey101Game config={screen.config} onExit={() => setScreen({ name: 'home' })} />
        </Suspense>
      )}
      {screen.name === 'okey' && (
        <Suspense fallback={<Splash />}>
          <OkeyGame config={screen.config} onExit={() => setScreen({ name: 'home' })} />
        </Suspense>
      )}
      {screen.name === 'tavla' && (
        <Suspense fallback={<Splash />}>
          <TavlaGame config={screen.config} onExit={() => setScreen({ name: 'home' })} />
        </Suspense>
      )}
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
