// Cevrimici oyun salonu: misafir adi, acik masalar, masa acma, hizli oyun, bekleme ekrani.
import { KahveHall } from './KahveHall';
import { DEFAULT_ROUNDS } from '../games/rounds';
import { AssistField, RoundsField } from '../ui/RoundsField';
import { DEFAULT_POKER, SEAT_OPTIONS } from '../games/poker/engine';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Modal';
import { callGame, ensureSession, onlineAvailable, saveName, savedName } from '../net/supabase';
import { useRoom, useRoomList, type RoomWithSeats, type SeatRow } from '../net/rooms';
import { useProfile } from '../net/profile';
import { useSocial, type PublicCard } from '../net/social';
import { ChatPanel } from '../social/ChatPanel';
import { RoomOverlay } from '../online/RoomOverlay';
import { SpectatorToggle } from '../online/SpectatorToggle';
import { EndCard } from '../online/EndCard';
import { OnlineBoard } from '../online/OnlineBoard';
import { SeriesField, SeriesScore } from '../online/SeriesScore';
import { SpectatingContext } from '../online/spectating';
import { findMyTable } from '../online/resume';
import { UserAvatar } from '../ui/UserAvatar';
import { Flag } from '../ui/Flag';
import type { Nav } from '../App';
import { canEnterSalon, payouts, SALONS, salonOf, type SalonId } from '../server/economy';
import { formatCompact, formatNumber } from '../ui/format';
import { GameOrientation } from '../ui/GameOrientation';
import { play } from '../ui/sfx';
import { ReliefCard } from '../ui/ReliefCard';
import { GIcon } from '../ui/GIcon';

import { Emo } from '../ui/Emoji';

/** Lobi kimligi: 'canak' sunucuda 'okey' oyunudur (mode: canak), ama kendi lobisi, sohbeti ve masa listesi vardir. */
export type OnlineGameId = 'pisti' | 'tavla' | 'okey' | 'canak' | 'okey101' | 'batak' | 'poker' | 'bilardo' | 'satranc' | 'rulet';
type GameId = Exclude<OnlineGameId, 'canak'>;
const serverGame = (g: OnlineGameId): GameId => (g === 'canak' ? 'okey' : g);

interface Props {
  game: OnlineGameId;
  onExit: () => void;
  initialRoom?: string;
  spectate?: { roomId: string; handOf?: string };
  /** Ana ekrandaki "Hemen oyna": salona girer girmez uygun masaya oturur. */
  quick?: boolean;
  nav?: Nav;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function describe(t: any, game: GameId, config: any): string {
  if (game === 'tavla') return t('tavla.matchTo', { n: config.matchLength });
  if (game === 'okey') return `${config.mode === 'canak' ? t('okey.modeCanak') : t('okey.modeClassic')}${config.hands ? ` · ${t('home.handsN', { n: config.hands })}` : ''}`;
  if (game === 'okey101') return `${t('home.handsN', { n: config.hands })} · ${config.teams ? t('home.teams') : t('home.solo')} · ${config.assist === false ? t('home.assistOff') : t('home.assistOn')}`;
  if (game === 'batak') return t('home.handsN', { n: config.hands });
  if (game === 'poker') return `${t('home.playersN', { n: config.players })} · ${t('poker.blinds', { sb: 10, bb: 20 })}`;
  if (game === 'bilardo') return t('bilardo.eightBall');
  if (game === 'satranc') return t('home.satrancDesc');
  if (game === 'rulet') return `${t('home.playersN', { n: config.players })} · ${t('rulet.roundsN', { n: config.rounds })}`;
  if (game === 'pisti') {
    const p = `${t('home.playersN', { n: config.players })}${config.players === 4 ? ` · ${config.teams ? t('home.teams') : t('home.solo')}` : ''}`;
    return `${p} · ${config.hands ? t('home.handsN', { n: config.hands }) : `${t('pisti.target')} ${config.target}`}`;
  }
  return '';
}

export function OnlineLobby({ game, onExit, initialRoom, spectate, quick: autoQuick, nav }: Props) {
  const { t, i18n } = useTranslation();
  const sg = serverGame(game);
  const okeyMode = game === 'canak' ? 'canak' : 'classic';
  const prof = useProfile();
  const [name, setName] = useState(prof?.profile?.nickname ?? savedName());
  const [nameDraft, setNameDraft] = useState(savedName());
  const [roomId, setRoomId] = useState<string | null>(initialRoom ?? null);
  const [watch, setWatch] = useState<{ roomId: string; handOf?: string } | null>(spectate ?? null);
  const [lobbyTab, setLobbyTab] = useState<'tables' | 'players' | 'chat'>('tables');
  const [priv, setPriv] = useState(false);
  const [password, setPassword] = useState('');
  const [allowSpec, setAllowSpec] = useState(true);
  const [askPass, setAskPass] = useState<{ id: string; seat?: number } | null>(null);
  const [passTry, setPassTry] = useState('');
  const social = useSocial();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Baska bir masada oyunu suruyor: sunucu ikinci masaya izin vermez, donus dugmesi gosterilir. */
  const [seated, setSeated] = useState(false);
  const [create, setCreate] = useState(false);
  const [players, setPlayers] = useState<2 | 4>(2);
  const [teams, setTeams] = useState(true);
  const [rounds, setRounds] = useState<number>(DEFAULT_ROUNDS);
  const [assist101, setAssist101] = useState(true);
  const [teams101, setTeams101] = useState(false);
  const [pokerSeats, setPokerSeats] = useState(DEFAULT_POKER.players);
  const [ruletSeats, setRuletSeats] = useState(4);
  const [ruletRounds, setRuletRounds] = useState(10);
  const [seriesOf, setSeriesOf] = useState(1);
  const [ready, setReady] = useState(false);
  const [myId, setMyId] = useState<string | null>(null);
  const [salon, setSalon] = useState<SalonId>('acemi');
  const [stake, setStake] = useState(100);
  const roomList0 = useRoomList(sg);
  // Okey ve Canak Okey ayni sunucu oyunu: her lobi sadece kendi turundeki masalari gosterir
  const roomList = useMemo(() => (sg === 'okey' ? { ...roomList0, rooms: roomList0.rooms.filter((r) => ((r.config as any)?.mode === 'canak') === (game === 'canak')) } : roomList0), [roomList0, sg, game]);
  const fresh = useNewRooms(roomList.rooms, roomList.loading, salon, myId, !roomId && !watch);

  useEffect(() => {
    if (!roomId && !watch) social?.setWhere(`lobby:${game}:${salon}`);
  }, [roomId, watch, game, salon]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!watch) return;
    callGame('spectate', { roomId: watch.roomId, handOf: watch.handOf }).catch((e) => {
      const k = String(e?.message ?? '');
      setError(t(`spec.err.${k.split(':')[1] ?? 'failed'}`, { defaultValue: t('online.failed') }));
      if (!k.includes('noperm') && !k.includes('conflict') && !k.includes('tournament')) setWatch(null);
      else callGame('spectate', { roomId: watch.roomId }).catch(() => setWatch(null));
    });
  }, [watch?.roomId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!onlineAvailable) return;
    ensureSession()
      .then((uid) => {
        setMyId(uid);
        setReady(true);
      })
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

  const p = prof?.profile;
  const salonBlock = p ? canEnterSalon(salonOf(salon), { chips: p.chips, xp: p.xp, vip: p.vip }) : null;

  // Son oynanan oyun ("Hemen oyna" bunu acar) ve otomatik hizli eslesme
  useEffect(() => {
    localStorage.setItem('ludora.lastGame', game);
  }, [game]);
  const quickRef = useRef<(() => void) | null>(null);
  const autoDone = useRef(false);
  useEffect(() => {
    if (!autoQuick || autoDone.current || !ready || salonBlock || roomId || watch || !quickRef.current) return;
    autoDone.current = true;
    quickRef.current();
  });

  // Masadan cikinca / oyun bitince / masa kapaninca: bu oyunun lobisine, masanin oldugu salona donulur
  const backToLobby = (sl?: string | null, mode?: string | null) => {
    // Davetle Canak masasina girildiyse Canak lobisine (ya da tersi) donulur
    if (sg === 'okey' && mode && (mode === 'canak') !== (game === 'canak') && nav) nav({ name: 'online', game: mode === 'canak' ? 'canak' : 'okey' });
    if (sl && sl !== salon) {
      setSalon(sl as SalonId);
      setStake(salonOf(sl as SalonId).min);
    }
    setLobbyTab('tables');
  };
  if (watch)
    return (
      <RoomScreen
        game={sg}
        nav={nav}
        roomId={watch.roomId}
        spectator
        handOf={watch.handOf}
        onLeave={(sl, md) => {
          callGame('unwatch', { roomId: watch.roomId }).catch(() => {});
          setWatch(null);
          backToLobby(sl, md);
        }}
      />
    );
  if (roomId)
    return (
      <RoomScreen
        key={roomId}
        game={sg}
        nav={nav}
        roomId={roomId}
        joinName={name}
        onRematch={(id) => setRoomId(id)}
        onLeave={(sl, md) => {
          setRoomId(null);
          backToLobby(sl, md);
        }}
      />
    );

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setSeated(false);
    try {
      await fn();
    } catch (e: any) {
      const m = String(e?.message ?? '');
      if (m === 'table:playing') {
        setCreate(false);
        setSeated(true);
      } else setError(m.startsWith('salon:') ? t(`salon.denied.${m.slice(6)}`) : e?.status === 409 ? t('online.roomGone') : t('online.failed'));
      if (m.startsWith('salon:')) prof?.refresh();
    } finally {
      setBusy(false);
    }
  };

  // Seri yalnizca iki kisilik masada: davet edilen arkadas (ya da sifreyi bilen) oturur
  const duel = !!prof?.matchExtras && (['tavla', 'bilardo', 'satranc'].includes(game) || (game === 'pisti' && players === 2) || (game === 'rulet' && ruletSeats === 2));
  const isSeries = duel && seriesOf > 1;
  const doCreate = () =>
    run(async () => {
      const r = await callGame<{ roomId: string }>('create', {
        game: sg,
        name,
        salon,
        stake,
        isPrivate: priv,
        series: isSeries ? seriesOf : undefined,
        password: priv && password ? password : undefined,
        spectators: allowSpec,
        config:
          game === 'tavla'
            ? { matchLength: rounds }
            : sg === 'okey'
              ? { mode: okeyMode, hands: rounds }
              : game === 'okey101'
                ? { hands: rounds, teams: teams101, assist: assist101 }
                : game === 'batak'
                  ? { hands: rounds }
                  : game === 'poker'
                    ? { players: pokerSeats }
                    : game === 'bilardo' || game === 'satranc'
                      ? {}
                      : game === 'rulet'
                        ? { players: ruletSeats, rounds: ruletRounds }
                        : { players, teams: players === 4 && teams, target: 101, hands: rounds },
      });
      setCreate(false);
      setRoomId(r.roomId);
    });
  const doJoin = (id: string, pass?: string, seat?: number) =>
    run(async () => {
      const r = await callGame<{ roomId: string }>('join', { roomId: id, name, password: pass, seat });
      setRoomId(r.roomId);
    });
  const quick = () =>
    run(async () => {
      const r = await callGame<{ roomId?: string; join?: string; create?: any }>('quickMatch', { game: sg, salon, mode: sg === 'okey' ? okeyMode : undefined });
      if (r.roomId) return setRoomId(r.roomId);
      if (r.join) {
        const j = await callGame<{ roomId: string }>('join', { roomId: r.join, name });
        return setRoomId(j.roomId);
      }
      const c = await callGame<{ roomId: string }>('create', { game: sg, name, ...r.create, ...(sg === 'okey' ? { config: { mode: okeyMode } } : {}) });
      setRoomId(c.roomId);
    });
  quickRef.current = quick;

  return (
    <>
      {busy && (
        <div className="lobbyload" role="status" aria-live="polite">
          <span className="lobbyload__spin" aria-hidden="true" />
          <p>{t('online.loading')}</p>
        </div>
      )}
      <main className={`home lobby lobby--${salon}`}>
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
          {name && (
            <div className="seg lobby__tabs">
              {(['tables', 'players', 'chat'] as const).map((k) => (
                <button key={k} className={lobbyTab === k ? 'is-on' : ''} onClick={() => (setLobbyTab(k), k === 'tables' && fresh.dismiss())}>
                  {t(`online.tab.${k}`)}
                  {k === 'tables' && lobbyTab !== 'tables' && fresh.ids.size > 0 && <span className="tabdot">{fresh.ids.size}</span>}
                </button>
              ))}
            </div>
          )}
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
          <div className="lobby__cols">
            <aside className="lobby__side">
              <SalonTabs
                value={salon}
                onChange={(s) => {
                  setSalon(s);
                  setStake(salonOf(s).min);
                }}
              />
              <div className="lobby__actions">
                <button className="btn btn--gold" disabled={!ready || busy || !!salonBlock} onClick={quick}>
                  <Emo e="⚡" /> {t('online.quick')}
                </button>
                <button className="btn" disabled={!ready || busy || !!salonBlock} onClick={() => setCreate(true)}>
                  {t('online.createTable')}
                </button>
              </div>
              <SalonOnline where={`lobby:${game}:${salon}`} rooms={roomList.rooms.filter((r) => (r.salon ?? 'acemi') === salon && (r.status === 'waiting' || isLive(r)))} myId={myId} onAll={() => setLobbyTab('players')} />
              <p className="lobby__hello">
                {t('online.hello', { name })}{' '}
                <button className="linkbtn" onClick={() => setName('')}>
                  {t('online.changeName')}
                </button>
              </p>
            </aside>
            <div className="lobby__main">
              {fresh.banner && (
                <button className="newtable" onClick={() => (setLobbyTab('tables'), fresh.dismiss())}>
                  <span>
                    <Emo e="🆕" /> {t('online.newTable', { name: fresh.banner })}
                  </span>
                  <strong>{t('online.showTables')}</strong>
                </button>
              )}
              {seated && <SeatedNote nav={nav} />}
              {error && <p className="net-error-inline">{error}</p>}
              {salonBlock && <p className="net-error-inline">{t(`salon.denied.${salonBlock}`)}</p>}
              {salonBlock === 'chips' && <ReliefCard />}
              {lobbyTab === 'tables' && (
                <>
                  <RoomList
                    game={sg}
                    salon={salon}
                    list={roomList}
                    fresh={fresh.ids}
                    onWatch={(id) => setWatch({ roomId: id })}
                    onJoin={(id, isPriv, seat) => (isPriv ? (setAskPass({ id, seat }), setPassTry('')) : doJoin(id, undefined, seat))}
                    busy={busy || !ready || !!salonBlock}
                  />
                </>
              )}
              {lobbyTab === 'players' && <SalonPlayers where={`lobby:${game}:${salon}`} />}
              {lobbyTab === 'chat' && <ChatPanel channel={`lobby:${game}:${salon}`} inline title={t('chat.salon', { salon: t(`salon.${salon}`) })} />}
            </div>
          </div>
        )}

        {create && (
          <Modal
            title={t(
              `home.${game === 'okey101' ? 'setup101' : sg === 'okey' ? 'okeySetup' : game === 'tavla' ? 'tavlaSetup' : game === 'batak' ? 'batakSetup' : game === 'poker' ? 'pokerSetup' : game === 'bilardo' ? 'bilardoSetup' : game === 'satranc' ? 'satrancSetup' : game === 'rulet' ? 'ruletSetup' : 'pistiSetup'}`,
            )}
            onClose={() => setCreate(false)}
            wide
          >
            <div className="twocol">
              <div>
                {game === 'bilardo' ? (
                  <p className="field__hint">{t('home.bilardoNote')}</p>
                ) : game === 'satranc' ? (
                  <p className="field__hint">{t('home.satrancNote')}</p>
                ) : game === 'rulet' ? (
                  <>
                    <div className="field">
                      <span className="field__label">{t('home.pokerSeats')}</span>
                      <div className="seg">
                        {[2, 3, 4, 5].map((n) => (
                          <button key={n} className={ruletSeats === n ? 'is-on' : ''} onClick={() => setRuletSeats(n)}>
                            {t('home.playersN', { n })}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="field">
                      <span className="field__label">{t('rulet.rounds')}</span>
                      <div className="seg">
                        {[5, 10, 15].map((n) => (
                          <button key={n} className={ruletRounds === n ? 'is-on' : ''} onClick={() => setRuletRounds(n)}>
                            {t('rulet.roundsN', { n })}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="field__hint">{t('home.ruletNote')}</p>
                  </>
                ) : game === 'batak' ? (
                  <RoundsField value={rounds} onChange={setRounds} />
                ) : game === 'poker' ? (
                  <>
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
                    <p className="field__hint">{t('home.pokerNote')}</p>
                  </>
                ) : sg === 'okey' ? (
                  <>
                    <RoundsField value={rounds} onChange={setRounds} />
                    {okeyMode === 'canak' && <p className="field__hint">{t('home.okeyNoteCanak')}</p>}
                  </>
                ) : game === 'okey101' ? (
                  <>
                    <RoundsField value={rounds} onChange={setRounds} />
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
                    <AssistField value={assist101} onChange={setAssist101} />
                  </>
                ) : game === 'tavla' ? (
                  <RoundsField value={rounds} onChange={setRounds} unit="points" />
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
                    <RoundsField value={rounds} onChange={setRounds} />
                  </>
                )}
                {duel && <SeriesField value={seriesOf} onChange={setSeriesOf} />}
              </div>
              <div>
                <div className="field">
                  <span className="field__label">{t('salon.stake')}</span>
                  <div className="seg">
                    {salonOf(salon).presets.map((v) => (
                      <button key={v} className={stake === v ? 'is-on' : ''} disabled={!!p && p.chips < v} onClick={() => setStake(v)}>
                        {formatCompact(v, i18n.language)}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="field__hint">{t('salon.createNote', { salon: t(`salon.${salon}`), stake: formatNumber(stake, i18n.language) })}</p>
                <label className="switchrow">
                  <span>
                    <strong>{t('online.private')}</strong>
                    <small>{t('online.privateHint')}</small>
                  </span>
                  <input type="checkbox" role="switch" checked={priv} onChange={(e) => (setPriv(e.target.checked), setAllowSpec(!e.target.checked))} />
                </label>
                {priv && <input className="textin" required inputMode="numeric" maxLength={8} value={password} onChange={(e) => setPassword(e.target.value.replace(/\D/g, ''))} placeholder={t('online.passwordPh')} />}
                <label className="switchrow">
                  <span>
                    <strong>{t('online.allowSpec')}</strong>
                  </span>
                  <input type="checkbox" role="switch" checked={allowSpec} onChange={(e) => setAllowSpec(e.target.checked)} />
                </label>
                {/* Bilardo, satranc ve ruletin notunda bot suresi zaten yaziyor */}
                {!isSeries && !['bilardo', 'satranc', 'rulet'].includes(game) && <p className="field__hint">{t('online.botsAfter')}</p>}
              </div>
            </div>
            <div className="modal__actions">
              <button className="btn btn--ghost" onClick={() => setCreate(false)}>
                {t('common.cancel')}
              </button>
              <button className="btn" disabled={busy || (priv && password.length < 4)} onClick={doCreate}>
                {t('online.create')}
              </button>
            </div>
          </Modal>
        )}
        {askPass && (
          <Modal title={t('online.passwordTitle')} onClose={() => setAskPass(null)}>
            <input className="textin" inputMode="numeric" maxLength={8} value={passTry} onChange={(e) => setPassTry(e.target.value.replace(/\D/g, ''))} placeholder={t('online.passwordPh')} autoFocus />
            <div className="modal__actions">
              <button className="btn btn--ghost" onClick={() => setAskPass(null)}>
                {t('common.cancel')}
              </button>
              <button
                className="btn"
                disabled={!passTry}
                onClick={() => {
                  const a = askPass;
                  setAskPass(null);
                  doJoin(a.id, passTry, a.seat);
                }}
              >
                {t('online.join')}
              </button>
            </div>
          </Modal>
        )}
      </main>
    </>
  );
}

/** Salondaki cevrimici oyuncular: arkadaslar ustte; dokununca profil karti. */
function SalonPlayers({ where }: { where: string }) {
  const { t } = useTranslation();
  const social = useSocial();
  const [list, setList] = useState<(PublicCard & { friend?: boolean })[] | null>(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'friends' | 'level'>('friends');
  useEffect(() => {
    const load = () =>
      callGame<{ players: any[] }>('lobbyPlayers', { where })
        .then((r) => setList(r.players))
        .catch(() => setList([]));
    load();
    const id = window.setInterval(load, 30_000);
    return () => window.clearInterval(id);
  }, [where]);
  if (!list) return <p className="field__hint">{t('online.loading')}</p>;
  const shown = list.filter((p) => !q || p.name.toLocaleLowerCase().includes(q.toLocaleLowerCase())).sort((a, b) => (sort === 'friends' ? Number(!!b.friend) - Number(!!a.friend) || b.level - a.level : b.level - a.level));
  return (
    <>
      <div className="nickrow">
        <input className="textin" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('friends.searchPh')} />
        <div className="seg">
          <button className={sort === 'friends' ? 'is-on' : ''} onClick={() => setSort('friends')}>
            {t('online.sortFriends')}
          </button>
          <button className={sort === 'level' ? 'is-on' : ''} onClick={() => setSort('level')}>
            {t('online.sortLevel')}
          </button>
        </div>
      </div>
      {shown.length === 0 && <p className="lobby__empty">{t('online.noPlayers')}</p>}
      <ul className="flist">
        {shown.slice(0, 60).map((p) => (
          <li key={p.id} className="frow">
            <button className="frow__who" onClick={() => social?.openCard(p.id)}>
              <UserAvatar avatar={p.avatar} photoUrl={p.photoUrl} size={40} />
              <span className="frow__meta">
                <strong>
                  {p.friend && (
                    <>
                      <Emo e="🤝" />{' '}
                    </>
                  )}
                  {p.name} <Flag code={p.country} size={14} />
                </strong>
                <small>
                  {t('profile.level', { n: p.level })} · {p.where?.startsWith('room:') ? t('online.playing') : t('online.idle')}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Salonun ustunde online oyuncular seridi: salonda bekleyenler + bu salonun masalarinda oturanlar. */
function SalonOnline({ where, rooms, myId, onAll }: { where: string; rooms: RoomWithSeats[]; myId: string | null; onAll: () => void }) {
  const { t } = useTranslation();
  const social = useSocial();
  const [list, setList] = useState<(PublicCard & { friend?: boolean })[]>([]);
  useEffect(() => {
    const load = () =>
      callGame<{ players: any[] }>('lobbyPlayers', { where })
        .then((r) => setList(r.players))
        .catch(() => {});
    load();
    const id = window.setInterval(load, 20_000);
    return () => window.clearInterval(id);
  }, [where]);
  const people = useMemo(() => {
    const out: { id: string; name: string; avatar?: any; photoUrl?: string | null; friend?: boolean; atTable: boolean }[] = list.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      photoUrl: p.photoUrl,
      friend: p.friend,
      atTable: false,
    }));
    const ids = new Set(out.map((p) => p.id));
    for (const r of rooms)
      for (const st of r.room_seats)
        if (st.user_id && st.user_id !== myId && !ids.has(st.user_id)) {
          ids.add(st.user_id);
          out.push({ id: st.user_id, name: st.name ?? '?', atTable: true });
        }
    return out;
  }, [list, rooms, myId]);
  // Salon bossa "kimse yok" yazisi gosterilmez (oyuncuyu kaciriyordu); bos koltuklara bot oturur.
  if (people.length === 0) return null;
  return (
    <section className="salononline" aria-label={t('online.onlineNow', { n: people.length })}>
      <div className="salononline__head">
        <span className="salononline__dot" aria-hidden="true" />
        <strong>{people.length ? t('online.onlineNow', { n: people.length }) : t('online.onlineNone')}</strong>
        {people.length > 0 && (
          <button className="linkbtn" onClick={onAll}>
            {t('online.allPlayers')}
          </button>
        )}
      </div>
      {people.length > 0 && (
        <ul className="salononline__row">
          {people.slice(0, 30).map((p) => (
            <li key={p.id}>
              <button onClick={() => social?.openCard(p.id)} title={p.name}>
                <span className={`salononline__av ${p.atTable ? 'is-playing' : ''}`}>
                  {p.atTable ? <span className="salononline__ini">{p.name.slice(0, 1).toLocaleUpperCase()}</span> : <UserAvatar avatar={p.avatar} photoUrl={p.photoUrl} size={40} />}
                  {p.atTable && (
                    <i aria-hidden="true">
                      <Emo e="🎲" />
                    </i>
                  )}
                </span>
                <small>
                  {p.friend ? (
                    <>
                      <Emo e="🤝" />{' '}
                    </>
                  ) : (
                    ''
                  )}
                  {p.name}
                </small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Masa sahibi: salonda bekleyen oyunculari masasina davet eder (tek tek, secerek ya da hepsini). */
function InviteSalon({ roomId, where, seated, friends = false }: { roomId: string; where: string; seated: Set<string>; friends?: boolean }) {
  const { t } = useTranslation();
  const [list, setList] = useState<(PublicCard & { friend?: boolean; inviteOk?: boolean })[] | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Seri: arkadas listesi (cevrimici olanlar ustte); digerleri: salondakiler
    const load = () =>
      (friends
        ? callGame<{ friends: PublicCard[] }>('friendsList', {}).then((r) => setList(r.friends.map((f) => ({ ...f, friend: true })).sort((a, b) => Number(!!b.online) - Number(!!a.online))))
        : callGame<{ players: any[] }>('lobbyPlayers', { where }).then((r) => setList(r.players))
      ).catch(() => setList([]));
    load();
    const id = window.setInterval(load, 15_000);
    return () => window.clearInterval(id);
  }, [where, friends]);
  // Ayni kisiye dakikada bir davet: gonderildi isareti 60 sn sonra kalkar
  const markSent = (ids: string[]) => {
    setSent((s) => new Set([...s, ...ids]));
    window.setTimeout(() => setSent((s) => new Set([...s].filter((x) => !ids.includes(x)))), 60_000);
  };
  const invite = (id: string) => {
    markSent([id]);
    callGame('inviteToRoom', { roomId, userId: id }).catch((e: any) => {
      setSent((s) => new Set([...s].filter((x) => x !== id)));
      const m = String(e?.message ?? '');
      setMsg(m.includes('slow') ? t('online.inviteSlow') : m.includes('blocked') ? t('online.inviteBlocked') : m.includes('invite:off') || m.includes('friendsOnly') ? t('online.inviteClosed') : t('online.failed'));
    });
  };
  const shown = (list ?? []).filter((p) => !seated.has(p.id));
  const open = shown.filter((p) => p.inviteOk !== false && !sent.has(p.id));
  const many = (ids: string[]) => {
    if (!ids.length) return;
    setBusy(true);
    markSent(ids);
    callGame<{ sent: number; skipped: number }>('inviteMany', { roomId, userIds: ids.slice(0, 20) })
      .then((r) => setMsg(t('online.invitedMany', { n: r.sent })))
      .catch(() => setMsg(t('online.failed')))
      .finally(() => (setBusy(false), setPick(new Set())));
  };
  const toggle = (id: string) => setPick((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  return (
    <section className="lobby__card invitesalon">
      <h2 className="home__title">
        <Emo e="👥" /> {t(friends ? 'series.inviteFriend' : 'online.inviteSalon')}
      </h2>
      <p className="field__hint">{t('online.inviteSalonHint')}</p>
      {msg && <p className="field__hint invitesalon__msg">{msg}</p>}
      {!list && <p className="field__hint">{t('online.loading')}</p>}
      {list && shown.length === 0 && <p className="lobby__empty">{t(friends ? 'series.noFriends' : 'online.noPlayersToInvite')}</p>}
      {open.length > 0 && !friends && (
        <div className="invitesalon__bulk">
          <button className="btn btn--sm btn--gold" disabled={busy || pick.size === 0} onClick={() => many([...pick])}>
            {t('online.inviteSelected', { n: pick.size })}
          </button>
          <button className="btn btn--sm" disabled={busy} onClick={() => many(open.map((p) => p.id))}>
            {t('online.inviteAll', { n: Math.min(20, open.length) })}
          </button>
        </div>
      )}
      <ul className="flist">
        {shown.slice(0, 40).map((p) => {
          const closed = p.inviteOk === false;
          const done = sent.has(p.id);
          return (
            <li key={p.id} className={`frow ${closed ? 'is-closed' : ''}`}>
              {!friends && !closed && !done && <input type="checkbox" className="invitesalon__check" checked={pick.has(p.id)} onChange={() => toggle(p.id)} aria-label={p.name} />}
              <span className="frow__who" onClick={() => !friends && !closed && !done && toggle(p.id)}>
                <UserAvatar avatar={p.avatar} photoUrl={p.photoUrl} size={36} />
                <span className="frow__meta">
                  <strong>
                    {p.friend && (
                      <>
                        <Emo e="🤝" />{' '}
                      </>
                    )}
                    {p.name} <Flag code={p.country} size={14} />
                  </strong>
                  <small>
                    {t('profile.level', { n: p.level })} · {closed ? t('online.invitesOff') : friends && !p.online ? t('card.offline') : p.where?.startsWith('room:') ? t('online.playing') : t('online.idle')}
                  </small>
                </span>
              </span>
              <button className="btn btn--sm" disabled={closed || done} onClick={() => invite(p.id)}>
                {done ? `✓ ${t('online.invited')}` : closed ? <Emo e="🔕" /> : t('online.invite')}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SalonTabs({ value, onChange }: { value: SalonId; onChange: (s: SalonId) => void }) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const p = prof?.profile;
  return (
    <div className="salons" role="tablist">
      {SALONS.map((s) => {
        const denied = p ? canEnterSalon(s, { chips: p.chips, xp: p.xp, vip: p.vip }) : null;
        return (
          <button key={s.id} role="tab" aria-selected={value === s.id} className={`salon salon--${s.id} ${value === s.id ? 'is-on' : ''} ${denied ? 'is-locked' : ''}`} onClick={() => onChange(s.id)}>
            <strong>
              {t(`salon.${s.id}`)}
              {denied === 'level' ? (
                <>
                  {' '}
                  <GIcon name="lock" />
                </>
              ) : (
                ''
              )}
            </strong>
            <span>
              <i className="chipicon" aria-hidden="true" /> {formatCompact(s.min, i18n.language)}
              {s.id === 'vip' ? '+' : `–${formatCompact(s.max, i18n.language)}`}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Gemini oyun simgesi (masa kartlari ve kahvehane masalari). */
const gameIcon = (g: GameId) => <GIcon name={`game-${g}`} />;
/** Koltuk yeri: 0 = alt (masa sahibi); 2 kisilikte karsisi ust; 3 ve 5 kisilikte ust bos; 4 kisilikte saat yonunun tersine sag, ust, sol. */
function seatPos(i: number, n: number) {
  if (n === 2) return i === 0 ? 'b' : 't';
  if (n === 3) return ['b', 'r', 'l'][i];
  if (n === 5) return ['b', 'rb', 'rt', 'lt', 'lb'][i];
  if (n === 6) return ['b', 'rb', 'rt', 't', 'lt', 'lb'][i];
  return ['b', 'r', 't', 'l'][i % 4];
}

/** Salonda yeni acilan masalari yakalar: liste ilk yuklendikten sonra gelen, baskasinin actigi masalar. */
function useNewRooms(rooms: RoomWithSeats[], loading: boolean, salon: SalonId, myId: string | null, active: boolean) {
  const seen = useRef<Set<string> | null>(null);
  const [ids, setIds] = useState<Set<string>>(new Set());
  const [banner, setBanner] = useState<string | null>(null);
  useEffect(() => {
    seen.current = null; // salon degisince bastan say
    setIds(new Set());
    setBanner(null);
  }, [salon]);
  useEffect(() => {
    if (loading) return;
    const mine = rooms.filter((r) => (r.salon ?? 'acemi') === salon);
    if (!seen.current) {
      seen.current = new Set(mine.map((r) => r.id)); // ilk gorulenler "yeni" sayilmaz
      return;
    }
    const added = mine.filter((r) => !seen.current!.has(r.id) && r.host !== myId);
    mine.forEach((r) => seen.current!.add(r.id));
    const open = new Set(mine.map((r) => r.id));
    setIds((prev) => {
      const next = new Set([...prev].filter((id) => open.has(id)));
      added.forEach((r) => next.add(r.id));
      return next.size === prev.size && [...next].every((x) => prev.has(x)) ? prev : next;
    });
    if (added.length && active) {
      const r = added[0];
      setBanner(r.room_seats.find((x) => x.seat === 0)?.name ?? '?');
      play('notify');
    }
  }, [rooms, loading, salon, myId, active]);
  useEffect(() => {
    if (!banner) return;
    const id = window.setTimeout(() => setBanner(null), 8000);
    return () => window.clearTimeout(id);
  }, [banner]);
  return { ids, banner, dismiss: () => setBanner(null) };
}

/** Oynanan masa hala canli mi? (10 dakikadir hamle yoksa terk edilmis sayilir, salonda gosterilmez) */
const isLive = (r: RoomWithSeats) => Date.now() - new Date(r.updated_at ?? r.created_at).getTime() < 10 * 60_000;

/** Masa bekleme geri sayimi (m:ss) */
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

function RoomList({
  game,
  salon,
  list,
  fresh,
  onJoin,
  onWatch,
  busy,
}: {
  game: GameId;
  salon: SalonId;
  list: { rooms: RoomWithSeats[]; loading: boolean };
  fresh: Set<string>;
  onJoin: (id: string, isPrivate: boolean, seat: number) => void;
  onWatch: (id: string) => void;
  busy: boolean;
}) {
  const { t, i18n } = useTranslation();
  const chips = useProfile()?.profile?.chips ?? 0;
  const { rooms: all, loading } = list;
  const [now, setNow] = useState(Date.now());
  const [show, setShow] = useState<'all' | 'free' | 'full'>('all');
  const [view, setView] = useState<'list' | 'hall'>(() => (localStorage.getItem('ludora.lobbyView') === 'hall' ? 'hall' : 'list'));
  const pickView = (v: 'list' | 'hall') => (setView(v), localStorage.setItem('ludora.lobbyView', v));
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  // Bekleyen masalar once (numara sirasiyla); oynanan masalardan sadece icinde gercek oyuncu olanlar
  const visible = all
    .filter((r) => (r.salon ?? 'acemi') === salon)
    .filter((r) => r.status === 'waiting' || (r.room_seats.some((s) => s.user_id || s.away_user) && isLive(r)))
    .sort((a, b) => Number(isFull(a)) - Number(isFull(b)) || (a.table_no ?? 999) - (b.table_no ?? 999));
  const nFull = visible.filter(isFull).length;
  const rooms = visible.filter((r) => show === 'all' || (show === 'full') === isFull(r));
  if (loading) return <p className="field__hint">{t('online.loading')}</p>;
  if (!visible.length) return <p className="lobby__empty">{t('online.noTables')}</p>;
  return (
    <>
      <div className="tablebar">
        <div className="seg tablefilter" role="tablist">
          <button className={show === 'all' ? 'is-on' : ''} onClick={() => setShow('all')}>
            {t('online.filterAll')} ({visible.length})
          </button>
          <button className={show === 'free' ? 'is-on' : ''} onClick={() => setShow('free')}>
            <Emo e="🟢" /> {t('online.filterFree')} ({visible.length - nFull})
          </button>
          <button className={show === 'full' ? 'is-on' : ''} onClick={() => setShow('full')}>
            <Emo e="🔴" /> {t('online.filterFull')} ({nFull})
          </button>
        </div>
        <div className="seg viewtoggle" role="tablist">
          <button className={view === 'list' ? 'is-on' : ''} onClick={() => pickView('list')}>
            ▦ {t('hall.list')}
          </button>
          <button className={view === 'hall' ? 'is-on' : ''} onClick={() => pickView('hall')}>
            <GIcon name="coffee" /> {t('hall.view')}
          </button>
        </div>
      </div>
      {!rooms.length && <p className="lobby__empty">{t('online.noTablesFilter')}</p>}
      {view === 'hall' ? (
        <KahveHall game={game} rooms={rooms} icon={gameIcon(game)} isFull={isFull} canSit={(r) => !busy && chips >= (r.stake ?? 0)} onJoin={onJoin} onWatch={onWatch} />
      ) : (
        <ul className="tablegrid">
          {rooms.map((r: RoomWithSeats) => {
            const filled = r.room_seats.filter((s) => s.user_id || s.is_bot).length;
            const full = isFull(r);
            const host = r.room_seats.find((s) => s.seat === 0)?.name ?? '?';
            const playing = r.status === 'playing';
            const canWatch = playing && r.spectators !== false && !r.is_private;
            const cantSit = busy || chips < (r.stake ?? 0);
            const left = Math.max(0, Math.ceil((new Date(r.bots_at).getTime() - now) / 1000));
            return (
              <li key={r.id} className={`tcard tcard--${game} tcard--s${r.seats} ${fresh.has(r.id) ? 'is-new' : ''} ${playing ? 'is-playing' : ''} ${full ? 'is-full' : 'is-open'}`}>
                <div className="tcard__head">
                  <span className="tcard__no">{r.table_no ? t('online.tableNo', { n: r.table_no }) : t('online.table')}</span>
                  <span className={`tcard__state ${full ? 'is-full' : 'is-free'}`}>{full ? t('online.stateFull') : t('online.stateFree', { n: r.seats - filled })}</span>
                </div>
                <div className="tcard__table">
                  <button className="tcard__felt" disabled={!canWatch} onClick={() => canWatch && onWatch(r.id)} aria-label={canWatch ? t('online.watch') : t('online.tableOf', { name: host })}>
                    <span className="tcard__logo">{gameIcon(game)}</span>
                    <span className="tcard__count">
                      {playing ? (
                        `▶ ${t('online.playingNow')}`
                      ) : r.ready_at ? (
                        <>
                          <Emo e="🚦" /> {t('online.starting')}
                        </>
                      ) : (
                        <>
                          <Emo e="⏳" /> {mmss(left)}
                        </>
                      )}
                    </span>
                    {canWatch && (
                      <span className="tcard__watch">
                        <Emo e="👀" /> {t('online.watch')}
                      </span>
                    )}
                  </button>
                  {Array.from({ length: r.seats }, (_, i) => {
                    const s = r.room_seats.find((x) => x.seat === i);
                    const who = s?.user_id ? s.name : s?.is_bot ? s.name : null;
                    const sit = !who && !playing;
                    return (
                      <button
                        key={i}
                        className={`tseat tseat--${seatPos(i, r.seats)} ${who ? 'is-taken' : 'is-free'} ${i === 0 ? 'is-host' : ''}`}
                        disabled={!sit || cantSit}
                        onClick={() => sit && onJoin(r.id, r.is_private, i)}
                        aria-label={who ?? t('online.sitHere')}
                      >
                        <i aria-hidden="true">{who ? i === 0 ? <Emo e="👑" /> : s?.is_bot ? <GIcon name="robot2" /> : <Emo e="👤" /> : <GIcon name="chair" />}</i>
                        <small>{who ?? (playing ? t('online.freeSeat') : t('online.sitHere'))}</small>
                      </button>
                    );
                  })}
                </div>
                <div className="tcard__info">
                  <strong>
                    {r.is_private && (
                      <>
                        <GIcon name="lock" />{' '}
                      </>
                    )}
                    {(r as any).sponsor?.name ? `★ ${(r as any).sponsor.name}` : t('online.tableOf', { name: host })}
                    {fresh.has(r.id) && <em className="newpill">{t('online.new')}</em>}
                  </strong>
                  <span className="tcard__desc">
                    {describe(t, game, r.config)}
                    {r.series && ` · ${t('series.label')}: ${t('series.of', { n: r.series.of })}`}
                  </span>
                  <span className="tcard__seats">
                    <i className="chipicon" aria-hidden="true" /> {formatNumber(r.stake ?? 0, i18n.language)}
                    {!playing && ` · ${filled}/${r.seats}`}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

// Masa dolu: oyun basladi ya da tum sandalyeler (oyuncu/bot) dolu
function isFull(r: RoomWithSeats) {
  return r.status !== 'waiting' || r.room_seats.filter((s) => s.user_id || s.is_bot).length >= r.seats;
}

/** "Baska bir masada oyunun suruyor" + o masaya donus dugmesi. */
function SeatedNote({ nav }: { nav?: Nav }) {
  const { t } = useTranslation();
  return (
    <p className="net-error-inline seatednote">
      <span>{t('online.seated')}</span>
      {nav && (
        <button className="btn btn--sm" onClick={() => findMyTable().then((m) => m && nav({ name: 'online', game: m.game, roomId: m.roomId }))}>
          {t('online.resumeBtn')}
        </button>
      )}
    </p>
  );
}

function RoomScreen({
  game: lobbyGame,
  nav,
  roomId,
  onLeave: leaveTo,
  onRematch,
  spectator = false,
  handOf,
  joinName,
}: {
  game: GameId;
  nav?: Nav;
  roomId: string;
  onLeave: (salon?: string | null, mode?: string | null) => void;
  onRematch?: (id: string) => void;
  spectator?: boolean;
  handOf?: string;
  joinName?: string;
}) {
  const { t, i18n } = useTranslation();
  const live0 = useRoom(roomId);
  // Davetle acilan masa baska bir oyunun olabilir: oyunu masanin kendisi soyler
  const game = (live0.room?.game as GameId | undefined) ?? lobbyGame;
  const salonRef = useRef<string | null>(null);
  const modeRef = useRef<string | null>(null);
  if (live0.room?.salon) salonRef.current = live0.room.salon;
  const seriesRef = useRef(false);
  if (live0.room) seriesRef.current = !!live0.room.series?.played;
  if (live0.room?.config) modeRef.current = (live0.room.config as any).mode ?? null;
  const onLeave = () => leaveTo(salonRef.current, modeRef.current);
  // Davetle (ya da baglantiyla) gelen oyuncu masada degilse otomatik oturur
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [seated, setSeated] = useState(false);
  const tried = useRef(false);
  useEffect(() => {
    if (spectator || tried.current || !live0.room || !live0.userId) return;
    if (live0.room.status !== 'waiting' || live0.seats.some((x) => x.user_id === live0.userId)) return;
    tried.current = true;
    callGame('join', { roomId, name: joinName ?? savedName() }).catch((e: any) => {
      const m = String(e?.message ?? '');
      if (m === 'table:playing') setSeated(true);
      else setJoinErr(m.startsWith('salon:') ? t(`salon.denied.${m.slice(6)}`) : m.includes('password') ? t('online.inviteExpired') : e?.status === 409 ? t('online.roomGone') : t('online.failed'));
    });
  }, [live0.room, live0.seats, live0.userId]); // eslint-disable-line react-hooks/exhaustive-deps
  const social = useSocial();
  useEffect(() => {
    social?.setWhere(`room:${roomId}:${game}`);
  }, [roomId, game]); // eslint-disable-line react-hooks/exhaustive-deps
  // Izleyicide hamle dugmeleri gizlenir (platform.css: html[data-watching])
  useEffect(() => {
    if (!spectator) return;
    document.documentElement.dataset.watching = '1';
    return () => {
      delete document.documentElement.dataset.watching;
    };
  }, [spectator]);
  // Izleyici: eli izlenen oyuncunun koltugundan (yoksa 0) bakar; hamle yapamaz
  const live = useMemo(() => {
    if (!spectator) return live0;
    const handSeat = handOf ? (live0.seats.find((s) => s.user_id === handOf)?.seat ?? 0) : 0;
    return { ...live0, mySeat: handSeat, hand: live0.watchHand ?? [] };
  }, [live0, spectator, handOf]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  if (seated)
    return (
      <>
        <GameOrientation active />
        <main className="home">
          <SeatedNote nav={nav} />
          <button className="btn btn--ghost" onClick={onLeave}>
            {t('online.backToLobby')}
          </button>
        </main>
      </>
    );
  if (live.gone || joinErr) {
    return (
      <>
        <GameOrientation active />
        <AutoBack onBack={onLeave}>
          <main className="home">
            <p className="home__note">{joinErr ?? t(seriesRef.current ? 'series.ended' : 'online.roomGone')}</p>
            <button className="btn" onClick={onLeave}>
              {t('online.backToLobby')}
            </button>
          </main>
        </AutoBack>
      </>
    );
  }
  if (!live.room)
    return (
      <>
        <GameOrientation active />
        <main className="home">
          <p className="field__hint">{t('online.loading')}</p>
        </main>
      </>
    );

  if ((live.room.status === 'playing' || live.room.status === 'finished') && live.pub) {
    return (
      <SpectatingContext.Provider value={spectator}>
      <Suspense fallback={null}>
        <GameOrientation active />
        <RoomOverlay live={live} roomId={roomId} spectator={spectator} />
        {live.room.status === 'finished' && live.room.result && !spectator && <EndCard why={game === 'satranc' && (live.pub as any).result ? t(`satranc.reason.${(live.pub as any).result.reason}`) : null} room={live.room} seats={live.seats} userId={live.userId} onLeave={onLeave} onRematch={(id) => (onRematch ? onRematch(id) : onLeave())} nav={nav} />}
        <OnlineBoard game={game} live={live} roomId={roomId} onExit={onLeave} />
      </Suspense>
      </SpectatingContext.Provider>
    );
  }

  const left = Math.max(0, Math.ceil((new Date(live.room.bots_at).getTime() - now) / 1000));
  const leave = async () => {
    await callGame('leave', { roomId }).catch(() => {});
    onLeave();
  };

  // Masada bekleme: oyuncu masanin basinda oturur, diger koltuklar masanin etrafinda; ortada geri sayim
  const n = live.room.seats;
  const meSeat = live.mySeat ?? 0;
  const isHost = live.room.host === live.userId;
  const series = live.room.series ?? null;
  const hasEmpty = live.seats.length < n || live.seats.some((x) => !x.user_id && !x.is_bot);
  const SIDES: Record<number, string[]> = { 2: ['bottom', 'top'], 3: ['bottom', 'right', 'left'], 4: ['bottom', 'right', 'top', 'left'] };
  const posOf = (i: number) => (SIDES[n] ? SIDES[n][(i - meSeat + n) % n] : `ring r${(i - meSeat + n) % n}`);
  return (
    <>
      <GameOrientation active />
      <main className={`waittable waittable--${game} waittable--n${n} ${isHost ? 'has-side' : ''}`}>
        <header className="waittable__head">
          <strong>{t(`games.${game === 'okey' && (live.room.config as any)?.mode === 'canak' ? 'canak' : game}.name`)}</strong>
          <span>{describe(t, game, live.room.config)}</span>
          {series && <SeriesScore series={series} seats={live.seats} me={meSeat} />}
          <div className="waittable__acts">
            {isHost && hasEmpty && !series && !live.room.ready_at && (
              <button className="btn btn--sm btn--gold" onClick={() => callGame('fillBots', { roomId }).catch(() => {})}>
                <GIcon name="robot2" /> {t('online.startWithBots')}
              </button>
            )}
            <button className="btn btn--sm btn--ghost" onClick={leave}>
              {t('online.leaveTable')}
            </button>
          </div>
        </header>
        <div className="waittable__felt">
          {Array.from({ length: n }, (_, i) => {
            const s = live.seats.find((x) => x.seat === i);
            const filled = !!(s?.user_id || s?.is_bot);
            const label = s?.user_id ? (s.user_id === live.userId ? `${s.name} (${t('pisti.you')})` : s.name) : s?.is_bot ? s.name : t('online.emptySeat');
            return (
              <div key={i} className={`wt-seat wt-seat--${posOf(i)} ${filled ? 'is-filled' : 'is-empty'} ${s?.user_id === live.userId ? 'is-me' : ''}`}>
                <span className="wt-seat__ico" aria-hidden="true">
                  {filled ? s?.is_bot ? <GIcon name="robot2" /> : <Emo e="👤" /> : <GIcon name="chair" />}
                </span>
                <span className="wt-seat__name">{label}</span>
                {s?.is_bot && <em className="botbadge">{t('common.bot')}</em>}
              </div>
            );
          })}
          <section className="waittable__center">
            <h2>
              {live.room.table_no ? `${t('online.tableNo', { n: live.room.table_no })} · ` : ''}
              {t(series ? 'series.waiting' : 'online.waitingPlayers')}
            </h2>
            <p className="lobby__countdown">{live.room.ready_at ? t('online.startingNow') : series && left > 0 ? mmss(left) : left > 0 ? t('online.botsInMin', { t: mmss(left) }) : t('online.startingNow')}</p>
            {!!live.room.stake && <p className="field__hint">{t('salon.potInfo', { stake: formatNumber(live.room.stake, i18n.language), pot: formatNumber(payouts(live.room.stake, live.room.seats, [0]).prize, i18n.language) })}</p>}
            {isHost && <DeclineNotes declines={live.room.declines ?? []} />}
          </section>
        </div>
        {isHost && (
          <aside className="waittable__side">
            <SpectatorToggle roomId={roomId} on={live.room.spectators !== false} />
            {hasEmpty && <InviteSalon friends={!!series} roomId={roomId} where={`lobby:${game}:${live.room.salon ?? 'acemi'}`} seated={new Set(live.seats.map((x) => x.user_id).filter(Boolean) as string[])} />}
          </aside>
        )}
        {live.room.ready_at && <StartCountdown room={live.room} seats={live.seats} me={live.mySeat} now={now} />}
      </main>
    </>
  );
}

/** Masa doldu: 10 sn geri sayim, bitince oyun baslar (biri kalkarsa sayim durur). */
function StartCountdown({ room, seats, me, now }: { room: RoomWithSeats | any; seats: SeatRow[]; me: number | null; now: number }) {
  const { t } = useTranslation();
  const left = Math.max(0, Math.ceil((new Date(room.ready_at).getTime() - now) / 1000));
  const total = 10;
  useEffect(() => {
    if (left > 0 && left <= 3) play('notify');
  }, [left]);
  return (
    <div className="readycheck" role="dialog" aria-modal="true" aria-label={t('online.countdownTitle')}>
      <div className="readycheck__box">
        <h2>{t('online.countdownTitle')}</h2>
        <div className="readycheck__ring" style={{ ['--p' as string]: `${(Math.min(left, total) / total) * 100}%` }}>
          <b key={left} className="cd-pop">
            {left}
          </b>
          <small>{t('online.sec')}</small>
        </div>
        <ul className="readycheck__list">
          {seats.map((s) => (
            <li key={s.seat} className="is-ready">
              <span>{s.is_bot ? <GIcon name="robot2" /> : <Emo e="✅" />}</span>
              <strong>
                {s.name ?? '?'}
                {s.seat === me && ` (${t('pisti.you')})`}
              </strong>
            </li>
          ))}
        </ul>
        <p className="field__hint">{t('online.countdownHint')}</p>
      </div>
    </div>
  );
}

/** Masa sahibine: daveti reddeden oyuncular (kisa bildirim). */
function DeclineNotes({ declines }: { declines: { name: string; at: number }[] }) {
  const { t } = useTranslation();
  const seen = useRef<number>(Date.now() - 5000);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    const fresh = declines.filter((d) => d.at > seen.current);
    if (!fresh.length) return;
    seen.current = Math.max(...fresh.map((d) => d.at));
    setNote(fresh.map((d) => d.name).join(', '));
    const id = window.setTimeout(() => setNote(null), 4000);
    return () => window.clearTimeout(id);
  }, [declines]);
  if (!note) return null;
  return (
    <div className="lobby__decline" role="status">
      <Emo e="🙅" /> {t('online.inviteDeclined', { name: note })}
    </div>
  );
}

/** Masa kapandiginda kisa bir bildirimden sonra kendiliginden lobiye doner. */
function AutoBack({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const id = window.setTimeout(onBack, 3000);
    return () => window.clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{children}</>;
}
