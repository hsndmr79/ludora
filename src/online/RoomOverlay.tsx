// Oyun masasinin ustundeki katman: sohbet dugmesi, oyuncular paneli (profil karti, davet, hediye),
// hediye/tepki animasyonlari, izleyici seridi, sponsor ve dogum gunu bildirimi, unvan duyurulari.
// Oyunu kapatmayacak sekilde kenarlarda kucuk dugmeler.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase, callGame } from '../net/supabase';
import { useSocial } from '../net/social';
import { useSettings } from '../net/settings';
import type { RoomLive } from '../net/rooms';
import { ChatPanel } from '../social/ChatPanel';
import { giftOf } from '../server/catalog';
import { play } from '../ui/sfx';
import { SpectatorToggle } from './SpectatorToggle';
import { SeriesBadge } from './SeriesScore';
import { QuickReact } from './QuickReact';
import { Modal } from '../ui/Modal';
import { GiftIcon } from '../ui/GiftIcon';

import { Emo, EmojiText } from '../ui/Emoji';
interface Fx {
  id: number;
  gift: string;
  fromName: string;
  toName: string;
  kind: string;
}

export function RoomOverlay({ live, roomId, spectator }: { live: RoomLive & { ping?: number | null }; roomId: string; spectator: boolean }) {
  const { t } = useTranslation();
  const social = useSocial();
  const { settings } = useSettings();
  const [fx, setFx] = useState<Fx[]>([]);
  const [treats, setTreats] = useState<Record<string, string[]>>({});
  const [panel, setPanel] = useState(false);
  const [bday, setBday] = useState<string | null>(null);
  const [sys, setSys] = useState<string | null>(null);
  const humans = useMemo(() => live.seats.filter((s) => s.user_id && !s.is_bot), [live.seats]);
  const nameOf = (id: string | null) => live.seats.find((s) => s.user_id === id)?.name ?? '';

  // Hediye ve tepki animasyonlari (masadaki herkes gorur)
  useEffect(() => {
    if (!supabase) return;
    const ch = supabase
      .channel(`gifts:${roomId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'gift_log', filter: `room_id=eq.${roomId}` }, (p) => {
        const g = p.new as any;
        const def = giftOf(g.gift);
        if (!def) return;
        if (def.kind === 'prank' && !settings.pranks) return;
        const item: Fx = { id: g.id, gift: g.gift, fromName: nameOf(g.from_id) || '…', toName: nameOf(g.to_id) || '…', kind: def.kind };
        setFx((xs) => [...xs, item]);
        play('gift');
        window.setTimeout(() => setFx((xs) => xs.filter((x) => x.id !== item.id)), 2600);
        if (def.kind === 'treat') setTreats((m) => ({ ...m, [g.to_id]: [...(m[g.to_id] ?? []), g.gift].slice(-4) }));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `channel=eq.room:${roomId}` }, (p) => {
        const m = p.new as any;
        if (m.user_id) return;
        try {
          const d = JSON.parse(m.body);
          if (d.sys === 'title') {
            setSys(t('room.titleUp', { name: d.name, title: t(`title.${d.title}`), game: t(`games.${d.game}.name`) }));
            window.setTimeout(() => setSys(null), 6000);
          }
        } catch {
          /* duz metin */
        }
      })
      .subscribe();
    return () => {
      supabase?.removeChannel(ch);
    };
  }, [roomId, settings.pranks]); // eslint-disable-line react-hooks/exhaustive-deps

  // El bitince ikramlar sifirlanir (yeni el)
  const pubPhase = (live.pub as any)?.phase;
  useEffect(() => {
    if (pubPhase === 'handOver' || pubPhase === 'gameOver') setTreats({});
  }, [pubPhase]);

  // Dogum gunu olan oyuncu varsa bildirim
  useEffect(() => {
    if (!humans.length) return;
    callGame<{ players: { id: string }[] }>('birthdaysToday', { ids: humans.map((h) => h.user_id!) })
      .then((r) => r.players[0] && setBday(nameOf(r.players[0].id)))
      .catch(() => {});
  }, [humans.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hamle sesleri (her yeni durum surumunde)
  const game = live.room?.game;
  useEffect(() => {
    if (live.version > 0) play(game === 'tavla' ? 'checker' : game === 'pisti' ? 'card' : 'tile');
  }, [live.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const sponsor = (live.room as any)?.sponsor;
  const channel = spectator ? `spec:${roomId}` : `room:${roomId}`;

  return (
    <>
      {spectator && (
        <div className="specbar" role="status">
          <Emo e="👀" /> {live.watchHand ? t('spec.watchingHand') : t('spec.watching')}
        </div>
      )}
      {live.room?.series && <SeriesBadge game={live.room.game} series={live.room.series} seats={live.seats} me={live.mySeat ?? 0} />}
      {sponsor?.name && (
        <div className="sponsorbadge">
          {sponsor.logo?.startsWith('http') ? <img src={sponsor.logo} alt="" width={18} height={18} /> : <span>{sponsor.logo || '★'}</span>} {sponsor.name}
        </div>
      )}
      {bday && (
        <button className="bdaynote" onClick={() => setBday(null)}>
          <Emo e="🎂" /> {t('room.birthday', { name: bday })}
        </button>
      )}
      {sys && <div className="sysnote"><Emo e="🏅" /> <EmojiText text={sys} /></div>}

      <div className="roomfx" aria-hidden="true">
        {fx.map((f) => (
          <div key={f.id} className={`roomfx__item roomfx__item--${f.kind}`}>
            <span className="roomfx__emoji"><GiftIcon id={f.gift} /></span>
            <span className="roomfx__text">
              {f.fromName} → {f.toName}
            </span>
          </div>
        ))}
      </div>

      {!spectator && live.room?.status === 'playing' && live.seats.some((s) => s.away_user === live.userId) && <div className="awaynote"><Emo e="🔌" /> {t('online.awayBack')}</div>}
      <button className="roomplayers" onClick={() => setPanel(true)} aria-label={t('room.players')}>
        👥
        {Object.keys(treats).length > 0 && <i className="roomplayers__dot" />}
      </button>
      <ChatPanel channel={channel} title={spectator ? t('chat.spectators') : t('chat.table')} className="chat--room" />
      {!spectator && <Signal ping={live.ping ?? null} />}
      <QuickReact game={live.room?.game} roomId={roomId} seats={live.seats} userId={live.userId} canSend={!spectator && live.room?.status === 'playing'} />
      {spectator && <ChatPanel channel={`room:${roomId}`} title={t('chat.table')} readOnly className="chat--room chat--ro" />}

      {panel && (
        <Modal title={t('room.players')} onClose={() => setPanel(false)}>
          <ul className="flist">
            {live.seats.map((s) => (
              <li key={s.seat} className="frow">
                <button className="frow__who" disabled={!s.user_id || s.user_id === social?.userId} onClick={() => (setPanel(false), social?.openCard(s.user_id!, { roomId, context: `room:${roomId}` }))}>
                  <span className="frow__meta">
                    <strong>
                      {s.name ?? t('online.emptySeat')}
                      {s.is_bot && <em className="pill">{t('common.bot')}</em>}
                      {s.user_id === social?.userId && ` (${t('pisti.you')})`}
                    </strong>
                    {s.user_id && treats[s.user_id] && <small>{treats[s.user_id].map((id, i) => <GiftIcon key={i} id={id} />)}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!spectator && live.room?.status === 'playing' && <InviteWatch roomId={roomId} />}
          {!spectator && live.room && live.room.host === live.userId && !(live.room as any).tournament_id && <SpectatorToggle roomId={roomId} on={(live.room as any).spectators !== false} />}
          <p className="field__hint">{t('room.giftHint')}</p>
        </Modal>
      )}
    </>
  );
}

/** "Elimi izle" daveti: arkadasini elini izlemeye cagir. */
function InviteWatch({ roomId }: { roomId: string }) {
  const { t } = useTranslation();
  const [friends, setFriends] = useState<any[] | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const invite = (id: string) => {
    setErr(null);
    callGame('inviteWatch', { roomId, userId: id })
      .then(() => setSent((s) => new Set(s).add(id)))
      .catch((e) => {
        const m = String(e?.message ?? '');
        setErr(t(m === 'invite:slow' ? 'online.inviteSlow' : m === 'invite:blocked' ? 'online.inviteBlocked' : m === 'invite:off' ? 'online.inviteClosed' : 'online.failed'));
      });
  };
  return friends === null ? (
    <button className="btn btn--sm btn--ghost" onClick={() => callGame<{ friends: any[] }>('friendsList', {}).then((r) => setFriends(r.friends.filter((f) => f.online))).catch(() => setErr(t('online.failed')))}>
      <Emo e="👀" /> {t('spec.inviteWatch')}
    </button>
  ) : (
    <ul className="flist">
      {err && <p className="net-error-inline">{err}</p>}
      {friends.length === 0 && <p className="field__hint">{t('spec.noOnlineFriends')}</p>}
      {friends.map((f) => (
        <li key={f.id} className="frow">
          <span className="frow__meta">
            <strong>{f.name}</strong>
          </span>
          <button className="btn btn--sm" disabled={sent.has(f.id)} onClick={() => invite(f.id)}>
            {sent.has(f.id) ? '✓' : t('spec.invite')}
          </button>
        </li>
      ))}
    </ul>
  );
}


/** Baglanti kalitesi: 4 cubuk (sunucuya gidip gelme suresine gore). Dokununca ms gosterir. */
function Signal({ ping }: { ping: number | null }) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (ping === null && online) return null;
  const bars = !online || ping === -1 ? 0 : ping! < 250 ? 4 : ping! < 500 ? 3 : ping! < 1000 ? 2 : 1;
  const tone = bars >= 3 ? 'good' : bars === 2 ? 'mid' : 'bad';
  return (
    <button className={`signal signal--${tone}`} onClick={() => setShow((x) => !x)} aria-label={t('net.signal', { n: bars })}>
      {[1, 2, 3, 4].map((i) => (
        <i key={i} className={i <= bars ? 'is-on' : ''} style={{ height: 4 + i * 3 }} />
      ))}
      {show && <small>{bars === 0 ? t('net.offline') : `${ping} ms`}</small>}
    </button>
  );
}
