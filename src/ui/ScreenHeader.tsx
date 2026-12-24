import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { EmojiText } from './Emoji';
/** Her ekranin ust cubugu: geri donus, baslik, sag tarafta istege bagli dugmeler. */
export function ScreenHeader({ title, sub, icon, onBack, right }: { title: string; icon?: ReactNode; sub?: string; onBack?: () => void; right?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <header className="home__top">
      {onBack && (
        <button className="iconbtn" onClick={onBack} aria-label={t('common.back')}>
          <svg viewBox="0 0 24 24" width="22" height="22" className="flip-rtl">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {icon}
      <div className="home__brand">
        <strong>{title}</strong>
        {sub && <span><EmojiText text={sub} /></span>}
      </div>
      {right && <div className="home__right">{right}</div>}
    </header>
  );
}
