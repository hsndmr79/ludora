// Oyun sonu ozeti: en iyi hamle ve oyun ici puan (sunucu her hamlede "guzel hamle"leri biriktirir).
import { useTranslation } from 'react-i18next';
import type { RoomRow } from '../net/rooms';
import { formatNumber } from '../ui/format';
import { Emo } from '../ui/Emoji';

export interface Summary {
  best: string | null;
  stats: { label: string; value: string }[];
}

export function useSummary(room: RoomRow, seat: number): Summary {
  const { t, i18n } = useTranslation();
  const h = room.highlights?.best?.[String(seat)];
  const pts = room.highlights?.points?.[String(seat)];
  const what = h?.x ? t(h.key === 'pot' ? `poker.hand.${h.x}` : `satranc.piece.${h.x.toUpperCase()}`) : '';
  const best = h ? t(`sum.${h.key}`, { n: formatNumber(h.n ?? 0, i18n.language), x: what }) + (h.key === 'pot' && what ? ` (${what})` : '') : null;
  const stats: Summary['stats'] = [];
  if (pts != null) stats.push({ label: t('sum.points'), value: formatNumber(pts, i18n.language) });
  const elo = room.result?.elo?.[String(seat)];
  // Paylasim resminde dusen puan yazilmaz
  if (elo) stats.push({ label: t('skill.title'), value: elo.d > 0 ? `${elo.r} (+${elo.d})` : String(elo.r) });
  return { best, stats };
}

/** Beceri puani kartta kendi satirinda durdugu icin burada tekrar yazilmaz. */
export function EndSummary({ s }: { s: Summary }) {
  const { t } = useTranslation();
  const pts = s.stats.find((x) => x.label === t('sum.points'));
  if (!s.best && !pts) return null;
  return (
    <div className="endsum">
      {s.best && (
        <p className="endsum__best">
          <small>
            <Emo e="⭐" /> {t('sum.best')}
          </small>
          {s.best}
        </p>
      )}
      {pts && (
        <p className="endsum__stats">
          <span>
            {pts.label}
            <b>{pts.value}</b>
          </span>
        </p>
      )}
    </div>
  );
}
