// Liderlik tablosu: oyun turune gore haftalik, aylik sezon (geri sayim) ve tum zamanlar; oyuncunun kendi sirasi.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable } from '../net/supabase';
import { useSocial } from '../net/social';
import { ScreenHeader } from '../ui/ScreenHeader';
import { UserAvatar } from '../ui/UserAvatar';
import { Flag } from '../ui/Flag';
import { TitleIcon } from '../progress/TitleBadge';
import { SEASON_PRIZES } from '../server/progress';
import { formatNumber } from '../ui/format';
import type { Nav } from '../App';
import { GIcon } from '../ui/GIcon';
import { WatchMasters } from './WatchMasters';

const GAMES = ['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'] as const;
type Kind = 'season' | 'week' | 'all';

export default function LeaderboardScreen({ onExit, game: g0, nav }: { onExit: () => void; game?: string; nav: Nav }) {
  const { t, i18n } = useTranslation();
  const social = useSocial();
  const [game, setGame] = useState<string>(g0 ?? 'okey');
  const [kind, setKind] = useState<Kind>('season');
  const [data, setData] = useState<{ list: any[]; me: any; endsIn: number | null } | null>(null);

  useEffect(() => {
    if (!onlineAvailable) return;
    setData(null);
    callGame<typeof data>('leaderboard', { game, kind })
      .then(setData)
      .catch(() => setData({ list: [], me: null, endsIn: null }));
  }, [game, kind]);

  const ends = data?.endsIn ? Math.ceil(data.endsIn / 86400_000) : null;
  return (
    <main className="home lb">
      <ScreenHeader title={t('lb.title')} onBack={onExit} right={onlineAvailable && <WatchMasters nav={nav} />} />
      <div className="seg seg--scroll">
        {GAMES.map((x) => (
          <button key={x} className={game === x ? 'is-on' : ''} onClick={() => setGame(x)}>
            {t(`games.${x}.name`)}
          </button>
        ))}
      </div>
      <div className="lb__cols">
        <div className="lb__side">
          <div className="seg">
            {(['season', 'week', 'all'] as Kind[]).map((k) => (
              <button key={k} className={kind === k ? 'is-on' : ''} onClick={() => setKind(k)}>
                {t(`lb.${k}`)}
              </button>
            ))}
          </div>
          {kind === 'season' && (
            <section className="lobby__card lb__season">
              {ends !== null && (
                <strong>
                  <GIcon name="hourglass" /> {t('lb.seasonEnds', { n: ends })}
                </strong>
              )}
              <small>{t('lb.seasonHow')}</small>
              <small>{SEASON_PRIZES.map((p) => `${p.from === p.to ? p.from : `${p.from}-${p.to}`}. ${formatNumber(p.chips, i18n.language)}`).join(' · ')}</small>
            </section>
          )}
          {data?.me && <p className="lb__me">{t('lb.myRank', { rank: data.me.rank, n: kind === 'season' ? data.me.points : data.me.wins })}</p>}
        </div>
        <div>
          {!data ? (
            <p className="field__hint">{t('online.loading')}</p>
          ) : data.list.length === 0 ? (
            <p className="lobby__empty">{t('lb.empty')}</p>
          ) : (
            <ol className="lb__list">
              {data.list.map((r) => (
                <li key={r.id} className={`lb__row ${r.id === social?.userId ? 'is-me' : ''} ${r.rank <= 3 ? `lb__row--top${r.rank}` : ''}`}>
                  <span className="lb__rank">{r.rank <= 3 ? <GIcon name={(['league-gold', 'league-silver', 'league-bronze'] as const)[r.rank - 1]} className="gicon--lg" /> : r.rank}</span>
                  <button className="frow__who" onClick={() => social?.openCard(r.id)}>
                    <UserAvatar avatar={r.avatar} size={36} />
                    <span className="frow__meta">
                      <strong>
                        {r.name} <Flag code={r.country} size={14} />
                      </strong>
                      <small>
                        <TitleIcon title={r.title} game={game as any} size={18} /> {t(`title.${r.title}`)}
                      </small>
                    </span>
                  </button>
                  <strong className="lb__pts">{kind === 'season' ? r.points : r.wins}</strong>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </main>
  );
}
