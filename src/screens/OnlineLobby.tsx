// Cevrimici oyun salonu: misafir adi, acik masalar, masa acma, hizli oyun, bekleme ekrani.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Modal';
import { callGame, ensureSession, onlineAvailable, saveName, savedName } from '../net/supabase';
import { useRoom, useRoomList, type RoomWithSeats } from '../net/rooms';
import { useProfile } from '../net/profile';
import { useSocial, type PublicCard } from '../net/social';
import { ChatPanel } from '../social/ChatPanel';
import { RoomOverlay } from '../online/RoomOverlay';
import { UserAvatar } from '../ui/UserAvatar';
import { Flag } from '../ui/Flag';
import type { Nav } from '../App';
import { canEnterSalon, payouts, SALONS, salonOf, XP_PLAY, XP_WIN, type SalonId } from '../server/economy';
import { formatCompact, formatNumber } from '../ui/format';

const PistiOnline = lazy(() => import('../games/pisti/PistiOnline'));
const TavlaOnline = lazy(() => import('../games/tavla/TavlaOnline'));
const OkeyOnline = lazy(() => import('../games/okey/OkeyOnline'));
const Okey101Online = lazy(() => import('../games/okey101/Okey101Online'));

export type OnlineGameId = 'pisti' | 'tavla' | 'okey' | 'okey101';
type GameId = OnlineGameId;

interface Props {
  game: GameId;
  onExit: () => void;
  initialRoom?: string;
  spectate?: { roomId: string; handOf?: string };
  nav?: Nav;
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

export function OnlineLobby({ game, onExit, initialRoom, spectate }: Props) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const [name, setName] = useState(prof?.profile?.nickname ?? savedName());
  const [nameDraft, setNameDraft] = useState(savedName());
  const [roomId, setRoomId] = useState<string | null>(initialRoom ?? null);
  const [watch, setWatch] = useState<{ roomId: string; handOf?: string } | null>(spectate ?? null);
  const [lobbyTab, setLobbyTab] = useState<'tables' | 'players' | 'chat'>('tables');
  const [priv, setPriv] = useState(false);
  const [password, setPassword] = useState('');
  const [allowSpec, setAllowSpec] = useState(true);
  const [askPass, setAskPass] = useState<string | null>(null);
  const [passTry, setPassTry] = useState('');
  const social = useSocial();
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
  const [salon, setSalon] = useState<SalonId>('acemi');
  const [stake, setStake] = useState(100);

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

  const p = prof?.profile;
  const salonBlock = p ? canEnterSalon(salonOf(salon), { chips: p.chips, xp: p.xp, vip: p.vip }) : null;

  if (watch)
    return (
      <RoomScreen
        game={game}
        roomId={watch.roomId}
        spectator
        handOf={watch.handOf}
        onLeave={() => {
          callGame('unwatch', { roomId: watch.roomId }).catch(() => {});
          setWatch(null);
          if (spectate) onExit();
        }}
      />
    );
  if (roomId)
    return (
      <RoomScreen
        game={game}
        roomId={roomId}
        onLeave={() => {
          setRoomId(null);
          if (initialRoom) onExit();
        }}
      />
    );

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e: any) {
      const m = String(e?.message ?? '');
      setError(m.startsWith('salon:') ? t(`salon.denied.${m.slice(6)}`) : e?.status === 409 ? t('online.roomGone') : t('online.failed'));
      if (m.startsWith('salon:')) prof?.refresh();
    } finally {
      setBusy(false);
    }
  };

  const doCreate = () =>
    run(async () => {
      const r = await callGame<{ roomId: string }>('create', { game, name, salon, stake, isPrivate: priv, password: priv && password ? password : undefined, spectators: allowSpec, config: game === 'tavla' ? { matchLength } : game === 'okey' ? { mode: okeyMode } : game === 'okey101' ? { hands: hands101, teams: teams101 } : { players, teams: players === 4 && teams, target } });
      setCreate(false);
      setRoomId(r.roomId);
    });
  const doJoin = (id: string, pass?: string) =>
    run(async () => {
      const r = await callGame<{ roomId: string }>('join', { roomId: id, name, password: pass });
      setRoomId(r.roomId);
    });
  const quick = () =>
    run(async () => {
      const r = await callGame<{ roomId?: string; join?: string; create?: any }>('quickMatch', { game, salon });
      if (r.roomId) return setRoomId(r.roomId);
      if (r.join) {
        const j = await callGame<{ roomId: string }>('join', { roomId: r.join, name });
        return setRoomId(j.roomId);
      }
      const c = await callGame<{ roomId: string }>('create', { game, name, ...r.create });
      setRoomId(c.roomId);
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
          <SalonTabs
            value={salon}
            onChange={(s) => {
              setSalon(s);
              setStake(salonOf(s).min);
            }}
          />
          <div className="lobby__actions">
            <button className="btn btn--gold" disabled={!ready || busy || !!salonBlock} onClick={quick}>
              ⚡ {t('online.quick')}
            </button>
            <button className="btn" disabled={!ready || busy || !!salonBlock} onClick={() => setCreate(true)}>
              {t('online.createTable')}
            </button>
          </div>
          <div className="seg">
            {(['tables', 'players', 'chat'] as const).map((k) => (
              <button key={k} className={lobbyTab === k ? 'is-on' : ''} onClick={() => setLobbyTab(k)}>
                {t(`online.tab.${k}`)}
              </button>
            ))}
          </div>
          {error && <p className="net-error-inline">{error}</p>}
          {salonBlock && <p className="net-error-inline">{t(`salon.denied.${salonBlock}`)}</p>}
          {lobbyTab === 'tables' && (
            <>
              <h2 className="home__title">{t('online.openTables')}</h2>
              <RoomList game={game} salon={salon} onJoin={(id, isPriv) => (isPriv ? (setAskPass(id), setPassTry('')) : doJoin(id))} busy={busy || !ready || !!salonBlock} />
              <p className="field__hint">{t('online.testTip')}</p>
            </>
          )}
          {lobbyTab === 'players' && <SalonPlayers where={`lobby:${game}:${salon}`} />}
          {lobbyTab === 'chat' && <ChatPanel channel={`lobby:${game}:${salon}`} inline title={t('chat.salon', { salon: t(`salon.${salon}`) })} />}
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
            <input type="checkbox" role="switch" checked={priv} onChange={(e) => setPriv(e.target.checked)} />
          </label>
          {priv && <input className="textin" required inputMode="numeric" maxLength={8} value={password} onChange={(e) => setPassword(e.target.value.replace(/\D/g, ''))} placeholder={t('online.passwordPh')} />}
          <label className="switchrow">
            <span>
              <strong>{t('online.allowSpec')}</strong>
            </span>
            <input type="checkbox" role="switch" checked={allowSpec} onChange={(e) => setAllowSpec(e.target.checked)} />
          </label>
          <p className="field__hint">{t('online.botsAfter')}</p>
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
                const id = askPass;
                setAskPass(null);
                doJoin(id, passTry);
              }}
            >
              {t('online.join')}
            </button>
          </div>
        </Modal>
      )}
    </main>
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
    const load = () => callGame<{ players: any[] }>('lobbyPlayers', { where }).then((r) => setList(r.players)).catch(() => setList([]));
    load();
    const id = window.setInterval(load, 30_000);
    return () => window.clearInterval(id);
  }, [where]);
  if (!list) return <p className="field__hint">{t('online.loading')}</p>;
  const shown = list
    .filter((p) => !q || p.name.toLocaleLowerCase().includes(q.toLocaleLowerCase()))
    .sort((a, b) => (sort === 'friends' ? Number(!!b.friend) - Number(!!a.friend) || b.level - a.level : b.level - a.level));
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
                  {p.friend && '🤝 '}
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
              {denied === 'level' ? ' 🔒' : ''}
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

function RoomList({ game, salon, onJoin, busy }: { game: GameId; salon: SalonId; onJoin: (id: string, isPrivate: boolean) => void; busy: boolean }) {
  const { t, i18n } = useTranslation();
  const chips = useProfile()?.profile?.chips ?? 0;
  const { rooms: all, loading } = useRoomList(game);
  const rooms = all.filter((r) => (r.salon ?? 'acemi') === salon);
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
              <strong>
                {r.is_private && '🔒 '}
                {(r as any).sponsor?.name ? `★ ${(r as any).sponsor.name}` : t('online.tableOf', { name: host })}
              </strong>
              <span>{describe(t, game, r.config)}</span>
              <span className="roomlist__stake">
                <i className="chipicon" aria-hidden="true" /> {formatNumber(r.stake ?? 0, i18n.language)}
              </span>
            </div>
            <span className="roomlist__seats">
              {filled}/{r.seats}
            </span>
            <button className="btn" disabled={busy || full || chips < (r.stake ?? 0)} onClick={() => onJoin(r.id, r.is_private)}>
              {t('online.join')}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function RoomScreen({ game, roomId, onLeave, spectator = false, handOf }: { game: GameId; roomId: string; onLeave: () => void; spectator?: boolean; handOf?: string }) {
  const { t, i18n } = useTranslation();
  const live0 = useRoom(roomId);
  const social = useSocial();
  useEffect(() => {
    social?.setWhere(`room:${roomId}:${game}`);
  }, [roomId]); // eslint-disable-line react-hooks/exhaustive-deps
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
        <RoomOverlay live={live} roomId={roomId} spectator={spectator} />
        {live.room.status === 'finished' && live.room.result && <SettleBanner result={live.room.result} seat={live.seats.find((s) => s.user_id === live.userId)?.seat ?? -1} />}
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
        {!!live.room.stake && (
          <p className="field__hint">{t('salon.potInfo', { stake: formatNumber(live.room.stake, i18n.language), pot: formatNumber(payouts(live.room.stake, live.room.seats, [0]).prize, i18n.language) })}</p>
        )}
        <p className="lobby__countdown">{left > 0 ? t('online.botsIn', { n: left }) : t('online.startingNow')}</p>
        <button className="btn btn--ghost" onClick={leave}>
          {t('online.leaveTable')}
        </button>
      </section>
    </main>
  );
}

function SettleBanner({ result, seat }: { result: NonNullable<RoomWithSeats['result']>; seat: number }) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const [hide, setHide] = useState(false);
  useEffect(() => {
    prof?.refresh();
    const id = window.setTimeout(() => setHide(true), 7000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (hide || seat < 0 || !result.stake) return null;
  const won = result.winners.includes(seat);
  return (
    <div className={`settle ${won ? 'is-won' : 'is-lost'}`} role="status" onClick={() => setHide(true)}>
      <i className="chipicon" aria-hidden="true" />
      {won ? t('salon.won', { n: formatNumber(result.prize, i18n.language) }) : t('salon.lost', { n: formatNumber(result.stake, i18n.language) })}
      <small>{t('salon.xp', { n: won ? XP_PLAY + XP_WIN : XP_PLAY })}</small>
    </div>
  );
}
