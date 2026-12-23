// Ana sayfanin ust menusu: Gorevler (alinabilir odul sayisi rozet), Siralama, Turnuvalar, Kulupler. Davet kodunun kaydi da burada: ana sayfa acilinca calisir.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable } from '../net/supabase';
import { useProfile } from '../net/profile';
import { GIcon } from '../ui/GIcon';
import type { TasksResp } from '../screens/TasksScreen';
import type { Nav } from '../App';

const ITEMS = [
  { to: 'tasks', icon: 'tasks', label: 'tasks.title' },
  { to: 'leaderboard', icon: 'podium', label: 'lb.title' },
  { to: 'tournaments', icon: 'trophy', label: 'tour.title' },
  { to: 'clubs', icon: 'club', label: 'club.title' },
] as const;

const claimable = (r: TasksResp | null) => (r ? r.tasks.ids.filter((_, i) => r.defs[i] && r.tasks.progress[i] >= r.defs[i].goal && !r.tasks.claimed[i]).length : 0);

export function TopMenu({ nav }: { nav: Nav }) {
  const { t } = useTranslation();
  const prof = useProfile();
  const [ready, setReady] = useState(0);

  useEffect(() => {
    if (!onlineAvailable || !prof?.profile) return;
    // Davet baglantisiyla gelen yeni oyuncu: kod otomatik kaydedilir (bir kez)
    try {
      const code = new URLSearchParams(location.search).get('invite') ?? localStorage.getItem('ludora.invite');
      if (code && !prof.profile.invitedBy) {
        localStorage.setItem('ludora.invite', code);
        callGame('redeemInvite', { code })
          .then(() => localStorage.removeItem('ludora.invite'))
          .catch((e) => String(e?.message ?? '').match(/done|late|self|code/) && localStorage.removeItem('ludora.invite'));
      }
    } catch {
      /* yok say */
    }
    callGame<TasksResp>('tasks', {}).then((r) => setReady(claimable(r))).catch(() => {});
  }, [prof?.profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!onlineAvailable) return null;
  return (
    <nav className="topmenu" aria-label={t('tasks.title')}>
      {ITEMS.map(({ to, icon, label }) => (
        <button key={to} className="topmenu__btn" onClick={() => nav({ name: to })}>
          <GIcon name={icon} />
          <span>{t(label)}</span>
          {to === 'tasks' && ready > 0 && <i className="tabbar__badge topmenu__badge">{ready}</i>}
        </button>
      ))}
    </nav>
  );
}
