// Profil > Maclarim: son 7 gunde biten cevrimici maclar ve tekrarlari.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../net/supabase';
import { GIcon } from '../ui/GIcon';
import type { Nav } from '../App';

interface Match {
  id: string;
  game: string;
  config: { mode?: string } | null;
  seats: { seat: number; name: string | null }[];
  seat: number;
  result: { winners: number[]; draw?: boolean } | null;
  at: string;
}

export function MyMatches({ nav }: { nav: Nav }) {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState<Match[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    callGame<{ list: Match[] }>('replays', {})
      .then((r) => setList(r.list))
      .catch(() => (setList([]), setFailed(true)));
  }, []);
  if (!list) return <p className="field__hint">{t('online.loading')}</p>;
  return (
    <section className="lobby__card">
      {!list.length && <p className="lobby__empty">{t(failed ? 'online.failed' : 'replay.empty')}</p>}
      <ul className="matchlist">
        {list.map((m) => {
          const winners = m.result?.winners ?? [];
          const how = m.result?.draw || !winners.length ? 'draw' : winners.includes(m.seat) ? 'won' : 'lost';
          return (
            <li key={m.id} className="matchrow">
              <GIcon name={`game-${m.game}`} className="gicon--lg" />
              <span className="matchrow__meta">
                <strong>
                  {t(`games.${m.game === 'okey' && m.config?.mode === 'canak' ? 'canak' : m.game}.name`)} <em className={`matchrow__how is-${how}`}>{t(how === 'draw' ? 'satranc.draw' : `replay.${how}`)}</em>
                </strong>
                <small>
                  {m.seats
                    .filter((s) => s.seat !== m.seat)
                    .map((s) => s.name ?? '?')
                    .join(', ')}{' '}
                  · {new Date(m.at).toLocaleString(i18n.language, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </small>
              </span>
              <button className="btn btn--sm" onClick={() => nav({ name: 'replay', id: m.id })}>
                ▶ {t('replay.watch')}
              </button>
            </li>
          );
        })}
      </ul>
      <small className="field__hint">{t('replay.keep')}</small>
    </section>
  );
}
