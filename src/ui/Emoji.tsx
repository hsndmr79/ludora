// Emoji -> Gemini gorseli. Yazilarin icindeki bilinen emojiler (sohbet, bildirim, baslik) resimle gosterilir;
// resmi olmayan emoji ve yazi isaretleri (✓ ✕ ★ ♠) oldugu gibi kalir. Agda/veride hep emoji karakteri durur.
import { Fragment, type ReactNode } from 'react';

const E = (n: string) => `/emoji/${n}.webp`;
const R = (n: string) => `/react/${n}.webp`;
const I = (n: string) => `/icons/${n}.webp`;
const G = (n: string) => `/gifts/${n}.webp`;
const F = (n: string) => `/fortune/${n}.webp`;
const C = (n: string) => `/emblems/${n}.webp`;

/** Anahtarlarda U+FE0F (emoji bicimi) yok; eslesirken yok sayilir. */
const MAP: Record<string, string> = {
  // yuzler
  '😀': E('grin'), '😁': E('grin'), '😃': E('grin'), '😄': E('grin'), '🤣': E('rofl'), '😊': E('blush'), '☺': E('blush'), '😍': E('hearteyes'),
  '😅': E('sweat'), '🤔': E('think'), '😢': E('cry'), '😭': E('cry'), '😱': E('scream'), '🥳': E('party'), '😴': E('sleep'),
  '😏': E('smirk'), '😜': E('tongue'), '😛': E('tongue'), '😉': E('tongue'), '🤪': E('zany'), '🤓': E('nerd'), '🤨': E('eyebrow'),
  '🙅': E('nogesture'), '😂': R('laugh'), '😮': R('wow'), '😲': R('wow'), '😡': R('angry'), '😠': R('angry'), '😎': R('cool'),
  // eller
  '👋': E('wave'), '👎': E('thumbsdown'), '💪': E('muscle'), '✋': E('palm'), '✌': E('victory'), '🤝': E('handshake'),
  '👍': R('like'), '🙏': R('pray'), '👏': R('clap'),
  // isaretler
  '💖': E('sparkleheart'), '💥': E('boom'), '🔥': R('fire'), '⚡': R('bolt'), '💡': R('bulb'), '⏳': R('hourglass'), '⌛': R('hourglass'),
  '🐞': R('bug'), '🐛': I('bug'),
  // kutlama ve oyun
  '🎉': E('popper'), '🎊': E('popper'), '🎓': E('gradcap'), '🎖': E('medal'), '🎮': E('gamepad'), '🎯': E('dart'), '🏁': E('checkered'),
  '🏳': E('whiteflag'), '🌟': E('glowstar'), '✨': E('glowstar'), '🌈': E('rainbow'), '🪙': E('coin'), '🔢': E('numbers'), '📊': E('chart'), '📈': E('chart'),
  '🏆': I('trophy'), '🎁': I('gift'), '💎': I('gem'), '🎫': I('ticket'), '🎟': I('ticket'), '🎂': G('bdayCake'),
  // bildirim ve arayuz
  '🔔': E('bell'), '🔕': E('bellmute'), '📢': E('megaphone'), '📣': E('megaphone'), '✉': E('envelope'), '📩': E('envelope'), '💬': E('speech'),
  '📅': E('calendar'), '📆': E('calendar'), '📱': E('phone'), '🔌': E('plug'), '🚦': E('traffic'), '🚪': E('door'), '🏠': E('house'), '🏡': E('house'),
  '🏛': E('classical'), '🌐': I('globe'), '🌍': I('globe'), '🤖': I('robot'), '📖': I('book'), '📚': I('book'), '🔒': I('lock'),
  '⚙': I('gear'), '📷': I('camera'), '🖼': I('frame'), '🛠': I('tools'), '🔧': I('tools'), '❓': I('help'), '📋': I('tasks'),
  // kisiler, yemek, spor
  '👤': E('person'), '👥': E('people'), '🟢': E('greendot'), '🔴': E('reddot'), '⚽': E('soccer'), '🏀': E('basketball'), '🎾': E('tennis'),
  '🍩': E('donut'), '🍓': E('strawberry'), '🍔': E('burger'), '📸': E('cameraflash'), '👀': E('eyes'),
  '🎲': E('dice'), '🃏': E('joker'), '💯': E('hundred'), '🆕': E('new'), '🥈': E('silver'), '🥉': E('bronze'), '✅': E('check'),
  '💰': E('moneybag'), '🚨': E('siren'), '⚠': E('warning'), '🎱': E('eightball'), '🀄': I('game-okey'),
  // atilanlar
  '🥚': I('throw-egg'), '💋': I('throw-kiss'), '☕': I('coffee'),
  // hediyeler
  '🍵': G('tea'), '💧': G('water'), '🥛': G('cocoa'), '🧃': G('juice'), '🍋': G('lemonade'), '🍪': G('cookie'), '🍦': G('icecream'),
  '🍫': G('chocolate'), '🍰': G('cake'), '🍕': G('pizza'), '🍇': G('fruit'), '🧁': G('caketray'), '🌹': G('rose'), '❤': G('heart'),
  '🏅': G('bravo'), '💐': G('bouquet'), '🥇': G('medal'), '🎆': G('fireworks'), '👑': G('crown'), '🥊': G('punch'), '🛏': G('pillow'),
  '🍅': G('tomato'), '💦': G('splash'), '💤': G('zzz'), '🐢': G('turtle'), '⏰': G('clock'), '🐓': G('rooster'), '💌': G('bdayCard'),
  '🎈': G('bdayBalloons'), '🎇': G('bdayFireworks'), '👸': G('queenCrown'), '🤴': G('kingCrown'), '🪑': G('goldThrone'), '🌌': G('starSky'),
  // fal sembolleri ve kulup amblemleri
  '🕊': F('bird'), '🐦': F('bird'), '🛤': F('road'), '🐟': F('fish'), '💍': F('ring'), '⛰': F('mountain'), '🗝': F('key'), '🔑': F('key'),
  '⭐': F('star'), '🌳': F('tree'), '🐎': F('horse'), '🌙': F('moon'), '🧿': F('eye'), '🛡': C('shield'), '🌊': C('wave'),
  '☀': C('sun'), '⚓': C('anchor'), '🍀': C('leaf'),
};

const strip = (e: string) => e.replace(/️/g, '');
export const emojiSrc = (e: string): string | undefined => MAP[strip(e)];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RE = new RegExp(`(${Object.keys(MAP).sort((a, b) => b.length - a.length).map(esc).join('|')})️?`, 'gu');

/** Tek emoji: resmi varsa resim, yoksa karakter. */
export function Emo({ e, className = '' }: { e: string; className?: string }) {
  const src = emojiSrc(e);
  if (!src) return <>{e}</>;
  return <img className={`emo ${className}`} src={src} alt={e} draggable={false} />;
}

/** Yazi icindeki bilinen emojileri resme cevirir. */
export function EmojiText({ text }: { text: string | null | undefined }): ReactNode {
  if (!text) return text ?? null;
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(RE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    out.push(<Emo key={m.index} e={m[1]!} />);
    last = m.index! + m[0].length;
  }
  if (!out.length) return text;
  if (last < text.length) out.push(text.slice(last));
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
}
