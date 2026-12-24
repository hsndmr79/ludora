import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CardDefs } from './ui/cards/PlayingCard';
import { Home } from './screens/Home';
import type { OnlineGameId } from './screens/OnlineLobby';
import { ProfileProvider, useProfile } from './net/profile';
import { SocialProvider } from './net/social';
import { SettingsProvider } from './net/settings';
import { onlineAvailable } from './net/supabase';
import { keepPushFresh, onPushOpen } from './net/push';
import { PlayChest } from './ui/PlayChest';
import type { PistiConfig } from './games/pisti/engine';
import type { TavlaConfig } from './games/tavla/engine';
import type { OkeyConfig } from './games/okey/engine';
import type { Okey101Config } from './games/okey101/engine';
import type { BatakConfig } from './games/batak/engine';
import type { PokerConfig } from './games/poker/engine';
import { DeckContext, loadDeck, saveDeck, type DeckStyle } from './ui/cards/deck';
import { TabBar, type Tab } from './shell/TabBar';
import { Overlays } from './shell/Overlays';
import { TermsGate } from './screens/TermsGate';
import { BlockedScreen } from './screens/BlockedScreen';
import type { LegalPage } from './legal/titles';
import { CosmeticsProvider } from './shop/cosmetics';
import { BugButton } from './debug/BugButton';
import { ErrorBoundary } from './debug/ErrorBoundary';
import { setScreen } from './debug/trail';
import { GameOrientation } from './ui/GameOrientation';
import { findMyTable } from './online/resume';

// Her oyun ve buyuk ekran ayri yuklenir (ilk acilis hizli olsun).
const PistiGame = lazy(() => import('./games/pisti/PistiGame'));
const TavlaGame = lazy(() => import('./games/tavla/TavlaGame'));
const OkeyGame = lazy(() => import('./games/okey/OkeyGame'));
const Okey101Game = lazy(() => import('./games/okey101/Okey101Game'));
const BatakGame = lazy(() => import('./games/batak/BatakGame'));
const PokerGame = lazy(() => import('./games/poker/PokerGame'));
const BilardoGame = lazy(() => import('./games/bilardo/BilardoGame'));
const RuletGame = lazy(() => import('./games/rulet/RuletGame'));
const SatrancGame = lazy(() => import('./games/satranc/SatrancGame'));
const loadLobby = () => import('./screens/OnlineLobby').then((m) => ({ default: m.OnlineLobby }));
const OnlineLobby = lazy(loadLobby);
const ProfileScreen = lazy(() => import('./screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen })));
const LegalScreen = lazy(() => import('./screens/LegalScreen'));
const CardSheet = lazy(() => import('./screens/CardSheet').then((m) => ({ default: m.CardSheet })));
const SocialScreen = lazy(() => import('./screens/SocialScreen'));
const MessagesScreen = lazy(() => import('./screens/MessagesScreen'));
const ShopScreen = lazy(() => import('./screens/ShopScreen'));
const SettingsScreen = lazy(() => import('./screens/SettingsScreen'));
const HelpScreen = lazy(() => import('./screens/HelpScreen'));
const TasksScreen = lazy(() => import('./screens/TasksScreen'));
const LeaderboardScreen = lazy(() => import('./screens/LeaderboardScreen'));
const ClubsScreen = lazy(() => import('./screens/ClubsScreen'));
const TournamentsScreen = lazy(() => import('./screens/TournamentsScreen'));
const ReplayScreen = lazy(() => import('./screens/ReplayScreen'));
const AdminScreen = lazy(() => import('./screens/AdminScreen'));
const BadgePreview = lazy(() => import('./progress/BadgePreview'));

export type Route =
  | { name: 'home' }
  | { name: 'social' }
  | { name: 'messages'; dm?: string }
  | { name: 'shop'; tab?: string }
  | { name: 'profile' }
  | { name: 'settings' }
  | { name: 'help'; game?: string; section?: string }
  | { name: 'legal'; page: LegalPage }
  | { name: 'tasks' }
  | { name: 'leaderboard'; game?: string }
  | { name: 'clubs'; id?: string }
  | { name: 'tournaments'; id?: string }
  | { name: 'admin' }
  | { name: 'replay'; id: string }
  | { name: 'online'; game: OnlineGameId; roomId?: string; spectate?: { roomId: string; handOf?: string }; quick?: boolean }
  | { name: 'pisti'; config: PistiConfig }
  | { name: 'tavla'; config: TavlaConfig }
  | { name: 'okey'; config: OkeyConfig }
  | { name: 'okey101'; config: Okey101Config }
  | { name: 'batak'; config: BatakConfig }
  | { name: 'poker'; config: PokerConfig }
  | { name: 'bilardo'; level?: 'easy' | 'normal' }
  | { name: 'rulet' }
  | { name: 'satranc' };

export type Nav = (r: Route) => void;

/** Herkese acik yasal sayfa baglantilari (Pi Developer Portal'a girilecek): /#/legal/privacy vb. */
function hashLegal(): LegalPage | null {
  const m = /^#\/legal\/(privacy|terms|kvkk|community|deletion)$/.exec(location.hash);
  return (m?.[1] as LegalPage) ?? null;
}

export default function App() {
  const [deck, setDeck] = useState<DeckStyle>(loadDeck);
  const [legal, setLegal] = useState<LegalPage | null>(hashLegal);
  // Gece/gunduz isigi: yerel saat 20:00-06:00 arasi salon gece moduna gecer (pencereler karanlik, sicak isik)
  useEffect(() => {
    const set = () => {
      const h = new Date().getHours();
      if (h >= 20 || h < 6) document.documentElement.dataset.night = '1';
      else delete document.documentElement.dataset.night;
    };
    set();
    const id = window.setInterval(set, 60_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const on = () => setLegal(hashLegal());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const changeDeck = (d: DeckStyle) => {
    setDeck(d);
    saveDeck(d);
  };

  if (legal)
    return (
      <>
        <div className="appview">
          <Suspense fallback={null}>
            <LegalScreen page={legal} onExit={() => (location.hash = '')} standalone />
          </Suspense>
        </div>
        <GameOrientation active game={false} />
      </>
    );
  if (location.hash === '#rozetler')
    return (
      <Suspense fallback={null}>
        <BadgePreview />
      </Suspense>
    );

  return (
    <DeckContext.Provider value={deck}>
      <CardDefs />
      {location.hash.startsWith('#kartlar') ? (
        <DeckContext.Provider value={location.hash === '#kartlar-ludora' ? 'ludora' : location.hash === '#kartlar-osmanli' ? 'osmanli' : 'classic'}>
          <Suspense fallback={null}>
            <CardSheet />
          </Suspense>
        </DeckContext.Provider>
      ) : (
        <ProfileProvider>
          <SettingsProvider>
            <SocialProvider>
              <CosmeticsProvider>
                <MainApp deck={deck} onDeckChange={changeDeck} />
              </CosmeticsProvider>
            </SocialProvider>
          </SettingsProvider>
        </ProfileProvider>
      )}
    </DeckContext.Provider>
  );
}

const GAME_BOARDS: string[] = ['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'rulet', 'satranc'];
/** "Cikmak icin tekrar bas" notu (2 sn). */
function showBackToast(text: string) {
  document.querySelector('.backtoast')?.remove();
  const el = document.createElement('div');
  el.className = 'backtoast';
  el.textContent = text;
  el.setAttribute('role', 'status');
  Object.assign(el.style, {
    position: 'fixed', left: '50%', bottom: 'calc(84px + env(safe-area-inset-bottom))', transform: 'translateX(-50%)',
    zIndex: '9999', padding: '9px 16px', borderRadius: '999px', background: 'rgba(12, 10, 8, 0.88)', color: '#f6ead2',
    font: '700 13px/1.3 system-ui, sans-serif', boxShadow: '0 6px 18px rgba(0,0,0,.45)', pointerEvents: 'none',
  } as Partial<CSSStyleDeclaration>);
  (document.getElementById('root') ?? document.body).appendChild(el);
  window.setTimeout(() => el.remove(), 2000);
}

/** Oyun masalarinin kok siniflari (geri tusu masanin kendi cikis sorusunu acar). */
const BOARD_ROOTS = '.pisti, .tavla, .okey, .pool, .ch, .rl';

const TAB_OF: Partial<Record<Route['name'], Tab>> = { home: 'home', social: 'social', messages: 'messages', shop: 'shop', profile: 'profile' };

function MainApp({ deck, onDeckChange }: { deck: DeckStyle; onDeckChange: (d: DeckStyle) => void }) {
  const [splash, setSplash] = useState(true);
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);
  const prof = useProfile();
  const route = stack[stack.length - 1];
  const { t } = useTranslation();
  useEffect(() => setScreen(route.name), [route.name]);
  // Her ekran en bastan acilir: onceki ekranin kaydirma yeri tasinmaz (yatay dondurulmus modda .appview kayar)
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector('.appview')?.scrollTo(0, 0);
  }, [route.name]);

  useEffect(() => {
    // Acilis ekrani hizli telefonda yanip sonmesin diye kisa bir sure kalir
    const id = window.setTimeout(() => setSplash(false), 400);
    // Salon, oyuncu ana sayfadayken arkadan hazirlanir: ilk dokunusta beklenmez
    const pre = window.setTimeout(() => loadLobby().catch(() => {}), 2500);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(pre);
    };
  }, []);

  const nav: Nav = useCallback((r) => {
    setStack((s) => (TAB_OF[r.name] ? [{ name: 'home' }, ...(r.name === 'home' ? [] : [r])] : [...s, r]));
    // Her ekran gecisi tarayici gecmisine bir adim ekler. Dokunusla eklendigi icin Android/Chrome
    // geri tusu bu adimlari atlamaz; geri tusu uygulamayi kapatmak yerine bir onceki ekrana doner.
    if (r.name !== 'home') history.pushState({ ludora: true }, '');
  }, []);
  // Bildirime dokununca masaya git; bildirim aciksa kaydi guncel tut
  useEffect(() => onPushOpen((x) => nav({ name: 'online', game: x.game as OnlineGameId, roomId: x.roomId })), [nav]);
  useEffect(() => (prof?.pushReady && prof.profile?.id ? keepPushFresh() : undefined), [prof?.pushReady, prof?.profile?.id]);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const home = useCallback(() => setStack([{ name: 'home' }]), []);
  const stackRef = useRef(stack);
  stackRef.current = stack;

  // Android geri tusu / tarayici geri: bir onceki ekrana don.
  // Oyun masasindayken masadan hemen cikilmaz: oyunun kendi "Masadan cikilsin mi?" sorusu acilir.
  const lastHomeBack = useRef(0);
  useEffect(() => {
    // Ana sayfada geri tusu icin bir gecmis adimi (dokunusla eklenir; Chrome dokunussuz eklenen adimi atlar)
    const arm = () => {
      if (!(history.state as { ludora?: boolean } | null)?.ludora) history.pushState({ ludora: true }, '');
    };
    window.addEventListener('pointerdown', arm, { once: true, capture: true });
    const onPop = () => {
      const cur = stackRef.current;
      if (cur.length <= 1) {
        // Ana sayfa: uygulamayi kapatmak icin geri tusuna 2 saniye icinde iki kez basilir
        if (Date.now() - lastHomeBack.current < 2000) {
          history.back();
          return;
        }
        lastHomeBack.current = Date.now();
        history.pushState({ ludora: true }, '');
        showBackToast(t('common.pressBackAgain'));
        return;
      }
      const top = cur[cur.length - 1];
      if (GAME_BOARDS.includes(top.name) || top.name === 'online') {
        // Masadaki geri dugmesi (cevrimici salonda oturulan masa dahil)
        const btn = document.querySelector<HTMLButtonElement>(`#root :is(${BOARD_ROOTS}) .iconbtn[aria-label="${CSS.escape(t('common.back'))}"]`);
        if (btn && !btn.disabled) {
          history.pushState({ ludora: true }, '');
          btn.click();
          return;
        }
      }
      back();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('pointerdown', arm, { capture: true });
    };
  }, [back, t]);

  // Acilista: yarim kalan oyunu varsa (sayfa yenilendi, uygulama kapandi) dogrudan masasina doner
  const resumed = useRef(false);
  const canResume = onlineAvailable && !!prof?.profile?.termsAt && !prof.blocked;
  useEffect(() => {
    if (!canResume || resumed.current) return;
    resumed.current = true;
    void findMyTable().then((m) => {
      if (m && stackRef.current.length === 1) nav({ name: 'online', game: m.game, roomId: m.roomId });
    });
  }, [canResume, nav]);

  const tab = TAB_OF[route.name];
  const inGame = [...GAME_BOARDS, 'online', 'replay'].includes(route.name);
  // Acilis ekrani dahil butun uygulama yatay: telefonda yon kilitlenir, kilit yoksa ekran dondurulur
  const landscape = (view: ReactNode) => (
    <>
      {view}
      <GameOrientation active game={GAME_BOARDS.includes(route.name)} />
    </>
  );

  if (splash || (onlineAvailable && prof?.loading)) return landscape(<Splash />);
  const bug = <BugButton testMode={!!prof?.flags?.testMode} />;
  if (prof?.blocked)
    return landscape(
      <>
        <div className="appview">
          <BlockedScreen kind={prof.blocked} />
        </div>
        {bug}
      </>,
    );
  if (onlineAvailable && prof?.profile && !prof.profile.termsAt)
    return landscape(
      <>
        <div className="appview">
          <Suspense fallback={<Splash />}>
            <TermsGate onOpen={(page) => nav({ name: 'legal', page })} legalRoute={route.name === 'legal' ? route : null} onBack={back} />
          </Suspense>
        </div>
        {bug}
      </>,
    );

  return landscape(
    <>
      <div className={`appview ${tab && !inGame ? 'appview--tabs' : ''}`}>
      <ErrorBoundary key={route.name} title={t('bug.crashed')} reload={t('bug.reload')}>
      <Suspense fallback={<Splash />}>
        {route.name === 'home' && <Home deck={deck} onDeckChange={onDeckChange} nav={nav} />}
        {route.name === 'profile' && <ProfileScreen onExit={home} nav={nav} />}
        {route.name === 'social' && <SocialScreen nav={nav} />}
        {route.name === 'messages' && <MessagesScreen nav={nav} dm={route.dm} />}
        {route.name === 'shop' && <ShopScreen nav={nav} initialTab={route.tab} />}
        {route.name === 'settings' && <SettingsScreen onExit={back} nav={nav} />}
        {route.name === 'help' && <HelpScreen onExit={back} game={route.game} section={route.section} />}
        {route.name === 'legal' && <LegalScreen page={route.page} onExit={back} />}
        {route.name === 'tasks' && <TasksScreen onExit={back} nav={nav} />}
        {route.name === 'leaderboard' && <LeaderboardScreen onExit={back} game={route.game} nav={nav} />}
        {route.name === 'clubs' && <ClubsScreen onExit={back} id={route.id} nav={nav} />}
        {route.name === 'tournaments' && <TournamentsScreen onExit={back} id={route.id} nav={nav} />}
        {route.name === 'replay' && <ReplayScreen key={route.id} id={route.id} onExit={back} />}
        {route.name === 'admin' && <AdminScreen onExit={back} />}
        {route.name === 'online' && <OnlineLobby key={`${stack.length}:${route.game}:${route.roomId ?? ''}:${route.spectate?.roomId ?? ''}`} game={route.game} onExit={back} initialRoom={route.roomId} spectate={route.spectate} quick={route.quick} nav={nav} />}
        {onlineAvailable && <PlayChest active={inGame} />}
        {route.name === 'okey101' && <Okey101Game config={route.config} onExit={back} />}
        {route.name === 'batak' && <BatakGame config={route.config} onExit={back} />}
        {route.name === 'poker' && <PokerGame config={route.config} onExit={back} />}
        {route.name === 'rulet' && <RuletGame onExit={back} />}
        {route.name === 'satranc' && <SatrancGame onExit={back} />}
        {route.name === 'bilardo' && <BilardoGame config={{ level: route.level ?? 'normal' }} onExit={back} />}
        {route.name === 'okey' && <OkeyGame config={route.config} onExit={back} />}
        {route.name === 'tavla' && <TavlaGame config={route.config} onExit={back} />}
        {route.name === 'pisti' && <PistiGame config={route.config} onExit={back} />}
      </Suspense>
      </ErrorBoundary>
      </div>
      {bug}
      {tab && !inGame && <TabBar active={tab} nav={nav} />}
      <Overlays nav={nav} inGame={inGame} />
    </>,
  );
}

function Splash() {
  const { t } = useTranslation();
  return (
    <main className="splash">
      <h1 className="splash__name">
        <picture>
          <source srcSet="/ludora-logo-640.webp" type="image/webp" />
          <img className="splash__logo" src="/ludora-logo.png" alt="Ludora" width={932} height={931} />
        </picture>
      </h1>
      <p className="splash__tagline">{t('app.tagline')}</p>
      <div className="splash__loader" role="progressbar" aria-label={t('app.preparing')}>
        <div className="splash__fill">
          <i className="splash__kid" />
        </div>
      </div>
      <p className="splash__status">{t('app.preparing')}</p>
    </main>
  );
}
