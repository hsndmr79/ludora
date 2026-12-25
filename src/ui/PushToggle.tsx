// Ayarlar: telefona bildirim anahtari. Bu cihazda calismiyorsa nedeni yazilir; hic desteklenmiyorsa gizlenir.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProfile } from '../net/profile';
import { disablePush, enablePush, pushState } from '../net/push';

export function PushToggle() {
  const { t } = useTranslation();
  const prof = useProfile();
  const [state, setState] = useState(pushState);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!prof?.pushReady || state === 'none') return null;
  const locked = state === 'denied' || state === 'install';
  const change = async (on: boolean) => {
    setBusy(true);
    setFailed(false);
    if (on) {
      const ok = await enablePush();
      setFailed(!ok && Notification.permission === 'granted');
    } else await disablePush();
    setState(pushState());
    setBusy(false);
  };
  return (
    <label className="switchrow">
      <span>
        <strong>{t('push.title')}</strong>
        <small>{failed ? t('online.failed') : t(state === 'denied' ? 'push.denied' : state === 'install' ? 'push.install' : 'push.hint')}</small>
      </span>
      <input type="checkbox" role="switch" checked={state === 'on'} disabled={busy || locked} onChange={(e) => change(e.target.checked)} />
    </label>
  );
}
