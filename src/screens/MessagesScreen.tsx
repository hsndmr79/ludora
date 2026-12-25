// Mesaj kutusu: resmi duyurular (ayri renk), sistem bildirimleri, destek cevaplari, davetler + arkadaslarla ozel mesajlar.
// Okunmamis mesaj silinemez; okunduktan sonra tek tek veya toplu silinir; "tumunu okundu say".
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable, supabase } from '../net/supabase';
import { useSocial, type InboxItem, type PublicCard } from '../net/social';
import { ScreenHeader } from '../ui/ScreenHeader';
import { UserAvatar } from '../ui/UserAvatar';
import { formatNumber } from '../ui/format';
import { WeeklyCard } from '../progress/WeeklyCard';
import { giftOf } from '../server/catalog';
import type { Nav } from '../App';

import { Emo, EmojiText } from '../ui/Emoji';
export default function MessagesScreen({ nav, dm }: { nav: Nav; dm?: string }) {
  const { t } = useTranslation();
  const social = useSocial();
  const [tab, setTab] = useState<'inbox' | 'dm'>(dm ? 'dm' : 'inbox');
  const [thread, setThread] = useState<string | null>(dm ?? null);
  if (!onlineAvailable) return <main className="home"><p className="home__note">{t('online.unavailable')}</p></main>;
  if (thread) return <DmThread userId={thread} onBack={() => setThread(null)} />;
  return (
    <main className="home home--tabs">
      <ScreenHeader title={t('nav.messages')} />
      <div className="seg">
        <button className={tab === 'inbox' ? 'is-on' : ''} onClick={() => setTab('inbox')}>
          {t('inbox.title')} {!!social?.counts.inbox && `(${social.counts.inbox})`}
        </button>
        <button className={tab === 'dm' ? 'is-on' : ''} onClick={() => setTab('dm')}>
          {t('inbox.dms')} {!!social?.counts.dm && `(${social.counts.dm})`}
        </button>
      </div>
      {tab === 'inbox' ? <Inbox nav={nav} /> : <DmList onOpen={setThread} />}
    </main>
  );
}

function Inbox({ nav }: { nav: Nav }) {
  const { t, i18n } = useTranslation();
  const social = useSocial();
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());

  const load = async () => {
    if (!supabase || !social?.userId) return;
    const { data } = await supabase.from('inbox').select('*').eq('user_id', social.userId).order('created_at', { ascending: false }).limit(200);
    setItems((data ?? []) as InboxItem[]);
  };
  useEffect(() => {
    load();
  }, [social?.userId, social?.counts.inbox]); // eslint-disable-line react-hooks/exhaustive-deps

  const read = async (it: InboxItem) => {
    setOpen(open === it.id ? null : it.id);
    if (!it.read_at) {
      await callGame('inboxRead', { id: it.id }).catch(() => {});
      setItems((xs) => xs?.map((x) => (x.id === it.id ? { ...x, read_at: new Date().toISOString() } : x)) ?? null);
      social?.refresh();
    }
  };
  const del = async (ids: number[]) => {
    await callGame('inboxDelete', { ids }).catch(() => {});
    setSel(new Set());
    load();
  };

  const text = (it: InboxItem) => {
    const d = it.data ?? {};
    switch (it.kind) {
      case 'announcement':
      case 'support':
        return { title: it.kind === 'support' ? t('inbox.supportReply', { topic: t(`support.topic.${it.title}`) }) : it.title, body: it.body };
      case 'gift':
        return { title: `${giftOf(it.title)?.emoji ?? '🎁'} ${t('toast.gift', { name: it.body, gift: t(`gift.${it.title}`) })}`, body: d.note ?? '' };
      case 'invite':
        return { title: d.tournament ? t('toast.tournamentMatch', { name: it.body }) : d.watch ? t('toast.watchInvite', { name: it.body }) : t('toast.tableInvite', { name: it.body, game: t(`games.${d.game}.name`) }), body: d.series ? `${t('series.label')}: ${t('series.of', { n: d.series })}` : '' };
      case 'birthday':
        return d.type === 'friendBirthday' ? { title: `🎂 ${t('toast.friendBirthday', { name: it.body })}`, body: '' } : { title: `🎂 ${t('bday.happy', { name: '' })}`, body: t('bday.gift', { chips: formatNumber(d.chips ?? 0, i18n.language), gems: d.gems ?? 0 }) };
      default:
        return {
          title:
            d.type === 'title'
              ? `🏅 ${t('celebrate.title', { title: t(`title.${d.title}`), game: t(`games.${d.game}.name`) })}`
              : d.type === 'achievement'
                ? `🏅 ${t('celebrate.achievement', { name: t(`ach.${d.id}.name`) })}`
                : d.type === 'levelup'
                  ? `⭐ ${t('celebrate.level', { n: d.level })}`
                  : d.type === 'season'
                    ? `🏆 ${t('celebrate.season', { rank: d.rank, game: t(`games.${d.game}.name`) })}`
                    : d.type === 'clubWeek'
                      ? `🛡️ ${t('club.weekReward', { rank: d.rank })}`
                      : d.type === 'inviteReward'
                        ? `🤝 ${t('invite.reward')}`
                        : d.type === 'tournamentWon'
                          ? `🏆 ${t('celebrate.tournament')}`
                          : d.type === 'vipItem'
                            ? `⭐ ${t('inbox.vipItem', { name: t(`cos.${String(d.item).replace(':', '_')}`) })}`
                            : d.type === 'weekly'
                              ? `📊 ${t('weekly.title')}`
                            : d.type === 'vipEnding'
                              ? `⭐ ${t('shop.vipEnding', { n: d.days })}`
                          : t('inbox.system'),
          body: d.chips ? `+${formatNumber(d.chips, i18n.language)} ${t('profile.chips')}` : '',
        };
    }
  };

  if (!items) return <p className="field__hint">{t('online.loading')}</p>;
  const readIds = items.filter((x) => x.read_at).map((x) => x.id);
  return (
    <>
      <div className="inbox__tools">
        <button className="linkbtn" onClick={() => callGame('inboxRead', { all: true }).then(load).then(() => social?.refresh())}>
          {t('inbox.markAll')}
        </button>
        {sel.size > 0 ? (
          <button className="linkbtn linkbtn--danger" onClick={() => del([...sel])}>
            {t('inbox.deleteSel', { n: sel.size })}
          </button>
        ) : (
          readIds.length > 0 && (
            <button className="linkbtn linkbtn--danger" onClick={() => del(readIds)}>
              {t('inbox.deleteRead')}
            </button>
          )
        )}
      </div>
      {items.length === 0 && <p className="lobby__empty">{t('inbox.empty')}</p>}
      <ul className="inbox">
        {items.map((it) => {
          const x = text(it);
          return (
            <li key={it.id} className={`inbox__item inbox__item--${it.kind} ${it.read_at ? '' : 'is-unread'}`}>
              {it.read_at && (
                <input
                  type="checkbox"
                  aria-label={t('inbox.select')}
                  checked={sel.has(it.id)}
                  onChange={(e) => {
                    const n = new Set(sel);
                    e.target.checked ? n.add(it.id) : n.delete(it.id);
                    setSel(n);
                  }}
                />
              )}
              <button className="inbox__head" onClick={() => read(it)}>
                {it.kind === 'announcement' && <em className="pill pill--official">{t('inbox.official')}</em>}
                <strong><EmojiText text={x.title} /></strong>
                <small>{new Date(it.created_at).toLocaleString(i18n.language)}</small>
              </button>
              {open === it.id && (
                <div className="inbox__body">
                  {it.data?.type === 'weekly' && <WeeklyCard d={it.data} />}
                  {x.body && <p><EmojiText text={x.body} /></p>}
                  {it.kind === 'invite' && it.data?.roomId && (
                    <button className="btn btn--sm" onClick={() => nav(it.data.watch ? { name: 'online', game: it.data.game ?? 'okey', spectate: { roomId: it.data.roomId, handOf: it.data.from } } : { name: 'online', game: it.data.game, roomId: it.data.roomId })}>
                      {it.data.watch ? t('toast.watch') : t('toast.join')}
                    </button>
                  )}
                  {it.read_at && (
                    <button className="linkbtn linkbtn--danger" onClick={() => del([it.id])}>
                      {t('inbox.delete')}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function DmList({ onOpen }: { onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const [friends, setFriends] = useState<PublicCard[] | null>(null);
  useEffect(() => {
    callGame<{ friends: PublicCard[] }>('friendsList', {})
      .then((r) => setFriends(r.friends.sort((a, b) => (b.unread ?? 0) - (a.unread ?? 0) || Number(!!b.online) - Number(!!a.online))))
      .catch(() => setFriends([]));
  }, []);
  if (!friends) return <p className="field__hint">{t('online.loading')}</p>;
  if (!friends.length) return <p className="lobby__empty">{t('inbox.noFriends')}</p>;
  return (
    <ul className="flist">
      {friends.map((f) => (
        <li key={f.id} className="frow">
          <button className="frow__who" onClick={() => onOpen(f.id)}>
            <UserAvatar avatar={f.avatar} photoUrl={f.photoUrl} size={44} />
            <span className="frow__meta">
              <strong>{f.name}</strong>
              <small>
                <i className={`dot ${f.online ? 'dot--on' : ''}`} /> {f.online ? t('card.online') : t('card.offline')}
              </small>
            </span>
            {!!f.unread && <i className="tabbar__badge tabbar__badge--inline">{f.unread}</i>}
          </button>
        </li>
      ))}
    </ul>
  );
}

interface Dm {
  id: number;
  from_id: string;
  to_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

/** Arkadasla ozel mesajlasma: metin + emoji, kufur filtreli, okundu bilgisi, sikayet. */
export function DmThread({ userId, onBack }: { userId: string; onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const social = useSocial();
  const me = social?.userId;
  const [msgs, setMsgs] = useState<Dm[]>([]);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const EMOJI = ['😀', '😂', '😍', '👍', '👏', '🎉', '🍀', '🙏', '😎', '🤝', '☕', '🎲'];

  useEffect(() => {
    if (!supabase || !me) return;
    callGame<{ card: PublicCard }>('profileCard', { userId }).then((r) => setName(r.card.name)).catch(() => {});
    supabase
      .from('dm_messages')
      .select('*')
      .or(`and(from_id.eq.${me},to_id.eq.${userId}),and(from_id.eq.${userId},to_id.eq.${me})`)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => setMsgs(((data ?? []) as Dm[]).reverse()));
    callGame('dmRead', { userId }).then(() => social?.refresh()).catch(() => {});
    const ch = supabase
      .channel(`dm:${me}:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_messages', filter: `to_id=eq.${me}` }, (p) => {
        const m = p.new as Dm;
        if (m.from_id !== userId) return;
        setMsgs((xs) => [...xs.filter((x) => x.id !== m.id), m]);
        callGame('dmRead', { userId }).catch(() => {});
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_messages', filter: `from_id=eq.${me}` }, (p) => {
        const m = p.new as Dm;
        if (m.to_id !== userId) return;
        setMsgs((xs) => (xs.some((x) => x.id === m.id) ? xs.map((x) => (x.id === m.id ? m : x)) : [...xs, m]));
      })
      .subscribe();
    return () => {
      supabase?.removeChannel(ch);
    };
  }, [me, userId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);

  const send = async () => {
    const v = text.trim();
    if (!v) return;
    setText('');
    try {
      await callGame('dmSend', { userId, text: v });
    } catch (e: any) {
      const k = String(e?.message ?? '');
      setErr(k.includes('notfriends') ? t('card.msgNeedsFriend') : k.includes('blocked') ? t('dm.blocked') : t('chat.err.failed'));
    }
  };

  return (
    <main className="home dm">
      <ScreenHeader
        title={name || '…'}
        onBack={onBack}
        right={
          <button className="iconbtn" onClick={() => social?.openCard(userId, { context: 'dm' })} aria-label={t('card.title')}>
            ⋯
          </button>
        }
      />
      <div className="dm__list" ref={listRef}>
        {msgs.map((m) => (
          <div key={m.id} className={`dm__msg ${m.from_id === me ? 'is-me' : ''}`}>
            <span><EmojiText text={m.body} /></span>
            <small>
              {new Date(m.created_at).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })}
              {m.from_id === me && (m.read_at ? ' ✓✓' : ' ✓')}
            </small>
          </div>
        ))}
      </div>
      {err && <p className="chat__err">{err}</p>}
      <div className="dm__emoji">
        {EMOJI.map((e) => (
          <button key={e} onClick={() => setText((x) => (x + e).slice(0, 500))} aria-label={e}>
            <Emo e={e} />
          </button>
        ))}
      </div>
      <form
        className="chat__form"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input className="textin" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder={t('chat.placeholder')} />
        <button className="btn btn--sm" disabled={!text.trim()}>
          {t('chat.send')}
        </button>
      </form>
    </main>
  );
}
