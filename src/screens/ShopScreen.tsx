// Magaza: elmas paketleri (Pi), VIP, kozmetikler (al/kusan), reklam izle-cip kazan, satin alma gecmisi.
// Cip SATILMAZ. Elmasla cip alma secenegi YOKTUR.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable } from '../net/supabase';
import { useProfile } from '../net/profile';
import { useConfig } from '../net/config';
import { buyGemPack, showRewardedAd } from '../net/pi';
import { ScreenHeader } from '../ui/ScreenHeader';
import { formatNumber } from '../ui/format';
import { PAID_CHIPS } from '../server/economy';
import { COSMETICS, type CosmeticSlot } from '../server/catalog';
import { Framed } from '../shop/cosmetics';
import { UserAvatar } from '../ui/UserAvatar';
import type { Nav } from '../App';
import { GIcon } from '../ui/GIcon';

import { Emo, EmojiText } from '../ui/Emoji';
type Tab = 'gems' | 'vip' | 'items' | 'earn' | 'history';
const SLOTS: CosmeticSlot[] = ['frame', 'table', 'back', 'tile', 'emoji'];

export default function ShopScreen({ initialTab }: { nav: Nav; initialTab?: string }) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const cfg = useConfig();
  const p = prof?.profile;
  const [tab, setTab] = useState<Tab>((initialTab as Tab) ?? 'gems');
  const [slot, setSlot] = useState<CosmeticSlot>('frame');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [ads, setAds] = useState<{ enabled: boolean; reward: number; limit: number; left: number; makeupLeft: number } | null>(null);
  const [hist, setHist] = useState<any[] | null>(null);

  useEffect(() => {
    if (!onlineAvailable) return;
    if (tab === 'earn')
      callGame<typeof ads>('adStatus', {})
        .then(setAds)
        .catch(() => {});
    if (tab === 'history')
      callGame<{ list: any[] }>('purchases', {})
        .then((r) => setHist(r.list))
        .catch(() => setHist([]));
  }, [tab]);

  if (!onlineAvailable || !p)
    return (
      <main className="home">
        <p className="home__note">{t('online.unavailable')}</p>
      </main>
    );

  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      if (r?.profile) prof?.setProfile(r.profile);
      else await prof?.refresh();
      setMsg({ ok: true, text: ok });
    } catch (e: any) {
      const k = String(e?.message ?? '');
      setMsg({ ok: false, text: k.includes('gems') ? t('shop.noGems') : k.includes('owned') ? t('shop.owned') : t('online.failed') });
    } finally {
      setBusy(false);
    }
  };

  const owned = (id: string) => p.inventory.some((i) => i.id === id && (!i.until || i.until > Date.now()));
  const vipLeft = p.vipUntil ? Math.ceil((new Date(p.vipUntil).getTime() - Date.now()) / 86400_000) : 0;

  return (
    <main className="home home--tabs shop">
      <ScreenHeader title={t('nav.shop')} sub={`💎 ${formatNumber(p.gems, i18n.language)} · ${formatNumber(p.chips, i18n.language)} ${t('profile.chips')}`} />
      <div className="seg seg--scroll">
        {(['gems', 'vip', 'items', 'earn', 'history'] as Tab[]).map((k) => (
          <button key={k} className={tab === k ? 'is-on' : ''} onClick={() => (setTab(k), setMsg(null))}>
            {t(`shop.tab.${k}`)}
          </button>
        ))}
      </div>
      {msg && <p className={msg.ok ? 'okmsg' : 'net-error-inline'}>{msg.text}</p>}

      {tab === 'gems' && (
        <>
          <p className="field__hint">{t('shop.gemsNote')}</p>
          {!prof?.flags?.piPayments && <p className="home__note">{t('shop.piSoon')}</p>}
          <div className="packs">
            {cfg.shop.gemPacks.map((pk) => (
              <button
                key={pk.id}
                className={`pack pack--${pk.id}`}
                disabled={busy || !prof?.flags?.piPayments}
                onClick={() =>
                  run(
                    async () => {
                      const r = await buyGemPack(pk, t('shop.memo', { n: pk.gems }));
                      if (r === 'cancelled') throw new Error('cancelled');
                    },
                    t('shop.gemsAdded', { n: pk.gems }),
                  )
                }
              >
                <span className="pack__gems">
                  <GIcon name="gem" /> {pk.gems}
                </span>
                <span className="pack__name">{t(`shop.pack.${pk.id}`)}</span>
                <strong className="pack__price">{pk.pi} Pi</strong>
              </button>
            ))}
          </div>
          <p className="field__hint">{t('shop.noChipSale')}</p>
        </>
      )}

      {tab === 'vip' && (
        <section className="lobby__card shop__vip">
          <div>
            {p.vip ? <p className="okmsg">{t('shop.vipActive', { n: vipLeft })}</p> : <p>{t('shop.vipPitch')}</p>}
            <ul className="vipperks">
              {(PAID_CHIPS ? ['daily', 'badge', 'salon', 'cosmetic', 'task'] : ['badge', 'salon', 'cosmetic']).map((k) => (
                <li key={k}>✓ {t(`shop.vipPerk.${k}`)}</li>
              ))}
            </ul>
            <p className="field__hint">{t('shop.vipFair')}</p>
          </div>
          <div>
            <div className="packs">
              {cfg.shop.vipPlans.map((pl) => (
                <button key={pl.id} className="pack" disabled={busy || p.gems < pl.gems} onClick={() => run(() => callGame('buyVip', { plan: pl.id }), t('shop.vipBought'))}>
                  <span className="pack__gems">VIP</span>
                  <span className="pack__name">{t(`shop.vipPlan.${pl.id}`)}</span>
                  <strong className="pack__price">
                    <GIcon name="gem" /> {pl.gems}
                  </strong>
                </button>
              ))}
            </div>
            <p className="field__hint">{t('shop.noAutoRenew')}</p>
          </div>
        </section>
      )}

      {tab === 'items' && (
        <>
          <div className="seg seg--scroll">
            {SLOTS.map((s) => (
              <button key={s} className={slot === s ? 'is-on' : ''} onClick={() => setSlot(s)}>
                {t(`shop.slot.${s}`)}
              </button>
            ))}
          </div>
          <div className="itemgrid">
            {COSMETICS.filter((c) => c.slot === slot && (!c.earnOnly || owned(c.id))).map((c) => {
              const price = cfg.shop.cosmeticPrices[c.id] ?? c.gems;
              const isOn = p.equipped?.[slot] === c.id;
              return (
                <div key={c.id} className={`item ${isOn ? 'is-on' : ''}`}>
                  <ItemPreview id={c.id} avatar={p.avatar} />
                  <strong>{t(`cos.${c.id.replace(':', '_')}`)}</strong>
                  {owned(c.id) ? (
                    <button className="btn btn--sm" disabled={busy} onClick={() => run(() => callGame('equip', { slot, id: isOn ? null : c.id }), isOn ? t('shop.unequipped') : t('shop.equipped'))}>
                      {isOn ? t('shop.unequip') : t('shop.equip')}
                    </button>
                  ) : (
                    <button className="btn btn--sm btn--gold" disabled={busy || p.gems < price} onClick={() => run(() => callGame('buyCosmetic', { id: c.id }), t('shop.bought'))}>
                      <GIcon name="gem" /> {price}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="field__hint">{t('shop.cosmeticNote')}</p>
        </>
      )}

      {tab === 'earn' && (
        <section className="lobby__card">
          <p>{t('shop.earnPitch')}</p>
          {!ads?.enabled ? (
            <p className="home__note">{t('shop.adsSoon')}</p>
          ) : (
            <>
              <p className="field__hint">{ads.left > 0 ? t('shop.adsLeft', { left: ads.left, limit: ads.limit }) : t('shop.adsTomorrow')}</p>
              <button
                className="btn btn--gold"
                disabled={busy || ads.left <= 0}
                onClick={async () => {
                  setBusy(true);
                  setMsg(null);
                  try {
                    const r = await showRewardedAd('chips');
                    if (r.outcome === 'rewarded') {
                      prof?.setProfile(r.profile);
                      setAds((a) => (a ? { ...a, left: r.left ?? a.left - 1 } : a));
                      setMsg({ ok: true, text: t('shop.adReward', { n: ads.reward }) });
                    } else setMsg({ ok: false, text: t(`shop.ad.${r.outcome}`) });
                  } catch {
                    setMsg({ ok: false, text: t('shop.ad.error') });
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                ▶ {t('shop.watchAd', { n: ads.reward })}
              </button>
              {ads.makeupLeft > 0 && (
                <button
                  className="btn btn--ghost"
                  disabled={busy || ads.left <= 0}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const r = await showRewardedAd('makeup');
                      if (r.outcome === 'rewarded') {
                        prof?.refresh();
                        setMsg({ ok: true, text: t('shop.makeupDone') });
                      } else setMsg({ ok: false, text: t(`shop.ad.${r.outcome}`) });
                    } catch (e: any) {
                      setMsg({ ok: false, text: String(e?.message ?? '').includes('nothingMissed') ? t('shop.nothingMissed') : t('shop.ad.error') });
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Emo e="📅" /> {t('shop.makeup', { n: ads.makeupLeft })}
                </button>
              )}
            </>
          )}
          <p className="field__hint">{t('shop.dailyHint')}</p>
        </section>
      )}

      {tab === 'history' && (
        <ul className="flist">
          {hist?.length === 0 && <p className="lobby__empty">{t('shop.noHistory')}</p>}
          {hist?.map((h, i) => (
            <li key={i} className="frow">
              <span className="frow__meta">
                <strong>
                  <GIcon name="gem" /> {h.gems} · {h.pi_amount} Pi
                </strong>
                <small>
                  {new Date(h.created_at).toLocaleString(i18n.language)} · {t(`shop.status.${h.status}`)}
                </small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function ItemPreview({ id, avatar }: { id: string; avatar: string }) {
  const [slot, name] = id.split(':');
  if (slot === 'frame')
    return (
      <Framed frame={id}>
        <UserAvatar avatar={avatar} size={52} />
      </Framed>
    );
  if (slot === 'table') return <span className={`prev prev--table prev--${name}`} />;
  if (slot === 'back') return <span className={`prev prev--back prev--back-${name}`} />;
  if (slot === 'tile') return <span className={`prev prev--tile prev--tile-${name}`}>7</span>;
  return (
    <span className="prev prev--emoji">
      <EmojiText text={name === 'fun' ? '🤪😜🥳' : name === 'food' ? '🍩🍓🍔' : '⚽🏀🎾'} />
    </span>
  );
}
