// Arkadaslarin su an oturdugu masalar: bos yer varsa tek dokunusla otur, oyun surduyse izle.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable } from '../net/supabase';
import { useSocial } from '../net/social';
import { UserAvatar } from '../ui/UserAvatar';
import type { OnlineGameId } from '../screens/OnlineLobby';
import type { Nav } from '../App';

export interface FriendTable {
  id: string;
  game: OnlineGameId;
  no: number | null;
  stake: number;
  free: number;
  seats: number;
  /** Bos yer var ve oyun baslamadi */
  join: boolean;
  /** Salona giremiyorsa nedeni (cip / seviye) */
  denied: string | null;
  watch: boolean;
  friends: { id: string; name: string; avatar: string; photoUrl: string | null }[];
}

const POLL_MS = 45_000;

/** Liste; sunucu bu islemi henuz bilmiyorsa ya da arkadas yoksa bos kalir. */
export function useFriendTables(): FriendTable[] {
  const social = useSocial();
  const count = social?.friends.size ?? 0;
  const [list, setList] = useState<FriendTable[]>([]);
  useEffect(() => {
    if (!onlineAvailable || !count) {
      setList([]);
      return;
    }
    let live = true;
    let off = false;
    const load = () => {
      if (off || document.hidden) return;
      callGame<{ list: FriendTable[] }>('friendTables', {})
        .then((r) => live && setList((r.list ?? []).filter((x) => (x.join && !x.denied) || x.watch)))
        .catch(() => {
          off = true;
          if (live) setList([]);
        });
    };
    load();
    const id = window.setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      live = false;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', load);
    };
  }, [count]);
  return list;
}

export const canSit = (x: FriendTable) => x.join && !x.denied;
export const openTable = (nav: Nav, x: FriendTable) => nav(canSit(x) ? { name: 'online', game: x.game, roomId: x.id } : { name: 'online', game: x.game, spectate: { roomId: x.id } });

/** Ana sayfadaki serit. */
export function FriendTables({ list, nav }: { list: FriendTable[]; nav: Nav }) {
  const { t } = useTranslation();
  return (
    <section className="notebar notebar--friends" aria-label={t('friends.atTables')}>
      <strong className="notebar__label">{t('friends.atTables')}</strong>
      <div className="notebar__scroll">
        {list.map((x) => (
          <button key={x.id} className="ftable" onClick={() => openTable(nav, x)}>
            <UserAvatar avatar={x.friends[0].avatar} photoUrl={x.friends[0].photoUrl} size={30} />
            <span className="ftable__meta">
              <strong>
                {x.friends[0].name}
                {x.friends.length > 1 && ` +${x.friends.length - 1}`}
              </strong>
              <small>{t(`games.${x.game}.name`)}</small>
            </span>
            <span className={`ftable__go ${canSit(x) ? 'is-join' : ''}`}>{canSit(x) ? t('online.sitHere') : t('spec.watch')}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
