// Yas nedeniyle reddedilen veya askiya alinan hesap ekrani (itiraz formu ile).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../net/supabase';
import { useProfile } from '../net/profile';

export function BlockedScreen({ kind }: { kind: 'age' | 'suspended' }) {
  const { t } = useTranslation();
  const prof = useProfile();
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const appeal = async () => {
    try {
      await callGame('support', { topic: 'appeal', text });
      setSent(true);
    } catch {
      setSent(false);
    }
  };
  return (
    <main className="home gate">
      <img src="/ludora-logo.webp" alt="Ludora" width={120} height={120} className="gate__logo" />
      <h1 className="gate__title">{kind === 'age' ? t('blocked.ageTitle') : t('blocked.suspendedTitle')}</h1>
      <p className="gate__text">{kind === 'age' ? t('blocked.age') : t('blocked.suspended')}</p>
      {kind === 'suspended' && prof?.profile && <p className="field__hint">{t('blocked.reasonHint')}</p>}
      {sent ? (
        <p className="okmsg">{t('blocked.appealSent')}</p>
      ) : (
        <div className="lobby__card">
          <span className="field__label">{t('blocked.appeal')}</span>
          <textarea className="textin textin--area" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn" disabled={text.trim().length < 10} onClick={appeal}>
            {t('blocked.send')}
          </button>
        </div>
      )}
    </main>
  );
}
