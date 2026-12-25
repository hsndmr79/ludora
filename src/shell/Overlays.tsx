// Uygulama geneli katmanlar: oyuncu karti, bildirim baloncugu (davet, duyuru, hediye), kutlamalar
// (unvan, basarim, seviye, dogum gunu), global duyuru seridi (dakikada en fazla 1) ve yildizli gokyuzu gosterisi.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSocial, type InboxItem } from '../net/social';
import { useProfile } from '../net/profile';
import { useSettings } from '../net/settings';
import { createPiAppUrl } from '../net/piAppLink';
import { callGame, supabase } from '../net/supabase';
import { PlayerCardHost } from '../social/PlayerCard';
import { TitleIcon } from '../progress/TitleBadge';
import { formatNumber } from '../ui/format';
import { play } from '../ui/sfx';
import { giftOf } from '../server/catalog';
import { shareMoment } from '../progress/shareCard';
import type { Nav } from '../App';
import { GIcon } from '../ui/GIcon';
import { GiftIcon } from '../ui/GiftIcon';

import { Emo, EmojiText } from '../ui/Emoji';
interface Banner {
  id: number;
  kind: string;
  data: { gift: string; toName: string; fromName: string; birthday?: boolean; to?: string };
}

export function Overlays({ nav, inGame }: { nav: Nav; inGame: boolean }) {
  return (
    <>
      <OfflineBar />
      <PlayerCardHost onMessage={(id) => nav({ name: 'messages', dm: id })} />
      <InboxToast nav={nav} inGame={inGame} />
      <BannerTicker />
      <BirthdayWelcome />
    </>
  );
}

/** Internet gidince ekranin ustunde acik bir uyari; baglanti gelince kendiliginden kaybolur. */
function OfflineBar() {
  const { t } = useTranslation();
  const [off, setOff] = useState(!navigator.onLine);
  useEffect(() => {
    const set = () => setOff(!navigator.onLine);
    window.addEventListener('online', set);
    window.addEventListener('offline', set);
    return () => {
      window.removeEventListener('online', set);
      window.removeEventListener('offline', set);
    };
  }, []);
  return off ? (
    <div className="offlinebar" role="alert">
      <Emo e="📶" /> {t('net.offline')}
    </div>
  ) : null;
}

function InboxToast({ nav, inGame }: { nav: Nav; inGame: boolean }) {
  const { t, i18n } = useTranslation();
  const social = useSocial();
  const prof = useProfile();
  const it = social?.toast;
  // Kutlamalar sirayla gosterilir; masadayken bekler (oyun sonu kartini kapatmasin)
  const [queue, setQueue] = useState<InboxItem[]>([]);
  const [atTable, setAtTable] = useState(false);
  const waiting = queue.length > 0;
  useEffect(() => {
    if (!waiting) return;
    const look = () => setAtTable(inGame && (social?.whereNow() ?? '').startsWith('room:'));
    look();
    const id = window.setInterval(look, 700);
    return () => window.clearInterval(id);
  }, [waiting, inGame, social]);
  const celebrate = atTable ? null : (queue[0] ?? null);
  const closeCelebrate = () => setQueue((q) => q.slice(1));

  useEffect(() => {
    if (!it) return;
    play(it.kind === 'gift' ? 'gift' : 'notify');
    if (it.kind === 'system' && ['title', 'achievement', 'levelup', 'tournamentWon', 'season'].includes(it.data?.type)) {
      setAtTable(inGame && (social?.whereNow() ?? '').startsWith('room:'));
      setQueue((q) => [...q, it]);
      social?.dismissToast();
      prof?.refresh();
      return;
    }
    // Masa daveti: oyun oynarken pencere acilmaz (mesaj kutusunda durur); acilirsa 20 sn sonra kapanir
    const tableInvite = it.kind === 'invite' && !it.data?.tournament && !it.data?.watch;
    if (tableInvite && (social?.whereNow() ?? '').startsWith('room:')) {
      social?.dismissToast();
      return;
    }
    const id = window.setTimeout(() => social?.dismissToast(), tableInvite ? 20_000 : 8000);
    return () => window.clearTimeout(id);
  }, [it]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {it && (
        <div className={`toast ${inGame ? 'toast--game' : ''}`} role="status">
          {it.kind === 'invite' && it.data?.tournament ? (
            <>
              <span><GIcon name="trophy" /> {t('toast.tournamentMatch', { name: it.body })}</span>
              <button className="btn btn--sm" onClick={() => (social?.dismissToast(), nav({ name: 'online', game: it.data.game, roomId: it.data.roomId }))}>
                {t('toast.go')}
              </button>
            </>
          ) : it.kind === 'invite' && it.data?.watch ? (
            <>
              <span><Emo e="👀" /> {t('toast.watchInvite', { name: it.body })}</span>
              <button className="btn btn--sm" onClick={() => (social?.dismissToast(), nav({ name: 'online', game: 'okey', spectate: { roomId: it.data.roomId, handOf: it.data.from } }))}>
                {t('toast.watch')}
              </button>
            </>
          ) : it.kind === 'invite' ? (
            <>
              <span><Emo e="🎲" /> {t('toast.tableInvite', { name: it.body, game: t(`games.${it.data?.game}.name`) })}{it.data?.series && ` · ${t('series.label')}: ${t('series.of', { n: it.data.series })}`}</span>
              <button
                className="btn btn--sm"
                onClick={() => {
                  social?.dismissToast();
                  callGame('inviteReply', { id: it.id, accept: true }).catch(() => {});
                  nav({ name: 'online', game: it.data.game === 'okey' && it.data.mode === 'canak' ? 'canak' : it.data.game, roomId: it.data.roomId });
                }}
              >
                {t('toast.join')}
              </button>
              <button
                className="btn btn--sm btn--ghost"
                onClick={() => {
                  social?.dismissToast();
                  callGame('inviteReply', { id: it.id, accept: false }).catch(() => {});
                }}
              >
                {t('toast.decline')}
              </button>
            </>
          ) : it.kind === 'gift' ? (
            <span>
              <GiftIcon id={it.title} /> {t('toast.gift', { name: it.body, gift: t(`gift.${it.title}`) })}
            </span>
          ) : it.kind === 'announcement' ? (
            <button className="linkbtn" onClick={() => (social?.dismissToast(), nav({ name: 'messages' }))}>
              <Emo e="📢" /> <EmojiText text={it.title} />
            </button>
          ) : it.kind === 'birthday' && it.data?.type === 'friendBirthday' ? (
            <span><GIcon name="cake" /> {t('toast.friendBirthday', { name: it.body })}</span>
          ) : (
            <button className="linkbtn" onClick={() => (social?.dismissToast(), nav({ name: 'messages' }))}>
              {it.data?.type === 'weekly' ? <><Emo e="📊" /> {t('weekly.title')}</> : <><Emo e="✉️" /> {t('toast.newMessage')}</>}
            </button>
          )}
          <button className="iconbtn iconbtn--sm" onClick={() => social?.dismissToast()} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
      )}
      {celebrate && (
        <div className="celebrate" role="dialog" aria-modal="true" onClick={() => closeCelebrate()}>
          <div className="celebrate__box">
            <div className="celebrate__confetti" aria-hidden="true">
              {Array.from({ length: 18 }, (_, i) => (
                <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.12}s`, background: ['#f2795b', '#f3c969', '#7fd3f0', '#7fe0a8'][i % 4] }} />
              ))}
            </div>
            {celebrate.data.type === 'title' && <TitleIcon title={celebrate.data.title} game={celebrate.data.game} size={120} />}
            <h2>
              {celebrate.data.type === 'title'
                ? t('celebrate.title', { title: t(`title.${celebrate.data.title}`), game: t(`games.${celebrate.data.game}.name`) })
                : celebrate.data.type === 'levelup'
                  ? t('celebrate.level', { n: celebrate.data.level })
                  : celebrate.data.type === 'achievement'
                    ? t('celebrate.achievement', { name: t(`ach.${celebrate.data.id}.name`) })
                    : celebrate.data.type === 'season'
                      ? t('celebrate.season', { rank: celebrate.data.rank, game: t(`games.${celebrate.data.game}.name`) })
                      : t('celebrate.tournament')}
            </h2>
            {!!celebrate.data.chips && (
              <p className="celebrate__reward">
                <i className="chipicon" /> +{formatNumber(celebrate.data.chips, i18n.language)}
              </p>
            )}
            <div className="modal__actions">
              <button
                className="btn btn--ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  const code = prof?.profile?.inviteCode ?? '';
                  shareMoment({
                    headline: (e.currentTarget.closest('.celebrate__box')?.querySelector('h2')?.textContent ?? '').trim(),
                    name: prof?.profile?.name ?? '',
                    emoji: celebrate.data.type === 'title' ? '🏅' : celebrate.data.type === 'tournamentWon' ? '🏆' : celebrate.data.type === 'season' ? '🥇' : '⭐',
                    footer: t('app.tagline'),
                    inviteText: t('invite.shareText', { code, link: createPiAppUrl(code) }),
                  });
                }}
              >
                {t('share.button')}
              </button>
              <button className="btn btn--gold" onClick={() => closeCelebrate()}>
                {t('daily.great')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Global duyuru seridi: dogum gunu onurlandirmalari ve buyuk hediyeler. Dakikada en fazla 1; ayarlardan kapatilabilir. */
function BannerTicker() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const social = useSocial();
  const [cur, setCur] = useState<Banner | null>(null);
  const [show, setShow] = useState<Banner | null>(null);
  const queue = useRef<Banner[]>([]);
  const lastAt = useRef(0);

  useEffect(() => {
    if (!supabase || !settings.globalBanners) return;
    const ch = supabase
      .channel('banners')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'banners' }, (p) => {
        const b = p.new as Banner;
        if (b.kind === 'show') setShow(b);
        queue.current.push(b);
      })
      .subscribe();
    const id = window.setInterval(() => {
      if (!queue.current.length || Date.now() - lastAt.current < 60_000) return;
      lastAt.current = Date.now();
      setCur(queue.current.shift()!);
      window.setTimeout(() => setCur(null), 12_000);
    }, 2000);
    return () => {
      supabase?.removeChannel(ch);
      window.clearInterval(id);
    };
  }, [settings.globalBanners]);

  useEffect(() => {
    if (!show) return;
    const id = window.setTimeout(() => setShow(null), 5000);
    return () => window.clearTimeout(id);
  }, [show]);

  const g = cur ? giftOf(cur.data.gift) : null;
  return (
    <>
      {cur && (
        <div className="ticker" role="status">
          <span className="ticker__text">
            {g && <GiftIcon id={g.id} />}{' '}
            {cur.data.birthday ? t('banner.birthday', { to: cur.data.toName, from: cur.data.fromName, gift: t(`gift.${cur.data.gift}`) }) : t('banner.gift', { to: cur.data.toName, from: cur.data.fromName, gift: t(`gift.${cur.data.gift}`) })}
          </span>
          {cur.data.to && (
            <button className="btn btn--sm btn--gold" onClick={() => social?.openCard(cur.data.to!)}>
              {t('banner.congrats')}
            </button>
          )}
        </div>
      )}
      {show && settings.globalBanners && (
        <div className="starsky" aria-hidden="true">
          <div className="starsky__stars" />
          <p className="starsky__name">{show.data.toName}</p>
        </div>
      )}
    </>
  );
}

function BirthdayWelcome() {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const [open, setOpen] = useState(true);
  const g = prof?.birthdayGift;
  if (!g || !open) return null;
  return (
    <div className="celebrate" role="dialog" aria-modal="true" onClick={() => setOpen(false)}>
      <div className="celebrate__box">
        <div className="celebrate__big" aria-hidden="true">
          <GIcon name="cake" className="gicon--lg" /><Emo e="🥳" />
        </div>
        <h2>{t('bday.happy', { name: prof?.profile?.name ?? '' })}</h2>
        <p className="celebrate__reward">
          <i className="chipicon" /> +{formatNumber(g.chips, i18n.language)} · <GIcon name="gem" /> +{g.gems}
        </p>
        <p className="field__hint">{t('bday.frame')}</p>
        <button
          className="btn btn--gold"
          onClick={() => {
            setOpen(false);
            callGame('inboxRead', { all: true }).catch(() => {});
          }}
        >
          {t('daily.great')}
        </button>
      </div>
    </div>
  );
}
