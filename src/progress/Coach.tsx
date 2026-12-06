// Ogrenme modu: ilk acilista adim adim ogretici (atlanabilir) ve "Ipucu" dugmesi.
// IPUCU SADECE bilgisayara karsi pratik masalarinda calisir; gercek oyunculara karsi oyunlarda yoktur (hile onlemi).
// Ipucu kural tabanli bot motorundan uretilir (yapay zeka cagrisi yok, maliyetsiz).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { markTutorial, tutorialSeen } from './tutorial';
import { useSettings } from '../net/settings';
import { GIcon } from '../ui/GIcon';

import { EmojiText } from '../ui/Emoji';
export interface Hint {
  key: string;
  params?: Record<string, string | number>;
}

export function Coach({ game, hint }: { game: string; hint: () => Hint | null }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const steps = t(`tutorial.${game}`, { returnObjects: true }) as string[];
  const [step, setStep] = useState(tutorialSeen(game) || !Array.isArray(steps) ? -1 : 0);
  const [bubble, setBubble] = useState<string | null>(null);

  const close = () => {
    markTutorial(game);
    setStep(-1);
  };

  return (
    <>
      {step >= 0 && Array.isArray(steps) && (
        <div className="tutorial" role="dialog" aria-modal="true">
          <div className="tutorial__box">
            <span className="tutorial__count">
              {step + 1}/{steps.length}
            </span>
            <p><EmojiText text={steps[step]} /></p>
            <div className="modal__actions">
              <button className="btn btn--ghost" onClick={close}>
                {t('tutorial.skip')}
              </button>
              <button className="btn" onClick={() => (step + 1 < steps.length ? setStep(step + 1) : close())}>
                {step + 1 < steps.length ? t('tutorial.next') : t('tutorial.start')}
              </button>
            </div>
          </div>
        </div>
      )}
      {settings.tips && (
        <button
          className="hintbtn"
          onClick={() => {
            const h = hint();
            setBubble(h ? t(`hint.${h.key}`, h.params ?? {}) : t("hint.wait"));
            window.setTimeout(() => setBubble(null), 6000);
          }}
          aria-label={t('hint.button')}
        >
          <GIcon name="bulb" className="gicon--lg" />
        </button>
      )}
      {bubble && (
        <div className="hintbubble" role="status" onClick={() => setBubble(null)}>
          <GIcon name="bulb" /> {bubble}
        </div>
      )}
    </>
  );
}
