// Ana sayfadaki tek bilgi seridi. Ayni anda sadece en gerekli olani gosterilir: cip destegi, arkadas masalari, bildirim izni.
import { useProfile } from '../net/profile';
import { FriendTables, useFriendTables } from '../social/FriendTables';
import { ReliefCard } from '../ui/ReliefCard';
import { PushPrompt, usePushPrompt } from '../ui/PushPrompt';
import type { Nav } from '../App';

export function HomeNotice({ nav }: { nav: Nav }) {
  const prof = useProfile();
  const tables = useFriendTables();
  const push = usePushPrompt();
  if (prof?.relief) return <ReliefCard />;
  if (tables.length) return <FriendTables list={tables} nav={nav} />;
  if (push.show) return <PushPrompt onClose={push.close} />;
  return null;
}
