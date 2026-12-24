// Oyuncu profil karti (masada, salonda, sohbette ada dokununca acilir).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Modal';
import { UserAvatar } from '../ui/UserAvatar';
import { Flag, countryName } from '../ui/Flag';
import { formatNumber } from '../ui/format';
import { callGame } from '../net/supabase';
import { useSocial, type PublicCard } from '../net/social';
import { ReportModal } from './ReportModal';
import { TitleBadge } from '../progress/TitleBadge';
import { titleFor } from '../server/progress';
import { GiftMenu } from '../shop/GiftMenu';
import { GIcon } from '../ui/GIcon';

type Relation = 'none' | 'friends' | 'sent' | 'received' | 'blocked';
const GAMES = ['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'] as const;

export function PlayerCardHost({ onMessage }: { onMessage?: (userId: string) => void }) {
  const social = useSocial();
  if (!social?.card) return null;
  return <PlayerCard key={social.card.userId} {...social.card} onClose={social.closeCard} onMessage={onMessage} />;
}

function PlayerCard({ userId, roomId, context, onClose, onMessage }: { userId: string; roomId?: string; context?: string; onClose: () => void; onMessage?: (id: string) => void }) {
  const { t, i18n } = useTranslation();
  const social = useSocial();
  const [card, setCard] = useState<PublicCard | null>(null);
  const [rel, setRel] = useState<Relation>('none');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  const [gift, setGift] = useState(false);

  useEffect(() => {
    callGame<{ card: PublicCard; relation: Relation }>('profileCard', { userId })
      .then((r) => {
        setCard(r.card);
        setRel(r.relation);
      })
      .catch(() => setMsg(t('online.failed')));
  }, [userId, t]);

  const act = async (op: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await callGame<{ status?: string }>(op, { userId, ...extra });
      if (r.status) setRel(r.status === 'sent' ? 'sent' : r.status === 'friends' ? 'friends' : r.status === 'blocked' ? 'blocked' : 'none');
      if (op === 'inviteToRoom') setMsg(t('card.invited'));
      social?.refresh();
    } catch (e: any) {
      const k = String(e?.message ?? '');
      setMsg(t(`card.err.${k.split(':')[1] ?? 'failed'}`, { defaultValue: t('online.failed') }));
    } finally {
      setBusy(false);
    }
  };

  if (report) return <ReportModal userId={userId} name={card?.name ?? ''} context={context} onClose={() => setReport(false)} />;
  if (gift && card) return <GiftMenu to={{ id: card.id, name: card.name }} roomId={roomId} onClose={() => setGift(false)} />;

  return (
    <Modal title={card?.name ?? t('online.loading')} onClose={onClose} wide>
      {card && (
        <div className="personcard">
          <div className="personcard__main">
          <div className="pcard__top">
            <UserAvatar avatar={card.avatar} photoUrl={card.photoUrl} size={84} />
            <div className="pcard__meta">
              <strong className="pcard__name">
                {card.name}
                {card.vip && <em className="vipbadge">VIP</em>}
                {card.verified && (
                  <span className="verified" title={t('card.verified')}>
                    ✓
                  </span>
                )}
              </strong>
              <span>
                {t('profile.level', { n: card.level })}
                {card.country !== undefined && (
                  <>
                    {' · '}
                    <Flag code={card.country} size={16} title={card.country ? countryName(card.country, i18n.language) : t('card.hiddenFlag')} />
                  </>
                )}
                {card.birthday && isToday(card.birthday) && <span title={t('bday.today')}> <GIcon name="cake" /></span>}
              </span>
              {!card.limited && (
                <span className="pcard__sub">
                  {card.online ? <i className="dot dot--on" /> : <i className="dot" />} {card.online ? t('card.online') : t('card.offline')}
                  {card.fairPlay !== undefined && ` · ${t('card.fairPlay', { n: card.fairPlay })}`}
                </span>
              )}
              {card.chips != null && (
                <span className="pcard__chips">
                  <i className="chipicon" aria-hidden="true" /> {formatNumber(card.chips, i18n.language)}
                </span>
              )}
            </div>
          </div>

          {msg && <p className="okmsg">{msg}</p>}

          <div className="pcard__actions">
            {rel === 'none' && (
              <button className="btn btn--sm" disabled={busy} onClick={() => act('friendRequest')}>
                {t('card.addFriend')}
              </button>
            )}
            {rel === 'sent' && (
              <button className="btn btn--sm btn--ghost" disabled={busy} onClick={() => act('friendCancel')}>
                {t('card.requestSent')}
              </button>
            )}
            {rel === 'received' && (
              <button className="btn btn--sm" disabled={busy} onClick={() => act('friendRespond', { accept: true })}>
                {t('card.accept')}
              </button>
            )}
            {rel === 'friends' && <span className="pill">{t('card.friends')}</span>}
            <button
              className="btn btn--sm"
              disabled={rel !== 'friends'}
              title={rel !== 'friends' ? t('card.msgNeedsFriend') : undefined}
              onClick={() => {
                onClose();
                onMessage?.(userId);
              }}
            >
              {t('card.message')}
            </button>
            {rel !== 'blocked' && !card.limited && (
              <button className="btn btn--sm btn--gold" onClick={() => setGift(true)}>
                {t('card.gift')}
              </button>
            )}
            {roomId && rel !== 'blocked' && (
              <button className="btn btn--sm" disabled={busy} onClick={() => act('inviteToRoom', { roomId })}>
                {t('card.invite')}
              </button>
            )}
          </div>
          {rel !== 'friends' && <p className="field__hint">{t('card.msgNeedsFriend')}</p>}
          <div className="pcard__danger">
            {rel === 'blocked' ? (
              <button className="linkbtn" disabled={busy} onClick={() => act('unblock')}>
                {t('card.unblock')}
              </button>
            ) : (
              <button className="linkbtn" disabled={busy} onClick={() => act('block')}>
                {t('card.block')}
              </button>
            )}
            <button className="linkbtn linkbtn--danger" onClick={() => setReport(true)}>
              {t('card.report')}
            </button>
          </div>
          </div>

          <div className="personcard__side">
          {!card.limited && (
            <table className="pcard__stats">
              <thead>
                <tr>
                  <th />
                  <th>{t('card.won')}</th>
                  <th>{t('card.lost')}</th>
                  <th>%</th>
                </tr>
              </thead>
              <tbody>
                {GAMES.map((g) => {
                  const s = card.stats?.[g] ?? { played: 0, won: 0 };
                  const lost = s.played - s.won;
                  return (
                    <tr key={g}>
                      <td>
                        <TitleBadge game={g} wins={s.won} size={22} /> {t(`games.${g}.name`)}
                        <small> · {t(`title.${titleFor(s.won).id}`)}</small>
                      </td>
                      <td>{s.won}</td>
                      <td>{lost}</td>
                      <td>{s.played ? Math.round((s.won / s.played) * 100) : 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {!!card.topGifts?.length && (
            <div className="pcard__gifts">
              <span className="field__label">{t('card.topGifts')}</span>
              <div>
                {card.topGifts.map(([g, n]) => (
                  <span key={g} className="giftcount">
                    {t(`gift.${g}`, { defaultValue: g })} ×{n}
                  </span>
                ))}
              </div>
            </div>
          )}
          </div>
        </div>
      )}
      {!card && msg && <p className="net-error-inline">{msg}</p>}
    </Modal>
  );
}

function isToday(mmdd: string) {
  const d = new Date();
  return mmdd === `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
