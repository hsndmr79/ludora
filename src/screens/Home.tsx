import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Modal';
import { onlineAvailable } from '../net/supabase';
import type { OnlineGameId } from './OnlineLobby';
import { useProfile } from '../net/profile';
import { UserAvatar } from '../ui/UserAvatar';
import { formatChips } from '../ui/format';
import { DailyModal } from './DailyModal';
import { HomeNotice } from './HomeNotice';
import { TopMenu } from '../shell/TopMenu';
import { piSignIn } from '../net/pi';
import type { Nav } from '../App';
import { legalTitle } from '../legal/titles';
import { findMyTable, type MyTable } from '../online/resume';

let dailyShownThisSession = false;
import type { PistiConfig } from '../games/pisti/engine';
import { DECKS, type DeckStyle } from '../ui/cards/deck';
import type { TavlaConfig } from '../games/tavla/engine';
import { DEFAULT_OKEY, type OkeyConfig } from '../games/okey/engine';
import type { Okey101Config } from '../games/okey101/engine';
import { DEFAULT_BATAK } from '../games/batak/engine';
import { DEFAULT_ROUNDS } from '../games/rounds';
import { AssistField, RoundsField } from '../ui/RoundsField';
import { DEFAULT_POKER, SEAT_OPTIONS } from '../games/poker/engine';
import { GIcon } from '../ui/GIcon';

import { EmojiText } from '../ui/Emoji';

type GameId = 'pisti' | 'tavla' | 'okey' | 'canak' | 'okey101' | 'batak' | 'poker' | 'bilardo' | 'rulet' | 'satranc';

const GAMES: { id: GameId; ready: boolean }[] = [
  { id: 'pisti', ready: true },
  { id: 'tavla', ready: true },
  { id: 'okey', ready: true },
  { id: 'canak', ready: true },
  { id: 'okey101', ready: true },
  { id: 'batak', ready: true },
  { id: 'poker', ready: true },
  { id: 'bilardo', ready: true },
  { id: 'rulet', ready: true },
  { id: 'satranc', ready: true },
];

/** Gemini ile uretilen kart gorselleri (public/games/<id>.webp). Listede olmayan oyun eski SVG cizimini kullanir. */
const GAME_PHOTOS: ReadonlySet<GameId> = new Set<GameId>(['pisti', 'tavla', 'okey', 'canak', 'okey101', 'batak', 'poker', 'bilardo', 'rulet', 'satranc']);

interface Props {
  deck: DeckStyle;
  onDeckChange: (d: DeckStyle) => void;
  nav: Nav;
}

export function Home({ deck, onDeckChange, nav }: Props) {
  const onStartPisti = (config: PistiConfig) => nav({ name: 'pisti', config });
  const onStartTavla = (config: TavlaConfig) => nav({ name: 'tavla', config });
  const onStartOkey = (config: OkeyConfig) => nav({ name: 'okey', config });
  const startOkey = (m: 'okey' | 'canak', hands: number) => onStartOkey({ ...DEFAULT_OKEY, mode: m === 'canak' ? 'canak' : 'classic', hands });
  const onStart101 = (config: Okey101Config) => nav({ name: 'okey101', config });
  const onOnline = (game: OnlineGameId) => nav({ name: 'online', game });
  const onProfile = () => nav({ name: 'profile' });
  const { t, i18n } = useTranslation();
  const [setup, setSetup] = useState(false);
  const [players, setPlayers] = useState<2 | 4>(2);
  const [teams, setTeams] = useState(true);
  const [rounds, setRounds] = useState<number>(DEFAULT_ROUNDS);
  const [assist101, setAssist101] = useState(true);
  const [okeySetup, setOkeySetup] = useState<'okey' | 'canak' | null>(null);
  const [tavlaSetup, setTavlaSetup] = useState(false);
  const [setup101, setSetup101] = useState(false);
  const [setupNew, setSetupNew] = useState<'batak' | 'poker' | null>(null);
  const [pokerSeats, setPokerSeats] = useState(DEFAULT_POKER.players);
  const [chooser, setChooser] = useState<GameId | null>(null);
  const prof = useProfile();
  const [showDaily, setShowDaily] = useState(false);
  // Yarim kalan masa (acilista otomatik donulur; oyuncu ana sayfaya cikarsa bu dugmeyle doner)
  const [table, setTable] = useState<MyTable | null>(null);
  const myId = prof?.profile?.id;
  useEffect(() => {
    if (!onlineAvailable || !myId) return;
    let stop = false;
    const look = () => void findMyTable().then((m) => !stop && setTable(m));
    look();
    window.addEventListener('focus', look);
    return () => {
      stop = true;
      window.removeEventListener('focus', look);
    };
  }, [myId]);
  const [welcome, setWelcome] = useState(() => onlineAvailable && localStorage.getItem('ludora.welcomed') !== '1');
  useEffect(() => {
    if (welcome) return;
    if (prof?.daily?.canClaim && !dailyShownThisSession) {
      dailyShownThisSession = true;
      setShowDaily(true);
    }
  }, [prof?.daily?.canClaim, welcome]);
  // Oyun kartlarinda cevrimici kisi sayisi gosterilmez (bos gorunen salon oyuncuyu kaciriyordu).
  const [teams101, setTeams101] = useState(false);

  return (
    <main className="home home--tabs home--main">
      <header className="home__top">
        <img src="/ludora-logo-144.webp" alt="" width={48} height={48} className="home__logo" />
        <div className="home__brand">
          <strong>Ludora</strong>
          <span>{t('app.tagline')}</span>
        </div>
        <TopMenu nav={nav} />
        {prof?.profile && (
          <button className="mepill" onClick={onProfile} aria-label={t('profile.title')}>
            <UserAvatar avatar={prof.profile.avatar} photoUrl={prof.profile.photoUrl} size={30} />
            <span className="mepill__chips">
              <span className="chipicon" aria-hidden="true" />
              {formatChips(prof.profile.chips, i18n.language)}
            </span>
            <span className="mepill__gems"><GIcon name="gem" />{formatChips(prof.profile.gems, i18n.language)}</span>
            {prof.daily?.canClaim && <i className="mepill__dot" aria-label={t('profile.claimDaily')} />}
          </button>
        )}
        <button className="iconbtn" onClick={() => nav({ name: 'settings' })} aria-label={t('settings.title')}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="homebars">
        {onlineAvailable && prof?.flags?.piLogin && prof.profile && !prof.profile.verified && (
          <button
            className="pilogin"
            onClick={() =>
              piSignIn()
                .then(() => prof.refresh())
                .catch(() => alert(t('pi.loginFailed')))
            }
          >
            <strong>{t('pi.login')}</strong>
            <span>{t('pi.loginWhy')}</span>
          </button>
        )}
        {table && (
          <button className="pilogin" onClick={() => nav({ name: 'online', game: table.game, roomId: table.roomId })}>
            <strong>▶ {t('online.resumeBtn')}</strong>
            <span>{t(`games.${table.game}.name`)}</span>
          </button>
        )}
        {onlineAvailable && !table && <HomeNotice nav={nav} />}
      </div>

      <figure className="lobbybanner">
        <img
          src="/lobby-banner.webp"
          srcSet="/lobby-banner-864.webp 864w, /lobby-banner.webp 1728w"
          sizes="(max-width: 720px) 100vw, 720px"
          width={1728}
          height={608}
          alt={t('home.bannerAlt')}
          decoding="async"
          /* Yatay telefonda bu resim gizli: 'lazy' olunca hic indirilmez */
          loading="lazy"
        />
      </figure>

      <h1 className="home__title home__title--sr">{t('home.games')}</h1>
      <div className="gamegrid">
        {GAMES.filter((g) => !((g.id === 'poker' && prof?.flags?.gamePoker === false) || (g.id === 'rulet' && prof?.flags?.gameRulet === false))).map((g) => (
          <button
            key={g.id}
            className={`gametile gametile--${g.id}${GAME_PHOTOS.has(g.id) ? ' gametile--photo' : ''}`}
            style={GAME_PHOTOS.has(g.id) ? ({ '--art': `url(/games/${g.id}.webp)` } as CSSProperties) : undefined}
            disabled={!g.ready} onClick={() => (g.id === 'rulet' || g.id === 'satranc' ? (onlineAvailable ? setChooser(g.id) : nav({ name: g.id })) : g.id === 'bilardo' ? (onlineAvailable ? setChooser('bilardo') : nav({ name: 'bilardo' })) : g.id === 'pisti' ? (onlineAvailable ? setChooser('pisti') : setSetup(true)) : g.id === 'tavla' ? (onlineAvailable ? setChooser('tavla') : setTavlaSetup(true)) : g.id === 'okey' || g.id === 'canak' ? (onlineAvailable ? setChooser(g.id) : setOkeySetup(g.id)) : g.id === 'okey101' ? (onlineAvailable ? setChooser('okey101') : setSetup101(true)) : g.id === 'batak' || g.id === 'poker' ? (onlineAvailable ? setChooser(g.id) : setSetupNew(g.id)) : undefined)}>
            {!GAME_PHOTOS.has(g.id) && <span className="gametile__art" aria-hidden="true">
              {g.id === 'pisti' ? <PistiArt /> : g.id === 'tavla' ? <TavlaArt /> : g.id === 'canak' ? <CanakArt /> : g.id === 'batak' ? <BatakArt /> : g.id === 'poker' ? <PokerArt /> : g.id === 'bilardo' ? <BilardoArt /> : g.id === 'rulet' ? <RuletArt /> : g.id === 'satranc' ? <SatrancArt /> : <OkeyArt label={g.id === 'okey' ? '7' : '101'} />}
            </span>}
            <span className="gametile__name">{t(`games.${g.id}.name`)}</span>
            <span className="gametile__desc">{t(`games.${g.id}.desc`)}</span>
            {!g.ready && <span className="gametile__badge">{t('home.inProgress')}</span>}
          </button>
        ))}
      </div>

      {welcome && prof?.profile && (
        <Welcome
          chips={prof.profile.chips}
          onDone={() => {
            localStorage.setItem('ludora.welcomed', '1');
            setWelcome(false);
          }}
        />
      )}

      <footer className="home__credits">
        <nav className="home__legal" aria-label={`${legalTitle(i18n.language, 'privacy')} · ${legalTitle(i18n.language, 'terms')}`}>
          {(['kvkk', 'privacy', 'terms'] as const).map((pg) => (
            <button key={pg} className="linkbtn" onClick={() => nav({ name: 'legal', page: pg })}>
              {legalTitle(i18n.language, pg)}
            </button>
          ))}
        </nav>
        <p className="home__copy">© Copyright 2026 H&amp;A Sanal Ofis {t('home.rights')}</p>
      </footer>

      {showDaily && <DailyModal onClose={() => setShowDaily(false)} />}

      {chooser && (
        <Modal title={t(`games.${chooser}.name`)} onClose={() => setChooser(null)}>
          <div className="choose">
            <button
              className="choose__btn choose__btn--online"
              onClick={() => {
                setChooser(null);
                onOnline(chooser as OnlineGameId);
              }}
            >
              <strong><GIcon name="globe" className="gicon--lg" /> {t('home.playOnline')}</strong>
              <span>{t('home.playOnlineDesc')}</span>
            </button>
            <button
              className="choose__btn choose__btn--bot"
              onClick={() => {
                setChooser(null);
                if (chooser === 'pisti') setSetup(true);
                if (chooser === 'tavla') setTavlaSetup(true);
                if (chooser === 'okey' || chooser === 'canak') setOkeySetup(chooser);
                if (chooser === 'okey101') setSetup101(true);
                if (chooser === 'batak' || chooser === 'poker') setSetupNew(chooser);
                if (chooser === 'bilardo' || chooser === 'rulet' || chooser === 'satranc') nav({ name: chooser });
              }}
            >
              <strong><GIcon name="robot" className="gicon--lg" /> {t('home.practiceVsBot')}</strong>
              <span>{t('home.practiceVsBotDesc')}</span>
            </button>
            <button
              className="choose__btn choose__btn--learn"
              onClick={() => {
                setChooser(null);
                nav({ name: 'help', game: chooser });
              }}
            >
              <strong><GIcon name="book" className="gicon--lg" /> {t('home.learn')}</strong>
              <span>{t('home.learnDesc')}</span>
            </button>
          </div>
        </Modal>
      )}

      {setupNew && (
        <Modal title={t(setupNew === 'batak' ? 'home.batakSetup' : 'home.pokerSetup')} onClose={() => setSetupNew(null)}>
          {setupNew === 'batak' ? (
            <RoundsField value={rounds} onChange={setRounds} />
          ) : (
            <div className="field">
              <span className="field__label">{t('home.pokerSeats')}</span>
              <div className="seg">
                {SEAT_OPTIONS.map((n) => (
                  <button key={n} className={pokerSeats === n ? 'is-on' : ''} onClick={() => setPokerSeats(n)}>
                    {t('home.playersN', { n })}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="field__hint">{t(setupNew === 'batak' ? 'home.batakNote' : 'home.pokerNote')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setSetupNew(null)}>
              {t('common.cancel')}
            </button>
            <button
              className="btn"
              onClick={() => (setupNew === 'batak' ? nav({ name: 'batak', config: { ...DEFAULT_BATAK, hands: rounds } }) : nav({ name: 'poker', config: { ...DEFAULT_POKER, players: pokerSeats } }))}
            >
              {t('home.start')}
            </button>
          </div>
        </Modal>
      )}

      {okeySetup && (
        <Modal title={t(`games.${okeySetup}.name`)} onClose={() => setOkeySetup(null)}>
          <RoundsField value={rounds} onChange={setRounds} />
          <p className="field__hint">{t(okeySetup === 'canak' ? 'home.okeyNoteCanak' : 'home.okeyNote')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setOkeySetup(null)}>
              {t('common.cancel')}
            </button>
            <button className="btn" onClick={() => (setOkeySetup(null), startOkey(okeySetup, rounds))}>
              {t('home.start')}
            </button>
          </div>
        </Modal>
      )}

      {setup101 && (
        <Modal title={t('home.setup101')} onClose={() => setSetup101(false)}>
          <RoundsField value={rounds} onChange={setRounds} />
          <AssistField value={assist101} onChange={setAssist101} />
          <div className="field">
            <span className="field__label">{t('home.mode')}</span>
            <div className="seg">
              <button className={!teams101 ? 'is-on' : ''} onClick={() => setTeams101(false)}>
                {t('home.solo')}
              </button>
              <button className={teams101 ? 'is-on' : ''} onClick={() => setTeams101(true)}>
                {t('home.teams')}
              </button>
            </div>
          </div>
          <p className="field__hint">{t('home.note101')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setSetup101(false)}>
              {t('common.cancel')}
            </button>
            <button className="btn" onClick={() => onStart101({ hands: rounds, teams: teams101, assist: assist101 })}>
              {t('home.start')}
            </button>
          </div>
        </Modal>
      )}


      {tavlaSetup && (
        <Modal title={t('home.tavlaSetup')} onClose={() => setTavlaSetup(false)}>
          <RoundsField value={rounds} onChange={setRounds} unit="points" />
          <p className="field__hint">{t('home.tavlaNote')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setTavlaSetup(false)}>
              {t('common.cancel')}
            </button>
            <button className="btn" onClick={() => onStartTavla({ matchLength: rounds })}>
              {t('home.start')}
            </button>
          </div>
        </Modal>
      )}

      {setup && (
        <Modal title={t('home.pistiSetup')} onClose={() => setSetup(false)}>
          <div className="field">
            <span className="field__label">{t('home.players')}</span>
            <div className="seg">
              {([2, 4] as const).map((p) => (
                <button key={p} className={players === p ? 'is-on' : ''} onClick={() => setPlayers(p)}>
                  {t('home.playersN', { n: p })}
                </button>
              ))}
            </div>
          </div>
          {players === 4 && (
            <div className="field">
              <span className="field__label">{t('home.mode')}</span>
              <div className="seg">
                <button className={teams ? 'is-on' : ''} onClick={() => setTeams(true)}>
                  {t('home.teams')}
                </button>
                <button className={!teams ? 'is-on' : ''} onClick={() => setTeams(false)}>
                  {t('home.solo')}
                </button>
              </div>
            </div>
          )}
          <RoundsField value={rounds} onChange={setRounds} />
          <div className="field">
            <span className="field__label">{t('home.deck')}</span>
            <div className="seg">
              {DECKS.map((d) => (
                <button key={d} className={deck === d ? 'is-on' : ''} onClick={() => onDeckChange(d)}>
                  {t(`home.deck_${d}`)}
                </button>
              ))}
            </div>
          </div>
          <p className="field__hint">{t('home.botsNote')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setSetup(false)}>
              {t('common.cancel')}
            </button>
            <button className="btn" onClick={() => onStartPisti({ players, teams: players === 4 && teams, target: 101, hands: rounds })}>
              {t('home.start')}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function TavlaArt() {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48">
      <circle cx="22" cy="28" r="14" fill="#E5603F" />
      <circle cx="22" cy="28" r="9" fill="none" stroke="#FFE3D6" strokeOpacity="0.6" strokeWidth="2" />
      <g transform="rotate(12 44 22)">
        <rect x="32" y="10" width="24" height="24" rx="6" fill="url(#ld-face)" stroke="#D6C8AE" />
        <circle cx="38.5" cy="16.5" r="2.4" fill="#0C3E34" />
        <circle cx="44" cy="22" r="2.4" fill="#0C3E34" />
        <circle cx="49.5" cy="27.5" r="2.4" fill="#0C3E34" />
      </g>
    </svg>
  );
}

function OkeyArt({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48">
      <rect x="18" y="6" width="28" height="38" rx="5" fill="#BFAE8F" />
      <rect x="18" y="4" width="28" height="38" rx="5" fill="url(#ld-face)" />
      <text x="32" y="27" textAnchor="middle" fontSize={label.length > 1 ? 12 : 18} fontWeight="800" fill="#C2362B" fontFamily="system-ui, sans-serif">
        {label}
      </text>
      <path d="M32 31 l3 4 -3 4 -3 -4z" fill="#C2362B" />
    </svg>
  );
}

function CanakArt() {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48">
      <defs>
        <linearGradient id="ld-bowl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe9a8" />
          <stop offset=".45" stopColor="#d9ae4f" />
          <stop offset="1" stopColor="#7a5418" />
        </linearGradient>
      </defs>
      <ellipse cx="25" cy="15" rx="7" ry="2.6" fill="#b8322a" />
      <ellipse cx="25" cy="13" rx="7" ry="2.6" fill="#e04b3c" stroke="#fff" strokeDasharray="2 2" strokeWidth=".8" />
      <ellipse cx="38" cy="14" rx="7" ry="2.6" fill="#1d5fa8" />
      <ellipse cx="38" cy="12" rx="7" ry="2.6" fill="#2f86e0" stroke="#fff" strokeDasharray="2 2" strokeWidth=".8" />
      <ellipse cx="32" cy="18" rx="7" ry="2.6" fill="#1f7a45" />
      <ellipse cx="32" cy="16" rx="7" ry="2.6" fill="#33b06a" stroke="#fff" strokeDasharray="2 2" strokeWidth=".8" />
      <path d="M10 19 h44 c0 13 -9 22 -22 22 s-22 -9 -22 -22z" fill="url(#ld-bowl)" />
      <ellipse cx="32" cy="19" rx="22" ry="3.4" fill="none" stroke="#fff4c8" strokeWidth="1.6" />
      <path d="M17 25 c2 7 7 11 12 12" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="2" strokeLinecap="round" />
      <rect x="22" y="40" width="20" height="4" rx="2" fill="#7a5418" />
    </svg>
  );
}

function BatakArt() {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48">
      <rect x="9" y="8" width="24" height="34" rx="4" fill="url(#ld-face)" stroke="#D6C8AE" transform="rotate(-14 21 25)" />
      <rect x="20" y="5" width="24" height="34" rx="4" fill="url(#ld-face)" stroke="#D6C8AE" />
      <path d="M32 11 C36 17 42 20 42 25 C42 28.5 39.5 30.5 36.8 30.5 C35 30.5 33.6 29.6 32.8 28.4 C33 31 34 33 36 34.5 L28 34.5 C30 33 31 31 31.2 28.4 C30.4 29.6 29 30.5 27.2 30.5 C24.5 30.5 22 28.5 22 25 C22 20 28 17 32 11 Z" fill="#1C2A28" />
      <circle cx="49" cy="33" r="9" fill="#d9ae4f" stroke="#fff4c8" strokeWidth="1.5" />
      <text x="49" y="37" textAnchor="middle" fontSize="11" fontWeight="900" fill="#3a2300" fontFamily="system-ui, sans-serif">8</text>
    </svg>
  );
}

function SatrancArt() {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48">
      <ellipse cx="32" cy="44" rx="22" ry="3" fill="rgba(0,0,0,0.35)" />
      <text x="22" y="42" textAnchor="middle" fontSize="38" fill="#fbf4e6" stroke="#3a2a1a" strokeWidth="1" fontFamily="'Segoe UI Symbol','Noto Sans Symbols 2','DejaVu Sans',serif">♚︎</text>
      <text x="44" y="42" textAnchor="middle" fontSize="30" fill="#17110c" stroke="#d8b07a" strokeWidth=".8" fontFamily="'Segoe UI Symbol','Noto Sans Symbols 2','DejaVu Sans',serif">♞︎</text>
    </svg>
  );
}

function RuletArt() {
  const reds = [1, 3, 5, 7, 9, 11, 13, 15, 17];
  return (
    <svg viewBox="0 0 64 48" width="64" height="48">
      <ellipse cx="32" cy="44" rx="20" ry="3" fill="rgba(0,0,0,0.35)" />
      <circle cx="32" cy="24" r="21" fill="#5a3412" stroke="#d9ae4f" strokeWidth="1.5" />
      {Array.from({ length: 18 }, (_, i) => (
        <path key={i} d="M32 24 L32 6 A18 18 0 0 1 38.2 7.1 Z" fill={i === 0 ? '#138a4a' : reds.includes(i) ? '#b3191f' : '#151515'} transform={`rotate(${i * 20} 32 24)`} />
      ))}
      <circle cx="32" cy="24" r="10" fill="#b8843a" stroke="#f3d58c" />
      <circle cx="32" cy="24" r="3" fill="#f3d58c" />
      <circle cx="41" cy="11" r="2.2" fill="#fff" />
      <path d="M50 2 43 15h5l-3 9 9-13h-5z" fill="#fff6a8" stroke="#2a7cff" strokeWidth="1" />
    </svg>
  );
}

function BilardoArt() {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48">
      <defs>
        <radialGradient id="bl-8" cx="35%" cy="30%" r="70%">
          <stop offset="0" stopColor="#6a6a6a" />
          <stop offset="0.45" stopColor="#151515" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <radialGradient id="bl-9" cx="35%" cy="30%" r="70%">
          <stop offset="0" stopColor="#fff6c8" />
          <stop offset="0.5" stopColor="#f2c230" />
          <stop offset="1" stopColor="#9a7410" />
        </radialGradient>
        <radialGradient id="bl-c" cx="35%" cy="30%" r="70%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#efe9d8" />
          <stop offset="1" stopColor="#a8a08a" />
        </radialGradient>
      </defs>
      <rect x="2" y="40" width="58" height="3" rx="1.5" fill="#d9c08a" transform="rotate(-14 31 41)" />
      <ellipse cx="22" cy="40" rx="11" ry="2.6" fill="rgba(0,0,0,0.35)" />
      <circle cx="21" cy="27" r="12" fill="url(#bl-8)" />
      <circle cx="21" cy="27" r="5" fill="#fbf8ee" />
      <text x="21" y="30.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#111" fontFamily="system-ui, Arial">8</text>
      <ellipse cx="17" cy="21" rx="4" ry="2.4" fill="rgba(255,255,255,0.45)" />
      <ellipse cx="45" cy="40" rx="8" ry="2" fill="rgba(0,0,0,0.3)" />
      <circle cx="45" cy="31" r="9" fill="url(#bl-c)" />
      <circle cx="54" cy="17" r="7" fill="url(#bl-9)" />
    </svg>
  );
}

function PokerArt() {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48">
      <rect x="6" y="8" width="22" height="31" rx="3.5" fill="url(#ld-face)" stroke="#D6C8AE" transform="rotate(-12 17 24)" />
      <rect x="15" y="6" width="22" height="31" rx="3.5" fill="url(#ld-face)" stroke="#D6C8AE" transform="rotate(6 26 22)" />
      <text x="26" y="25" textAnchor="middle" fontSize="13" fontWeight="900" fill="#C2362B" fontFamily="Georgia, serif" transform="rotate(6 26 22)">A</text>
      <ellipse cx="47" cy="40" rx="11" ry="4" fill="#1d1d1d" />
      <ellipse cx="47" cy="37" rx="11" ry="4" fill="#d23b2c" stroke="#fff" strokeDasharray="2.5 2.5" strokeWidth="1.2" />
      <ellipse cx="47" cy="33" rx="11" ry="4" fill="#23272c" stroke="#e8c470" strokeDasharray="2.5 2.5" strokeWidth="1.2" />
      <ellipse cx="47" cy="29" rx="11" ry="4" fill="#e2b440" stroke="#fff4cf" strokeDasharray="2.5 2.5" strokeWidth="1.2" />
    </svg>
  );
}

function PistiArt() {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48">
      <rect x="10" y="6" width="26" height="36" rx="4" fill="url(#ld-back)" transform="rotate(-12 23 24)" />
      <rect x="26" y="6" width="26" height="36" rx="4" fill="url(#ld-face)" stroke="#D6C8AE" transform="rotate(10 39 24)" />
      <text x="40" y="30" textAnchor="middle" fontSize="16" fontWeight="800" fill="#1C2A28" transform="rotate(10 39 24)" fontFamily="Georgia, serif">
        J
      </text>
    </svg>
  );
}

/** "Hemen oyna": tek dokunusla son oynanan oyunda uygun bir masaya oturur. Oyun degistirilebilir. */
/** Ilk acilista 3 adimlik kisa tanitim. */
function Welcome({ chips, onDone }: { chips: number; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const [step, setStep] = useState(0);
  const steps = [
    { icon: '/icons/welcome-chest.webp', title: t('welcome.s1t'), body: t('welcome.s1b', { n: formatChips(chips, i18n.language) }) },
    { icon: '/icons/welcome-table.webp', title: t('welcome.s2t'), body: t('welcome.s2b') },
    { icon: '/icons/welcome-seal.webp', title: t('welcome.s3t'), body: t('welcome.s3b') },
  ];
  const cur = steps[step];
  return (
    <Modal title="" onClose={onDone}>
      <div className="welcome">
        <div className="welcome__icon" aria-hidden="true">
          <img src={cur.icon} width="96" height="96" alt="" />
        </div>
        <h2>{cur.title}</h2>
        <p><EmojiText text={cur.body} /></p>
        <div className="welcome__dots" aria-hidden="true">
          {steps.map((_, i) => (
            <i key={i} className={i === step ? 'is-on' : ''} />
          ))}
        </div>
        <div className="modal__actions">
          <button className="btn btn--ghost" onClick={onDone}>
            {t('welcome.skip')}
          </button>
          <button className="btn" onClick={() => (step < steps.length - 1 ? setStep(step + 1) : onDone())}>
            {step < steps.length - 1 ? t('welcome.next') : t('welcome.start')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
