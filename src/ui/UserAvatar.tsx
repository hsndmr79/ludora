// Oyuncu resmi: yuklenmis fotograf varsa o, yoksa secilen SVG avatar.
import { Avatar } from './Avatar';

export function UserAvatar({ avatar, photoUrl, size = 40, className }: { avatar?: string | null; photoUrl?: string | null; size?: number; className?: string }) {
  if (photoUrl) return <img className={`uavatar ${className ?? ''}`} src={photoUrl} width={size} height={size} alt="" loading="lazy" style={{ width: size, height: size }} />;
  return <Avatar id={avatar ?? 'm1'} size={size} className={className} />;
}
