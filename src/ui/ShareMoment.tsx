// Paylasilabilir anlar: oyun sonunda (ya da buyuk bir anda) sosyal medyaya uygun bir kart resmi uretir.
// Canvas ile cizilir (dis kutuphane yok). Telefon dosya paylasimini destekliyorsa resim paylasilir;
// Pi Browser'da metin + davet linki paylasilir; digerlerinde resim indirilir ve metin kopyalanir.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProfile } from '../net/profile';
import { createPiAppUrl } from '../net/piAppLink';
import { inPiBrowser, shareText } from '../net/pi';

import { Emo } from './Emoji';
import { drawIcon, fillEmojiLine } from './emojiCanvas';
const GAME_COLOR: Record<string, [string, string]> = {
  okey: ['#0f5a3a', '#06301f'],
  okey101: ['#5a1f6e', '#2a0c36'],
  tavla: ['#7a3b12', '#3a1a06'],
  pisti: ['#123f7a', '#071d3d'],
  batak: ['#253244', '#0d131c'],
  poker: ['#135c3d', '#06281a'],
  canak: ['#7a5a12', '#3a2806'],
  bilardo: ['#0f5f6e', '#062b33'],
  satranc: ['#5b4632', '#241a10'],
  rulet: ['#7a1420', '#33070d'],
};

export interface MomentInfo {
  game: string;
  won: boolean;
  /** Buyuk baslik, ornegin "KAZANDIM!" ya da "MARS!" */
  headline: string;
  /** Kisa aciklama satiri (skor, bitis tipi) */
  detail?: string;
  /** En iyi hamle */
  best?: string | null;
  /** Alttaki kutular (en fazla 3): oyun puani, beceri puani, XP */
  stats?: { label: string; value: string }[];
}

/** Yaziyi genislige sigdirir: once kucultur, yetmezse sonunu keser. */
function fit(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, px: number, weight = 700) {
  let size = px;
  const font = () => (ctx.font = `${weight} ${size}px system-ui, sans-serif`);
  font();
  while (ctx.measureText(text).width > max && size > px * 0.6) {
    size -= 2;
    font();
  }
  let s = text;
  while (ctx.measureText(s).width > max && s.length > 1) s = `${[...s].slice(0, -2).join('')}…`;
  ctx.fillText(s, x, y);
}

export async function drawMoment(m: MomentInfo, name: string, gameName: string, code: string, bestLabel: string): Promise<Blob | null> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.direction = document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr';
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

  // isinlar (kazaninca)
  if (m.won) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(56, 56, W - 112, H - 112);
    ctx.clip();
    ctx.translate(W / 2, 375 + (m.best ? 0 : m.detail ? 60 : 95));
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
  ctx.fillText('LUDORA', W / 2, 135);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  fit(ctx, gameName, W / 2, 200, W - 200, 40, 600);

  // En iyi hamle kutusu yoksa ust kisim asagi kayar, ortada bosluk kalmaz
  const dy = m.best ? 0 : m.detail ? 60 : 95;
  await drawIcon(ctx, m.won ? '/icons/trophy.webp' : `/icons/game-${m.game}.webp`, W / 2, 375 + dy, 270);

  ctx.fillStyle = m.won ? '#f6d36b' : '#ffffff';
  fit(ctx, m.headline, W / 2, 600 + dy, W - 160, 110, 900);
  if (m.detail) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 54px system-ui, sans-serif';
    await fillEmojiLine(ctx, m.detail, W / 2, 700 + dy, 54);
  }

  const box = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 28);
    ctx.fill();
  };
  const L = 100;
  const FULL = W - 2 * L;
  if (m.best) {
    box(L, 770, FULL, 130);
    ctx.fillStyle = '#e2b85a';
    fit(ctx, bestLabel, W / 2, 806, FULL - 60, 32, 600);
    ctx.fillStyle = '#ffffff';
    fit(ctx, m.best, W / 2, 858, FULL - 60, 46, 800);
  }
  const stats = (m.stats ?? []).slice(0, 3);
  const gap = 20;
  const bw = stats.length ? (FULL - gap * (stats.length - 1)) / stats.length : 0;
  stats.forEach((s, i) => {
    const x = ctx.direction === 'rtl' ? W - L - bw - i * (bw + gap) : L + i * (bw + gap);
    box(x, 920, bw, 130);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    fit(ctx, s.label, x + bw / 2, 956, bw - 24, 30, 600);
    ctx.fillStyle = '#ffffff';
    ctx.save();
    ctx.direction = 'ltr';
    fit(ctx, s.value, x + bw / 2, 1008, bw - 24, 46, 800);
    ctx.restore();
  });

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(56, H - 260, W - 112, 204);
  ctx.fillStyle = '#ffffff';
  fit(ctx, name, W / 2, H - 205, W - 200, 46);
  ctx.fillStyle = '#e2b85a';
  ctx.font = '600 36px system-ui, sans-serif';
  ctx.fillText(code ? `${location.host} · ${code}` : location.host, W / 2, H - 130);

  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}

export function ShareMoment({ info, className = 'btn btn--ghost', onOpen }: { info: MomentInfo; className?: string; onOpen?: () => void }) {
  const { t } = useTranslation();
  const prof = useProfile();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const share = async () => {
    onOpen?.();
    setBusy(true);
    setMsg(null);
    const name = prof?.profile?.name ?? 'Ludora';
    const code = prof?.profile?.inviteCode ?? '';
    const link = createPiAppUrl(code || undefined);
    const gameName = t(`games.${info.game}.name`, { defaultValue: info.game });
    const text = t('share.text', { headline: info.headline, game: gameName, link });
    try {
      if (inPiBrowser()) {
        await shareText('Ludora', text);
        return;
      }
      const blob = await drawMoment(info, name, gameName, code, t('sum.best'));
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
