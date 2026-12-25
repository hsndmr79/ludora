// Cipi biten oyuncuya gunluk destek: "al" dugmesi ya da ne zaman alinabilecegi.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../net/supabase';
import { useProfile, type Profile, type ReliefInfo } from '../net/profile';
import { formatNumber } from './format';
import { play } from './sfx';

export function ReliefCard() {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const r = prof?.relief;
  if (!r) return null;
  const n = formatNumber(r.chips, i18n.language);

  const claim = async () => {
    setBusy(true);
    setErr(null);
    try {
      const x = await callGame<{ profile: Profile; relief: ReliefInfo | null }>('claimRelief', {});
      play('chip');
      prof.setProfile(x.profile);
      prof.setRelief(x.relief);
    } catch (e: any) {
      if (String(e?.message).includes('relief:playing')) setErr(t('relief.playing'));
      else {
        setErr(t('online.failed'));
        prof.refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const at = r.readyAt ? new Intl.DateTimeFormat(i18n.language, { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(r.readyAt)) : '';
  return (
    <section className="notebar notebar--relief" role="status">
      <i className="chipicon" aria-hidden="true" />
      <span className="notebar__text">
        <strong>{t('relief.title')}</strong>
        <small>{err ?? (r.canClaim ? t('relief.text', { n }) : t('relief.wait', { time: at }))}</small>
      </span>
      {r.canClaim && (
        <button className="btn btn--sm btn--gold" disabled={busy} onClick={claim}>
          {t('relief.claim', { n })}
        </button>
      )}
    </section>
  );
}
