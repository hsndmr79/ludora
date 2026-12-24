// Canli kahvehane gorunumu: salondaki masalar, yukaridan bakilan bir kahvehane icinde yuvarlak masalar
// olarak cizilir. Oturan oyuncular masanin etrafinda bas harfleriyle gorunur; bos sandalyeye dokununca
// oturulur, oynanan masaya dokununca izlenir. Duvarda tabela, kosede cay ocagi, arada dolasan caycı.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { RoomWithSeats } from '../net/rooms';
import { GIcon } from '../ui/GIcon';

import { Emo } from '../ui/Emoji';
const COLORS = ['#c0392b', '#2980b9', '#27ae60', '#8e44ad', '#d35400', '#16a085', '#b7950b', '#2c3e50'];
const colorOf = (s: string) => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

const POS2 = ['s', 'n'];
const POS4 = ['s', 'e', 'n', 'w'];
const POS3 = ['s', 'e', 'w'];
const POS5 = ['s', 'se', 'ne', 'nw', 'sw'];
const POS6 = ['s', 'se', 'ne', 'n', 'nw', 'sw'];

interface Props {
  game: string;
  rooms: RoomWithSeats[];
  icon: ReactNode;
  isFull: (r: RoomWithSeats) => boolean;
  canSit: (r: RoomWithSeats) => boolean;
  onJoin: (id: string, isPrivate: boolean, seat: number) => void;
  onWatch: (id: string) => void;
}

export function KahveHall({ game, rooms, icon, isFull, canSit, onJoin, onWatch }: Props) {
  const { t } = useTranslation();
  return (
    <div className={`hall hall--${game}`}>
      <div className="hall__wall">
        <span className="hall__window" aria-hidden="true" />
        <span className="hall__sign"><GIcon name="coffee" /> {t('hall.sign')}</span>
        <span className="hall__window" aria-hidden="true" />
      </div>
      <div className="hall__floor">
        <div className="hall__ocak" aria-hidden="true">
          <img className="hall__samovar" src="/icons/samovar.webp" alt="" />
          <span className="hall__steam">
            <i />
            <i />
          </span>
          <small>{t('hall.ocak')}</small>
        </div>
        <img className="hall__waiter" src="/icons/waiter.webp" alt="" aria-hidden="true" />
        <div className="hall__tables">
          {rooms.map((r) => {
            const playing = r.status === 'playing';
            const full = isFull(r);
            const canWatch = playing && r.spectators !== false && !r.is_private;
            const pos = { 2: POS2, 3: POS3, 5: POS5, 6: POS6 }[r.seats] ?? POS4;
            return (
              <div key={r.id} className={`htable ${playing ? 'is-playing' : full ? 'is-full' : 'is-open'}`}>
                <button className="htable__felt" disabled={!canWatch} onClick={() => canWatch && onWatch(r.id)} aria-label={canWatch ? t('online.watch') : t('online.tableNo', { n: r.table_no ?? '' })}>
                  <b>{r.table_no ?? '•'}</b>
                  <span>{playing ? (canWatch ? <Emo e="👀" /> : '▶') : icon}</span>
                  {r.is_private && <em><GIcon name="lock" /></em>}
                </button>
                {Array.from({ length: r.seats }, (_, i) => {
                  const s = r.room_seats.find((x) => x.seat === i);
                  const who = s?.user_id || s?.is_bot ? (s?.name ?? '?') : null;
                  const sit = !who && !playing && canSit(r);
                  return (
                    <button
                      key={i}
                      className={`hseat hseat--${pos[i]} ${who ? 'is-taken' : 'is-free'} ${s?.is_bot ? 'is-bot' : ''}`}
                      style={who ? { background: colorOf(who) } : undefined}
                      disabled={!sit}
                      onClick={() => sit && onJoin(r.id, r.is_private, i)}
                      aria-label={who ?? t('online.sitHere')}
                      title={who ?? t('online.sitHere')}
                    >
                      {who ? (s?.is_bot ? <GIcon name="robot2" /> : initials(who)) : '+'}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <p className="hall__legend">
        <span className="is-open">● {t('online.filterFree')}</span>
        <span className="is-full">● {t('online.filterFull')}</span>
        <span className="is-playing">● {t('online.playingNow')}</span>
      </p>
    </div>
  );
}
