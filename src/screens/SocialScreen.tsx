// Arkadaslar sekmesi: arkadas listesi (cevrimici/oyunda), istekler, engellenenler, arama, davet kodu ve lobi sohbeti.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable } from '../net/supabase';
import { createPiAppUrl } from '../net/piAppLink';
import { useSocial, type PublicCard } from '../net/social';
import { useProfile } from '../net/profile';
import { ScreenHeader } from '../ui/ScreenHeader';
import { UserAvatar } from '../ui/UserAvatar';
import { Flag } from '../ui/Flag';
import { canSit, openTable, useFriendTables } from '../social/FriendTables';
import { ChatPanel } from '../social/ChatPanel';
import { shareText } from '../net/pi';
import type { Nav } from '../App';
import { GIcon } from '../ui/GIcon';

import { Emo, EmojiText } from '../ui/Emoji';
type Tab = 'friends' | 'requests' | 'search' | 'blocked' | 'invite' | 'lobby';

interface Lists {
  friends: PublicCard[];
  incoming: PublicCard[];
  outgoing: PublicCard[];
  blocked: PublicCard[];
}

export default function SocialScreen({ nav }: { nav: Nav }) {
  const { t } = useTranslation();
  const social = useSocial();
  const [tab, setTab] = useState<Tab>('friends');
  const [lists, setLists] = useState<Lists | null>(null);
  const [q, setQ] = useState('');
  const tables = useFriendTables();
  const [found, setFound] = useState<PublicCard[] | null>(null);

  const load = () => callGame<Lists>('friendsList', {}).then(setLists).catch(() => setLists({ friends: [], incoming: [], outgoing: [], blocked: [] }));
  useEffect(() => {
    if (onlineAvailable) load();
    social?.setWhere('social');
  }, [social?.counts.requests]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!onlineAvailable) return <main className="home"><p className="home__note">{t('online.unavailable')}</p></main>;

  /** Arkadasin masasinda oturulabilecek bos yer varsa o masa */
  const seatAt = (id: string) => tables.find((x) => canSit(x) && x.friends.some((f) => f.id === id));
  const act = async (op: string, userId: string, extra = {}) => {
    await callGame(op, { userId, ...extra }).catch(() => {});
    load();
    social?.refresh();
  };
  const search = async () => {
    const r = await callGame<{ players: PublicCard[] }>('searchPlayers', { q }).catch(() => ({ players: [] }));
    setFound(r.players);
  };
  const bdayToday = (b?: string | null) => {
    const d = new Date();
    return b === `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const sorted = [...(lists?.friends ?? [])].sort((a, b) => Number(!!b.online) - Number(!!a.online));
  const todays = sorted.filter((f) => bdayToday(f.birthday));
  const onlineF = sorted.filter((f) => f.online);
  const offlineF = sorted.filter((f) => !f.online);

  // Cevrimici arkadas nerede: salon, masa (numara + durum) ya da uygulamanin baska bir yeri
  const whereText = (p: PublicCard) => {
    const w = (p.where ?? '').split(':');
    const gname = (g?: string) => (g && ['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'].includes(g) ? t(`games.${g}.name`) : '');
    if (w[0] === 'lobby' && w[1]) return `🏛️ ${gname(w[1])} · ${t('friends.whereSalon', { salon: w[2] ? t(`salon.${w[2]}`) : '' })}`;
    if (w[0] === 'room') {
      const r = p.room;
      const parts = [`🎮 ${gname(r?.game ?? w[2])}`];
      if (r?.no) parts.push(t('online.tableNo', { n: r.no }));
      if (r?.salon) parts.push(t('friends.whereSalon', { salon: t(`salon.${r.salon}`) }));
      parts.push(r?.status === 'waiting' ? t('friends.waitingAtTable') : t('friends.playing'));
      return parts.join(' · ');
    }
    if (w[0] === 'social') return `💬 ${t('friends.whereSocial')}`;
    return `🏠 ${t('friends.whereHome')}`;
  };
  const ago = (iso?: string | null) => {
    if (!iso) return t('card.offline');
    const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (m < 60) return t('friends.seenMin', { n: m });
    const h = Math.round(m / 60);
    if (h < 24) return t('friends.seenHour', { n: h });
    return t('friends.seenDay', { n: Math.round(h / 24) });
  };

  const row = (p: PublicCard, actions: React.ReactNode) => (
    <li key={p.id} className="frow">
      <button className="frow__who" onClick={() => social?.openCard(p.id)}>
        <UserAvatar avatar={p.avatar} photoUrl={p.photoUrl} size={44} />
        <span className="frow__meta">
          <strong>
            {p.name} {p.country !== undefined && <Flag code={p.country} size={14} />}
            {bdayToday(p.birthday) && <> <GIcon name="cake" /></>}
          </strong>
          <small>
            <i className={`dot ${p.online ? 'dot--on' : ''}`} /> {t('profile.level', { n: p.level })}
            {p.unread === undefined ? '' : p.online ? '' : ` · ${ago(p.lastSeen)}`}
            {p.unread === undefined && ` · ${p.online ? t('card.online') : t('card.offline')}`}
          </small>
          {p.unread !== undefined && p.online && <small className="frow__where"><EmojiText text={whereText(p)} /></small>}
        </span>
        {!!p.unread && <i className="tabbar__badge tabbar__badge--inline">{p.unread}</i>}
      </button>
      <div className="frow__actions">{actions}</div>
    </li>
  );

  return (
    <main className="home home--tabs">
      <ScreenHeader title={t('nav.social')} />
      <div className="seg seg--scroll">
        {(['friends', 'requests', 'search', 'lobby', 'invite', 'blocked'] as Tab[]).map((k) => (
          <button key={k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {t(`friends.tab.${k}`)}
            {k === 'requests' && !!lists?.incoming.length && ` (${lists.incoming.length})`}
          </button>
        ))}
      </div>

      {tab === 'friends' && (
        <>
          {todays.length > 0 && <p className="okmsg"><GIcon name="cake" /> {t('friends.birthdayToday', { names: todays.map((f) => f.name).join(', ') })}</p>}
          {!lists ? (
            <p className="field__hint">{t('online.loading')}</p>
          ) : sorted.length === 0 ? (
            <p className="lobby__empty">{t('friends.none')}</p>
          ) : (
            <>
            <h2 className="flist__head flist__head--on"><i className="dot dot--on" /> {t('friends.onlineList')} ({onlineF.length})</h2>
            {!onlineF.length && <p className="field__hint">{t('friends.noneOnline')}</p>}
            <ul className="flist">
              {onlineF.map((f) =>
                row(
                  f,
                  <>
                    <button className="btn btn--sm" onClick={() => nav({ name: 'messages', dm: f.id })}>
                      {t('card.message')}
                    </button>
                    {seatAt(f.id) ? (
                      <button className="btn btn--sm btn--gold" onClick={() => openTable(nav, seatAt(f.id)!)}>
                        {t('online.sitHere')}
                      </button>
                    ) : f.online && f.where?.startsWith('room:') && f.room?.status !== 'waiting' && (
                      <button className="btn btn--sm btn--ghost" onClick={() => nav({ name: 'online', game: (f.where!.split(':')[2] as any) ?? 'okey', spectate: { roomId: f.where!.split(':')[1] } })}>
                        {t('spec.watch')}
                      </button>
                    )}
                  </>,
                ),
              )}
            </ul>
            <h2 className="flist__head"><i className="dot" /> {t('friends.offlineList')} ({offlineF.length})</h2>
            {!offlineF.length && <p className="field__hint">{t('friends.noneOffline')}</p>}
            <ul className="flist flist--off">
              {offlineF.map((f) =>
                row(
                  f,
                  <button className="btn btn--sm" onClick={() => nav({ name: 'messages', dm: f.id })}>
                    {t('card.message')}
                  </button>,
                ),
              )}
            </ul>
            </>
          )}
        </>
      )}

      {tab === 'requests' && (
        <>
          <h2 className="home__title">{t('friends.incoming')}</h2>
          {!lists?.incoming.length && <p className="field__hint">{t('friends.noRequests')}</p>}
          <ul className="flist">
            {lists?.incoming.map((p) =>
              row(
                p,
                <>
                  <button className="btn btn--sm" onClick={() => act('friendRespond', p.id, { accept: true })}>
                    {t('card.accept')}
                  </button>
                  <button className="btn btn--sm btn--ghost" onClick={() => act('friendRespond', p.id, { accept: false })}>
                    {t('friends.decline')}
                  </button>
                </>,
              ),
            )}
          </ul>
          <h2 className="home__title">{t('friends.outgoing')}</h2>
          {lists && !lists.outgoing.length && <p className="field__hint">{t('friends.noRequests')}</p>}
          <ul className="flist">
            {lists?.outgoing.map((p) =>
              row(
                p,
                <button className="btn btn--sm btn--ghost" onClick={() => act('friendCancel', p.id)}>
                  {t('friends.cancel')}
                </button>,
              ),
            )}
          </ul>
        </>
      )}

      {tab === 'search' && (
        <>
          <form
            className="nickrow"
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <input className="textin" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('friends.searchPh')} />
            <button className="btn" disabled={q.trim().length < 2}>
              {t('friends.search')}
            </button>
          </form>
          {found && found.length === 0 && <p className="field__hint">{t('friends.notFound')}</p>}
          <ul className="flist">{found?.map((p) => row(p, null))}</ul>
        </>
      )}

      {tab === 'lobby' && <ChatPanel channel="lobby" inline title={t('chat.lobby')} />}

      {tab === 'invite' && <InviteTab />}

      {tab === 'blocked' && (
        <ul className="flist">
          {!lists?.blocked.length && <p className="field__hint">{t('friends.noBlocked')}</p>}
          {lists?.blocked.map((p) =>
            row(
              p,
              <button className="btn btn--sm btn--ghost" onClick={() => act('unblock', p.id)}>
                {t('card.unblock')}
              </button>,
            ),
          )}
        </ul>
      )}
    </main>
  );
}

function InviteTab() {
  const { t } = useTranslation();
  const prof = useProfile();
  const [list, setList] = useState<any[] | null>(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const my = prof?.profile?.inviteCode ?? '';
  const link = createPiAppUrl(my);
  useEffect(() => {
    callGame<{ list: any[] }>('invitedList', {})
      .then((r) => setList(r.list))
      .catch(() => setList([]));
  }, []);
  const redeem = async () => {
    try {
      await callGame('redeemInvite', { code });
      setMsg(t('invite.redeemed'));
      prof?.refresh();
    } catch (e: any) {
      setMsg(t(`invite.err.${String(e?.message ?? '').split(':')[1] ?? 'code'}`, { defaultValue: t('invite.err.code') }));
    }
  };
  const done = (list ?? []).filter((x) => x.rewarded).length;
  return (
    <section className="lobby__card">
      <p>{t('invite.how')}</p>
      <div className="invitecode">
        <strong>{my}</strong>
        <button className="btn btn--gold" onClick={() => shareText('Ludora', t('invite.shareText', { code: my, link })).then((r) => setMsg(r === 'copied' ? t('invite.copied') : null))}>
          {t('invite.share')}
        </button>
      </div>
      {msg && <p className="okmsg">{msg}</p>}
      {!prof?.profile?.invitedBy && (
        <div className="nickrow">
          <input className="textin" value={code} maxLength={10} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={t('invite.enterCode')} />
          <button className="btn" disabled={code.length < 5} onClick={redeem}>
            {t('invite.use')}
          </button>
        </div>
      )}
      <h2 className="home__title">{t('invite.mine', { n: done })}</h2>
      <div className="invite__badges">
        {[5, 10, 25].map((n) => (
          <span key={n} className={`pill ${done >= n ? 'pill--gold' : ''}`}>
            {done >= n ? <Emo e="🏅" /> : <GIcon name="lock" />} {n}
          </span>
        ))}
      </div>
      <ul className="flist">
        {list?.map((x) => (
          <li key={x.id} className="frow">
            <span className="frow__who">
              <UserAvatar avatar={x.avatar} size={36} />
              <span className="frow__meta">
                <strong>{x.name}</strong>
                <small>{x.rewarded ? t('invite.done') : t('invite.progress', { n: Math.min(5, x.played) })}</small>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
