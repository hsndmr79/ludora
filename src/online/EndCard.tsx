// Cevrimici oyun sonu karti: kazanan icin konfeti, sayarak artan cip, dolan XP cubugu,
// "Devam Et" (ayni masada, ayni koltukta yeni oyun; basmayan lobiye doner) ve "Arkadas ekle" onerisi.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../net/supabase';
import { useProfile } from '../net/profile';
import { useSocial } from '../net/social';
import type { RoomRow, SeatRow } from '../net/rooms';
import { XP_PLAY, XP_WIN } from '../server/economy';
import { formatNumber } from '../ui/format';
import { CountUp } from '../ui/Celebrate';
import { skillTier } from '../server/elo';
import { EndSummary, useSummary } from './EndSummary';
import { SeriesScore } from './SeriesScore';
import { ShareMoment } from '../ui/ShareMoment';
import { GIcon } from '../ui/GIcon';

import { Emo } from '../ui/Emoji';
import type { Nav } from '../App';
const AUTO_LOBBY_S = 15;

interface Props {
  room: RoomRow;
  seats: SeatRow[];
  userId: string | null;
  onLeave: () => void;
  onRematch: (roomId: string) => void;
  /** Oyunun neden bittigi (ornegin sah mat) */
  why?: string | null;
  nav?: Nav;
}

export function EndCard({ room, seats, userId, onLeave, onRematch, why, nav }: Props) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const social = useSocial();
  const result = room.result!;
  const seat = seats.find((s) => s.user_id === userId || s.away_user === userId)?.seat ?? -1;
  const [hide, setHide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const won = seat >= 0 && result.winners.includes(seat);
  // Kazanan yoksa berabere (satranc, esit puanla biten rulet)
  const draw = !!result.draw || !result.winners.length;
  const title = won ? t('fx.youWon') : draw ? t('satranc.draw') : t('fx.nextTime');
  const forfeit = result.forfeit != null;
  const summary = useSummary(room, seat);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    prof?.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Devam: ayni masa numarasi, ayni ayarlar, ayni koltuk. Giris cipi yetmiyorsa dugme kapali.
  const chips = prof?.profile?.chips;
  const noChips = !!room.stake && chips != null && chips < room.stake;
  const canContinue = !room.tournament_id;
  const series = room.series ?? null;
  const nextInSeries = !!series && !series.over && canContinue && !noChips;
  const cont = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await callGame<{ roomId: string }>('continue', { roomId: room.id });
      onRematch(r.roomId);
    } catch (e: any) {
      const m = String(e?.message ?? '');
      setErr(m.startsWith('salon:') ? t(`salon.denied.${m.slice(6)}`) : m.includes('continue:') ? t('fx.continueGone') : t('online.failed'));
      setBusy(false);
      window.setTimeout(onLeave, 2500);
    }
  };

  // Oyun bitti: 30 sn icinde secim yapilmazsa lobiye donulur (Rovans ya da skorlara bakmak iptal eder)
  const [left, setLeft] = useState(AUTO_LOBBY_S);
  useEffect(() => {
    if (hide || busy || sharing) return;
    if (left <= 0) {
      // Suren seri: sonraki mac kendiliginden baslar
      if (nextInSeries) void cont();
      else onLeave();
      return;
    }
    const id = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left, hide, busy, sharing]); // eslint-disable-line react-hooks/exhaustive-deps

  if (hide || seat < 0) return null;

  const xp = won ? XP_PLAY + XP_WIN : XP_PLAY;
  const lvl = prof?.profile?.level;
  const pct = lvl ? Math.min(100, Math.round((lvl.into / Math.max(1, lvl.need)) * 100)) : 0;
  const opponents = seats.filter((s) => s.user_id && s.user_id !== userId && !s.is_bot);
  const strangers = opponents.filter((s) => !social?.friends.has(s.user_id!));

  const addFriend = (id: string) => {
    setAdded((a) => new Set(a).add(id));
    callGame('friendRequest', { userId: id }).catch(() => {});
  };

  return (
    <>
      <div className="endcard__veil" onClick={() => setHide(true)} />
      <section className={`endcard ${won ? 'is-won' : 'is-lost'}`} role="dialog" aria-label={title}>
        <button className="endcard__x" onClick={() => setHide(true)} aria-label={t('common.close')}>
          ✕
        </button>
        <div className="endcard__main">
        <div className="endcard__trophy" aria-hidden="true">
          {won ? <GIcon name="trophy" className="gicon--lg" /> : <Emo e="🎲" className="gicon--lg" />}
        </div>
        <h2>{title}</h2>
        {series && (
          <>
            {series.over && <p className="endcard__why endcard__series">{series.winner === userId ? t('series.won') : series.winner ? t('series.lost', { name: opponents[0]?.name ?? '?' }) : t('series.draw')}</p>}
            <SeriesScore series={series} seats={seats} me={seat} />
          </>
        )}
        {why && !forfeit && <p className="endcard__why">{why}</p>}
        {result.draw && !!result.stake && <p className="endcard__why">{t('fx.stakeBack')}</p>}
        {forfeit && won && <p className="endcard__why"><Emo e="🏳️" /> {t('online.oppLeft')}</p>}
        {!!result.stake && !result.draw && (
          <p className={`endcard__chips ${won ? 'is-plus' : 'is-minus'}`}>
            <i className="chipicon" aria-hidden="true" />
            {won ? '+' : '−'}
            <CountUp to={won ? result.prize : result.stake} format={(v) => formatNumber(v, i18n.language)} />
          </p>
        )}
        {result.elo?.[String(seat)] && (
          <p className={`endcard__elo ${result.elo[String(seat)].d >= 0 ? 'is-plus' : 'is-minus'}`}>
            <Emo e="🎯" /> {t(`skill.${skillTier(result.elo[String(seat)].r)}`)} · {result.elo[String(seat)].r}{' '}
            <b>
              ({result.elo[String(seat)].d >= 0 ? '+' : ''}
              {result.elo[String(seat)].d})
            </b>
          </p>
        )}
        <div className="endcard__xp">
          <span>
            +<CountUp to={xp} ms={900} /> XP
          </span>
          {lvl && (
            <>
              <div className="xpbar">
                <i style={{ width: `${pct}%` }} />
              </div>
              <small>{t('profile.level', { n: lvl.level })}</small>
            </>
          )}
        </div>

        <EndSummary s={summary} />
        </div>
        <div className="endcard__side">
        {strangers.length > 0 && (
          <div className="endcard__friends">
            <small>{t('fx.addFriendHint')}</small>
            {strangers.map((s) => (
              <button key={s.user_id} className="btn btn--sm btn--ghost" disabled={added.has(s.user_id!)} onClick={() => addFriend(s.user_id!)}>
                {added.has(s.user_id!) ? `✓ ${s.name}` : `➕ ${s.name}`}
              </button>
            ))}
          </div>
        )}

        {err && <p className="okmsg okmsg--err">{err}</p>}
        <div className="endcard__actions">
          {canContinue && (
            <button className="btn endcard__rematch" disabled={busy || noChips} onClick={cont}>
              ▶ {t(!series ? 'fx.continue' : series.over ? 'series.again' : 'series.next')}
            </button>
          )}
          {canContinue && noChips && <small className="endcard__auto">{t('fx.noChipsToContinue', { n: formatNumber(room.stake ?? 0, i18n.language) })}</small>}
          <ShareMoment
            info={{
              game: room.game === 'okey' && room.config?.mode === 'canak' ? 'canak' : room.game,
              won,
              headline: won ? t('share.iWon') : t('share.goodGame'),
              detail: won && result.stake && !result.draw ? `+${formatNumber(result.prize, i18n.language)} 🪙` : undefined,
              best: summary.best,
              stats: [...summary.stats, { label: 'XP', value: `+${xp}` }],
            }}
            onOpen={() => setSharing(true)}
          />
          <button className="btn btn--ghost" onClick={onLeave}>
            {t('fx.toLobby')}
          </button>
          <small className="endcard__auto">{t(nextInSeries ? 'series.auto' : 'fx.autoLobby', { n: left })}</small>
          <div className="endcard__row">
            <button className="btn btn--ghost btn--sm" onClick={() => setHide(true)}>
              <Emo e="📊" /> {t('fx.seeScores')}
            </button>
            {/* Suren seride rakip sonraki maci bekler: tekrar Maclarim'dan izlenir */}
            {nav && prof?.matchExtras && !nextInSeries && (
              <button className="btn btn--ghost btn--sm" onClick={() => nav({ name: 'replay', id: room.id })}>
                <Emo e="🎬" /> {t('replay.watch')}
              </button>
            )}
          </div>
        </div>
        </div>
      </section>
    </>
  );
}
