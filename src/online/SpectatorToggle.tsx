// Masa sahibi: masayi disaridan izlemeye acar / kapatir (bekleme ekraninda ve oyun icinde).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../net/supabase';

import { Emo } from '../ui/Emoji';
export function SpectatorToggle({ roomId, on }: { roomId: string; on: boolean }) {
  const { t } = useTranslation();
  const [val, setVal] = useState(on);
  const [busy, setBusy] = useState(false);
  useEffect(() => setVal(on), [on]);
  const flip = () => {
    const next = !val;
    setVal(next);
    setBusy(true);
    callGame('setSpectators', { roomId, on: next })
      .catch(() => setVal(!next))
      .finally(() => setBusy(false));
  };
  return (
    <label className="switchrow">
      <span>
        <strong><Emo e="👀" /> {val ? t('online.spectatorsOn') : t('online.spectatorsOff')}</strong>
      </span>
      <input type="checkbox" role="switch" checked={val} disabled={busy} onChange={flip} />
    </label>
  );
}
