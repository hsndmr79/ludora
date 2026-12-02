// Cevrimici oyun salonu: misafir adi, acik masalar, masa acma, hizli oyun, bekleme ekrani.
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Modal';
import { callGame, ensureSession, onlineAvailable, saveName, savedName } from '../net/supabase';
import { useRoom, useRoomList, type RoomWithSeats } from '../net/rooms';
import { useProfile } from '../net/profile';

const PistiOnline = lazy(() => import('../games/pisti/PistiOnline'));
const TavlaOnline = lazy(() => import('../games/tavla/TavlaOnline'));
const OkeyOnline = lazy(() => import('../games/okey/OkeyOnline'));
const Okey101Online = lazy(() => import('../games/okey101/Okey101Online'));

export type OnlineGameId = 'pisti' | 'tavla' | 'okey' | 'okey101';
type GameId = OnlineGameId;

interface Props {
  game: GameId;
  onExit: () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function describe(t: any, game: GameId, config: any): string {
  if (game === 'tavla') return t('tavla.matchTo', { n: config.matchLength });
  if (game === 'okey') return config.mode === 'canak' ? t('okey.modeCanak') : t('okey.modeClassic');
  if (game === 'okey101') return `${t('home.handsN', { n: config.hands })} · ${config.teams ? t('home.teams') : t('home.solo')}`;
  if (game === 'pisti') {
    const p = `${t('home.playersN', { n: config.players })}${config.players === 4 ? ` · ${config.teams ? t('home.teams') : t('home.solo')}` : ''}`;
    return `${p} · ${t('pisti.target')} ${config.target}`;
  }
  return '';
}

export function OnlineLobby({ game, onExit }: Props) {
  const { t } = useTranslation();
  const prof = useProfile();
  const [name, setName] = useState(prof?.profile?.nickname ?? savedName());
  const [nameDraft, setNameDraft] = useState(savedName());
  const [roomId, setRoomId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [create, setCreate] = useState(false);
  const [players, setPlayers] = useState<2 | 4>(2);
  const [teams, setTeams] = useState(true);
  const [target, setTarget] = useState(101);
  const [matchLength, setMatchLength] = useState<3 | 5 | 7>(5);
  const [okeyMode, setOkeyMode] = useState<'classic' | 'canak'>('classic');
  const [hands101, setHands101] = useState(11);
  const [teams101, setTeams101] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!onlineAvailable) return;
    ensureSession()
      .then(() => setReady(true))
      .catch(() => setError(t('online.authFailed')));
  }, [t]);

  if (!onlineAvailable) {
    return (
      <main className="home">
        <p className="home__note">{t('online.unavailable')}</p>
        <button className="btn" onClick={onExit}>
          {t('common.backToMenu')}
        </button>
      </main>
    );
  }

  if (roomId) return <RoomScreen game={game} roomId={roomId} onLeave={() => setRoomId(null)} />;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e: any) {
      setError(e?.status === 409 ? t('online.roomGone') : t('online.failed'));
    } finally {
      setBusy(false);
    }
  };

  const doCreate = () =>
    run(async () => {
      const r = await callGame<{ roomId: string }>('create', { game, name, config: game === 'tavla' ? { matchLength } : game === 'okey' ? { mode: okeyMode } : game === 'okey101' ? { hands: hands101, teams: teams101 } : { players, teams: players === 4 && teams, target } });
      setCreate(false);
      setRoomId(r.roomId);
    });
  const doJoin = (id: string) =>
    run(async () => {
      const r = await callGame<{ roomId: string }>('join', { roomId: id, name });
      setRoomId(r.roomId);
    });

  return (
    <main className="home lobby">
      <header className="home__top">
        <button className="iconbtn" onClick={onExit} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="home__brand">
          <strong>{t(`games.${game}.name`)}</strong>
          <span>{t('online.title')}</span>
        </div>
      </header>

      {!name ? (
        <section className="lobby__card">
          <label className="field">
            <span className="field__label">{t('online.yourName')}</span>
            <input className="textin" value={nameDraft} maxLength={20} onChange={(e) => setNameDraft(e.target.value)} placeholder={t('online.namePh')} />
          </label>
          <p className="field__hint">{t('online.guestNote')}</p>
          <button
            className="btn"
            disabled={nameDraft.trim().length < 2}
            onClick={() => {
              const n = nameDraft.trim().slice(0, 20);
              saveName(n);
              setName(n);
            }}
          >
            {t('online.continue')}
          </button>
        </section>
      ) : (
        <>
          <p className="lobby__hello">
            {t('online.hello', { name })}{' '}
            <button className="linkbtn" onClick={() => setName('')}>
              {t('online.changeName')}
            </button>
          </p>
          <div className="lobby__actions">
            <button className="btn" disabled={!ready || busy} onClick={() => setCreate(true)}>
              {t('online.createTable')}
            </button>
          </div>
          {error && <p className="net-error-inline">{error}</p>}
          <h2 className="home__title">{t('online.openTables')}</h2>
          <RoomList game={game} onJoin={doJoin} busy={busy || !ready} />
          <p className="field__hint">{t('online.testTip')}</p>
        </>
      )}

      {create && (
        <Modal title={t(`home.${game === 'okey101' ? 'setup101' : game === 'okey' ? 'okeySetup' : game === 'tavla' ? 'tavlaSetup' : 'pistiSetup'}`)} onClose={() => setCreate(false)}>
          {game === 'okey' ? (
            <div className="field">
              <span className="field__label">{t('home.okeyMode')}</span>
              <div className="seg">
                {(['classic', 'canak'] as const).map((m) => (
                  <button key={m} className={okeyMode === m ? 'is-on' : ''} onClick={() => setOkeyMode(m)}>
                    {t(`home.okeyMode_${m}`)}
                  </button>
                ))}
              </div>
            </div>
          ) : game === 'okey101' ? (
            <>
              <div className="field">
                <span className="field__label">{t('home.handsCount')}</span>
                <div className="stepper">
                  <button onClick={() => setHands101((n) => Math.max(1, n - 1))} aria-label="-">−</button>
                  <span className="stepper__val">{t('home.handsN', { n: hands101 })}</span>
                  <button onClick={() => setHands101((n) => Math.min(21, n + 1))} aria-label="+">+</button>
                </div>
              </div>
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
            </>
          ) : game === 'tavla' ? (
            <div className="field">
              <span className="field__label">{t('home.matchLength')}</span>
              <div className="seg">
                {([3, 5, 7] as const).map((n) => (
                  <button key={n} className={matchLength === n ? 'is-on' : ''} onClick={() => setMatchLength(n)}>
                    {t('home.points', { n })}
                  </button>
                ))}
              </div>
            </div>
          ) : (
          <>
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
          <div className="field">
            <span className="field__label">{t('home.target')}</span>
            <div className="seg">
              {[101, 151].map((v) => (
                <button key={v} className={target === v ? 'is-on' : ''} onClick={() => setTarget(v)}>
                  {v}
                </button>
              ))}
            </div>
          </div>
          </>
          )}
          <p className="field__hint">{t('online.botsAfter')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setCreate(false)}>
              {t('common.cancel')}
            </button>
            <button className="btn" disabled={busy} onClick={doCreate}>
              {t('online.create')}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function RoomList({ game, onJoin, busy }: { game: GameId; onJoin: (id: string) => void; busy: boolean }) {
  const { t } = useTranslation();
  const { rooms, loading } = useRoomList(game);
  if (loading) return <p className="field__hint">{t('online.loading')}</p>;
  if (!rooms.length) return <p className="lobby__empty">{t('online.noTables')}</p>;
  return (
    <ul className="roomlist">
      {rooms.map((r: RoomWithSeats) => {
        const filled = r.room_seats.filter((s) => s.user_id || s.is_bot).length;
        const host = r.room_seats.find((s) => s.seat === 0)?.name ?? '?';
        const full = filled >= r.seats;
        return (
          <li key={r.id} className="roomlist__item">
            <div>
              <strong>{t('online.tableOf', { name: host })}</strong>
              <span>{describe(t, game, r.config)}</span>
            </div>
            <span className="roomlist__seats">
              {filled}/{r.seats}
            </span>
            <button className="btn" disabled={busy || full} onClick={() => onJoin(r.id)}>
              {t('online.join')}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function RoomScreen({ game, roomId, onLeave }: { game: GameId; roomId: string; onLeave: () => void }) {
  const { t } = useTranslation();
  const live = useRoom(roomId);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  if (live.gone) {
    return (
      <main className="home">
        <p className="home__note">{t('online.roomGone')}</p>
        <button className="btn" onClick={onLeave}>
          {t('online.backToLobby')}
        </button>
      </main>
    );
  }
  if (!live.room) return <main className="home"><p className="field__hint">{t('online.loading')}</p></main>;

  if ((live.room.status === 'playing' || live.room.status === 'finished') && live.pub) {
    return (
      <Suspense fallback={null}>
        {game === 'pisti' && <PistiOnline live={live as any} roomId={roomId} onExit={onLeave} />}
        {game === 'tavla' && <TavlaOnline live={live as any} roomId={roomId} onExit={onLeave} />}
        {game === 'okey' && <OkeyOnline live={live as any} roomId={roomId} onExit={onLeave} />}
        {game === 'okey101' && <Okey101Online live={live as any} roomId={roomId} onExit={onLeave} />}
      </Suspense>
    );
  }

  const left = Math.max(0, Math.ceil((new Date(live.room.bots_at).getTime() - now) / 1000));
  const leave = async () => {
    await callGame('leave', { roomId }).catch(() => {});
    onLeave();
  };

  return (
    <main className="home lobby">
      <header className="home__top">
        <div className="home__brand">
          <strong>{t(`games.${game}.name`)}</strong>
          <span>{describe(t, game, live.room.config)}</span>
        </div>
      </header>
      <section className="lobby__card">
        <h2 className="home__title">{t('online.waitingPlayers')}</h2>
        <ul className="seatlist">
          {Array.from({ length: live.room.seats }, (_, i) => {
            const s = live.seats.find((x) => x.seat === i);
            return (
              <li key={i} className={s?.user_id || s?.is_bot ? 'is-filled' : ''}>
                <span className="seatlist__no">{i + 1}</span>
                {s?.user_id ? (s.user_id === live.userId ? `${s.name} (${t('pisti.you')})` : s.name) : s?.is_bot ? `${s.name} · ${t('common.bot')}` : t('online.emptySeat')}
              </li>
            );
          })}
        </ul>
        <p className="lobby__countdown">{left > 0 ? t('online.botsIn', { n: left }) : t('online.startingNow')}</p>
        <button className="btn btn--ghost" onClick={leave}>
          {t('online.leaveTable')}
        </button>
      </section>
    </main>
  );
}
