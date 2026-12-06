// Paylasim kartlari (canvas) icin: emojileri telefonun yazi tipi yerine Gemini resmiyle cizer.
import { emojiSrc } from './Emoji';

const cache = new Map<string, Promise<HTMLImageElement | null>>();
function load(src: string) {
  let p = cache.get(src);
  if (!p) {
    p = new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
    cache.set(src, p);
  }
  return p;
}

/** Buyuk tek simge: (cx, cy) merkezli, size boyunda. Resim yoksa emoji karakteri yazilir. */
export async function drawIcon(ctx: CanvasRenderingContext2D, emojiOrSrc: string, cx: number, cy: number, size: number) {
  const src = emojiOrSrc.startsWith('/') ? emojiOrSrc : emojiSrc(emojiOrSrc);
  const im = src ? await load(src) : null;
  if (im) {
    ctx.drawImage(im, cx - size / 2, cy - size / 2, size, size);
    return;
  }
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(size * 0.85)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.fillText(emojiOrSrc, cx, cy);
  ctx.restore();
}

/** Tek satir yazi; icindeki bilinen emojiler resimle. Ortalanir (cx), y = yazi taban cizgisi. */
export async function fillEmojiLine(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, px: number) {
  const parts = [...text.matchAll(/(\p{Extended_Pictographic}️?)|([^\p{Extended_Pictographic}]+)/gu)].map((m) => m[0]);
  const icon = px * 1.15;
  const items = await Promise.all(
    parts.map(async (p) => {
      const src = emojiSrc(p);
      const im = src ? await load(src) : null;
      return { p, im, w: im ? icon : ctx.measureText(p).width };
    }),
  );
  const total = items.reduce((a, b) => a + b.w, 0);
  let x = cx - total / 2;
  ctx.save();
  ctx.textAlign = 'left';
  for (const it of items) {
    if (it.im) ctx.drawImage(it.im, x, y - px * 0.92, icon, icon);
    else ctx.fillText(it.p, x, y);
    x += it.w;
  }
  ctx.restore();
}
