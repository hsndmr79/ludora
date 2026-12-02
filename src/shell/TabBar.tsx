// Alt sekme cubugu: Oyunlar, Sosyal, Mesajlar, Magaza, Profil. Okunmamis sayilar rozet olarak.
import { useTranslation } from 'react-i18next';
import { useSocial } from '../net/social';
import { useProfile } from '../net/profile';
import type { Nav } from '../App';

export type Tab = 'home' | 'social' | 'messages' | 'shop' | 'profile';

const ICONS: Record<Tab, string> = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  social: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3.3 2.7-6 6-6s6 2.7 6 6M12 20c0-3.3 1.8-6 4-6s6 2.7 6 6',
  messages: 'M4 5h16v11H9l-5 4z',
  shop: 'M6 7h12l-1 13H7zM9 7a3 3 0 0 1 6 0',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.4 3.6-7 8-7s8 2.6 8 7',
};

export function TabBar({ active, nav }: { active: Tab; nav: Nav }) {
  const { t } = useTranslation();
  const social = useSocial();
  const prof = useProfile();
  const badge: Partial<Record<Tab, number>> = {
    social: social?.counts.requests ?? 0,
    messages: (social?.counts.inbox ?? 0) + (social?.counts.dm ?? 0),
    profile: prof?.daily?.canClaim ? 1 : 0,
  };
  return (
    <nav className="tabbar" aria-label={t('nav.main')}>
      {(Object.keys(ICONS) as Tab[]).map((k) => (
        <button key={k} className={`tabbar__btn ${active === k ? 'is-on' : ''}`} aria-current={active === k ? 'page' : undefined} onClick={() => nav({ name: k } as never)}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d={ICONS[k]} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <span>{t(`nav.${k}`)}</span>
          {!!badge[k] && <i className="tabbar__badge">{badge[k]! > 9 ? '9+' : badge[k]}</i>}
        </button>
      ))}
    </nav>
  );
}
