// Sezon Karti: ana ekranda ilerleme karti + dokununca kademe listesi (Ucretsiz / Altin iki yol).
// Oduller yalnizca oyun ici cip, elmas ve kozmetik; gercek para ya da Pi degeri yoktur.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../net/supabase';
import { useProfile } from '../net/profile';
import { Modal } from '../ui/Modal';
import { formatNumber } from '../ui/format';
import { play } from '../ui/sfx';
import { hasReward, type PassReward, PassState, PassTier, PassTrack } from '../server/pass';
import { GIcon } from '../ui/GIcon';

import { Emo, EmojiText } from '../ui/Emoji';
interface PassResp {
  pass: PassState;
  points: number;
  tiers: PassTier[];
  price: number;
  endsIn: number;
}

function Reward({ r }: { r: PassReward }) {
  const { t, i18n } = useTranslation();
  return (
    <span className="spass__reward">
      {r.item && <b title={t(`cos.${r.item.replace(':', '_')}`)}><GIcon name="gift" /> {t(`cos.${r.item.replace(':', '_')}`)}</b>}
      {!!r.gems && <span><GIcon name="gem" /> {r.gems}</span>}
      {!!r.chips && (
        <span>
          <i className="chipicon" aria-hidden="true" /> {formatNumber(r.chips, i18n.language)}
        </span>
      )}
    </span>
  );
}

export function SeasonPassCard() {
  const { t } = useTranslation();
  const prof = useProfile();
  const [data, setData] = useState<PassResp | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => callGame<PassResp>('pass', {}).then(setData).catch(() => {});
  useEffect(() => {
    if (prof?.profile) load();
  }, [prof?.profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return null;
  const { pass, points, tiers } = data;
  const reached = tiers.filter((x) => points >= x.need).length;
  const next = tiers[reached];
  const prev = reached ? tiers[reached - 1].need : 0;
  const pct = next ? Math.round(((points - prev) / (next.need - prev)) * 100) : 100;
  const ready = tiers.reduce((a, x, i) => a + (points >= x.need ? Number(!pass.free.includes(i)) + Number(pass.gold && hasReward(x.gold) && !pass.goldClaimed.includes(i)) : 0), 0);
  const days = Math.ceil(data.endsIn / 86400_000);

  const act = async (op: string, body: Record<string, unknown>) => {
    setBusy(true);
    setMsg(null);
    try {
      await callGame(op, body);
      play('gift');
      setMsg({ ok: true, text: op === 'buyPass' ? t('pass.owned') : t('pass.got') });
      await load();
      prof?.refresh();
    } catch (e: any) {
      setMsg({ ok: false, text: String(e?.message ?? '').includes('gems') ? t('pass.noGems') : t('online.failed') });
    } finally {
      setBusy(false);
    }
  };

  const cell = (i: number, track: PassTrack) => {
    const x = tiers[i];
    const got = (track === 'free' ? pass.free : pass.goldClaimed).includes(i);
    if (!got && !hasReward(x[track])) return <div className={`spass__cell spass__cell--${track} is-locked`}>–</div>;
    const lockedGold = track === 'gold' && !pass.gold;
    const can = points >= x.need && !got && !lockedGold;
    return (
      <div className={`spass__cell spass__cell--${track} ${got ? 'is-got' : can ? 'is-ready' : 'is-locked'}`}>
        <Reward r={x[track]} />
        {got ? (
          <small>✓ {t('pass.claimed')}</small>
        ) : can ? (
          <button className="btn btn--sm" disabled={busy} onClick={() => act('claimPass', { tier: i, track })}>
            {t('pass.claim')}
          </button>
        ) : (
          <small>{lockedGold ? <GIcon name="lock" /> : t('pass.locked', { n: x.need })}</small>
        )}
      </div>
    );
  };

  return (
    <>
      <button className="spasscard" onClick={() => setOpen(true)}>
        <span className="spasscard__icon" aria-hidden="true">
          <GIcon name="ticket" className="gicon--lg" />
        </span>
        <span className="spasscard__body">
          <strong>
            {t('pass.title')} {pass.gold && <em className="spass__goldpill">{t('pass.gold')}</em>}
          </strong>
          <span className="lvlbar">
            <i style={{ width: `${pct}%` }} />
          </span>
          <small>{next ? t('pass.next', { n: next.need - points }) : <Emo e="🏁" />}</small>
        </span>
        <span className="spasscard__side">
          <b>
            {reached}/{tiers.length}
          </b>
          {ready > 0 && <em className="spasscard__dot">{ready}</em>}
        </span>
      </button>
      {open && (
        <Modal title={`🎫 ${t('pass.title')}`} onClose={() => setOpen(false)}>
          <p className="spass__top">
            {t('pass.points', { n: points })} · <GIcon name="hourglass" /> {t('pass.ends', { n: days })}
          </p>
          {!pass.gold ? (
            <button className="btn btn--gold spass__buy" disabled={busy} onClick={() => act('buyPass', {})}>
              <EmojiText text={t('pass.buy', { n: data.price })} />
            </button>
          ) : (
            <p className="spass__owned">{t('pass.owned')}</p>
          )}
          {msg && <p className={msg.ok ? 'okmsg' : 'okmsg okmsg--err'}>{msg.text}</p>}
          <div className="spass__grid">
            <span className="spass__h" />
            <span className="spass__h">{t('pass.free')}</span>
            <span className="spass__h spass__h--gold"><Emo e="⭐" /> {t('pass.gold')}</span>
            {tiers.map((x, i) => (
              <div key={i} className={`spass__row ${points >= x.need ? 'is-reached' : ''}`}>
                <span className="spass__tier">{i + 1}</span>
                {cell(i, 'free')}
                {cell(i, 'gold')}
              </div>
            ))}
          </div>
          <p className="spass__legal">{t('pass.legal')}</p>
        </Modal>
      )}
    </>
  );
}
