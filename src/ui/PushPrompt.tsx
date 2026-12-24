// "Sira sana gelince haber verelim mi?" sorusu: bir kez sorulur; Ayarlar'dan her zaman acilip kapanir.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProfile } from '../net/profile';
import { enablePush, pushState } from '../net/push';
import { Emo } from './Emoji';

const ASKED_KEY = 'ludora.pushAsked';

export function usePushPrompt() {
  const prof = useProfile();
  const [closed, setClosed] = useState(() => localStorage.getItem(ASKED_KEY) === '1');
  // Ilk oyundan once sorulmaz: ne icin izin istendigi anlasilsin
  const played = (prof?.profile?.xp ?? 0) > 0;
  const show = !closed && played && prof?.pushReady === true && pushState() === 'ask';
  return {
    show,
    close: () => {
      localStorage.setItem(ASKED_KEY, '1');
      setClosed(true);
    },
  };
}

export function PushPrompt({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  return (
    <section className="notebar notebar--push">
      <Emo e="🔔" />
      <span className="notebar__text">
        <strong>{t('push.title')}</strong>
        <small>{t('push.hint')}</small>
      </span>
      <button className="btn btn--sm btn--ghost" onClick={onClose}>
        {t('push.later')}
      </button>
      <button
        className="btn btn--sm btn--gold"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          enablePush().finally(onClose);
        }}
      >
        {t('push.allow')}
      </button>
    </section>
  );
}
