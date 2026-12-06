// "Oyun botu": oyuncu oyunu istediginde bota devreder, istediginde geri alir (sadece o oyun icin).
// Istakanin/elin hemen onunde 🤖 dugmesi; dokununca "Oyunu bota devret" ya da "Oyunu devral" secenegi cikar.
// Bot oynarken masa dokunuslara kapanir (yanlislikla hamle olmasin); dugme ve ust cubuk acik kalir.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GIcon } from './GIcon';

import { Emo } from './Emoji';
export interface AutoPilotProps {
  on: boolean;
  onChange: (on: boolean) => void;
  busy?: boolean;
}

export function AutoPilot({ on, onChange, busy }: AutoPilotProps) {
  const { t } = useTranslation();
  const [ask, setAsk] = useState(false);
  // Bot oynarken "Sira sende" zili calmasin
  useEffect(() => {
    const el = document.documentElement;
    if (on) el.dataset.autopilot = '1';
    else delete el.dataset.autopilot;
    return () => {
      delete el.dataset.autopilot;
    };
  }, [on]);
  return (
    <>
      {on && <div className="autopilot__shield" aria-hidden="true" />}
      <span className="autopilot">
        <button className={`autopilot__btn ${on ? 'is-on' : ''}`} onClick={() => setAsk((a) => !a)} aria-expanded={ask} disabled={busy}>
          <span className="autopilot__face" aria-hidden="true">
            <GIcon name="robot" />
          </span>
          <small>{on ? t('autopilot.playing') : t('autopilot.label')}</small>
        </button>
        {ask && (
          <span className="autopilot__menu" role="dialog">
            <button
              className={`btn btn--sm ${on ? '' : 'btn--gold'}`}
              onClick={() => {
                setAsk(false);
                onChange(!on);
              }}
            >
              {on ? <><Emo e="✋" /> {t('autopilot.takeBack')}</> : <><GIcon name="robot" /> {t('autopilot.handOver')}</>}
            </button>
            <small>{on ? t('autopilot.takeBackHint') : t('autopilot.handOverHint')}</small>
          </span>
        )}
      </span>
    </>
  );
}
