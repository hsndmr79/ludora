// Iki kisilik seri: mac sayisi secimi ve toplam skor.
import { useTranslation } from 'react-i18next';
import type { SeatRow } from '../net/rooms';
import { matchNo, SERIES_LENGTHS, type Series } from '../server/series';

/** Koltuktaki oyuncunun kimligi (baglantisi kopup yerine bot gecse de). */
const idOf = (s: SeatRow | undefined) => s?.user_id ?? s?.away_user ?? null;
const winsAt = (series: Series, seats: SeatRow[], seat: number) => {
  const id = idOf(seats.find((s) => s.seat === seat));
  if (id) return series.score[id] ?? 0;
  // Koltugu bosalan oyuncu: seride adi gecen, masada olmayan kisi
  const gone = series.players.find((p) => !seats.some((s) => idOf(s) === p));
  return gone ? (series.score[gone] ?? 0) : 0;
};
const nameAt = (seats: SeatRow[], seat: number) => {
  const s = seats.find((x) => x.seat === seat);
  return s?.away_name ?? s?.name ?? '…';
};

/** "Ali 1 - 0 Veli · 2. mac / 3". me: skorda solda duracak koltuk. */
export function SeriesScore({ series, seats, me }: { series: Series; seats: SeatRow[]; me: number }) {
  const { t } = useTranslation();
  const opp = 1 - me;
  return (
    <div className="seriesscore" role="status" aria-label={t('series.label')}>
      <span className="seriesscore__name">{nameAt(seats, me)}</span>
      <b dir="ltr">
        {winsAt(series, seats, me)} – {winsAt(series, seats, opp)}
      </b>
      <span className="seriesscore__name">{nameAt(seats, opp)}</span>
      <small>{series.over ? t('series.of', { n: series.of }) : t('series.match', { n: matchNo(series), of: series.of })}</small>
    </div>
  );
}

/** Oyun sirasinda masanin bos kosesinde duran kucuk skor: solda ben (izleyicide 0. koltuk). */
export function SeriesBadge({ series, seats, me, game }: { series: Series; seats: SeatRow[]; me: number; game: string }) {
  const { t } = useTranslation();
  const names = `${nameAt(seats, me)} ${winsAt(series, seats, me)} – ${winsAt(series, seats, 1 - me)} ${nameAt(seats, 1 - me)}`;
  return (
    <div className={`seriesbadge seriesbadge--${game}`} role="status" aria-label={`${t('series.label')}: ${names}`} title={names}>
      <small>{t('series.label')}</small>
      <b dir="ltr">
        {winsAt(series, seats, me)} – {winsAt(series, seats, 1 - me)}
      </b>
      <small>{t('series.match', { n: matchNo(series), of: series.of })}</small>
    </div>
  );
}

/** Masa kurarken: tek mac / 3 mac / 5 mac (sadece iki kisilik masada). */
export function SeriesField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { t } = useTranslation();
  return (
    <div className="field">
      <span className="field__label">{t('series.label')}</span>
      <div className="seg">
        {[1, ...SERIES_LENGTHS].map((n) => (
          <button key={n} type="button" className={value === n ? 'is-on' : ''} onClick={() => onChange(n)}>
            {n === 1 ? t('series.single') : t('series.of', { n })}
          </button>
        ))}
      </div>
      {value > 1 && <span className="field__hint">{t('series.hint')}</span>}
    </div>
  );
}
