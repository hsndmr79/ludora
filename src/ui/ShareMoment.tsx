// Paylasilabilir anlar: oyun sonunda (ya da buyuk bir anda) sosyal medyaya uygun bir kart resmi uretir.
// Canvas ile cizilir (dis kutuphane yok). Telefon dosya paylasimini destekliyorsa resim paylasilir;
// Pi Browser'da metin + davet linki paylasilir; digerlerinde resim indirilir ve metin kopyalanir.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProfile } from '../net/profile';
import { inPiBrowser, shareText } from '../net/pi';

import { Emo } from './Emoji';
const GAME_ICON: Record<string, string> = { okey: '🀄', okey101: '💯', tavla: '🎲', pisti: '🃏', batak: '♠️', poker: '💰' };
const GAME_COLOR: Record<string, [string, string]> = {
  okey: ['#0f5a3a', '#06301f'],
  okey101: ['#5a1f6e', '#2a0c36'],
  tavla: ['#7a3b12', '#3a1a06'],
  pisti: ['#123f7a', '#071d3d'],
  batak: ['#253244', '#0d131c'],
  poker: ['#135c3d', '#06281a'],
};

export interface MomentInfo {
  game: string;
  won: boolean;
  /** Buyuk baslik, ornegin "KAZANDIM!" ya da "MARS!" */
  headline: string;
  /** Kisa aciklama satiri (skor, bitis tipi) */
  detail?: string;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > max && line) {
      ctx.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
}

export async function drawMoment(m: MomentInfo, name: string, gameName: string, code: string): Promise<Blob | null> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const [c1, c2] = GAME_COLOR[m.game] ?? GAME_COLOR.okey;
  const g = ctx.createRadialGradient(W / 2, H * 0.4, 80, W / 2, H * 0.5, H * 0.8);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // ince altin cerceve
  ctx.strokeStyle = '#e2b85a';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, W - 72, H - 72);
  ctx.lineWidth = 2;
  ctx.strokeRect(52, 52, W - 104, H - 104);

  // isinlar (kazanınca)
  if (m.won) {
    ctx.save();
    ctx.translate(W / 2, 470);
    ctx.fillStyle = 'rgba(246,211,107,0.10)';
    for (let i = 0; i < 16; i++) {
      ctx.rotate((Math.PI * 2) / 16);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-40, -700);
      ctx.lineTo(40, -700);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e2b85a';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('LUDORA', W / 2, 150);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 38px system-ui, sans-serif';
  ctx.fillText(gameName, W / 2, 215);

  ctx.font = '260px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.fillText(m.won ? '🏆' : GAME_ICON[m.game] ?? '🎲', W / 2, 480);

  ctx.fillStyle = m.won ? '#f6d36b' : '#ffffff';
  ctx.font = '900 110px system-ui, sans-serif';
  wrap(ctx, m.headline, W / 2, 740, W - 160, 120);

  if (m.detail) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '600 48px system-ui, sans-serif';
    wrap(ctx, m.detail, W / 2, 900, W - 200, 60);
  }

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(56, H - 260, W - 112, 204);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 46px system-ui, sans-serif';
  ctx.fillText(name, W / 2, H - 205);
  ctx.fillStyle = '#e2b85a';
  ctx.font = '600 36px system-ui, sans-serif';
  ctx.fillText(code ? `${location.host} · ${code}` : location.host, W / 2, H - 130);

  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}

export function ShareMoment({ info, className = 'btn btn--ghost' }: { info: MomentInfo; className?: string }) {
  const { t } = useTranslation();
  const prof = useProfile();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const share = async () => {
    setBusy(true);
    setMsg(null);
    const name = prof?.profile?.name ?? 'Ludora';
    const code = prof?.profile?.inviteCode ?? '';
    const link = code ? `${location.origin}/?invite=${code}` : location.origin;
    const gameName = t(`games.${info.game}.name`, { defaultValue: info.game });
    const text = t('share.text', { headline: info.headline, game: gameName, link });
    try {
      if (inPiBrowser()) {
        await shareText('Ludora', text);
        return;
      }
      const blob = await drawMoment(info, name, gameName, code);
      if (blob) {
        const file = new File([blob], 'ludora.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: 'Ludora', text });
          return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'ludora.png';
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
      await navigator.clipboard?.writeText(text).catch(() => {});
      setMsg(t('share.saved'));
    } catch {
      /* kullanici paylasimi iptal etti */
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button className={`${className} sharemoment`} disabled={busy} onClick={share}>
        <Emo e="📸" /> {t('share.button')}
      </button>
      {msg && <small className="sharemoment__msg">{msg}</small>}
    </>
  );
}
