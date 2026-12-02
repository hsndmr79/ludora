// Paylasilabilir anlar: unvan atlama, turnuva zaferi, pisti/okey ile bitis gibi anlarda
// oyuncunun adi ve basarisiyla sik bir gorsel kart uretir; davet baglantisiyla paylasilir.
import { shareText } from '../net/pi';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 1080x1080 PNG kart. */
export async function makeShareImage(opts: { headline: string; name: string; emoji: string; footer: string }): Promise<Blob | null> {
  const c = document.createElement('canvas');
  c.width = c.height = 1080;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(540, 420, 80, 540, 540, 760);
  g.addColorStop(0, '#1f7a64');
  g.addColorStop(0.6, '#0d3b34');
  g.addColorStop(1, '#0a2823');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1080, 1080);
  ctx.strokeStyle = '#f3c969';
  ctx.lineWidth = 10;
  roundRect(ctx, 40, 40, 1000, 1000, 60);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '220px system-ui, "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(opts.emoji, 540, 420);
  ctx.fillStyle = '#f6ebd9';
  ctx.font = '800 64px system-ui, sans-serif';
  wrap(ctx, opts.headline, 540, 560, 900, 76);
  ctx.fillStyle = '#f3c969';
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.fillText(opts.name, 540, 760);
  ctx.fillStyle = '#cfc3ae';
  ctx.font = '500 36px system-ui, sans-serif';
  ctx.fillText(opts.footer, 540, 960);
  ctx.font = '800 48px system-ui, sans-serif';
  ctx.fillStyle = '#f2795b';
  ctx.fillText('Ludora', 540, 890);
  return new Promise((r) => c.toBlob((b) => r(b), 'image/png'));
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > max && line) {
      ctx.fillText(line, x, yy);
      line = w;
      yy += lh;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

/** Karti paylasir: dosya paylasimi destekleniyorsa resimle, yoksa metin + davet baglantisi. */
export async function shareMoment(opts: { headline: string; name: string; emoji: string; inviteText: string; footer: string }) {
  const blob = await makeShareImage(opts);
  if (blob && navigator.canShare?.({ files: [new File([blob], 'ludora.png', { type: 'image/png' })] })) {
    try {
      await navigator.share({ files: [new File([blob], 'ludora.png', { type: 'image/png' })], text: opts.inviteText });
      return 'shared';
    } catch {
      /* metne dus */
    }
  }
  return shareText('Ludora', `${opts.headline} — ${opts.name}\n${opts.inviteText}`);
}
