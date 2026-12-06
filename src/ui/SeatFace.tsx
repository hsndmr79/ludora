// Masadaki oyuncu simgesi: harf yerine cizilmis karakter yuzu.
// Ben: profildeki avatarim. Kisilikli botlar: sabit yuzler. Digerleri: adindan secilen sabit bir yuz.
import { Avatar } from './Avatar';
import { AVATARS } from '../server/economy';
import { useProfile } from '../net/profile';

const PERSONA_FACE: Record<string, string> = { 'Cemil Usta': 'm7', 'Nuri Dayı': 'm4', 'Ayşe Abla': 'f2' };
/** Kisilikli botlarin Gemini ile cizilmis portreleri. */
const PERSONA_PHOTO: Record<string, string> = {
  'Cemil Usta': '/bots/cemil.webp',
  'Nuri Dayı': '/bots/nuri.webp',
  'Ayşe Abla': '/bots/ayse.webp',
  'Recep Abi': '/bots/recep.webp',
  'Selma Hanım': '/bots/selma.webp',
};

function faceFor(name: string) {
  if (PERSONA_FACE[name]) return PERSONA_FACE[name];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length];
}

export function SeatFace({ name, me = false }: { name: string; me?: boolean }) {
  const prof = useProfile();
  const mine = me ? prof?.profile?.avatar : null;
  const photo = me && prof?.profile?.photoUrl;
  if (photo) return <img className="seatface" src={photo} alt="" />;
  if (!me && PERSONA_PHOTO[name]) return <img className="seatface" src={PERSONA_PHOTO[name]} alt="" width={40} height={40} />;
  return <Avatar id={mine ?? faceFor(name || '?')} size={40} className="seatface" />;
}
