// Hediye simgesi: Gemini ile cizilmis gorsel varsa o, yoksa katalogdaki emoji.
import { giftOf } from '../server/catalog';

const DRAWN = new Set([
  'tea', 'coffee', 'water', 'cocoa', 'juice', 'lemonade',
  'cookie', 'icecream', 'chocolate', 'cake', 'pizza', 'fruit',
  'caketray', 'rose', 'heart', 'applause', 'bravo', 'bouquet',
  'pillow', 'tomato', 'splash', 'zzz', 'turtle', 'clock',
  'medal', 'trophy', 'fireworks', 'crown', 'diamondShow', 'punch',
  'rooster', 'bdayCard', 'bdayBalloons', 'bdayCake', 'bdayFlowers', 'bdayFireworks',
  'queenCrown', 'kingCrown', 'goldThrone', 'starSky',
]);

export function GiftIcon({ id, className = '' }: { id: string; className?: string }) {
  if (DRAWN.has(id)) return <img className={`gifticon ${className}`} src={`/gifts/${id}.webp`} alt="" aria-hidden="true" draggable={false} />;
  return <>{giftOf(id)?.emoji}</>;
}
